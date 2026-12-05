// MARKER: BACKEND_ENDPOINT_CONFIG_START - Resolve configured API paths without changing origins
export type BackendEndpoint =
  | 'intelliChat' | 'mcpChat' | 'mcpChatTools' | 'mcpChatContext'
  | 'googleVerify' | 'authHeartbeat' | 'authLogout' | 'resumeGenerate'
  | 'shayari' | 'shayariIngestOtp' | 'shayariIngest'
  | 'essays' | 'essaysList' | 'essayIngestOtp' | 'essayIngest';

export function backendUrl(profile: unknown, endpoint: BackendEndpoint): URL {
  if (!profile || typeof profile !== 'object' || !('backendBaseUri' in profile) ||
      typeof profile.backendBaseUri !== 'string' || !('backendEndpoints' in profile) ||
      !profile.backendEndpoints || typeof profile.backendEndpoints !== 'object' ||
      !(endpoint in profile.backendEndpoints)) {
    throw new Error(`Invalid API configuration: ${endpoint}.`);
  }
  const path = (profile.backendEndpoints as Record<string, unknown>)[endpoint];
  if (typeof path !== 'string' || !/^\/(?!\/)[^\\?#]*$/.test(path)) {
    throw new Error(`Invalid API configuration: ${endpoint}.`);
  }
  let base: URL;
  try {
    base = new URL(profile.backendBaseUri);
  } catch {
    throw new Error('Invalid API configuration: backendBaseUri.');
  }
  if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password ||
      base.pathname !== '/' || base.search || base.hash) {
    throw new Error('Invalid API configuration: backendBaseUri.');
  }
  const url = new URL(path, base);
  if (url.origin !== base.origin) {
    throw new Error(`Invalid API configuration: ${endpoint}.`);
  }
  return url;
}
// MARKER: BACKEND_ENDPOINT_CONFIG_END
