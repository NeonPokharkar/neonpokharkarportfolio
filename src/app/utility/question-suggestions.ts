import { backendUrl } from './backend-config';

// MARKER: QUESTION_SUGGESTIONS_API_START - Request and validate public contextual suggestions
export class QuestionSuggestionsError extends Error {
  constructor(readonly status: number, readonly retryAfterSeconds?: number) {
    super('Question suggestions request failed.');
  }
}

export async function requestQuestionSuggestions(profile: unknown, topic: string, signal: AbortSignal): Promise<string[]> {
  const trimmedTopic = topic.trim();
  if (!trimmedTopic || [...trimmedTopic].length > 300) {
    throw new Error('Invalid question suggestions topic.');
  }
  const endpoint = new URL('/question-suggestions', backendUrl(profile, 'intelliChat'));
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'omit',
    body: JSON.stringify({ topic: trimmedTopic }),
    signal
  });
  if (!response.ok) {
    const retryAfter = response.headers.get('Retry-After');
    const seconds = retryAfter && /^\d+$/.test(retryAfter) ? Number(retryAfter) : undefined;
    throw new QuestionSuggestionsError(response.status,
      typeof seconds === 'number' && Number.isSafeInteger(seconds) ? seconds : undefined);
  }
  const data: unknown = await response.json();
  if (!data || typeof data !== 'object' || !('topic' in data) || data.topic !== trimmedTopic ||
      !('questions' in data) || !Array.isArray(data.questions) || data.questions.length !== 5) {
    throw new Error('Invalid question suggestions response.');
  }
  const roles = new Set<string>();
  const questions: string[] = [];
  for (const entry of data.questions) {
    if (!entry || typeof entry !== 'object' || typeof entry.role !== 'string' || !entry.role.trim() ||
        typeof entry.question !== 'string' || !entry.question.trim() || roles.has(entry.role.trim())) {
      throw new Error('Invalid question suggestions response.');
    }
    roles.add(entry.role.trim());
    questions.push(entry.question.trim());
  }
  return questions;
}
// MARKER: QUESTION_SUGGESTIONS_API_END
