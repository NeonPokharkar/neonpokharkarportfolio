import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import ts from 'typescript';

// MARKER: CHAT_STREAM_FADE_TESTS - Verify overlapping fades, reordered chunks, and Unicode boundaries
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

test('preserves active fades when new chunks arrive and expires completed fades', () => {
  const first = update('', 'Hello', [], true, 1000);
  const second = update('Hello', 'Hello world', first, true, 1100);
  assert.deepEqual(second, [
    { start: 0, end: 5, startedAt: 1000 },
    { start: 5, end: 11, startedAt: 1100 }
  ]);
  assert.deepEqual(update('Hello world', 'Hello world!', second, true, 1500), [
    { start: 11, end: 12, startedAt: 1500 }
  ]);
});

test('inserts reordered text without splitting Unicode or restarting the existing fade', () => {
  const first = update('', '🌟end', [], true, 1000);
  assert.deepEqual(update('🌟end', '🌟new end', first, true, 1100), [
    { start: 0, end: 1, startedAt: 1000 },
    { start: 1, end: 5, startedAt: 1100 },
    { start: 5, end: 8, startedAt: 1000 }
  ]);
});

test('does not animate historical content and preserves a fade through final trimming', () => {
  assert.deepEqual(update('', 'Existing answer', [], false, 1000), []);
  const fades = update('', 'Answer ', [], true, 1000);
  assert.deepEqual(update('Answer ', 'Answer', fades, false, 1100), [
    { start: 0, end: 6, startedAt: 1000 }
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
    const node = { children, ownerDocument: document };
    children.forEach(child => { child.parent = node; });
    return node;
  };
  const bold = element([new TextNode('🌟world')]);
  const root = element([new TextNode('Hello '), bold]);
  exports.renderChatStreamFades(root, [
    { start: 0, end: 6, startedAt: 1000 },
    { start: 6, end: 7, startedAt: 1100 }
  ], 1200);
  assert.equal(root.children[0].textContent, 'Hello ');
  assert.equal(root.children[0].style.animationDelay, '-200ms');
  assert.equal(bold.children[0].textContent, '🌟');
  assert.equal(bold.children[0].style.animationDelay, '-100ms');
  assert.equal(bold.children[1].data, 'world');
});
