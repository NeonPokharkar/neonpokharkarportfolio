import { safeErrorDetail } from '../../utility/safe-error';
import { AfterViewInit, Component, effect, ElementRef, Input, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { isFriendLookupStatus, isValidFriendDetails, VerifiedUserService } from '../../services/verified-user.service';
import { loadGoogleIdentity, renderGoogleSignInButton } from '../../utility/google-identity';
import { backendUrl } from '../../utility/backend-config';
import { bundledAsset } from '../../utility/bundled-assets';
import { recaptchaAction, loadRecaptcha, executeRecaptcha, VerificationPrompt } from '../../utility/route-shared';

// MARKER: VERIFICATION_DIALOG_COMPONENT - Route component extracted from the route configuration
@Component({
  selector: 'app-verification-dialog',
  standalone: true,
  template: `
    @if (autoOpen && verifiedUser.ready() && !verifiedUser.user()) {
      @if (prompt) {
        <button class="verify-button trigger" type="button" (click)="open()">{{ prompt.trigger }}</button>
      } @else if (promptError) {
        <button class="verify-button trigger" type="button" (click)="open()">Try verification again</button>
      }
    }
    <dialog #dialog class="verification-dialog" aria-labelledby="verification-dialog-title" aria-describedby="verification-dialog-description" (cancel)="onCancel($event)">
      <button class="dialog-close" type="button" (click)="close()" [disabled]="verifying" aria-label="Close verification dialog">×</button>
      @if (prompt; as copy) {
        <p class="dialog-eyebrow">{{ copy.eyebrow }}</p>
        <h2 id="verification-dialog-title">{{ copy.title }}<br><em>{{ copy.accent }}</em></h2>
        <p id="verification-dialog-description">{{ copy.description }}</p>
        @if (!signInReady) {
          <button class="verify-button" type="button" (click)="prepareGoogleSignIn()" [disabled]="preparingSignIn || verifying">
            {{ preparingSignIn ? 'Loading Google Sign-In…' : 'Continue with Google' }}
          </button>
        }
      } @else {
        <h2 id="verification-dialog-title">Verification</h2>
        <p id="verification-dialog-description" [attr.role]="promptError ? 'alert' : 'status'">{{ promptError || 'Loading verification...' }}</p>
        @if (promptError) {
          <button class="verify-button" type="button" (click)="loadPrompt()">Try again</button>
        }
      }
      <div #googleSignIn class="google-signin" [hidden]="verifying"></div>
      @if (verifying) {
        <p role="status">Verifying…</p>
      }
      @if (verificationError) {
        <p class="verification-error" role="alert">{{ verificationError }}</p>
      }
    </dialog>
  `,
  styles: [`
    .verify-button { background: #f45b36; border: 0; border-radius: 8px; color: #fff; cursor: pointer; font: inherit; font-weight: 700; padding: 16px 24px; }
    .trigger { margin-top: 36px; }
    .verify-button:disabled { cursor: wait; opacity: .7; }
    button:focus-visible { outline: 2px solid #f45b36; outline-offset: 4px; }
    .verification-dialog { background: #f7f5f0; border: 1px solid #d8d3ca; border-radius: 16px; box-shadow: 0 20px 70px #0006; color: #1c1b1a; max-width: 470px; padding: 42px; width: calc(100% - 40px); }
    .verification-dialog::backdrop { background: #1c1b1acc; }
    .dialog-close { background: transparent; border: 0; color: inherit; cursor: pointer; font-size: 28px; position: absolute; right: 18px; top: 14px; }
    .dialog-eyebrow { color: #f45b36; font-size: 11px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; }
    .verification-dialog h2 { font-family: 'Space Grotesk', sans-serif; font-size: clamp(32px, 6vw, 48px); letter-spacing: -.06em; line-height: .95; margin: 0 0 22px; }
    .verification-dialog h2 em { color: #f45b36; font-style: normal; }
    .verification-dialog p { line-height: 1.6; }
    .verification-dialog a { text-decoration: underline; }
    .google-signin:not([hidden]) { display: flex; justify-content: center; }
    .verification-error { color: #b3261e; font-size: 14px; }
    :host-context(html[data-theme='night']) .verification-dialog { background: #1c1b1a; border-color: #514c46; color: #f2efe9; }
    :host-context(html[data-theme='night']) .verification-error { color: #ffb49f; }
    @media (max-width: 800px) { .verification-dialog { padding: 32px 24px; } }
  `]
})
export class VerificationDialogComponent implements OnInit, AfterViewInit, OnDestroy {
  @Input({ required: true }) context!: string;
  @Input() autoOpen = true;
  @ViewChild('googleSignIn', { read: ElementRef }) private googleSignIn?: ElementRef<HTMLElement>;
  @ViewChild('dialog', { read: ElementRef }) private dialog?: ElementRef<HTMLDialogElement>;
  protected prompt: VerificationPrompt | null = null;
  protected promptError = '';
  protected signInReady = false;
  protected preparingSignIn = false;
  protected verifying = false;
  protected verificationError = '';
  private destroyed = false;
  private viewReady = false;
  private unregisterGoogleButton?: () => void;

  constructor(protected readonly verifiedUser: VerifiedUserService) {
    effect(() => {
      const ready = this.verifiedUser.ready();
      const user = this.verifiedUser.user();
      queueMicrotask(() => {
        if (this.destroyed || !this.viewReady || !ready) {
          return;
        }
        if (user) {
          this.dialog?.nativeElement.close();
        } else if (this.autoOpen) {
          this.open();
        }
      });
    });
  }

  ngOnInit(): void {
    void this.loadPrompt();
  }

  ngAfterViewInit(): void {
    this.viewReady = true;
    if (this.autoOpen && this.verifiedUser.ready() && !this.verifiedUser.user()) {
      this.open();
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.unregisterGoogleButton?.();
  }

  protected async loadPrompt(): Promise<void> {
    this.promptError = '';
    try {
      const data = bundledAsset('assets/verification/prompts.json');
      if (!data || typeof data !== 'object' || !(this.context in data)) {
        throw new Error(`Missing verification prompt: ${this.context}.`);
      }
      const prompt: unknown = Object.entries(data).find(([key]) => key === this.context)?.[1];
      if (!prompt || typeof prompt !== 'object' ||
          !('eyebrow' in prompt) || typeof prompt.eyebrow !== 'string' || !prompt.eyebrow.trim() ||
          !('title' in prompt) || typeof prompt.title !== 'string' || !prompt.title.trim() ||
          !('accent' in prompt) || typeof prompt.accent !== 'string' || !prompt.accent.trim() ||
          !('description' in prompt) || typeof prompt.description !== 'string' || !prompt.description.trim() ||
          !('trigger' in prompt) || typeof prompt.trigger !== 'string' || !prompt.trigger.trim()) {
        throw new Error(`Invalid verification prompt: ${this.context}.`);
      }
      if (this.destroyed) {
        return;
      }
      this.prompt = { eyebrow: prompt.eyebrow, title: prompt.title, accent: prompt.accent, description: prompt.description, trigger: prompt.trigger };
      if (this.dialog?.nativeElement.open && !this.signInReady) {
        void this.prepareGoogleSignIn();
      }
    } catch (error) {
      console.error('Could not load verification prompt.', safeErrorDetail(error));
      this.promptError = 'Verification could not be loaded. Please try again.';
    }
  }

  open(message = ''): void {
    const dialog = this.dialog?.nativeElement;
    if (!dialog || this.verifiedUser.user()) {
      return;
    }
    if (!dialog.open) {
      dialog.showModal();
    }
    if (this.prompt && !this.signInReady) {
      void this.prepareGoogleSignIn();
    }
    if (message) {
      this.verificationError = message;
    }
  }

  protected close(): void {
    if (!this.verifying) {
      this.dialog?.nativeElement.close();
    }
  }

  protected onCancel(event: Event): void {
    if (this.verifying) {
      event.preventDefault();
    }
  }

  protected async prepareGoogleSignIn(): Promise<void> {
    if (this.preparingSignIn) {
      return;
    }
    this.preparingSignIn = true;
    this.verificationError = '';
    try {
      const identity = await loadGoogleIdentity();
      if (this.destroyed || !this.dialog?.nativeElement.open) {
        return;
      }
      if (!this.googleSignIn) {
        throw new Error('Google Sign-In button is unavailable.');
      }
      this.unregisterGoogleButton = renderGoogleSignInButton(identity, this.googleSignIn.nativeElement, (credential) => {
        if (!this.destroyed && this.dialog?.nativeElement.open) {
          void this.verify(credential);
        }
      });
      this.signInReady = true;
    } catch (error) {
      console.error('Could not load Google Sign-In.', safeErrorDetail(error));
      this.verificationError = 'Google Sign-In is unavailable right now. Please try again later.';
    } finally {
      this.preparingSignIn = false;
    }
  }

  private async verify(idToken: string): Promise<void> {
    if (this.verifying) {
      return;
    }
    this.verifying = true;
    this.verificationError = '';
    try {
      if (!idToken) {
        throw new Error('Google Sign-In returned an empty credential.');
      }
      const recaptcha = await loadRecaptcha();
      const token = await executeRecaptcha(recaptcha);
      if (!token) {
        throw new Error('reCAPTCHA returned an empty token.');
      }
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 15000);
      try {
        // MARKER: ROUTE_BACKEND_CONFIG_START - Resolve route APIs from the profile configuration
        const profile = bundledAsset('assets/profile/profile.json');
        const endpoint = backendUrl(profile, 'googleVerify');
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id_token: idToken, recaptcha_token: token, recaptcha_action: recaptchaAction }),
          signal: controller.signal
        });
        if (response.status === 401 || response.status === 403) {
          this.verificationError = 'Verification was not successful. Please try signing in again.';
          return;
        }
        if (!response.ok) {
          throw new Error(`Verification endpoint returned HTTP ${response.status}.`);
        }
        const result: unknown = await response.json();
        if (!result || typeof result !== 'object' || !('verified' in result) || typeof result.verified !== 'boolean') {
          throw new Error('Verification endpoint returned an invalid response.');
        }
        if (!result.verified) {
          this.verificationError = 'Verification was not successful. Please try again.';
          return;
        }
        if (!('access_token' in result) || typeof result.access_token !== 'string' || !result.access_token.trim() ||
            !('token_type' in result) || typeof result.token_type !== 'string' || result.token_type.toLowerCase() !== 'bearer' ||
            !('expires_in' in result) || typeof result.expires_in !== 'number' ||
            !Number.isSafeInteger(result.expires_in) || result.expires_in <= 0 ||
            !Number.isSafeInteger(Date.now() + result.expires_in * 1000)) {
          throw new Error('Verification endpoint returned an invalid session.');
        }
        if (!('user' in result) || !result.user || typeof result.user !== 'object' ||
            !('sub' in result.user) || typeof result.user.sub !== 'string' || !result.user.sub.trim() ||
            !('email' in result.user) || (result.user.email !== null && typeof result.user.email !== 'string') ||
            !('name' in result.user) || (result.user.name !== null && typeof result.user.name !== 'string') ||
            !('picture' in result.user) || (result.user.picture !== null && typeof result.user.picture !== 'string')) {
          throw new Error('Verification endpoint returned an invalid user profile.');
        }
        if ('is_admin' in result && typeof result.is_admin !== 'boolean') {
          throw new Error('Verification endpoint returned an invalid admin flag.');
        }
        const friendLookupStatus: unknown = 'friend_lookup_status' in result ? result.friend_lookup_status : undefined;
        const friend: unknown = 'friend' in result ? result.friend : undefined;
        if (!isFriendLookupStatus(friendLookupStatus) || !isValidFriendDetails(friend, friendLookupStatus)) {
          throw new Error('Verification endpoint returned an invalid friend profile.');
        }
        const googleName = typeof result.user.name === 'string' && result.user.name.trim()
          ? result.user.name
          : friend.name;
        const picture = result.user.picture;
        if (this.destroyed || !this.dialog?.nativeElement.open) {
          return;
        }
        this.verifiedUser.setSession(
          {
            name: googleName,
            picture: typeof picture === 'string' ? picture || null : null,
            isAdmin: 'is_admin' in result && result.is_admin === true,
            friend,
            friendLookupStatus
          },
          result.access_token,
          result.expires_in
        );
      } finally {
        window.clearTimeout(timer);
      }
    } catch (error) {
      console.error('Could not verify Google Sign-In.', safeErrorDetail(error));
      this.verificationError = 'Verification is unavailable right now. Please try again later.';
    } finally {
      this.verifying = false;
    }
  }
}
