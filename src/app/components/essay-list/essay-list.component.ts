import { safeErrorDetail } from '../../utility/safe-error';
import { Component, effect, OnDestroy, ViewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { VerifiedUserService } from '../../services/verified-user.service';
import { backendUrl } from '../../utility/backend-config';
import { bundledAsset } from '../../utility/bundled-assets';
import { VerificationDialogComponent } from '../verification-dialog/verification-dialog.component';
import { EssayIndexItem, isEssayIndexItem, isEssayListResponse } from '../../utility/route-shared';

// MARKER: ESSAY_LIST_COMPONENT - Route component extracted from the route configuration
@Component({
  selector: 'app-essay-list',
  standalone: true,
  imports: [RouterLink, VerificationDialogComponent],
  // MARKER: ESSAY_LIST_EXTERNAL_VIEW - Load the component template and styles from adjacent files
  templateUrl: './essay-list.component.html',
  styleUrl: './essay-list.component.css'
})
export class EssayListComponent implements OnDestroy {
  protected essays: EssayIndexItem[] = [];
  protected loadError = '';
  protected authLoadError = '';
  @ViewChild(VerificationDialogComponent)
  private verificationDialog?: VerificationDialogComponent;
  private defaultEssays: EssayIndexItem[] = [];
  private authenticatedEssays: EssayIndexItem[] = [];
  private listToken: string | null = null;
  private listController?: AbortController;
  private destroyed = false;

  constructor(
    private readonly router: Router,
    protected readonly verifiedUser: VerifiedUserService
  ) {
    void this.loadEssays();
    effect(() => {
      this.verifiedUser.ready();
      const user = this.verifiedUser.user();
      if (!this.verifiedUser.ready()) {
        return;
      }
      const token = user ? this.verifiedUser.getAccessToken() : null;
      if (token) {
        if (token !== this.listToken) {
          void this.loadAuthenticatedEssays(token);
        }
      } else {
        this.listController?.abort();
        this.listToken = null;
        this.authenticatedEssays = [];
        this.authLoadError = '';
        this.refreshList();
      }
    });
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.listController?.abort();
  }

  protected addEssay(): void {
    void this.router.navigate(['/essays/new']);
  }

  protected openSignIn(): void {
    this.verificationDialog?.open();
  }

  private async loadEssays(): Promise<void> {
    try {
      const manifest = bundledAsset('assets/essays/essays.json');
      if (!manifest || typeof manifest !== 'object' || !('essays' in manifest) ||
          !Array.isArray(manifest.essays) || !manifest.essays.every(isEssayIndexItem)) {
        throw new Error('Essay index has an invalid shape.');
      }
      this.defaultEssays = manifest.essays;
      this.refreshList();
    } catch (error: unknown) {
      if (!this.destroyed) {
        console.error('Could not load the public essay index.', safeErrorDetail(error));
        this.loadError = 'Essays could not be loaded right now.';
      }
    }
  }

  private async loadAuthenticatedEssays(token: string): Promise<void> {
    this.listController?.abort();
    const controller = new AbortController();
    this.listController = controller;
    this.listToken = token;
    this.authLoadError = '';
    try {
      const profile = bundledAsset('assets/profile/profile.json');
      const response = await fetch(backendUrl(profile, 'essaysList'), {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${token}` },
        signal: controller.signal
      });
      if (this.verifiedUser.getAccessToken() !== token) {
        return;
      }
      if (response.status === 401) {
        this.verifiedUser.clear();
        this.verificationDialog?.open('Your sign-in session has expired. Sign in again to load all essays.');
        return;
      }
      if (!response.ok) {
        throw new Error(`Essay list endpoint returned HTTP ${response.status}.`);
      }
      const result: unknown = await response.json();
      if (!isEssayListResponse(result)) {
        throw new Error('Essay list endpoint returned an invalid response.');
      }
      if (!this.destroyed && this.verifiedUser.getAccessToken() === token) {
        this.authenticatedEssays = result.essays;
        this.refreshList();
      }
    } catch (error: unknown) {
      if (!controller.signal.aborted && !this.destroyed) {
        console.error('Could not load authenticated essays.', safeErrorDetail(error));
        this.authLoadError = 'Additional essays could not be loaded right now.';
      }
    } finally {
      if (this.listController === controller) {
        this.listController = undefined;
      }
    }
  }

  private refreshList(): void {
    const essaysBySlug = new Map(this.defaultEssays.map((essay) => [essay.slug, essay]));
    for (const essay of this.authenticatedEssays) {
      essaysBySlug.set(essay.slug, essay);
    }
    this.essays = [...essaysBySlug.values()];
  }
}
