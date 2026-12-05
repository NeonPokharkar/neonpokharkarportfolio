import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { profileCsp } = require('./csp-builder/csp.cjs');
const shell = `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; connect-src 'self' __BACKEND_CONNECT_ORIGIN__ https://accounts.google.com;">`;

// MARKER: PROFILE_CSP_TESTS - Verify exact origins and reject CSP injection
test('uses the normalized configured origin without weakening the remaining policy', () => {
  for (const [base, origin] of [
    ['https://backend.example:443/', 'https://backend.example'],
    ['http://localhost:9000', 'http://localhost:9000'],
    ['https://[::1]:9443/', 'https://[::1]:9443']
  ]) {
    assert.equal(profileCsp(shell, { backendBaseUri: base }),
      shell.replace('__BACKEND_CONNECT_ORIGIN__', origin));
  }
});

test('rejects unsafe origins and missing or duplicated placeholders', () => {
  for (const base of [
    '', 'file:///tmp/x', 'https://user@example.test', 'https://example.test/path',
    'https://example.test/?x=1', 'https://example.test/#x',
    'https://example.test;script-src', 'https://example.test%3Bscript-src',
    'https://example.test"', 'https://*.example.test'
  ]) {
    assert.throws(() => profileCsp(shell, { backendBaseUri: base }), /Invalid API configuration/);
  }
  assert.throws(() => profileCsp('missing', { backendBaseUri: 'https://example.test' }), /placeholder/);
  assert.throws(() => profileCsp(shell + '__BACKEND_CONNECT_ORIGIN__', { backendBaseUri: 'https://example.test' }), /placeholder/);
});
