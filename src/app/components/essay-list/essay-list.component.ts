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
  template: `
    <main class="essay-list-page">
      <p class="eyebrow"><span class="eyebrow-line"></span> Notes from the process</p>
      <h1>Blog and thought <em>essays.</em></h1>
      @if (verifiedUser.ready() && verifiedUser.user()?.isAdmin === true) {
        <button class="essay-admin-button" type="button" (click)="addEssay()">Add New Essay</button>
      }
      @if (loadError) {
        <p class="essay-load-error" role="alert">{{ loadError }}</p>
      }
      @if (authLoadError) {
        <p class="essay-load-error" role="alert">{{ authLoadError }}</p>
      }
      @if (essays.length) {
        <div class="essay-list-grid">
          @for (essay of essays; track essay.slug) {
            <article class="essay-list-card" data-context-category="essay" [attr.data-context-key]="essay.slug">
              <p>{{ essay.category }}</p>
              <h2><a [routerLink]="['/essays', essay.slug]" target="_blank" rel="noreferrer">{{ essay.title }} <span aria-hidden="true">↗</span></a></h2>
              <small>By {{ essay.author }}</small>
              <div>{{ essay.summary }}</div>
            </article>
          }
          @if (verifiedUser.ready() && !verifiedUser.user()) {
            <article class="essay-list-card essay-signin-card">
              <p>More to read</p>
              <h2>Tell me who you are to read more of my essays.</h2>
              <button class="essay-admin-button" type="button" (click)="openSignIn()">Continue with Google</button>
            </article>
          }
        </div>
      } @else if (!loadError) {
        <p class="essay-load-error" role="status">No essays are available right now.</p>
      }
    </main>
    <app-verification-dialog context="essay" [autoOpen]="false" />
  `,
  styles: [`
    .essay-list-page { margin: 0 auto; max-width: 1080px; padding: 110px 28px 120px; }
    .essay-list-page h1 { font-family: 'Space Grotesk', sans-serif; font-size: clamp(48px, 8vw, 92px); letter-spacing: -.07em; line-height: .95; margin: 0; max-width: 760px; }
    .essay-list-page h1 em { color: #f45b36; font-style: normal; }
    .essay-admin-button { background: transparent; border: 1px solid #f45b36; border-radius: 6px; color: #f45b36; cursor: pointer; font: inherit; font-size: 13px; font-weight: 700; margin-top: 30px; padding: 13px 18px; transition: background-color .18s ease, color .18s ease; }
    .essay-admin-button:hover { background: #f45b36; color: #1c1b1a; }
    .essay-admin-button:focus-visible { outline: 2px solid #f45b36; outline-offset: 4px; }
    .essay-list-grid { display: grid; gap: 16px; grid-template-columns: repeat(2, minmax(0, 1fr)); margin-top: 85px; }
    .essay-list-card { border: 1px solid #d8d3ca; min-height: 210px; min-width: 0; padding: 28px 32px; }
    .essay-list-card:nth-child(odd), .essay-list-card:nth-child(even) { border-right: 1px solid #d8d3ca; padding-left: 32px; padding-right: 32px; }
    .essay-list-card > p { color: #716f6a; font-size: 11px; font-weight: 700; letter-spacing: .12em; margin: 0 0 35px; text-transform: uppercase; }
    .essay-list-card h2 { font-family: 'Space Grotesk', sans-serif; font-size: 27px; letter-spacing: -.04em; margin: 0 0 12px; }
    .essay-list-card h2 a { color: inherit; text-decoration: none; }
    .essay-list-card h2 a:hover { color: #f45b36; }
    .essay-list-card div { color: #716f6a; font-size: 14px; line-height: 1.6; max-width: 400px; overflow-wrap: anywhere; }
    .essay-list-card small { color: #1c1b1a; display: block; font-size: 12px; margin-bottom: 10px; }
    .essay-signin-card h2 { font-size: 24px; line-height: 1.2; max-width: 360px; }
    .essay-signin-card .essay-admin-button { margin-top: 22px; }
    .essay-load-error { color: #b3261e; margin-top: 50px; }
    @media (max-width: 800px) {
      .essay-list-page { padding: 75px 20px 90px; }
      .essay-list-grid { grid-template-columns: 1fr; margin-top: 60px; }
      .essay-list-card:nth-child(odd), .essay-list-card:nth-child(even) { border-right: 0; padding-left: 0; padding-right: 0; }
    }
  `]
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
