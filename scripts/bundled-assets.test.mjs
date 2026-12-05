import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import ts from 'typescript';

// MARKER: BUNDLED_JSON_TESTS - Check every static JSON manifest and isolated copies
const sourceFile = fileURLToPath(new URL('../src/app/utility/bundled-assets.ts', import.meta.url));
const assetRoot = fileURLToPath(new URL('../src/assets/', import.meta.url));
const exports = {};
const compiled = ts.transpileModule(readFileSync(sourceFile, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true }
}).outputText;
vm.runInNewContext(compiled, {
  exports, structuredClone,
  require: name => JSON.parse(readFileSync(path.resolve(path.dirname(sourceFile), name), 'utf8'))
});

function jsonFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? jsonFiles(file) : entry.name.endsWith('.json') ? [file] : [];
  });
}

test('embeds every JSON asset with its build-time data', () => {
  for (const file of jsonFiles(assetRoot)) {
    const name = `assets/${path.relative(assetRoot, file).split(path.sep).join('/')}`;
    assert.deepEqual(exports.bundledAsset(name), JSON.parse(readFileSync(file, 'utf8')), name);
  }
});

test('returns isolated copies and rejects unknown paths', () => {
  const first = exports.bundledAsset('/assets/profile/profile.json');
  const second = exports.bundledAsset('assets/profile/profile.json');
  first.toolkit.push('test-only');
  assert.equal(second.toolkit.includes('test-only'), false);
  assert.throws(() => exports.bundledAsset('assets/missing.json'), /Unknown bundled JSON asset/);
});
