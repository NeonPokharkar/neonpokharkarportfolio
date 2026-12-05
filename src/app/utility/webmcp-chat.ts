import { validate, Schema } from 'jsonschema';

// MARKER: WEBMCP_CHAT_PROTOCOL_START - Browser-side agent loop with an in-memory execution ledger
interface CatalogTool {
  name: string;
  inputSchema: Schema;
  resultSchema: Schema;
  route: string | null;
}

interface BrowserToolExecutor {
  listNames(): string[];
  execute(name: string, input: unknown): Promise<unknown>;
}

// MARKER: WEBMCP_ENDPOINTS - Use independently configured turn, catalog and context URLs
export interface WebMcpEndpoints {
  chat: string;
  tools: string;
  context: string;
}

interface ToolCall {
  id: string;
  name: string;
  arguments: unknown;
}

interface TurnResponse {
  turnId: string;
  conversationId: string;
  status: string;
  answer?: string;
  call?: ToolCall;
  error?: { code: string; message: string };
}

type Credential = { kind: 'authenticated'; token: string } | { kind: 'anonymous'; context: string; expiresAt: number };
type ResultBody = Record<string, unknown>;

interface PendingTurn {
  credential: Credential;
  body: ResultBody;
  turnId?: string;
  conversationId?: string;
  ledger: Map<string, { fingerprint: string; body: ResultBody }>;
}

// MARKER: SHARED_AGENT_STATE_START - Transfer conversation and replay-safe pending calls without bearer tokens
export interface SharedWebMcpState {
  owner: { kind: 'authenticated'; sessionId: string } |
    { kind: 'anonymous'; context: string; expiresAt: number };
  conversationId?: string;
  pending?: {
    body: ResultBody;
    turnId?: string;
    conversationId?: string;
    ledger: [string, { fingerprint: string; body: ResultBody }][];
  };
}
// MARKER: SHARED_AGENT_STATE_END

export class WebMcpChatError extends Error {
  constructor(message: string, readonly retryable = false, readonly signInRequired = false, readonly invalidSession = false) {
    super(message);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isIdentifier(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 256;
}

function validateSchema(value: unknown, schema: Schema): boolean {
  return validate(value, schema, {
    allowUnknownAttributes: false,
    skipAttributes: ['$defs', 'definitions', '$id', '$comment', 'examples', 'readOnly', 'writeOnly', 'deprecated']
  }).valid;
}

function exceedsDepth(value: unknown, depth = 1): boolean {
  if (Array.isArray(value)) {
    return depth > 16 || value.some(item => exceedsDepth(item, depth + 1));
  }
  if (isRecord(value)) {
    return depth > 16 || Object.values(value).some(item => exceedsDepth(item, depth + 1));
  }
  return false;
}

function parseTurn(value: unknown): TurnResponse {
  if (!isRecord(value) || !isIdentifier(value['turn_id']) ||
      typeof value['status'] !== 'string') {
    throw new WebMcpChatError('The chat server returned an invalid turn response.');
  }
  const status = value['status'];
  const conversationId = value['conversation_id'];
  if (!isIdentifier(conversationId)) {
    throw new WebMcpChatError('The chat server returned an invalid conversation.');
  }
  const result: TurnResponse = { turnId: value['turn_id'], conversationId, status };
  if (status === 'completed') {
    if (typeof value['answer'] !== 'string' || !value['answer'].trim() || value['answer'].length > 8000) {
      throw new WebMcpChatError('The chat server returned an invalid answer.');
    }
    result.answer = value['answer'];
  } else if (status === 'tool_required') {
    const call = value['call'];
    if (!isRecord(call) || !isIdentifier(call['id']) || !isIdentifier(call['name']) ||
        !isRecord(call['arguments'])) {
      throw new WebMcpChatError('The chat server returned an invalid tool call.');
    }
    result.call = { id: call['id'], name: call['name'], arguments: call['arguments'] };
  } else if (status === 'failed') {
    const error = value['error'];
    if (!isRecord(error) || !isIdentifier(error['code']) || typeof error['message'] !== 'string') {
      throw new WebMcpChatError('The chat server returned an invalid failure.');
    }
    result.error = { code: error['code'], message: error['message'] };
  } else if (!['running', 'processing', 'in_progress', 'pending', 'cancelled'].includes(status)) {
    throw new WebMcpChatError('The chat server returned an unsupported turn status.');
  }
  return result;
}

export class WebMcpChat {
  private catalog?: Map<string, CatalogTool>;
  private anonymous?: Credential & { kind: 'anonymous' };
  private conversationId?: string;
  private conversationOwner?: string;
  private pending?: PendingTurn;

  constructor(
    private readonly endpoints: WebMcpEndpoints,
    private readonly tools: BrowserToolExecutor,
    private readonly getToken: () => string | null,
    private readonly getPath: () => string,
    private readonly checkpoint: () => Promise<void> = async () => {}
  ) {}

  get canRetry(): boolean {
    return !!this.pending;
  }

  // MARKER: SHARED_AGENT_HANDOFF_START - Restore only the matching sign-in session or anonymous context
  snapshot(sessionId: string | null): SharedWebMcpState | null {
    if (!this.conversationOwner) return null;
    let owner: SharedWebMcpState['owner'];
    if (this.anonymous && this.conversationOwner === this.anonymous.context) {
      owner = { kind: 'anonymous', context: this.anonymous.context, expiresAt: this.anonymous.expiresAt };
    } else {
      if (!sessionId || this.getToken() !== this.conversationOwner) {
        throw new WebMcpChatError('Your sign-in changed. Please start a new message.');
      }
      owner = { kind: 'authenticated', sessionId };
    }
    return {
      owner,
      conversationId: this.conversationId,
      pending: this.pending ? {
        body: this.pending.body,
        turnId: this.pending.turnId,
        conversationId: this.pending.conversationId,
        ledger: Array.from(this.pending.ledger.entries())
      } : undefined
    };
  }

  restore(value: unknown, sessionId: string | null): void {
    if (value === null) return;
    if (!isRecord(value) || !isRecord(value['owner'])) {
      throw new WebMcpChatError('The shared chat state is invalid.');
    }
    const owner = value['owner'];
    let credential: Credential;
    if (owner['kind'] === 'authenticated') {
      const token = this.getToken();
      if (!isIdentifier(owner['sessionId']) || owner['sessionId'] !== sessionId || !token) {
        throw new WebMcpChatError('Your sign-in changed. The shared conversation cannot be resumed.');
      }
      credential = { kind: 'authenticated', token };
    } else if (owner['kind'] === 'anonymous' && typeof owner['context'] === 'string' && !!owner['context'] &&
        typeof owner['expiresAt'] === 'number' && Number.isFinite(owner['expiresAt']) &&
        owner['expiresAt'] > Date.now() && !this.getToken()) {
      credential = { kind: 'anonymous', context: owner['context'], expiresAt: owner['expiresAt'] };
    } else {
      throw new WebMcpChatError('The shared chat context expired or your sign-in changed.');
    }
    const conversationId = value['conversationId'];
    const pending = value['pending'];
    if ((conversationId !== undefined && !isIdentifier(conversationId)) ||
        (pending !== undefined && (!isRecord(pending) || !isRecord(pending['body']) ||
          !Array.isArray(pending['ledger']) || pending['ledger'].length > 6 ||
          (pending['turnId'] !== undefined && !isIdentifier(pending['turnId'])) ||
          (pending['conversationId'] !== undefined && !isIdentifier(pending['conversationId']))))) {
      throw new WebMcpChatError('The shared chat state is invalid.');
    }
    let restoredPending: PendingTurn | undefined;
    if (isRecord(pending)) {
      const ledger = new Map<string, { fingerprint: string; body: ResultBody }>();
      for (const entry of pending['ledger'] as unknown[]) {
        if (!Array.isArray(entry) || entry.length !== 2 || !isIdentifier(entry[0]) ||
            !isRecord(entry[1]) || typeof entry[1]['fingerprint'] !== 'string' ||
            !isRecord(entry[1]['body']) || ledger.has(entry[0])) {
          throw new WebMcpChatError('The shared chat execution ledger is invalid.');
        }
        ledger.set(entry[0], { fingerprint: entry[1]['fingerprint'], body: entry[1]['body'] });
      }
      restoredPending = {
        credential, body: pending['body'] as ResultBody,
        turnId: pending['turnId'] as string | undefined,
        conversationId: pending['conversationId'] as string | undefined,
        ledger
      };
    }
    this.anonymous = credential.kind === 'anonymous' ? credential : undefined;
    this.conversationOwner = credential.kind === 'anonymous' ? credential.context : credential.token;
    this.conversationId = conversationId as string | undefined;
    this.pending = restoredPending;
  }
  // MARKER: SHARED_AGENT_HANDOFF_END

  async start(message: string): Promise<string> {
    if (this.pending) {
      throw new WebMcpChatError('Finish or retry the previous request first.', true);
    }
    if (!message.trim() || message.length > 4000) {
      throw new WebMcpChatError('Messages must be between 1 and 4,000 characters.');
    }
    if (typeof crypto.randomUUID !== 'function') {
      throw new WebMcpChatError('Secure request identifiers are unavailable in this browser.');
    }
    await this.loadCatalog();
    const credential = await this.credential();
    const owner = credential.kind === 'authenticated' ? credential.token : credential.context;
    if (this.conversationOwner !== owner) {
      this.conversationId = undefined;
      this.conversationOwner = owner;
    }
    const body: ResultBody = {
      type: 'start',
      request_id: crypto.randomUUID(),
      message,
      catalog_version: '1',
      browser_tools_available: this.availableTools()
    };
    if (this.conversationId) {
      body['conversation_id'] = this.conversationId;
    }
    this.pending = { credential, body, ledger: new Map() };
    await this.checkpoint();
    return this.resume();
  }

  async resume(): Promise<string> {
    const turn = this.pending;
    if (!turn) {
      throw new WebMcpChatError('There is no chat request to retry.');
    }
    try {
      await this.loadCatalog();
      for (let steps = 0; steps < 80; steps++) {
        this.checkCredential(turn.credential);
        const response = parseTurn(await this.post(turn.body, turn.credential));
        this.checkCredential(turn.credential);
        if ((turn.turnId && turn.turnId !== response.turnId) ||
            (turn.conversationId && turn.conversationId !== response.conversationId)) {
          throw new WebMcpChatError('The chat server returned a mismatched turn.');
        }
        turn.turnId = response.turnId;
        turn.conversationId = response.conversationId;
        this.conversationId = response.conversationId;
        if (response.status === 'completed' && response.answer) {
          this.pending = undefined;
          return response.answer;
        }
        if (response.status === 'failed' || response.status === 'cancelled') {
          this.pending = undefined;
          const code = response.error?.code;
          throw new WebMcpChatError(response.status === 'cancelled'
            ? 'The chat request was cancelled.'
            : `The AI could not finish this request${code && /^[a-z0-9_]{1,80}$/.test(code) ? ` (${code})` : ''}. Please try a new message.`);
        }
        if (response.call) {
          turn.body = await this.toolResult(turn, response.call);
        } else {
          turn.body = { type: 'status', turn_id: turn.turnId };
          await this.checkpoint();
          await new Promise(resolve => setTimeout(resolve, 2000));
        }
      }
      throw new WebMcpChatError('The chat request is still processing. Retry to check its status.', true);
    } catch (error) {
      try {
        this.checkCredential(turn.credential);
      } catch (credentialError) {
        this.pending = undefined;
        throw credentialError;
      }
      if (!(error instanceof WebMcpChatError) || !error.retryable) {
        this.pending = undefined;
        this.conversationId = undefined;
      }
      throw error;
    }
  }

  async cancel(): Promise<boolean> {
    const turn = this.pending;
    if (!turn) {
      return true;
    }
    try {
      this.checkCredential(turn.credential);
      if (turn.turnId) {
        const response = parseTurn(await this.post({ type: 'cancel', turn_id: turn.turnId }, turn.credential));
        this.checkCredential(turn.credential);
        if (response.turnId !== turn.turnId || response.status !== 'cancelled') {
          throw new WebMcpChatError('The server could not confirm cancellation. Retry or check the request again.', true);
        }
      }
    } catch (error) {
      try {
        this.checkCredential(turn.credential);
      } catch (credentialError) {
        this.pending = undefined;
        throw credentialError;
      }
      throw error;
    }
    this.pending = undefined;
    this.conversationId = undefined;
    return !!turn.turnId;
  }

  private availableTools(): string[] {
    const path = this.getPath().split(/[?#]/)[0];
    return this.tools.listNames().filter(name => {
      const tool = this.catalog?.get(name);
      return name !== 'analyze_in_chat' && !!tool && (tool.route === null || tool.route === path);
    });
  }

  private async toolResult(turn: PendingTurn, call: ToolCall): Promise<ResultBody> {
    const fingerprint = JSON.stringify({ name: call.name, arguments: call.arguments });
    const previous = turn.ledger.get(call.id);
    if (previous) {
      if (previous.fingerprint !== fingerprint) {
        throw new WebMcpChatError('The chat server reused a tool call ID with different arguments.');
      }
      return previous.body;
    }
    if (turn.ledger.size >= 6) {
      throw new WebMcpChatError('The chat request exceeded the tool limit.');
    }
    // MARKER: TOOL_CALL_RESERVATION - Record an interrupted action before it can have side effects
    const reserved: ResultBody = {
      type: 'tool_result', turn_id: turn.turnId, call_id: call.id, status: 'error',
      error_code: 'action_failed', catalog_version: '1', browser_tools_available: this.availableTools()
    };
    turn.ledger.set(call.id, { fingerprint, body: reserved });
    turn.body = reserved;
    await this.checkpoint();
    let result: unknown;
    let status: 'success' | 'error' = 'error';
    const tool = this.catalog?.get(call.name);
    try {
      if (!tool || !this.availableTools().includes(call.name) || !validateSchema(call.arguments, tool.inputSchema)) {
        throw new Error('Invalid or unavailable tool.');
      }
      this.checkCredential(turn.credential);
      result = await this.tools.execute(call.name, call.arguments);
      this.checkCredential(turn.credential);
      if (!validateSchema(result, tool.resultSchema) || JSON.stringify(result).length > 60000) {
        throw new Error('Invalid tool result.');
      }
      status = 'success';
    } catch (error) {
      if (error instanceof WebMcpChatError) {
        throw error;
      }
    }
    const body: ResultBody = {
      type: 'tool_result', turn_id: turn.turnId, call_id: call.id, status,
      catalog_version: '1', browser_tools_available: this.availableTools()
    };
    if (status === 'success') {
      body['result'] = result;
      if (exceedsDepth(body) || new TextEncoder().encode(JSON.stringify(body)).length > 65536) {
        delete body['result'];
        body['status'] = 'error';
        body['error_code'] = 'action_failed';
      }
    } else {
      body['error_code'] = 'action_failed';
    }
    turn.ledger.set(call.id, { fingerprint, body });
    turn.body = body;
    await this.checkpoint();
    return body;
  }

  private checkCredential(credential: Credential): void {
    const token = this.getToken();
    if ((credential.kind === 'authenticated' && token !== credential.token) ||
        (credential.kind === 'anonymous' && (token !== null || Date.now() >= credential.expiresAt))) {
      this.conversationId = undefined;
      throw new WebMcpChatError('Your sign-in or chat context changed. Please start a new message.');
    }
  }

  private async credential(): Promise<Credential> {
    const token = this.getToken();
    if (token) {
      return { kind: 'authenticated', token };
    }
    if (this.anonymous && Date.now() < this.anonymous.expiresAt) {
      return this.anonymous;
    }
    const data = await this.request(this.endpoints.context, { method: 'POST' });
    if (!isRecord(data) || typeof data['context'] !== 'string' || !data['context'] ||
        typeof data['expires_in'] !== 'number' ||
        !Number.isFinite(data['expires_in']) || data['expires_in'] <= 0) {
      throw new WebMcpChatError('The chat server returned an invalid anonymous context.');
    }
    if (this.getToken()) {
      throw new WebMcpChatError('Your sign-in changed. Please try your message again.');
    }
    this.anonymous = {
      kind: 'anonymous', context: data['context'],
      expiresAt: Date.now() + Math.min(data['expires_in'], 86400) * 1000
    };
    return this.anonymous;
  }

  private async loadCatalog(): Promise<void> {
    if (this.catalog) {
      return;
    }
    const data = await this.request(this.endpoints.tools, { method: 'GET' });
    if (!isRecord(data) || data['catalog_version'] !== '1' || !Array.isArray(data['tools'])) {
      throw new WebMcpChatError('The browser tool catalog is incompatible.');
    }
    const catalog = new Map<string, CatalogTool>();
    for (const entry of data['tools'] as unknown[]) {
      if (!isRecord(entry) || !isIdentifier(entry['name']) || entry['catalog_version'] !== '1' ||
          entry['execution'] !== 'browser' || !isRecord(entry['input_schema']) ||
          !isRecord(entry['result_schema']) || !(entry['route'] === null || typeof entry['route'] === 'string') ||
          catalog.has(entry['name'])) {
        throw new WebMcpChatError('The browser tool catalog is invalid.');
      }
      catalog.set(entry['name'], {
        name: entry['name'], inputSchema: entry['input_schema'] as Schema,
        resultSchema: entry['result_schema'] as Schema, route: entry['route']
      });
    }
    this.catalog = catalog;
  }

  private async post(body: ResultBody, credential: Credential): Promise<unknown> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (credential.kind === 'authenticated') {
      headers['Authorization'] = `Bearer ${credential.token}`;
    } else {
      headers['X-Chat-Context'] = credential.context;
    }
    const serialized = JSON.stringify(body);
    if (new TextEncoder().encode(serialized).length > 65536) {
      throw new WebMcpChatError('The chat request is too large.');
    }
    return this.request(this.endpoints.chat, { method: 'POST', headers, body: serialized });
  }

  private async request(path: string, init: RequestInit): Promise<unknown> {
    let response: Response;
    let data: unknown;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 105000);
    try {
      try {
        response = await fetch(path, { ...init, signal: controller.signal });
      } catch {
        // MARKER: CHAT_CONNECTION_DIAGNOSTICS - Browsers hide CORS and network failure details from fetch
        throw new WebMcpChatError('Could not connect to the chat server. Retry after checking your connection and browser console for CORS or security errors.', true);
      }
      try {
        data = await response.json();
      } catch {
        if (controller.signal.aborted) {
          throw new WebMcpChatError('The chat server response timed out. Retry when your connection is available.', true);
        }
        throw new WebMcpChatError(`The chat server returned an unreadable response (HTTP ${response.status}).`, response.status >= 500 || response.status === 429);
      }
    } finally {
      clearTimeout(timer);
    }
    if (!response.ok) {
      const detail = isRecord(data) && isRecord(data['detail']) ? data['detail'] : {};
      const code = typeof detail['code'] === 'string' ? detail['code'] : '';
      if (code === 'conversation_not_found') {
        this.conversationId = undefined;
      }
      if (code === 'invalid_context' || code === 'context_required') {
        this.anonymous = undefined;
        this.conversationId = undefined;
      }
      const signIn = code === 'chat_authentication_required' || code === 'sign_in_required' || code === 'invalid_session';
      throw new WebMcpChatError(
        // MARKER: CHAT_URL_FREE_FAILURE - Never display untrusted backend error codes or messages
        signIn ? 'Please sign in to continue chatting.' : `Chat request failed (HTTP ${response.status}).`,
        response.status >= 500 || response.status === 429, signIn, code === 'invalid_session'
      );
    }
    return data;
  }
}
// MARKER: WEBMCP_CHAT_PROTOCOL_END
