import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import ts from 'typescript';

// MARKER: ONE_SHOT_VOICE_TESTS - Test completed, cancelled and failed capture
const source = readFileSync(fileURLToPath(new URL('../src/app/utility/speech-recognition.ts', import.meta.url)), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;

function harness(supported = true) {
  let recognition;
  const completed = [];
  const errors = [];
  let ended = 0;
  class Recognition {
    constructor() { recognition = this; }
    start() {}
    stop() { this.stopCount = (this.stopCount ?? 0) + 1; }
    abort() { this.aborted = true; }
  }
  const exports = {};
  vm.runInNewContext(compiled, {
    exports, window: supported ? { SpeechRecognition: Recognition } : {}, navigator: { language: 'en-US' }, Map,
    require(name) {
      if (name === './safe-error') return { safeErrorDetail: () => 'Details withheld.' };
      throw new Error(`Unexpected import: ${name}`);
    }
  });
  const capture = new exports.OneShotVoiceCapture();
  return {
    capture, completed, errors,
    start: () => capture.start(text => completed.push(text), error => errors.push(error), () => ended++),
    get recognition() { return recognition; },
    get ended() { return ended; }
  };
}

test('sends finalized speech only once when listening ends', () => {
  const h = harness();
  h.start();
  const result = Object.assign([{ transcript: '  Hello assistant  ' }], { isFinal: true });
  h.recognition.onresult({ resultIndex: 0, results: [result] });
  h.recognition.onresult({ resultIndex: 0, results: [result] });
  assert.deepEqual(h.completed, []);
  h.recognition.onend();
  h.recognition.onend();
  assert.deepEqual(h.completed, ['Hello assistant']);
  assert.equal(h.ended, 1);
});

test('does not send partial speech after an error or cancellation', () => {
  const h = harness();
  h.start();
  h.recognition.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: 'hello' }], { isFinal: true })] });
  h.recognition.onerror({ error: 'not-allowed' });
  h.recognition.onend();
  assert.deepEqual(h.completed, []);
  assert.match(h.errors[0], /Microphone access was denied/);
  h.start();
  const old = h.recognition;
  h.capture.cancel();
  old.onend();
  assert.equal(old.aborted, true);
  assert.deepEqual(h.completed, []);
});

// MARKER: VOICE_CAPTURE_ERROR_TEST - End a failed capture without waiting for browser onend
test('ends a failed capture immediately and ignores its late events', () => {
  const h = harness();
  h.start();
  const failed = h.recognition;
  failed.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: 'partial' }], { isFinal: true })] });
  failed.onerror({ error: 'network' });
  assert.equal(h.ended, 1);
  assert.equal(failed.aborted, true);
  assert.match(h.errors[0], /network/);
  h.start();
  failed.onend();
  failed.onerror({ error: 'network' });
  assert.equal(h.ended, 1);
  assert.deepEqual(h.completed, []);
  h.recognition.onend();
  assert.equal(h.ended, 2);
});

test('reports empty speech and unsupported browsers, and supports stopping', () => {
  const h = harness();
  h.start();
  h.capture.stop();
  h.capture.stop();
  assert.equal(h.recognition.stopCount, 1);
  h.recognition.onend();
  assert.match(h.errors[0], /No speech was detected/);
  assert.throws(() => harness(false).start(), /not supported/);
});

// MARKER: SPEECH_URL_FREE_FAILURE_TEST - Discard unrecognized browser error details
test('does not expose URLs in speech recognition errors', () => {
  const h = harness();
  h.start();
  h.recognition.onerror({ error: 'https://example.test/secret' });
  assert.equal(h.errors[0], 'Voice input failed. Please try again.');
});
