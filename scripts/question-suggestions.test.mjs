import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import ts from 'typescript';

// MARKER: QUESTION_SUGGESTIONS_TESTS - Exercise API requests, failures, and palette lifecycle
const read = path => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');
const compile = path => ts.transpileModule(read(path), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, experimentalDecorators: true }
}).outputText;
const backend = {};
vm.runInNewContext(compile('../src/app/utility/backend-config.ts'), { exports: backend, URL });
const profile = { backendBaseUri: 'https://backend.example', backendEndpoints: { intelliChat: '/intelli-chat' } };
const entries = Array.from({ length: 5 }, (_, i) => ({ role: `role ${i}`, question: `Question ${i}?` }));

function apiHarness(fetch) {
  const exports = {};
  vm.runInNewContext(compile('../src/app/utility/question-suggestions.ts'), {
    exports, URL, fetch, require: () => backend
  });
  return exports;
}

test('posts only the topic without credentials and returns five untrusted text questions', async () => {
  let request;
  const api = apiHarness(async (url, options) => {
    request = { url: url.href, ...options };
    return new Response(JSON.stringify({ topic: 'project Nrup', questions: entries }));
  });
  const signal = new AbortController().signal;
  const result = await api.requestQuestionSuggestions(profile, ' project Nrup ', signal);
  assert.deepEqual(Array.from(result), entries.map(entry => entry.question));
  assert.equal(request.url, 'https://backend.example/question-suggestions');
  assert.equal(request.method, 'POST');
  assert.equal(request.credentials, 'omit');
  assert.equal(request.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(request.body), { topic: 'project Nrup' });
  assert.equal(request.signal, signal);
});

test('rejects invalid topics and malformed or incomplete responses', async () => {
  let response = { topic: 'project Nrup', questions: entries };
  let calls = 0;
  const api = apiHarness(async () => { calls++; return new Response(JSON.stringify(response)); });
  for (const topic of [' ', 'x'.repeat(301)]) {
    await assert.rejects(api.requestQuestionSuggestions(profile, topic, new AbortController().signal), /Invalid/);
  }
  assert.equal(calls, 0);
  for (const invalid of [
    { topic: 'wrong', questions: entries },
    { topic: 'project Nrup', questions: entries.slice(0, 4) },
    { topic: 'project Nrup', questions: entries.map(() => entries[0]) },
    { topic: 'project Nrup', questions: [...entries.slice(0, 4), { role: 'other', question: ' ' }] }
  ]) {
    response = invalid;
    await assert.rejects(api.requestQuestionSuggestions(profile, 'project Nrup', new AbortController().signal), /Invalid/);
  }
});

test('preserves rate-limit retry information and other failure statuses', async () => {
  let status = 429;
  const api = apiHarness(async () => new Response(null, { status, headers: { 'Retry-After': '60' } }));
  await assert.rejects(api.requestQuestionSuggestions(profile, 'project Nrup', new AbortController().signal),
    error => error.status === 429 && error.retryAfterSeconds === 60);
  status = 503;
  await assert.rejects(api.requestQuestionSuggestions(profile, 'project Nrup', new AbortController().signal),
    error => error.status === 503);
});

function paletteHarness(requestQuestionSuggestions, QuestionSuggestionsError) {
  class Element {}
  class HTMLElement extends Element {
    constructor() {
      super();
      this.isConnected = true;
      this.dataset = { contextCategory: 'project', contextKey: 'Nrup' };
    }
    closest(selector) { return selector === 'article' || selector === '[data-context-category]' ? this : null; }
    querySelector() { return { innerText: 'Nrup' }; }
    matches() { return false; }
  }
  const exports = {};
  const decorator = () => () => {};
  const document = { activeElement: null, querySelector: () => null };
  vm.runInNewContext(compile('../src/app/main/app.component.ts'), {
    exports, Element, HTMLElement, document, AbortController, console, setTimeout, clearTimeout,
    window: { getSelection: () => '', matchMedia: () => ({ matches: true }) },
    require(name) {
      if (name === '@angular/core') return { Component: decorator, HostListener: decorator, ViewChild: decorator };
      if (name === '../utility/question-suggestions') return { requestQuestionSuggestions, QuestionSuggestionsError };
      if (name === '../utility/safe-error') return { safeErrorDetail: () => 'Details withheld.' };
      return new Proxy({}, { get: () => class {} });
    }
  });
  const component = Object.create(exports.AppComponent.prototype);
  const context = new HTMLElement();
  let localLoads = 0;
  Object.assign(component, {
    router: { url: '/' }, chatOpen: false, menuOpen: false, contextMenu: null,
    contextSuggestionRequest: null, hoveredContext: context,
    loadContextQuestions: async () => {
      localLoads++;
      return { project: { generic: ['One', 'Two', 'Three', 'Four', 'Five'], specific: {} } };
    },
    apiProfile: profile
  });
  return { component, context, get localLoads() { return localLoads; } };
}

test('palette stays empty while loading and never loads local questions on success or cancellation', async () => {
  let finish;
  let captured;
  const api = apiHarness(() => {});
  const h = paletteHarness((_profile, topic, signal) => {
    captured = { topic, signal };
    return new Promise(resolve => { finish = resolve; });
  }, api.QuestionSuggestionsError);
  const opening = h.component.openContextMenu(h.context);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(captured.topic, 'project Nrup');
  assert.equal(h.component.contextMenu.questions.length, 0);
  assert.equal(h.component.contextMenu.loading, true);
  assert.match(h.component.contextStatus, /loading/i);
  assert.equal(h.localLoads, 0);
  finish(entries.map(entry => entry.question));
  await opening;
  assert.deepEqual(Array.from(h.component.contextMenu.questions), entries.map(entry => entry.question));
  assert.equal(h.component.contextMenu.loading, false);
  assert.equal(h.localLoads, 0);
  assert.match(h.component.contextStatus, /inaccurate/);

  h.component.closeContextMenu();
  const next = h.component.openContextMenu(h.context);
  await new Promise(resolve => setImmediate(resolve));
  h.component.closeContextMenu();
  assert.equal(captured.signal.aborted, true);
  finish(['stale']);
  await next;
  assert.equal(h.component.contextMenu, null);
  assert.equal(h.localLoads, 0);
});

test('palette loads local questions only after a failure and explains rate limiting', async () => {
  const api = apiHarness(() => {});
  const h = paletteHarness(async () => { throw new api.QuestionSuggestionsError(429, 30); }, api.QuestionSuggestionsError);
  await h.component.openContextMenu(h.context);
  assert.equal(h.component.contextMenu.questions.length, 5);
  assert.equal(h.component.contextMenu.loading, false);
  assert.equal(h.localLoads, 1);
  assert.match(h.component.contextStatus, /rate limit exceeded.*30 seconds.*local questions/i);
});

test('palette reports unavailable suggestions even when local questions cannot be loaded', async () => {
  const api = apiHarness(() => {});
  const h = paletteHarness(async () => { throw new api.QuestionSuggestionsError(503); }, api.QuestionSuggestionsError);
  h.component.loadContextQuestions = async () => null;
  await h.component.openContextMenu(h.context);
  assert.equal(h.component.contextMenu.questions.length, 0);
  assert.match(h.component.contextStatus, /unavailable/i);
  assert.doesNotMatch(h.component.contextStatus, /showing local questions/i);
});
