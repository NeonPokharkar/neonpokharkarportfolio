import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import ts from 'typescript';
import { createRequire } from 'node:module';

// MARKER: WEBMCP_CHAT_TESTS - Exercise credentials, schema validation and replay safety
const source = readFileSync(fileURLToPath(new URL('../src/app/webmcp-chat.ts', import.meta.url)), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
}).outputText;
const require = createRequire(import.meta.url);
const response = body => new Response(JSON.stringify(body), { status: 200 });
const catalog = {
  catalog_version: '1',
  tools: [
    {
      name: 'show_project', catalog_version: '1', execution: 'browser', route: null,
      input_schema: { type: 'object', properties: { project: { type: 'string', minLength: 1 } }, required: ['project'], additionalProperties: false },
      result_schema: { type: 'object', properties: { project: { type: 'string' } }, required: ['project'], additionalProperties: false }
    },
    {
      name: 'filter_projects', catalog_version: '1', execution: 'browser', route: '/projects',
      input_schema: { type: 'object' }, result_schema: { type: 'object' }
    }
  ]
};
const call = (id = 'call-1', args = { project: 'LocSav' }) => ({
  turn_id: 'turn-1', conversation_id: 'conversation-1', status: 'tool_required',
  call: { id, name: 'show_project', arguments: args }
});
const completed = { turn_id: 'turn-1', conversation_id: 'conversation-1', status: 'completed', answer: 'Done' };

function harness(responses, options = {}) {
  const requests = [];
  const executions = [];
  let token = options.token ?? null;
  let path = options.path ?? '/';
  const exports = {};
  const fetch = async (url, init) => {
    requests.push({ path: new URL(url).pathname, headers: init.headers ?? {}, body: init.body && JSON.parse(init.body) });
    const next = responses.shift();
    if (typeof next === 'function') return next(requests.at(-1));
    if (next instanceof Error) throw next;
    assert.ok(next, 'Unexpected request');
    return next;
  };
  vm.runInNewContext(compiled, {
    exports, require, fetch, URL, TextEncoder, AbortController, setTimeout, clearTimeout,
    crypto: { randomUUID: () => 'request-1' }
  });
  const tools = {
    listNames: () => ['show_project', 'filter_projects', 'analyze_in_chat'],
    execute: async (name, args) => {
      executions.push({ name, args });
      return options.execute ? options.execute(name, args) : { project: 'LocSav' };
    }
  };
  const client = new exports.WebMcpChat('https://api.example.test/intelli-chat', tools, () => token, () => path);
  return { client, requests, executions, setToken: value => { token = value; }, setPath: value => { path = value; } };
}

test('anonymous agent advertises current tools and submits a validated result', async () => {
  const h = harness([response(catalog), response({ context: 'secret', expires_in: 3600 }), response(call()), response(completed)]);
  assert.equal(await h.client.start('Show LocSav'), 'Done');
  assert.deepEqual(h.requests.map(r => r.path), ['/webmcp-chat/tools', '/webmcp-chat/context', '/webmcp-chat', '/webmcp-chat']);
  assert.equal(h.requests[2].headers['X-Chat-Context'], 'secret');
  assert.equal(h.requests[2].headers.Authorization, undefined);
  assert.deepEqual(Array.from(h.requests[2].body.browser_tools_available), ['show_project']);
  assert.equal(h.requests[3].body.status, 'success');
  assert.equal(h.executions.length, 1);
});

test('lost tool response retries the identical result without executing twice', async () => {
  const h = harness([response(catalog), response(call()), new Error('network'), response(completed)], { token: 'bearer' });
  await assert.rejects(h.client.start('Show LocSav'), /Retry/);
  assert.equal(h.client.canRetry, true);
  assert.equal(await h.client.resume(), 'Done');
  assert.equal(h.executions.length, 1);
  assert.deepEqual(h.requests[2].body, h.requests[3].body);
  assert.equal(h.requests[1].headers.Authorization, 'Bearer bearer');
  assert.equal(h.requests[1].headers['X-Chat-Context'], undefined);
});

test('a lost start response retries the identical request ID and payload', async () => {
  const h = harness([response(catalog), new Error('network'), response(completed)], { token: 'bearer' });
  await assert.rejects(h.client.start('Hello'), /Retry/);
  assert.equal(await h.client.resume(), 'Done');
  assert.deepEqual(h.requests[1].body, h.requests[2].body);
});

test('processing responses are checked through the turn status endpoint', async () => {
  const h = harness([
    response(catalog),
    response({ turn_id: 'turn-1', conversation_id: 'conversation-1', status: 'processing' }),
    response(completed)
  ], { token: 'bearer' });
  assert.equal(await h.client.start('Hello'), 'Done');
  assert.equal(h.requests[2].body.type, 'status');
  assert.equal(h.requests[2].body.turn_id, 'turn-1');
});

test('repeated call IDs resend the saved result, never re-execute', async () => {
  const h = harness([response(catalog), response(call()), response(call()), response(completed)], { token: 'bearer' });
  assert.equal(await h.client.start('Show LocSav'), 'Done');
  assert.equal(h.executions.length, 1);
  assert.deepEqual(h.requests[2].body, h.requests[3].body);
});

test('a reused call ID with changed arguments is rejected', async () => {
  const h = harness([response(catalog), response(call()), response(call('call-1', { project: 'Other' }))], { token: 'bearer' });
  await assert.rejects(h.client.start('Open'), /reused a tool call ID/);
  assert.equal(h.executions.length, 1);
  assert.equal(h.requests.length, 3);
});

test('route-scoped tools are refreshed after navigation', async () => {
  let h;
  h = harness([response(catalog), response(call()), response(completed)], {
    token: 'bearer', execute: () => { h.setPath('/projects'); return { project: 'LocSav' }; }
  });
  await h.client.start('Open');
  assert.deepEqual(Array.from(h.requests[1].body.browser_tools_available), ['show_project']);
  assert.deepEqual(Array.from(h.requests[2].body.browser_tools_available), ['show_project', 'filter_projects']);
});

test('supports local schema definitions while rejecting an unsupported validation keyword', async () => {
  const definedCatalog = structuredClone(catalog);
  definedCatalog.tools[0].input_schema = {
    type: 'object',
    properties: { project: { $ref: '#/$defs/title' } },
    required: ['project'],
    additionalProperties: false,
    $defs: { title: { type: 'string', minLength: 3 } }
  };
  const h = harness([response(definedCatalog), response(call()), response(completed)], { token: 'bearer' });
  await h.client.start('Open');
  assert.equal(h.executions.length, 1);

  const unsupported = structuredClone(catalog);
  unsupported.tools[0].input_schema.properties.project.unknownConstraint = true;
  const bad = harness([response(unsupported), response(call()), response(completed)], { token: 'bearer' });
  await bad.client.start('Open');
  assert.equal(bad.executions.length, 0);
  assert.equal(bad.requests[2].body.status, 'error');
});

test('rejects invalid arguments and invalid results without reporting success', async () => {
  const badArguments = harness([response(catalog), response(call('call-1', { project: 'LocSav', extra: 'x' })), response(completed)], { token: 'bearer' });
  await badArguments.client.start('Open');
  assert.equal(badArguments.executions.length, 0);
  assert.equal(badArguments.requests[2].body.status, 'error');
  const badResult = harness([response(catalog), response(call()), response(completed)], {
    token: 'bearer', execute: () => ({ project: 42 })
  });
  await badResult.client.start('Open');
  assert.equal(badResult.requests[2].body.status, 'error');
  assert.equal(badResult.requests[2].body.error_code, 'action_failed');
  assert.equal('result' in badResult.requests[2].body, false);
});

test('session change during a tool call never submits the result with a different credential', async () => {
  let h;
  h = harness([response(catalog), response(call())], {
    token: 'old', execute: () => { h.setToken('new'); return { project: 'LocSav' }; }
  });
  await assert.rejects(h.client.start('Open'), /sign-in or chat context changed/);
  assert.equal(h.requests.length, 2);
  assert.equal(h.client.canRetry, false);
});

test('a changed credential releases an abandoned pending request', async () => {
  const h = harness([response(catalog), new Error('network')], { token: 'old' });
  await assert.rejects(h.client.start('Hello'), /Retry/);
  h.setToken('new');
  await assert.rejects(h.client.cancel(), /sign-in or chat context changed/);
  assert.equal(h.client.canRetry, false);
});

test('new turn uses the same conversation only for the same credential', async () => {
  const h = harness([
    response(catalog), response(completed),
    response({ ...completed, turn_id: 'turn-2' }),
    response({ ...completed, turn_id: 'turn-3', conversation_id: 'conversation-2' })
  ], { token: 'one' });
  await h.client.start('First');
  await h.client.start('Second');
  assert.equal(h.requests[2].body.conversation_id, 'conversation-1');
  h.setToken('two');
  await h.client.start('Third');
  assert.equal(h.requests[3].body.conversation_id, undefined);
});

test('cancellation and expired-session errors are explicit', async () => {
  const h = harness([response(catalog), response(call()), new Error('network'),
    response({ turn_id: 'turn-1', conversation_id: 'conversation-1', status: 'cancelled' })], { token: 'bearer' });
  await assert.rejects(h.client.start('Open'), /Retry/);
  assert.equal(await h.client.cancel(), true);
  assert.equal(h.requests[3].body.type, 'cancel');
  assert.equal(h.client.canRetry, false);

  const invalidSession = harness([response(catalog), new Response(JSON.stringify({ detail: { code: 'invalid_session' } }), { status: 401 })], { token: 'old' });
  await assert.rejects(invalidSession.client.start('Hello'), error => error.invalidSession && error.signInRequired);
});
