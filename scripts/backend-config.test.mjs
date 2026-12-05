import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import ts from 'typescript';

// MARKER: BACKEND_CONFIG_TESTS - Validate configured routes and reject unsafe origins
const read = path => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');
const exports = {};
vm.runInNewContext(ts.transpileModule(read('../src/app/utility/backend-config.ts'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS }
}).outputText, { exports, URL });
const profile = JSON.parse(read('../src/assets/profile/profile.json'));

test('all configured backend routes resolve against the profile origin', () => {
  const keys = [
    'intelliChat', 'mcpChat', 'mcpChatTools', 'mcpChatContext', 'googleVerify',
    'authHeartbeat', 'authLogout', 'resumeGenerate', 'shayari', 'shayariIngestOtp',
    'shayariIngest', 'essays', 'essaysList', 'essayIngestOtp', 'essayIngest'
  ];
  for (const key of keys) {
    const url = exports.backendUrl(profile, key);
    assert.equal(url.origin, new URL(profile.backendBaseUri).origin);
    assert.equal(url.pathname, profile.backendEndpoints[key]);
  }
  const changed = { backendBaseUri: 'https://other.example', backendEndpoints: { googleVerify: '/custom/verify' } };
  assert.equal(exports.backendUrl(changed, 'googleVerify').href, 'https://other.example/custom/verify');
});

test('rejects invalid bases and paths instead of falling back', () => {
  for (const base of ['not a URL', 'https://example.test/intelli-chat', 'https://user@example.test', 'file:///']) {
    assert.throws(() => exports.backendUrl({ backendBaseUri: base, backendEndpoints: { googleVerify: '/verify' } }, 'googleVerify'), /Invalid API configuration/);
  }
  for (const path of [undefined, '', '//evil.example/verify', '/\\evil.example', 'https://evil.example', '/verify?token=secret']) {
    assert.throws(() => exports.backendUrl({ backendBaseUri: 'https://example.test', backendEndpoints: { googleVerify: path } }, 'googleVerify'), /Invalid API configuration/);
  }
});
