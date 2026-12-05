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
  // MARKER: VERIFICATION_DIALOG_EXTERNAL_VIEW - Load the component template and styles from adjacent files
  templateUrl: './verification-dialog.component.html',
  styleUrl: './verification-dialog.component.css'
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
