import { safeErrorDetail } from './safe-error';

// MARKER: SPEECH_RECOGNITION_SHARED_START - Share browser speech types and error handling
export interface SpeechResultEvent extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultList;
}

export interface SpeechErrorEvent extends Event {
  error: string;
}

export interface BrowserSpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: ((event: SpeechErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechRecognitionConstructor = new () => BrowserSpeechRecognition;

export function getSpeechRecognition(): SpeechRecognitionConstructor | undefined {
  const speechWindow = window as Window & {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
}

export function speechRecognitionError(error: string): string {
  if (error === 'not-allowed' || error === 'service-not-allowed') {
    return 'Microphone access was denied. Allow microphone access in your browser and try again.';
  }
  if (error === 'no-speech') return 'No speech was detected. Try again.';
  if (error === 'audio-capture') return 'No microphone was found. Check your microphone and try again.';
  // MARKER: SPEECH_URL_FREE_FAILURE - Only show recognized browser error codes
  return ['aborted', 'network', 'bad-grammar', 'language-not-supported'].includes(error)
    ? `Voice input failed (${error}). Please try again.`
    : 'Voice input failed. Please try again.';
}
// MARKER: SPEECH_RECOGNITION_SHARED_END

// MARKER: ONE_SHOT_VOICE_CAPTURE_START - Submit only a completed, error-free spoken command
export class OneShotVoiceCapture {
  private recognition: BrowserSpeechRecognition | null = null;
  private stopping = false;

  start(onComplete: (transcript: string) => void, onError: (message: string) => void, onEnd: () => void): void {
    if (this.recognition) throw new Error('Voice input is already listening.');
    const SpeechRecognition = getSpeechRecognition();
    if (!SpeechRecognition) {
      throw new Error('Voice input is not supported in this browser. Try a supported browser such as Chrome or Edge.');
    }
    const recognition = new SpeechRecognition();
    const results = new Map<number, string>();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = navigator.language || 'en-US';
    recognition.onresult = event => {
      if (this.recognition !== recognition) return;
      for (let index = event.resultIndex; index < event.results.length; index++) {
        const result = event.results[index];
        if (result.isFinal) results.set(index, result[0].transcript.trim());
      }
    };
    recognition.onerror = event => {
      if (this.recognition !== recognition) return;
      // MARKER: VOICE_CAPTURE_ERROR_CLEANUP - Stop listening immediately even if the browser never emits onend
      this.recognition = null;
      this.stopping = false;
      onEnd();
      onError(speechRecognitionError(event.error));
      try {
        recognition.abort();
      } catch (error) {
        console.error('Could not abort failed voice input.', safeErrorDetail(error));
      }
    };
    recognition.onend = () => {
      if (this.recognition !== recognition) return;
      this.recognition = null;
      this.stopping = false;
      onEnd();
      const transcript = Array.from(results.entries()).sort(([a], [b]) => a - b).map(([, text]) => text).filter(Boolean).join(' ');
      if (transcript) onComplete(transcript);
      else onError('No speech was detected. Try again.');
    };
    this.recognition = recognition;
    try {
      recognition.start();
    } catch (error) {
      this.recognition = null;
      throw error;
    }
  }

  stop(): void {
    if (!this.recognition || this.stopping) return;
    this.stopping = true;
    try {
      this.recognition.stop();
    } catch (error) {
      this.stopping = false;
      throw error;
    }
  }

  cancel(): void {
    const recognition = this.recognition;
    this.recognition = null;
    this.stopping = false;
    recognition?.abort();
  }
}
// MARKER: ONE_SHOT_VOICE_CAPTURE_END
