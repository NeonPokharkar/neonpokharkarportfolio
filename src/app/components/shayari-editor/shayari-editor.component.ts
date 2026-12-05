import { safeErrorDetail } from '../../utility/safe-error';
import { Component, effect, ElementRef, EventEmitter, OnDestroy, Output, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { VerifiedUserService } from '../../services/verified-user.service';
import { backendUrl, BackendEndpoint } from '../../utility/backend-config';
import { bundledAsset } from '../../utility/bundled-assets';

interface ShayariDraft {
  text: string;
  date: string;
  type: string;
  language: string;
}

@Component({
  selector: 'app-shayari-editor',
  standalone: true,
  imports: [FormsModule],
  // MARKER: SHAYARI_EDITOR_EXTERNAL_VIEW - Load the component template and styles from adjacent files
  templateUrl: './shayari-editor.component.html',
  styleUrl: './shayari-editor.component.css'
})
export class ShayariEditorComponent implements OnDestroy {
  @Output() readonly refreshRequested = new EventEmitter<void>();
  @ViewChild('otpDialog', { read: ElementRef }) private otpDialog?: ElementRef<HTMLDialogElement>;
  protected draftText = '';
  protected draftType = '';
  protected draftLanguage = '';
  protected draftDate: string;
  protected draftMessage = '';
  protected otp = '';
  protected otpMessage = '';
  protected otpError = '';
  protected busy = false;
  protected requestingOtp = false;
  protected now = Date.now();
  private nextOtpAt = 0;
  private otpExpiresAt = 0;
  private otpRequestId: string | null = null;
  private pendingDraft: ShayariDraft | null = null;
  private timer?: ReturnType<typeof setInterval>;
  private requestController?: AbortController;
  private destroyed = false;

  constructor(protected readonly verifiedUser: VerifiedUserService) {
    const now = new Date();
    this.draftDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    effect(() => {
      const requestId = this.verifiedUser.shayariOtpRequest();
      if (requestId && requestId !== this.otpRequestId) {
        this.otpExpiresAt = 0;
        this.otp = '';
        this.otpMessage = '';
        this.otpError = 'A code was requested in another tab. Request a fresh code after the cooldown; the previous code may no longer be valid.';
        this.now = Date.now();
        this.nextOtpAt = Math.max(this.nextOtpAt, this.now + 30000);
      }
    });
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

  protected get formattedDraftDate(): string {
    if (!this.draftDate) {
      return '';
    }
    const date = new Date(`${this.draftDate}T00:00:00Z`);
    if (!Number.isFinite(date.getTime())) {
      return '';
    }
    return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date);
  }

  protected submitShayari(): void {
    if (!this.draftText.trim() || !this.draftType.trim()) {
      this.draftMessage = 'Please enter shayari text and a type.';
      return;
    }
    if (this.verifiedUser.user()?.isAdmin !== true || this.verifiedUser.shayariIngestState()?.blocked) {
      return;
    }
    if (!this.verifiedUser.getAccessToken()) {
      this.draftMessage = 'Your session has expired. Please sign in again.';
      return;
    }
    this.pendingDraft = {
      text: this.draftText,
      date: this.draftDate,
      type: this.draftType,
      language: this.draftLanguage
    };
    this.draftMessage = '';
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

  protected closeOtpDialog(): void {
    if (!this.busy) {
      this.otp = '';
      this.otpDialog?.nativeElement.close();
    }
  }

  protected onOtpCancel(event: Event): void {
    if (this.busy) {
      event.preventDefault();
    } else {
      this.otp = '';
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
      // MARKER: SHAYARI_BACKEND_ENDPOINTS_START - Use configured ingestion routes
      const { response, result } = await this.request('shayariIngestOtp', token);
      if (!this.isCurrentSession(token)) {
        return;
      }
      if (response.status === 401) {
        this.verifiedUser.clear();
        return;
      }
      if (await this.handleBlockedResponse(response, token)) {
        return;
      }
      if (this.verifiedUser.shayariOtpRequest() !== requestId) {
        return;
      }
      if (response.status === 429) {
        this.nextOtpAt = Date.now() + 30000;
        this.otpError = 'A code was requested too recently. Please wait before requesting another.';
        return;
      }
      if (!response.ok) {
        throw new Error(`OTP endpoint returned HTTP ${response.status}.`);
      }
      if (!result || typeof result !== 'object' || !('sent' in result) || result.sent !== true ||
          !('expires_in' in result) || typeof result.expires_in !== 'number' ||
          !Number.isSafeInteger(result.expires_in) || result.expires_in <= 0 ||
          !Number.isSafeInteger(requestedAt + result.expires_in * 1000)) {
        throw new Error('OTP endpoint returned an invalid response.');
      }
      if (!this.isCurrentSession(token) || this.verifiedUser.shayariOtpRequest() !== requestId) {
        return;
      }
      this.otpExpiresAt = requestedAt + result.expires_in * 1000;
      this.otpMessage = 'A code was sent to your authorized Google email.';
      this.now = Date.now();
    } catch (error) {
      if (!this.isCurrentSession(token) || this.verifiedUser.shayariOtpRequest() !== requestId) {
        return;
      }
      console.error('Could not request a Shayari OTP.', safeErrorDetail(error));
      this.otpError = 'The code could not be confirmed as sent. Please request another after the cooldown.';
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
    try {
      const { response, result } = await this.request('shayariIngest', token, this.pendingDraft, this.otp);
      // MARKER: SHAYARI_BACKEND_ENDPOINTS_END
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
        this.otpError = state?.blocked
          ? 'Admin mode is disabled for this session after unsuccessful verification attempts.'
          : `The code is incorrect or expired, or your session is no longer valid. ${3 - (state?.failures ?? 0)} attempt(s) remain.`;
        return;
      }
      if (await this.handleBlockedResponse(response, token)) {
        return;
      }
      if (!response.ok) {
        throw new Error(`Shayari ingestion returned HTTP ${response.status}.`);
      }
      if (!result || typeof result !== 'object' || !('count' in result) || result.count !== 1 ||
          !('inserted' in result) || typeof result.inserted !== 'number' ||
          !('updated' in result) || typeof result.updated !== 'number' ||
          !Number.isInteger(result.inserted) || !Number.isInteger(result.updated) ||
          result.inserted < 0 || result.updated < 0 || result.inserted + result.updated !== 1 ||
          !('ids' in result) || !Array.isArray(result.ids) || result.ids.length !== 1 ||
          typeof result.ids[0] !== 'string' ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(result.ids[0])) {
        throw new Error('Shayari ingestion returned an invalid response.');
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
      this.otpDialog?.nativeElement.close();
      this.draftText = '';
      this.draftType = '';
      this.draftLanguage = '';
      this.pendingDraft = null;
      this.draftMessage = 'Shayari submitted successfully.';
      this.refreshRequested.emit();
    } catch (error) {
      if (!this.isCurrentSession(token)) {
        return;
      }
      console.error('Could not confirm Shayari ingestion.', safeErrorDetail(error));
      this.otpExpiresAt = 0;
      this.otp = '';
      this.otpError = 'Submission could not be confirmed and may have succeeded. Check the refreshed Shayari list before retrying with a new code to avoid a duplicate.';
      this.refreshRequested.emit();
    } finally {
      this.busy = false;
      this.now = Date.now();
    }
  }

  private async handleBlockedResponse(response: Response, token: string): Promise<boolean> {
    if (response.status === 403 || response.status === 423) {
      const reason = response.status === 423 ? 'lockout' : 'forbidden';
      await this.verifiedUser.blockShayariIngest(token, reason);
      if (this.isCurrentSession(token)) {
        this.otpError = reason === 'lockout'
          ? 'Ingestion is locked on the server. An administrator must reset the OTP lock there.'
          : 'This account is not authorized to add shayari.';
      }
      return true;
    }
    return false;
  }

  private isCurrentSession(token: string): boolean {
    return !this.destroyed && this.verifiedUser.getAccessToken() === token;
  }

  private async request(endpoint: BackendEndpoint, token: string, draft?: ShayariDraft, otp?: string): Promise<{ response: Response; result: unknown }> {
    const controller = new AbortController();
    this.requestController = controller;
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      // MARKER: SHAYARI_BUNDLED_CONFIG - Read ingestion configuration from the build
      const profile = bundledAsset('assets/profile/profile.json');
      const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
      if (draft && otp) {
        headers['Content-Type'] = 'application/json';
        headers['X-Ingest-OTP'] = otp;
      }
      const response = await fetch(backendUrl(profile, endpoint), {
        method: 'POST',
        headers,
        body: draft ? JSON.stringify({ shayari: [draft] }) : undefined,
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
