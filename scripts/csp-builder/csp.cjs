const { readFile } = require('node:fs/promises');
const path = require('node:path');

// MARKER: PROFILE_CSP_TRANSFORM_START - Add only the validated build-time backend origin
function profileCsp(html, profile) {
  if (!profile || typeof profile.backendBaseUri !== 'string') {
    throw new Error('Invalid API configuration: backendBaseUri.');
  }
  let base;
  try {
    base = new URL(profile.backendBaseUri);
  } catch {
    throw new Error('Invalid API configuration: backendBaseUri.');
  }
  if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password ||
      base.pathname !== '/' || base.search || base.hash ||
      !/^(?:[a-z0-9.-]+|\[[0-9a-f:.]+\])$/i.test(base.hostname)) {
    throw new Error('Invalid API configuration: backendBaseUri.');
  }
  const placeholder = '__BACKEND_CONNECT_ORIGIN__';
  if (html.split(placeholder).length !== 2) {
    throw new Error('The CSP backend origin placeholder is missing or duplicated.');
  }
  return html.replace(placeholder, base.origin);
}

async function applyProfileCsp(html, workspaceRoot) {
  const profile = JSON.parse(await readFile(path.join(workspaceRoot, 'src', 'assets', 'profile', 'profile.json'), 'utf8'));
  return profileCsp(html, profile);
}
// MARKER: PROFILE_CSP_TRANSFORM_END

module.exports = { applyProfileCsp, profileCsp };
