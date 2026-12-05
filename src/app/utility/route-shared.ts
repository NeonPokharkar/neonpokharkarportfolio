import { setTrustedScriptUrl } from './trusted-script-url';

// MARKER: ROUTE_SHARED_DECLARATIONS_START - Shared route data types and helpers


export interface PageContent {
  eyebrow: string;
  title: string;
  accent: string;
  description: string;
  biography?: string;
  technicalToolkit?: string;
  interests?: string;
  experienceSource?: string;
  whereToNext?: string;
  nextLinks?: Array<{ label: string; href: string }>;
  reminder?: string;
  reminderLink?: { label: string; href: string };
  linksSource?: string;
  cardsSource?: string;
  profileSource?: string;
  educationSource?: string;
  contextCategory?: 'vision' | 'links';
  cards: Array<{ title: string; description: string; href?: string; requiresReveal?: boolean; requiresOAuth?: boolean }>;
}

export interface LinksManifest {
  links: Array<{ title: string; description: string; href?: string; requiresReveal?: boolean; requiresOAuth?: boolean }>;
}

export interface CardsManifest {
  cards: Array<{ title: string; description: string; href?: string; requiresReveal?: boolean; requiresOAuth?: boolean }>;
}

export interface ProfileManifest {
  toolkit: string[];
  interests: string[];
  resumePath: string;
  email: string;
  phone: string;
  linkedin: string;
}

export interface EducationEntry {
  period: string;
  title: string;
  detail: string;
  metric?: string;
  grades?: Array<{ semester: string; sgpa: string }>;
  achievements?: Array<{ text: string; metric?: string; suffix?: string }>;
}

export interface EducationManifest {
  education: EducationEntry[];
}

export interface ProjectEntry {
  title: string;
  timeline: string;
  trialLink: string;
  githubLink: string;
  tags: string;
  photos?: string[];
  placeholder?: { src: string; alt: string };
  explanation: string;
  thoughtProcess: string;
  resultsSummary: string;
  createdWith: 'solely' | 'group' | 'ai';
  architectureDetails?: {
    approach: string;
    highlights: Array<{ title: string; description: string }>;
  };
}

export interface ProjectManifest {
  projects: ProjectEntry[];
}

export interface ContactField {
  key: string;
  label: string;
  type: 'text' | 'email' | 'textarea' | 'number';
  placeholder?: string;
  required?: boolean;
}

export interface ContactReason {
  value: string;
  label: string;
  fields: ContactField[];
}

export interface ContactManifest {
  recipient: string;
  reasons: ContactReason[];
}

export interface HobbyEntry {
  title: string;
  associatedHobby: string;
  act: string;
  process: string;
  results: string;
  photos?: string[];
  resultLinks?: Array<{ label: string; url: string }>;
}

export interface HobbyManifest {
  hobbies: HobbyEntry[];
}

export interface ShayariEntry {
  text: string;
  date: string;
}

export interface ShayariCard extends ShayariEntry {
  columns: number;
  size: 'short' | 'medium' | 'long';
  accent: 'orange' | 'ink' | 'sand' | 'rose';
}

export interface RecaptchaEnterprise {
  ready(callback: () => void): void;
  execute(siteKey: string, options: { action: string }): Promise<string>;
}

declare global {
  interface Window {
    grecaptcha?: { enterprise?: RecaptchaEnterprise };
  }
}

export const recaptchaSiteKey = '6LcEODUuAAAAAOltRtSI5hDjxPhK_KM7ELXXz10Q';
export const recaptchaAction = 'login';

export function loadRecaptcha(): Promise<RecaptchaEnterprise> {
  return new Promise((resolve, reject) => {
    let script: HTMLScriptElement | undefined;
    const timer = window.setTimeout(() => {
      script?.remove();
      reject(new Error('reCAPTCHA did not load in time.'));
    }, 15000);
    const ready = () => {
      const recaptcha = window.grecaptcha?.enterprise;
      if (!recaptcha) {
        window.clearTimeout(timer);
        script?.remove();
        reject(new Error('reCAPTCHA is unavailable.'));
        return;
      }
      recaptcha.ready(() => {
        window.clearTimeout(timer);
        resolve(recaptcha);
      });
    };
    if (window.grecaptcha?.enterprise) {
      ready();
    } else {
      script = document.createElement('script');
      setTrustedScriptUrl(
        script,
        `https://www.google.com/recaptcha/enterprise.js?render=${encodeURIComponent(recaptchaSiteKey)}&trustedtypes=true`
      );
      script.async = true;
      script.onload = ready;
      script.onerror = () => {
        window.clearTimeout(timer);
        script?.remove();
        reject(new Error('Could not load reCAPTCHA.'));
      };
      document.head.appendChild(script);
    }
  });
}

export function executeRecaptcha(recaptcha: RecaptchaEnterprise): Promise<string> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('reCAPTCHA verification timed out.')), 15000);
    recaptcha.execute(recaptchaSiteKey, { action: recaptchaAction }).then(
      (token) => { window.clearTimeout(timer); resolve(token); },
      (error: unknown) => { window.clearTimeout(timer); reject(error); }
    );
  });
}

export interface VerificationPrompt {
  eyebrow: string;
  title: string;
  accent: string;
  description: string;
  trigger: string;
}

export function shayariDateValue(date: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error(`Invalid shayari date: ${date}`);
  }
  const timestamp = Date.parse(`${date}T00:00:00Z`);
  const parsed = new Date(timestamp);
  if (!Number.isFinite(timestamp) || parsed.toISOString().slice(0, 10) !== date || date.startsWith('0000-')) {
    throw new Error(`Invalid shayari date: ${date}`);
  }
  return timestamp;
}

export interface ExperienceEntry {
  period: string;
  firm: string;
  role: string;
  location: string;
  summary: string;
  projects: Array<{ title: string; details: Array<{ text: string; metric?: string; suffix?: string }> }>;
  qualitativeAssessment?: string[];
  recommendations?: Array<{ name: string; relation: string; linkedin: string; comment: string }>;
}

export interface ExperienceManifest {
  experience: ExperienceEntry[];
}

export interface EssayIndexItem {
  slug: string;
  category: string;
  title: string;
  summary: string;
  author: string;
  publishedAt: string;
  file: string | null;
  timeZone?: string;
}

export interface EssayContent extends EssayIndexItem {
  body: string;
}

export interface EssayApiResponse extends EssayIndexItem {
  html: string;
  proof: unknown;
  updatedAt?: string;
  updatedTimeZone?: string;
}

export function isEssayIndexItem(value: unknown): value is EssayIndexItem {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const essay = value as Record<string, unknown>;
  return typeof essay['slug'] === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(essay['slug']) &&
    ['category', 'title', 'author'].every((field) =>
      typeof essay[field] === 'string' && Boolean(essay[field].trim())
    ) && typeof essay['summary'] === 'string' &&
    typeof essay['publishedAt'] === 'string' && Number.isFinite(Date.parse(essay['publishedAt'])) &&
    'file' in essay && (essay['file'] === null || typeof essay['file'] === 'string') &&
    (!('timeZone' in essay) || typeof essay['timeZone'] === 'string');
}

export function isEssayApiResponse(value: unknown): value is EssayApiResponse {
  if (!isEssayIndexItem(value)) {
    return false;
  }
  return 'html' in value && typeof value.html === 'string' &&
    'proof' in value && typeof value.proof === 'object' && value.proof !== null && !Array.isArray(value.proof);
}

export function isEssayListResponse(value: unknown): value is { essays: EssayIndexItem[] } {
  if (!value || typeof value !== 'object' || !('essays' in value) || !Array.isArray(value.essays)) {
    return false;
  }
  return value.essays.every(isEssayIndexItem);
}
// MARKER: ROUTE_SHARED_DECLARATIONS_END
