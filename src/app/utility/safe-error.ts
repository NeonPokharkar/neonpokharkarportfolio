// MARKER: URL_FREE_ERROR_DETAILS - Keep diagnostics without exposing exception text or URLs
export function safeErrorDetail(error: unknown): string {
  if (error instanceof Error) {
    const status = /\bHTTP ([1-5]\d{2})\b/.exec(error.message);
    if (status) return `HTTP ${status[1]}`;
  }
  return 'Details withheld.';
}

export function safeApiError(error: unknown, fallback: string): string {
  const detail = safeErrorDetail(error);
  return detail === 'Details withheld.' ? `${fallback}.` : `${fallback} (${detail}).`;
}
