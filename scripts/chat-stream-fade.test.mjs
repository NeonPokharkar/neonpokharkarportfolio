import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import ts from 'typescript';

// MARKER: CHAT_STREAM_FADE_TESTS - Verify sentence queues, reordered chunks, and Unicode boundaries
const source = readFileSync(fileURLToPath(new URL('../src/app/utility/chat-stream-fade.ts', import.meta.url)), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
}).outputText;
const exports = {};
class TextNode {
  constructor(data) { this.data = data; }
  replaceWith(fragment) {
    const index = this.parent.children.indexOf(this);
    this.parent.children.splice(index, 1, ...fragment.children);
  }
}
vm.runInNewContext(compiled, { exports, Text: TextNode, NodeFilter: { SHOW_TEXT: 4 } });
const update = (...args) => JSON.parse(JSON.stringify(exports.updateChatStreamFades(...args)));
const schedule = (...args) => JSON.parse(JSON.stringify(exports.scheduleChatStreamFades(...args)));

test('buffers a sentence across chunks and reveals its words left to right in 500ms', () => {
  const first = schedule('Hello', update('', 'Hello', [], true, 1000), 1000, false);
  assert.deepEqual(first, [{ start: 0, end: 5, startedAt: null, duration: 0 }]);
  const second = update('Hello', 'Hello world.', first, true, 1100);
  assert.deepEqual(schedule('Hello world.', second, 1100, false), [
    { start: 0, end: 5, startedAt: 1100, duration: 250 },
    { start: 5, end: 12, startedAt: 1350, duration: 250 }
  ]);
});

test('queues later sentences until the previous section finishes, even during new chunks', () => {
  const first = schedule('One two.', update('', 'One two.', [], true, 1000), 1000, false);
  const second = update('One two.', 'One two. Next part.', first, true, 1100);
  assert.deepEqual(schedule('One two. Next part.', second, 1100, false), [
    { start: 0, end: 3, startedAt: 1000, duration: 250 },
    { start: 3, end: 8, startedAt: 1250, duration: 250 },
    { start: 8, end: 13, startedAt: 1500, duration: 250 },
    { start: 13, end: 19, startedAt: 1750, duration: 250 }
  ]);
});

test('inserts reordered Unicode text without restarting an existing fade', () => {
  const first = schedule('🌟end.', update('', '🌟end.', [], true, 1000), 1000, false);
  assert.deepEqual(update('🌟end.', '🌟new end.', first, true, 1100), [
    { start: 0, end: 1, startedAt: 1000, duration: 500 },
    { start: 1, end: 5, startedAt: null, duration: 0 },
    { start: 5, end: 9, startedAt: 1000, duration: 500 }
  ]);
});

test('flushes incomplete sentences and does not animate historical content', () => {
  assert.deepEqual(update('', 'Existing answer', [], false, 1000), []);
  const pending = update('', 'Answer ', [], true, 1000);
  const trimmed = update('Answer ', 'Answer', pending, false, 1100);
  assert.deepEqual(schedule('Answer', trimmed, 1100, true), [
    { start: 0, end: 6, startedAt: 1100, duration: 500 }
  ]);
});

test('wraps newly faded text across Markdown elements without changing its content', () => {
  const document = {
    createTextNode: data => new TextNode(data),
    createDocumentFragment: () => ({ children: [], append(node) { this.children.push(node); } }),
    createElement: () => ({ style: {}, textContent: '' }),
    createTreeWalker: root => {
      const nodes = [];
      const collect = node => {
        if (node instanceof TextNode) nodes.push(node);
        else node.children.forEach(collect);
      };
      collect(root);
      let index = 0;
      return { nextNode() { this.currentNode = nodes[index++]; return !!this.currentNode; } };
    }
  };
  const element = children => {
    const node = { children, ownerDocument: document, querySelectorAll: () => [], normalize() {} };
    children.forEach(child => { child.parent = node; });
    return node;
  };
  const bold = element([new TextNode('🌟world')]);
  const root = element([new TextNode('Hello '), bold]);
  exports.renderChatStreamFades(root, [
    { start: 0, end: 6, startedAt: 1000, duration: 250 },
    { start: 6, end: 7, startedAt: 1300, duration: 250 }
  ], 1200);
  assert.equal(root.children[0].textContent, 'Hello ');
  assert.equal(root.children[0].style.animationDelay, '-200ms');
  assert.equal(bold.children[0].textContent, '🌟');
  assert.equal(bold.children[0].style.animationDelay, '100ms');
  assert.equal(bold.children[0].style.animationDuration, '250ms');
  assert.equal(bold.children[1].data, 'world');
});
