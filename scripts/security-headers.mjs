import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// MARKER: PROFILE_SECURITY_HEADERS_START - Derive the hosting CSP from the built page
export function securityHeaders(html) {
  const matches = [...html.matchAll(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)">/gi)];
  if (matches.length !== 1 || /__BACKEND_CONNECT_ORIGIN__|[&\r\n]/.test(matches[0][1])) {
    throw new Error('Built page must contain one resolved CSP without encoded header values.');
  }
  const csp = matches[0][1];
  if (/(?:^|;)\s*frame-ancestors(?:\s|;|$)/i.test(csp)) {
    throw new Error('Built page CSP unexpectedly contains frame-ancestors.');
  }
  return [
    `Content-Security-Policy: ${csp}; frame-ancestors 'none'`,
    'X-Content-Type-Options: nosniff',
    'Referrer-Policy: strict-origin-when-cross-origin',
    'X-Frame-Options: DENY',
    'Cross-Origin-Opener-Policy: same-origin-allow-popups',
    'Cross-Origin-Resource-Policy: same-origin',
    'Permissions-Policy: camera=(), microphone=(self), geolocation=(), payment=(), usb=()',
    'Strict-Transport-Security: max-age=31536000'
  ].join('\n');
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const html = await readFile(path.join(root, 'dist', 'neon-portfolio', 'browser', 'index.html'), 'utf8');
  console.log('Suggested hosting response headers (not deployed automatically):\n' + securityHeaders(html));
}
// MARKER: PROFILE_SECURITY_HEADERS_END
