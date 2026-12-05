import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import ts from 'typescript';

// MARKER: MOBILE_VOICE_TESTS - Exercise mobile tap, cancellation, Back, and readiness behavior
const source = readFileSync(fileURLToPath(new URL('../src/app/main/app.component.ts', import.meta.url)), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, experimentalDecorators: true }
}).outputText;

function harness() {
  let now = 1000;
  let nextTimer = 1;
  const timers = new Map();
  const results = { starts: 0, stops: 0, aborts: 0, sent: [], backs: 0 };
  class Clock extends Date { static now() { return now; } }
  const history = {
    state: { navigationId: 1 },
    pushState(state) { this.state = state; },
    back() { results.backs++; this.state = { navigationId: 1 }; }
  };
  const window = {
    history,
    matchMedia: () => ({ matches: true }),
    setTimeout(callback, delay) { const id = nextTimer++; timers.set(id, { callback, due: now + delay }); return id; },
    clearTimeout(id) { timers.delete(id); }
  };
  // MARKER: VOICE_CAPTION_TEST_FIXTURE - Control speech completion and caption timers
  window.speechSynthesis = {
    speak(utterance) { results.utterance = utterance; },
    cancel() { results.utterance = null; }
  };
  class SpeechSynthesisUtterance {
    constructor(text) { this.text = text; }
  }
  const exports = {};
  const decorator = () => () => {};
  vm.runInNewContext(compiled, {
    exports, window, Date: Clock, console, SpeechSynthesisUtterance,
    setTimeout: window.setTimeout,
    require(name) {
      if (name === '@angular/core') return { Component: decorator, HostListener: decorator, ViewChild: decorator };
      return new Proxy({}, { get: () => class {} });
    }
  });
  const component = Object.create(exports.AppComponent.prototype);
  Object.assign(component, {
    mobileVoiceOpen: false, mobileVoiceHistoryId: 0, mobileVoiceLastTap: 0,
    chatOpen: false, voiceMode: false, voiceListening: false, voiceSpeaking: false,
    voiceError: '', chatError: '', chatBusy: false, chatRequiresSignIn: false,
    chatCoordinatorReady: true, sharedAgentRetryable: false, agentInFlight: false,
    verifiedUser: { ready: () => true }, zone: { run: callback => callback() },
    voiceCapture: {
      start(onComplete, onError, onEnd) {
        results.starts++;
        this.onComplete = onComplete;
        this.onError = onError;
        this.onEnd = onEnd;
      },
      stop() { results.stops++; this.onEnd(); this.onComplete('a question'); },
      cancel() { if (component.voiceListening) results.aborts++; }
    },
    sendChatMessage: text => { results.sent.push(text); }
  });
  return {
    component, results, history, window,
    tap: () => component.onMobileVoiceTap({ detail: 1 }),
    advance(ms) {
      now += ms;
      for (const [id, timer] of timers) {
        if (timer.due <= now) {
          timers.delete(id);
          timer.callback();
        }
      }
    }
  };
}

test('a tap starts listening and a later tap submits, then another turn can start', () => {
  const h = harness();
  h.tap();
  assert.equal(h.component.mobileVoiceOpen, true);
  assert.equal(h.component.voiceListening, true);
  h.advance(500);
  h.tap();
  h.advance(350);
  assert.equal(h.results.stops, 1);
  assert.deepEqual(h.results.sent, ['a question']);
  h.advance(500);
  h.tap();
  assert.equal(h.results.starts, 2);
});

test('double tap cancels recording without submitting and removes its history entry', () => {
  const h = harness();
  h.tap();
  h.advance(500);
  h.tap();
  h.advance(100);
  h.tap();
  h.advance(500);
  assert.equal(h.component.mobileVoiceOpen, false);
  assert.equal(h.results.aborts, 1);
  assert.equal(h.results.stops, 0);
  assert.deepEqual(h.results.sent, []);
  assert.equal(h.results.backs, 1);
});

test('double tapping the closed launcher starts and immediately cancels recording', () => {
  const h = harness();
  h.tap();
  h.advance(100);
  h.tap();
  assert.equal(h.component.mobileVoiceOpen, false);
  assert.equal(h.results.aborts, 1);
  assert.deepEqual(h.results.sent, []);
});

test('does not restart listening if recognition ends before the delayed submit', () => {
  const h = harness();
  h.tap();
  h.advance(500);
  h.tap();
  h.component.voiceCapture.onEnd();
  h.component.voiceCapture.onComplete('a question');
  h.advance(350);
  assert.equal(h.results.starts, 1);
  assert.equal(h.results.stops, 0);
  assert.deepEqual(h.results.sent, ['a question']);
});

// MARKER: VOICE_TURN_ISOLATION_TESTS - Require a new tap after a turn and block input during playback
test('does not listen again after a completed or failed capture without another tap', () => {
  const h = harness();
  h.tap();
  h.component.voiceCapture.onEnd();
  h.component.voiceCapture.onError('Voice input failed.');
  h.advance(1000);
  assert.equal(h.component.voiceListening, false);
  assert.equal(h.component.voiceError, 'Voice input failed.');
  assert.equal(h.results.starts, 1);
  assert.deepEqual(h.results.sent, []);
  h.tap();
  assert.equal(h.results.starts, 2);
});

test('blocks a new voice command during playback until the assistant finishes', () => {
  const h = harness();
  h.tap();
  h.component.voiceCapture.onEnd();
  h.component.speakVoiceAnswer('answer');
  h.advance(500);
  h.tap();
  h.component.toggleVoiceListening();
  assert.equal(h.results.starts, 1);
  assert.equal(h.component.voiceSpeaking, true);
  h.results.utterance.onend();
  h.tap();
  assert.equal(h.results.starts, 2);
});

test('Back cancels the voice session and readiness errors remain visible', () => {
  const h = harness();
  h.component.chatCoordinatorReady = false;
  h.tap();
  assert.match(h.component.chatError, /not ready/i);
  assert.equal(h.results.starts, 0);
  h.component.onMobileVoiceBack();
  assert.equal(h.component.mobileVoiceOpen, false);
  assert.equal(h.results.backs, 0);
});

test('Back aborts an active recording without submitting it', () => {
  const h = harness();
  h.tap();
  h.component.onMobileVoiceBack();
  assert.equal(h.component.mobileVoiceOpen, false);
  assert.equal(h.component.voiceListening, false);
  assert.equal(h.results.aborts, 1);
  assert.deepEqual(h.results.sent, []);
});

// MARKER: VOICE_USAGE_HINT_TESTS - Verify guidance timing and cleanup
test('shows guidance briefly and clears it when voice mode closes', () => {
  const h = harness();
  h.tap();
  assert.equal(h.component.showVoiceUsageHint, true);
  h.advance(5999);
  assert.equal(h.component.showVoiceUsageHint, true);
  h.advance(1);
  assert.equal(h.component.showVoiceUsageHint, false);
  h.component.voiceCapture.onEnd();
  h.tap();
  assert.equal(h.component.showVoiceUsageHint, true);
  h.component.onMobileVoiceBack();
  assert.equal(h.component.showVoiceUsageHint, false);
  h.advance(6000);
  assert.equal(h.component.showVoiceUsageHint, false);
});

// MARKER: VOICE_CAPTION_TESTS - Verify spoken turns replace and expire without leaking across sessions
test('shows one spoken turn at a time and keeps the answer briefly after speech ends', () => {
  const h = harness();
  h.tap();
  h.component.voiceCapture.onEnd();
  h.component.voiceCapture.onComplete('a question');
  assert.equal(h.component.voiceCaption.role, 'user');
  assert.equal(h.component.voiceCaption.content, 'a question');

  h.component.chatMessages = [{ role: 'user', content: 'a question' }, { role: 'assistant', content: '' }];
  h.component.pendingAssistantIndex = 1;
  h.component.voiceReplyPending = true;
  h.component.conversationSummary = '';
  h.component.lastRelevantConversation = '';
  h.component.completeAgentAnswer('an answer');
  assert.equal(h.component.voiceCaption.role, 'assistant');
  assert.equal(h.component.voiceCaption.content, 'an answer');
  assert.equal(h.results.utterance.text, 'an answer');

  h.advance(5000);
  h.results.utterance.onend();
  h.advance(7999);
  assert.equal(h.component.voiceCaption.content, 'an answer');
  h.advance(1);
  assert.equal(h.component.voiceCaption, null);
});

test('replacing or closing a voice session clears the previous caption timer', () => {
  const h = harness();
  h.tap();
  h.component.voiceCapture.onComplete('first');
  h.advance(5000);
  h.component.showVoiceCaption('assistant', 'second');
  h.advance(3000);
  assert.equal(h.component.voiceCaption.content, 'second');
  h.component.onMobileVoiceBack();
  assert.equal(h.component.voiceCaption, null);
  h.advance(8000);
  assert.equal(h.component.voiceCaption, null);
});

test('keeps the answer readable when speech playback is unavailable', () => {
  const h = harness();
  delete h.window.speechSynthesis;
  h.tap();
  h.component.chatMessages = [{ role: 'user', content: 'question' }, { role: 'assistant', content: '' }];
  h.component.pendingAssistantIndex = 1;
  h.component.voiceReplyPending = true;
  h.component.conversationSummary = '';
  h.component.lastRelevantConversation = '';
  h.component.completeAgentAnswer('answer');
  assert.equal(h.component.voiceCaption.content, 'answer');
  assert.match(h.component.voiceError, /read the answer on screen/i);
  h.advance(8000);
  assert.equal(h.component.voiceCaption, null);
});
