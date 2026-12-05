import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import ts from 'typescript';

function load(path, globals = {}) {
  const source = readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, experimentalDecorators: true }
  }).outputText;
  const exports = {};
  vm.runInNewContext(compiled, {
    exports, AbortController, console, setTimeout, clearTimeout,
    require: name => {
      if (name === '../utility/safe-error') return { safeErrorDetail: () => 'Details withheld.' };
      if (name === '@angular/core') {
        return { Injectable: () => value => value };
      }
      throw new Error(`Unexpected dependency: ${name}`);
    },
    ...globals
  });
  return exports;
}

const definition = {
  name: 'sample',
  description: 'Sample tool',
  inputSchema: {
    type: 'object',
    properties: {
      mode: { type: 'string', description: 'Mode', enum: ['day', 'night'] },
      fields: { type: 'object', description: 'Fields', additionalProperties: { type: 'string' } }
    },
    required: ['mode'],
    additionalProperties: false
  },
  execute: input => input
};

test('registry validates arguments for both native and direct execution and cleans up', async () => {
  const registrations = [];
  const { BrowserTools } = load('../src/app/services/browser-tools.ts', {
    document: {
      modelContext: {
        registerTool: (tool, options) => registrations.push({ tool, signal: options.signal })
      }
    }
  });
  const registry = new BrowserTools({ run: callback => callback() });
  const unregister = registry.register(definition);
  assert.equal(registrations.length, 1);
  assert.equal((await registry.execute('sample', { mode: 'day' })).mode, 'day');
  assert.equal((await registrations[0].tool.execute({ mode: 'night' })).mode, 'night');
  await assert.rejects(registry.execute('sample', { mode: 'other' }), /Invalid tool argument/);
  await assert.rejects(registry.execute('sample', { mode: 'day', extra: 'x' }), /Unknown tool argument/);
  await assert.rejects(registry.execute('sample', JSON.parse('{"mode":"day","__proto__":{}}')), /Unknown tool argument/);
  await assert.rejects(registry.execute('sample', { mode: 'day', fields: { name: 7 } }), /Invalid tool argument/);
  assert.throws(() => registry.register(definition), /already registered/);
  unregister();
  assert.equal(registrations[0].signal.aborted, true);
  await assert.rejects(registry.execute('sample', { mode: 'day' }), /unavailable/);
});

test('waiting for a route tool resolves when it is registered', async () => {
  const { BrowserTools } = load('../src/app/services/browser-tools.ts', { document: {} });
  const registry = new BrowserTools({ run: callback => callback() });
  const ready = registry.waitFor('sample');
  registry.register(definition);
  await ready;
  assert.equal((await registry.execute('sample', { mode: 'day' })).mode, 'day');
});

test('registry works without WebMCP and rejects missing required arguments', async () => {
  const { BrowserTools } = load('../src/app/services/browser-tools.ts', { document: {} });
  const registry = new BrowserTools({ run: callback => callback() });
  registry.register(definition);
  await assert.rejects(registry.execute('sample', {}), /Missing tool argument/);
  assert.equal((await registry.execute('sample', { mode: 'night' })).mode, 'night');
});

test('public content search is case-insensitive, bounded, and rejects invalid data', async () => {
  const entries = Array.from({ length: 12 }, (_, index) => ({ title: `Angular ${index}` }));
  const { findPortfolioContent, readPortfolioContent } = load('../src/app/utility/portfolio-tool-content.ts', {
    require: name => {
      assert.equal(name, './bundled-assets');
      return { bundledAsset: () => ({ projects: entries }) };
    }
  });
  assert.equal((await readPortfolioContent('projects')).length, 12);
  assert.equal(findPortfolioContent(entries, 'ANGULAR').length, 10);
  assert.throws(() => findPortfolioContent(entries, ' '), /must not be empty/);

  const invalid = load('../src/app/utility/portfolio-tool-content.ts', {
    require: name => {
      assert.equal(name, './bundled-assets');
      return { bundledAsset: () => ({ projects: 'invalid' }) };
    }
  });
  await assert.rejects(invalid.readPortfolioContent('projects'), /Invalid projects entries/);
});
