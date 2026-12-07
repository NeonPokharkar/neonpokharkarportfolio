import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import ts from 'typescript';

// MARKER: INTELLI_CHAT_STREAM_TESTS - Exercise incremental ordered chunks and existing response formats
const source = readFileSync(fileURLToPath(new URL('../src/app/utility/intelli-chat-stream.ts', import.meta.url)), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
}).outputText;
const exports = {};
vm.runInNewContext(compiled, { exports, TextDecoder });
const { readIntelliChatFinalAnswer } = exports;
const encoder = new TextEncoder();

// MARKER: INTELLI_CHAT_STATUS_TESTS - Verify progress events stream independently of answer content
test('reports the latest start, status and source events without including them in the answer', async () => {
  let controller;
  const stream = new ReadableStream({ start(value) { controller = value; } });
  const answers = [];
  const statuses = [];
  const result = readIntelliChatFinalAnswer(new Response(stream), answer => answers.push(answer), status => statuses.push(status));
  controller.enqueue(encoder.encode('{"type":"start","content":"Starting"}\n{"type":"STATUS","content":"Searching"}\n'));
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(statuses, ['Starting', 'Searching']);
  assert.deepEqual(answers, []);
  controller.enqueue(encoder.encode('{"type":"source_found","content":"Source found"}\n{"type":"other","content":"Ignored"}\n{"type":"chunk","sequence":4,"content":"Answer"}\n'));
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(statuses, ['Starting', 'Searching', 'Source found']);
  assert.deepEqual(answers, ['Answer']);
  controller.close();
  assert.equal(await result, 'Answer');
});

test('rejects malformed progress events', async () => {
  await assert.rejects(readIntelliChatFinalAnswer(new Response('{"type":"status","content":42}\n'), undefined, () => {}), /invalid status event/);
  assert.equal(await readIntelliChatFinalAnswer(new Response('{"type":"status","content":42}\n{"type":"final_answer","content":"Answer"}\n')), 'Answer');
});

test('updates before the stream closes and orders chunks across fragmented UTF-8 and event boundaries', async () => {
  let controller;
  const stream = new ReadableStream({ start(value) { controller = value; } });
  const updates = [];
  const answer = readIntelliChatFinalAnswer(new Response(stream), value => updates.push(value));

  const first = encoder.encode('{"type":"chunk","sequence":4,"content":"🌟"}\n');
  const emojiIndex = first.indexOf(0xf0);
  controller.enqueue(first.slice(0, emojiIndex + 2));
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(updates, []);
  controller.enqueue(first.slice(emojiIndex + 2));
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(updates, ['🌟']);

  controller.enqueue(encoder.encode('{"type":"status","sequence":2,"content":"thinking"}\n{"type":"chunk","sequence":1,"content":"Hello "}\n'));
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(updates, ['🌟', 'Hello 🌟']);
  controller.enqueue(encoder.encode('{"type":"chunk","sequence":4,"content":"🌟"}\n{"type":"final_answer","content":"do not duplicate"}'));
  controller.close();
  assert.equal(await answer, 'Hello 🌟');
  assert.deepEqual(updates, ['🌟', 'Hello 🌟']);
});

test('rejects invalid and conflicting chunk sequences', async () => {
  for (const body of [
    '{"type":"chunk","content":"missing sequence"}\n',
    '{"type":"chunk","sequence":1,"content":"one"}\n{"type":"chunk","sequence":1,"content":"other"}\n'
  ]) {
    await assert.rejects(readIntelliChatFinalAnswer(new Response(body)), /chunk/);
  }
});

test('retains existing final-answer events and plain-text responses', async () => {
  const updates = [];
  const events = '{"type":"status","content":"thinking"}\n{"type":"final_answer","content":"Hello"}\n{"type":"final_answer","content":" world"}\n';
  assert.equal(await readIntelliChatFinalAnswer(new Response(events), value => updates.push(value)), 'Hello world');
  assert.deepEqual(updates, ['Hello', 'Hello world']);
  assert.equal(await readIntelliChatFinalAnswer(new Response('Final_answer: Plain answer')), 'Plain answer');
  assert.equal(await readIntelliChatFinalAnswer(new Response('Plain answer')), 'Plain answer');
});
