import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import ts from 'typescript';

// MARKER: URL_FREE_ERROR_TESTS - Keep URL-bearing exceptions out of user and console diagnostics
const source = readFileSync(fileURLToPath(new URL('../src/app/utility/safe-error.ts', import.meta.url)), 'utf8');
const exports = {};
vm.runInNewContext(ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS }
}).outputText, { exports, Error });

test('discards exception text and retains only an HTTP status', () => {
  const error = new Error('HTTP 503 from https://example.test/api?token=secret');
  assert.equal(exports.safeErrorDetail(error), 'HTTP 503');
  assert.equal(exports.safeApiError(error, 'Request failed'), 'Request failed (HTTP 503).');
});

test('uses a fixed fallback for URL-bearing and non-Error failures', () => {
  for (const error of [new Error('fetch failed at https://example.test/private'), 'https://example.test', { message: 'https://example.test' }]) {
    assert.equal(exports.safeErrorDetail(error), 'Details withheld.');
    assert.equal(exports.safeApiError(error, 'Request failed'), 'Request failed.');
  }
});
