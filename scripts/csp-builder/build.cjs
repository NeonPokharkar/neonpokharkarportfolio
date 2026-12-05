const { createBuilder } = require('@angular-devkit/architect');
const { buildApplication } = require('@angular-devkit/build-angular');
const { convertBrowserOptions } = require('@angular-devkit/build-angular/src/builders/browser-esbuild');
const { applyProfileCsp } = require('./csp.cjs');

// MARKER: PROFILE_CSP_BUILD - Transform Angular's index before emitting the production shell
module.exports = createBuilder((options, context) => {
  const converted = convertBrowserOptions(options);
  converted.outputPath.browser = 'browser';
  return buildApplication(converted, context, {
    indexHtmlTransformer: html => applyProfileCsp(html, context.workspaceRoot)
  });
});
