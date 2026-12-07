import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

// MARKER: CHAT_COORDINATOR_TESTS - Verify group isolation, exclusive turns, and interrupted handoff
const source = readFileSync(fileURLToPath(new URL('../src/assets/chat-coordinator.js', import.meta.url)), 'utf8');

function harness() {
  const context = {};
  vm.runInNewContext(source, context);
  const connect = group => {
    const port = {
      sent: [],
      start() {},
      close() {},
      postMessage(value) { this.sent.push(structuredClone(value)); },
      send(data) { this.onmessage({ data }); },
      last() { return this.sent.at(-1); },
      reply(id) { return this.sent.findLast(value => value.type === 'reply' && value.id === id); }
    };
    context.onconnect({ ports: [port] });
    port.send({ type: 'join', group });
    return port;
  };
  return { connect };
}

const state = {
  messages: [{ role: 'user', content: 'hello' }, { role: 'assistant', content: '' }],
  draft: '', conversationSummary: '', lastRelevantConversation: '', busy: true, requiresSignIn: false
};
const agent = {
  owner: { kind: 'anonymous', context: 'secret', expiresAt: 9999999999999 },
  pending: { body: { type: 'start', request_id: 'request' }, ledger: [] }
};

test('isolates embedded and expanded groups while syncing each group', () => {
  const h = harness();
  const a = h.connect('embedded');
  const b = h.connect('embedded');
  const c = h.connect('expanded');
  a.send({ type: 'publish', state });
  assert.deepEqual(b.last().state, state);
  assert.equal(c.last().state, null);
  c.send({ type: 'publish', state: { ...state, draft: 'expanded' } });
  assert.equal(a.last().state.draft, '');
});

// MARKER: CHAT_COORDINATOR_PROGRESS_TEST - Share transient progress only within the expanded group
test('synchronizes expanded progress without putting it into the answer', () => {
  const h = harness();
  const a = h.connect('expanded');
  const b = h.connect('expanded');
  const embedded = h.connect('embedded');
  a.send({ type: 'acquire', id: 1 });
  const progress = { ...state, messages: [state.messages[0], { role: 'assistant', content: '', status: 'Searching' }] };
  a.send({ type: 'publish', state: progress });
  assert.deepEqual(b.last().state.messages[1], { role: 'assistant', content: '', status: 'Searching' });
  assert.equal(embedded.last().state, null);
});

test('only one tab owns a turn and its checkpoint is available to the next owner', () => {
  const h = harness();
  const a = h.connect('embedded');
  const b = h.connect('embedded');
  a.send({ type: 'acquire', id: 1 });
  b.send({ type: 'acquire', id: 2 });
  assert.equal(a.reply(1).acquired, true);
  assert.equal(b.reply(2).acquired, false);
  b.send({ type: 'publish', state: { ...state, draft: 'stale' } });
  a.send({ type: 'checkpoint', id: 3, state, agent });
  assert.equal(b.last().retryable, true);
  assert.equal(JSON.stringify(b.last()).includes('secret'), false);
  a.send({ type: 'finish', id: 4, state, agent });
  b.send({ type: 'acquire', id: 5 });
  assert.deepEqual(b.reply(5).agent, agent);
  assert.deepEqual(b.reply(5).state, state);
});

test('closing the owner preserves the checkpoint and warns that an action may have occurred', () => {
  const h = harness();
  const a = h.connect('embedded');
  const b = h.connect('embedded');
  a.send({ type: 'acquire', id: 1 });
  a.send({ type: 'checkpoint', id: 2, state, agent });
  a.send({ type: 'close' });
  assert.equal(b.last().busy, false);
  assert.equal(b.last().retryable, true);
  assert.match(b.last().notice, /may already have occurred/);
  b.send({ type: 'acquire', id: 3 });
  assert.deepEqual(b.reply(3).agent, agent);
  a.send({ type: 'checkpoint', id: 4, state, agent: null });
  assert.deepEqual(b.reply(3).agent, agent);
});
