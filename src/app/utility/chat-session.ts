import { safeErrorDetail } from './safe-error';
import { createChatCoordinatorWorker } from './trusted-script-url';
import type { SharedWebMcpState } from './webmcp-chat';

export interface ChatSessionMessage {
  role: 'user' | 'assistant';
  content: string;
  // MARKER: SHARED_CHAT_PROGRESS - Synchronize the expanded chat's transient progress text
  status?: string;
}

export interface ChatSessionState {
  messages: ChatSessionMessage[];
  draft: string;
  conversationSummary: string;
  lastRelevantConversation: string;
  busy: boolean;
  requiresSignIn: boolean;
}

export interface ChatSessionUpdate {
  state: ChatSessionState | null;
  busy: boolean;
  retryable: boolean;
  notice: string;
}

export interface ChatSessionChannel {
  ready: Promise<void>;
  acquire(): Promise<{ state: ChatSessionState | null; agent: SharedWebMcpState | null } | null>;
  publish(state: ChatSessionState): void;
  checkpoint(state: ChatSessionState, agent: SharedWebMcpState | null): Promise<void>;
  finish(state: ChatSessionState, agent: SharedWebMcpState | null): Promise<void>;
  close(): void;
}

export function clearLegacyChatSnapshots(): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.removeItem('aditya_chat_messages');
    sessionStorage.removeItem('aditya_chat_summary');
    sessionStorage.removeItem('aditya_chat_last_conv');
  } catch (error) {
    console.warn('Could not clear previous chat snapshots from session storage.', safeErrorDetail(error));
  }
}

function isChatSessionState(value: unknown): value is ChatSessionState {
  if (!value || typeof value !== 'object') return false;
  const state = value as Partial<ChatSessionState>;
  return Array.isArray(state.messages) && state.messages.every(message =>
    !!message && (message.role === 'user' || message.role === 'assistant') && typeof message.content === 'string' &&
    (message.status === undefined || typeof message.status === 'string')
  ) && typeof state.draft === 'string' && typeof state.conversationSummary === 'string' &&
    typeof state.lastRelevantConversation === 'string' && typeof state.busy === 'boolean' &&
    typeof state.requiresSignIn === 'boolean';
}

// MARKER: SHARED_CHAT_CHANNEL_START - Coordinate each chat group through one in-memory worker
export function createChatSessionChannel(
  group: 'embedded' | 'expanded',
  onState: (update: ChatSessionUpdate) => void,
  onError: (message: string) => void
): ChatSessionChannel {
  const worker = createChatCoordinatorWorker();
  const port = worker.port;
  let closed = false;
  let nextId = 0;
  const pending = new Map<number, { resolve: (value: Record<string, unknown>) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }>();
  let readyResolve: () => void = () => {};
  let readyReject: (error: Error) => void = () => {};
  const ready = new Promise<void>((resolve, reject) => {
    readyResolve = resolve;
    readyReject = reject;
  });
  const readyTimer = setTimeout(() => readyReject(new Error('The shared chat coordinator did not respond.')), 5000);
  const fail = (message: string): void => {
    const error = new Error(message);
    clearTimeout(readyTimer);
    readyReject(error);
    for (const request of pending.values()) {
      clearTimeout(request.timer);
      request.reject(error);
    }
    pending.clear();
    if (!closed) onError(message);
  };
  worker.onerror = () => fail('The shared chat coordinator is unavailable. Reload the page to try again.');
  port.onmessageerror = () => fail('The shared chat coordinator returned an unreadable message.');
  port.onmessage = (event: MessageEvent<unknown>) => {
    const data = event.data;
    if (!data || typeof data !== 'object') return;
    const message = data as Record<string, unknown>;
    if (message['type'] === 'state' &&
        (message['state'] === null || isChatSessionState(message['state'])) &&
        typeof message['busy'] === 'boolean' && typeof message['retryable'] === 'boolean' &&
        typeof message['notice'] === 'string') {
      clearTimeout(readyTimer);
      onState({ state: message['state'], busy: message['busy'], retryable: message['retryable'], notice: message['notice'] });
      readyResolve();
    } else if (message['type'] === 'reply' && typeof message['id'] === 'number') {
      const request = pending.get(message['id']);
      if (!request) return;
      pending.delete(message['id']);
      clearTimeout(request.timer);
      if (typeof message['error'] === 'string') request.reject(new Error('The chat request no longer owns this session.'));
      else request.resolve(message);
    }
  };
  port.start();
  port.postMessage({ type: 'join', group });

  const request = async (type: string, extra: Record<string, unknown> = {}): Promise<Record<string, unknown>> => {
    await ready;
    if (closed) throw new Error('The shared chat connection is closed.');
    const id = ++nextId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error('The shared chat coordinator did not respond.'));
      }, 5000);
      pending.set(id, { resolve, reject, timer });
      port.postMessage({ type, id, ...extra });
    });
  };
  return {
    ready,
    acquire: async () => {
      const reply = await request('acquire');
      if (reply['acquired'] !== true) return null;
      if (reply['state'] !== null && !isChatSessionState(reply['state'])) {
        throw new Error('The shared chat state is invalid.');
      }
      return { state: reply['state'] as ChatSessionState | null, agent: reply['agent'] as SharedWebMcpState | null };
    },
    publish: state => {
      if (!closed) port.postMessage({ type: 'publish', state });
    },
    checkpoint: async (state, agent) => { await request('checkpoint', { state, agent }); },
    finish: async (state, agent) => { await request('finish', { state, agent }); },
    close: () => {
      if (closed) return;
      port.postMessage({ type: 'close' });
      closed = true;
      fail('The shared chat connection is closed.');
      port.close();
    }
  };
}
// MARKER: SHARED_CHAT_CHANNEL_END
