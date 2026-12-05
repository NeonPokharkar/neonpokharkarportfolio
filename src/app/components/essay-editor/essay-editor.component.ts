import { safeErrorDetail } from '../../utility/safe-error';
import { Component, ElementRef, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges, ViewChild, effect } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { VerifiedUserService } from '../../services/verified-user.service';
import { backendUrl, BackendEndpoint } from '../../utility/backend-config';
import { bundledAsset } from '../../utility/bundled-assets';

export interface EssayEditorRecord {
  slug: string;
  category: string;
  title: string;
  summary: string;
  author: string;
  publishedAt: string;
  file: string | null;
  html: string;
}

export interface EssayEditorSavedEvent {
  created: boolean;
  essay: EssayEditorRecord;
}

interface EssayDraft {
  title: string;
  category: string;
  html: string;
}

@Component({
  selector: 'app-essay-editor',
  standalone: true,
  imports: [FormsModule],
  // MARKER: ESSAY_EDITOR_EXTERNAL_VIEW - Load the component template and styles from adjacent files
  templateUrl: './essay-editor.component.html',
  styleUrl: './essay-editor.component.css'
})
export class EssayEditorComponent implements OnChanges, OnDestroy {
  @Input() essay: EssayEditorRecord | null = null;
  @Output() readonly saved = new EventEmitter<EssayEditorSavedEvent>();
  @Output() readonly cancelled = new EventEmitter<void>();
  @ViewChild('otpDialog', { read: ElementRef }) private otpDialog?: ElementRef<HTMLDialogElement>;
  protected title = '';
  protected category = '';
  protected initialHtml = '';
  protected draftHtml = '';
  protected formError = '';
  protected formMessage = '';
  protected otp = '';
  protected otpError = '';
  protected otpMessage = '';
  protected busy = false;
  protected requestingOtp = false;
  protected now = Date.now();
  private htmlChanged = false;
  private nextOtpAt = 0;
  private otpExpiresAt = 0;
  private otpRequestId: string | null = null;
  private pendingDraft: EssayDraft | null = null;
  private requestController?: AbortController;
  private timer?: ReturnType<typeof setInterval>;
  private destroyed = false;

  constructor(protected readonly verifiedUser: VerifiedUserService) {
    effect(() => {
      const requestId = this.verifiedUser.shayariOtpRequest();
      if (requestId && requestId !== this.otpRequestId) {
        this.otpExpiresAt = 0;
        this.otp = '';
        this.otpMessage = '';
        this.otpError = 'A code was requested in another tab. The previous code may no longer be valid. Wait for the cooldown before requesting another.';
        this.now = Date.now();
        this.nextOtpAt = Math.max(this.nextOtpAt, this.now + 30000);
      }
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['essay']) {
      this.title = this.essay?.title ?? '';
      this.category = this.essay?.category ?? '';
      this.initialHtml = this.essay?.html ?? '';
      this.draftHtml = this.initialHtml;
      this.htmlChanged = false;
      this.formError = '';
      this.formMessage = '';
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.requestController?.abort();
    if (this.timer !== undefined) {
      clearInterval(this.timer);
    }
  }

  protected get resendWait(): number {
    return Math.max(0, Math.ceil((this.nextOtpAt - this.now) / 1000));
  }

  protected get otpRemaining(): number {
    return Math.max(0, Math.ceil((this.otpExpiresAt - this.now) / 1000));
  }

  protected get otpAvailable(): boolean {
    return this.otpRemaining > 0;
  }

  protected captureHtml(event: Event): void {
    if (!(event.target instanceof HTMLElement)) {
      throw new Error('Essay editor input target is unavailable.');
    }
    this.draftHtml = event.target.innerHTML;
    this.htmlChanged = true;
  }

  protected saveDraft(): void {
    if (this.busy) {
      return;
    }
    if (this.verifiedUser.user()?.isAdmin !== true) {
      this.formError = 'An authorized administrator must be signed in to save essays.';
      return;
    }
    const html = this.htmlChanged ? this.draftHtml : this.initialHtml;
    if (!this.title.trim() || !this.category.trim() || !this.hasText(html)) {
      this.formError = 'Please provide a title, category, and essay content.';
      return;
    }
    if (this.verifiedUser.shayariIngestState()?.blocked) {
      this.formError = 'Essay ingestion is currently blocked for this session.';
      return;
    }
    if (!this.verifiedUser.getAccessToken()) {
      this.formError = 'Your session has expired. Please sign in again.';
      return;
    }
    this.pendingDraft = {
      title: this.title.trim(),
      category: this.category.trim(),
      html
    };
    this.formError = '';
    this.formMessage = '';
    this.otpError = '';
    this.otpDialog?.nativeElement.showModal();
    if (this.timer === undefined) {
      this.timer = setInterval(() => { this.now = Date.now(); }, 1000);
    }
    this.now = Date.now();
    if (!this.otpAvailable && !this.resendWait) {
      void this.requestOtp();
    }
  }

  protected cancel(): void {
    if (!this.busy) {
      this.cancelled.emit();
    }
  }

  protected closeOtpDialog(): void {
    if (!this.busy) {
      this.otp = '';
      this.pendingDraft = null;
      this.otpDialog?.nativeElement.close();
    }
  }

  protected onOtpCancel(event: Event): void {
    if (this.busy) {
      event.preventDefault();
    } else {
      this.otp = '';
      this.pendingDraft = null;
    }
  }

  protected async requestOtp(): Promise<void> {
    const token = this.verifiedUser.getAccessToken();
    this.now = Date.now();
    if (this.busy || !token || this.resendWait || this.verifiedUser.user()?.isAdmin !== true ||
        this.verifiedUser.shayariIngestState()?.blocked) {
      return;
    }
    this.busy = true;
    this.requestingOtp = true;
    this.otp = '';
    this.otpError = '';
    this.otpMessage = '';
    this.otpExpiresAt = 0;
    const requestId = this.verifiedUser.announceShayariOtpRequest(token);
    if (!requestId) {
      this.busy = false;
      this.requestingOtp = false;
      return;
    }
    this.otpRequestId = requestId;
    const requestedAt = Date.now();
    this.nextOtpAt = requestedAt + 30000;
    this.now = requestedAt;
    try {
      // MARKER: ESSAY_BACKEND_ENDPOINTS_START - Use configured ingestion routes
      const { response, result } = await this.request('essayIngestOtp', token);
      if (!this.isCurrentSession(token)) {
        return;
      }
      if (response.status === 401) {
        this.verifiedUser.clear();
        this.otpError = 'Your session is no longer valid. Sign in again to continue.';
        return;
      }
      if (await this.handleBlockedResponse(response, token)) {
        return;
      }
      if (this.verifiedUser.shayariOtpRequest() !== requestId) {
        this.otpError = 'A newer code was requested in another tab. Wait for the cooldown before trying again.';
        return;
      }
      if (response.status === 429) {
        this.nextOtpAt = Date.now() + 30000;
        this.otpError = 'A code was requested too recently. Please wait before requesting another.';
        return;
      }
      if (response.status === 502) {
        this.otpError = 'The verification code could not be emailed. Please try again after the cooldown.';
        return;
      }
      if (response.status === 422) {
        this.otpError = 'The OTP request was not accepted. Check the request and try again.';
        return;
      }
      if (response.status === 503) {
        this.otpError = 'Essay ingestion is temporarily unavailable because server configuration is incomplete.';
        return;
      }
      if (!response.ok) {
        throw new Error(`Essay OTP endpoint returned HTTP ${response.status}.`);
      }
      if (!result || typeof result !== 'object' || !('sent' in result) || result.sent !== true ||
          !('expires_in' in result) || typeof result.expires_in !== 'number' ||
          !Number.isSafeInteger(result.expires_in) || result.expires_in <= 0 ||
          !Number.isSafeInteger(requestedAt + result.expires_in * 1000)) {
        throw new Error('Essay OTP endpoint returned an invalid response.');
      }
      this.otpExpiresAt = requestedAt + result.expires_in * 1000;
      this.otpMessage = 'A verification code was sent to your authorized Google email.';
      this.now = Date.now();
    } catch (error: unknown) {
      if (!this.isCurrentSession(token) || this.verifiedUser.shayariOtpRequest() !== requestId) {
        return;
      }
      console.error('Could not request an essay OTP.', safeErrorDetail(error));
      this.otpError = 'The code could not be confirmed as sent. Please wait for the cooldown before trying again.';
    } finally {
      this.busy = false;
      this.requestingOtp = false;
      this.now = Date.now();
    }
  }

  protected async submitOtp(): Promise<void> {
    const token = this.verifiedUser.getAccessToken();
    this.now = Date.now();
    if (this.busy || !token || !this.pendingDraft || !this.otpAvailable ||
        this.verifiedUser.user()?.isAdmin !== true || this.verifiedUser.shayariIngestState()?.blocked) {
      return;
    }
    if (!/^\d{6}$/.test(this.otp)) {
      this.otpError = 'Enter the six-digit verification code.';
      return;
    }
    this.busy = true;
    this.otpError = '';
    this.otpMessage = '';
    const draft = this.pendingDraft;
    const payload = this.essay
      ? { slug: this.essay.slug, ...draft }
      : draft;
    try {
      const { response, result } = await this.request('essayIngest', token, payload, this.otp);
      // MARKER: ESSAY_BACKEND_ENDPOINTS_END
      if (!this.isCurrentSession(token)) {
        return;
      }
      if (response.status === 401) {
        await this.verifiedUser.recordShayariIngestFailure(token);
        if (!this.isCurrentSession(token)) {
          return;
        }
        const state = this.verifiedUser.shayariIngestState();
        this.otp = '';
        this.otpExpiresAt = 0;
        this.otpError = state?.blocked
          ? 'Ingestion is locked for this session after too many incorrect codes. An administrator must reset the lock on the server.'
          : `The code is incorrect or expired, or your session is no longer valid. ${3 - (state?.failures ?? 0)} attempt(s) remain.`;
        return;
      }
      if (await this.handleBlockedResponse(response, token)) {
        return;
      }
      if (response.status === 404) {
        this.otpError = 'This essay could not be found.';
        return;
      }
      if (response.status === 409) {
        this.otpError = 'This essay is deleted on the server and must be restored before it can be updated.';
        return;
      }
      if (response.status === 422) {
        this.otpError = 'The essay was not accepted. Check the title, category, and content.';
        return;
      }
      if (response.status === 503) {
        this.otpError = 'Essay ingestion is temporarily unavailable because server configuration is incomplete.';
        return;
      }
      if (!response.ok) {
        throw new Error(`Essay ingestion returned HTTP ${response.status}.`);
      }
      if (!this.isEssaySaveResponse(result, this.essay === null)) {
        throw new Error('Essay ingestion returned an invalid response.');
      }
      if (!this.isCurrentSession(token)) {
        return;
      }
      await this.verifiedUser.resetShayariIngestFailures(token);
      if (!this.isCurrentSession(token)) {
        return;
      }
      this.otpExpiresAt = 0;
      this.otp = '';
      this.pendingDraft = null;
      this.otpDialog?.nativeElement.close();
      this.formMessage = result.created ? 'Essay created successfully.' : 'Essay updated successfully.';
      this.saved.emit(result);
    } catch (error: unknown) {
      if (!this.isCurrentSession(token)) {
        return;
      }
      console.error('Could not confirm essay ingestion.', safeErrorDetail(error));
      this.otpExpiresAt = 0;
      this.otp = '';
      this.otpError = 'The save could not be confirmed. It may have succeeded; check the essay list before retrying with a new code.';
    } finally {
      this.busy = false;
      this.now = Date.now();
    }
  }

  private hasText(html: string): boolean {
    return html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&#160;/gi, ' ').trim().length > 0;
  }

  private isEssaySaveResponse(value: unknown, expectedCreated: boolean): value is EssayEditorSavedEvent {
    if (!value || typeof value !== 'object' || !('created' in value) || value.created !== expectedCreated ||
        !('essay' in value) || !value.essay || typeof value.essay !== 'object') {
      return false;
    }
    const essay = value.essay as Record<string, unknown>;
    return typeof essay['slug'] === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(essay['slug']) &&
      typeof essay['category'] === 'string' && !!essay['category'].trim() &&
      typeof essay['title'] === 'string' && !!essay['title'].trim() &&
      typeof essay['summary'] === 'string' &&
      typeof essay['author'] === 'string' && !!essay['author'].trim() &&
      typeof essay['publishedAt'] === 'string' && Number.isFinite(Date.parse(essay['publishedAt'])) &&
      ('file' in essay) && (essay['file'] === null || typeof essay['file'] === 'string') &&
      typeof essay['html'] === 'string' &&
      'proof' in essay && !!essay['proof'] && typeof essay['proof'] === 'object' && !Array.isArray(essay['proof']);
  }

  private async handleBlockedResponse(response: Response, token: string): Promise<boolean> {
    if (response.status === 403 || response.status === 423) {
      const reason = response.status === 423 ? 'lockout' : 'forbidden';
      await this.verifiedUser.blockShayariIngest(token, reason);
      if (this.isCurrentSession(token)) {
        this.otpError = reason === 'lockout'
          ? 'Ingestion is locked on the server. An administrator must reset the OTP lock there.'
          : 'This account is not authorized to ingest essays.';
      }
      return true;
    }
    return false;
  }

  private isCurrentSession(token: string): boolean {
    return !this.destroyed && this.verifiedUser.getAccessToken() === token;
  }

  private async request(
    endpoint: BackendEndpoint,
    token: string,
    draft?: EssayDraft & { slug?: string },
    otp?: string
  ): Promise<{ response: Response; result: unknown }> {
    const controller = new AbortController();
    this.requestController?.abort();
    this.requestController = controller;
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      // MARKER: ESSAY_BUNDLED_CONFIG - Read ingestion configuration from the build
      const profile = bundledAsset('assets/profile/profile.json');
      const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
      if (draft && otp) {
        headers['Content-Type'] = 'application/json';
        headers['X-Ingest-OTP'] = otp;
      }
      const response = await fetch(backendUrl(profile, endpoint), {
        method: 'POST',
        headers,
        body: draft ? JSON.stringify(draft) : undefined,
        signal: controller.signal
      });
      const result: unknown = response.ok ? await response.json() : null;
      return { response, result };
    } finally {
      clearTimeout(timer);
      if (this.requestController === controller) {
        this.requestController = undefined;
      }
    }
  }
}
