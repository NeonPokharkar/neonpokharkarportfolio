// MARKER: URL_FREE_ERROR_DETAILS - Avoid exposing exception text, URLs, or status codes
export function safeErrorDetail(_error: unknown): string {
  return 'Details withheld.';
}

export function safeApiError(_error: unknown, fallback: string): string {
  return `${fallback}.`;
}
