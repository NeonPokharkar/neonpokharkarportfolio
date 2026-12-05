import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import ts from 'typescript';

// MARKER: CHAT_TURN_SCROLL_TESTS - Cover short and long turns, manual scrolling, and the next question
const source = readFileSync(fileURLToPath(new URL('../src/app/utility/chat-turn-scroll.ts', import.meta.url)), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const exports = {};
vm.runInNewContext(compiled, { exports, getComputedStyle: () => ({ paddingBottom: '20px' }) });

function harness() {
  let questionTop = 500;
  let turnHeight = 100;
  const spacer = { style: {} };
  const container = {
    scrollTop: 0,
    clientTop: 0,
    clientHeight: 300,
    getBoundingClientRect: () => ({ top: 0 }),
    querySelector: () => spacer,
    querySelectorAll: selector => selector === '.question'
      ? [{ getBoundingClientRect: () => ({ top: questionTop - container.scrollTop }) }]
      : [{ getBoundingClientRect: () => ({ bottom: questionTop - container.scrollTop + turnHeight }) }]
  };
  const scroll = new exports.ChatTurnScroll();
  return {
    container, spacer, scroll,
    update: () => scroll.update(container, '.question', '.message'),
    setTurnHeight: value => { turnHeight = value; },
    setQuestionTop: value => { questionTop = value; }
  };
}

test('anchors a short turn and keeps the question visible when the answer grows', () => {
  const h = harness();
  h.update();
  assert.equal(h.container.scrollTop, 484);
  assert.equal(h.spacer.style.height, '164px');
  h.scroll.onScroll(h.container, '.question');
  h.setTurnHeight(800);
  h.update();
  assert.equal(h.container.scrollTop, 484);
  assert.equal(h.spacer.style.height, '0px');
});

test('respects manual scrolling until a new turn starts', () => {
  const h = harness();
  h.update();
  h.container.scrollTop = 700;
  h.scroll.onScroll(h.container, '.question');
  h.setTurnHeight(1000);
  h.update();
  assert.equal(h.container.scrollTop, 700);
  h.setQuestionTop(1700);
  h.scroll.startTurn();
  h.update();
  assert.equal(h.container.scrollTop, 1684);
});
