const { createBuilder } = require('@angular-devkit/architect');
const { executeDevServerBuilder } = require('@angular-devkit/build-angular');
const { applyProfileCsp } = require('./csp.cjs');

// MARKER: PROFILE_CSP_SERVE - Apply the same CSP to Angular's development server
module.exports = createBuilder((options, context) => executeDevServerBuilder(
  options,
  context,
  { indexHtml: html => applyProfileCsp(html, context.workspaceRoot) },
  { builderSelector: () => '@angular-devkit/build-angular:browser-esbuild' }
));
