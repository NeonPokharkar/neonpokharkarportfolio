import { safeErrorDetail } from '../../utility/safe-error';
import { Component, effect, HostListener, OnDestroy, ViewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Meta } from '@angular/platform-browser';
import { VerifiedUserService } from '../../services/verified-user.service';
import type { EssayEditorRecord, EssayEditorSavedEvent } from '../essay-editor/essay-editor.component';
import { backendUrl } from '../../utility/backend-config';
import { bundledAsset } from '../../utility/bundled-assets';
import { VerificationDialogComponent } from '../verification-dialog/verification-dialog.component';
import { EssayEditorOutletComponent } from '../essay-editor-outlet/essay-editor-outlet.component';
import { EssayContent, isEssayApiResponse } from '../../utility/route-shared';

// MARKER: ESSAY_PAGE_COMPONENT - Route component extracted from the route configuration
@Component({
  selector: 'app-essay-page',
  standalone: true,
  imports: [VerificationDialogComponent, EssayEditorOutletComponent],
  template: `
    <main class="essay-page" data-context-category="essay" [attr.data-context-key]="essay?.slug">
      <button class="essay-close" type="button" (click)="closeEssay()">{{ isCreatePage ? 'Back to essays' : 'Close essay ×' }}</button>
      @if (!verifiedUser.ready()) {
        <p role="status">Checking your session...</p>
      } @else if (isCreatePage && verifiedUser.user()?.isAdmin === true) {
        <p class="eyebrow"><span class="eyebrow-line"></span> Essays / New</p>
        <h1>A new <em>essay.</em></h1>
      } @else if (isCreatePage && !verifiedUser.user()) {
        <p class="eyebrow"><span class="eyebrow-line"></span> Essays</p>
        <h1>Tell me who you <em>are.</em></h1>
        <p class="essay-summary">Sign in with Google using an authorized admin account to create an essay.</p>
        <button class="essay-retry" type="button" (click)="openSignIn()">Continue with Google</button>
      } @else if (isCreatePage) {
        <p class="eyebrow"><span class="eyebrow-line"></span> Essays</p>
        <h1>Admin access <em>required.</em></h1>
        <p class="essay-summary">This account is not authorized to create essays.</p>
      } @else if (!verifiedUser.user()) {
        <p class="eyebrow"><span class="eyebrow-line"></span> Essays</p>
        <h1>A little introduction <em>first.</em></h1>
      } @else if (loadError) {
        <p class="essay-load-error" role="alert">{{ loadError }}</p>
        @if (verifiedUser.user()) {
          <button class="essay-retry" type="button" (click)="retryEssay()">Try again</button>
        }
      } @else if (loadingEssay) {
        <p role="status">Loading essay...</p>
      } @else if (essay) {
        @if (verifiedUser.user()?.isAdmin === true && !editingEssay) {
          <button class="essay-edit" type="button" (click)="beginEdit()">Edit essay</button>
        }
        @if (!editingEssay) {
          <p class="eyebrow"><span class="eyebrow-line"></span> {{ essay.category }}</p>
          <h1>{{ essay.title }}</h1>
          <p class="essay-summary">{{ essay.summary }}</p>
          <div class="essay-body">
            <div class="essay-meta">
              <p>By {{ essay.author }}</p>
              <time [attr.datetime]="essay.publishedAt">{{ formatPublishedAt(essay.publishedAt) }}</time>
            </div>
            <div [innerHTML]="essay.body"></div>
          </div>
        }
      }
      @if (creatingEssay || editingEssay) {
        @defer (when creatingEssay || editingEssay) {
          <app-essay-editor-outlet [essay]="editingEssay ? editableEssay : null" (cancelled)="cancelEditor()" (saved)="handleEssaySaved($event)" />
        } @loading {
          <p role="status">Loading essay editor...</p>
        } @error {
          <p class="essay-load-error" role="alert">The essay editor could not be loaded. Please try again.</p>
        }
      }
      <app-verification-dialog context="essay" />
    </main>
  `,
  styles: [`
    .essay-page { margin: 0 auto; max-width: 820px; min-height: 100vh; padding: 80px 28px 120px; position: relative; }
    .eyebrow { align-items: center; color: #716f6a; display: flex; font-size: 11px; font-weight: 700; gap: 12px; letter-spacing: .12em; margin: 0 0 28px; text-transform: uppercase; }
    .eyebrow-line { background: #f45b36; display: inline-block; height: 1px; width: 26px; }
    .essay-page h1 { font-family: 'Space Grotesk', sans-serif; font-size: clamp(48px, 8vw, 92px); letter-spacing: -.07em; line-height: .95; margin: 0 0 32px; max-width: 720px; }
    .essay-page h1 em { color: #f45b36; font-style: normal; }
    .essay-summary { color: #716f6a; font-size: clamp(18px, 2vw, 24px); line-height: 1.55; margin: 0; max-width: 650px; }
    .essay-body { border-top: 1px solid #d8d3ca; margin-top: 64px; padding-top: 28px; }
    .essay-body { color: #1c1b1a; font-size: 18px; line-height: 1.8; max-width: 680px; }
    .essay-body :is(p, ul, ol, blockquote) { margin: 0 0 22px; }
    .essay-body h2 { font-family: 'Space Grotesk', sans-serif; font-size: 28px; letter-spacing: -.04em; margin: 38px 0 14px; }
    .essay-meta { color: #716f6a; font-size: 12px; margin-bottom: 34px; text-align: left; }
    .essay-meta p { color: #1c1b1a; font-weight: 700; margin: 0 0 5px; }
    .essay-meta time { display: block; }
    .essay-close { background: transparent; border: 0; color: #f45b36; cursor: pointer; font: inherit; font-size: 12px; font-weight: 700; letter-spacing: .1em; padding: 0; position: absolute; right: 28px; text-transform: uppercase; top: 80px; }
    .essay-close:hover { color: #1c1b1a; }
    .essay-edit { background: transparent; border: 1px solid #f45b36; border-radius: 6px; color: #f45b36; cursor: pointer; font: inherit; font-size: 12px; font-weight: 700; letter-spacing: .08em; margin: 0 0 28px; padding: 10px 14px; text-transform: uppercase; }
    .essay-edit:hover { background: #f45b36; color: #fff; }
    .essay-edit:focus-visible { outline: 2px solid #f45b36; outline-offset: 3px; }
    .essay-retry { background: #f45b36; border: 0; border-radius: 8px; color: #fff; cursor: pointer; font: inherit; font-weight: 700; margin-top: 20px; padding: 12px 18px; }
  `]
})
export class EssayPageComponent implements OnDestroy {
  protected essay: EssayContent | null = null;
  protected editableEssay: EssayEditorRecord | null = null;
  protected creatingEssay = false;
  protected editingEssay = false;
  protected loadError = '';
  protected loadingEssay = false;
  protected readonly isCreatePage: boolean;
  private readonly slug: string | null;
  private loadController?: AbortController;
  private requestedToken: string | null = null;
  private destroyed = false;
  @ViewChild(VerificationDialogComponent)
  private verificationDialog?: VerificationDialogComponent;

  constructor(
    route: ActivatedRoute,
    private readonly meta: Meta,
    private readonly router: Router,
    protected readonly verifiedUser: VerifiedUserService
  ) {
    this.isCreatePage = route.snapshot.data['createEssay'] === true;
    this.slug = this.isCreatePage ? null : route.snapshot.paramMap.get('slug');
    effect(() => {
      this.verifiedUser.ready();
      this.verifiedUser.user();
      queueMicrotask(() => this.synchronizeSession());
    });
    window.history.pushState(null, '', window.location.href);
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.loadController?.abort();
  }

  @HostListener('window:popstate')
  protected preventBackNavigation(): void {
    window.history.forward();
  }

  protected closeEssay(): void {
    if (window.opener) {
      window.close();
    } else {
      void this.router.navigate(['/essays']);
    }
  }

  protected beginEdit(): void {
    if (!this.essay) {
      return;
    }
    this.editableEssay = { ...this.essay, html: this.essay.body };
    this.editingEssay = true;
  }

  protected cancelEdit(): void {
    this.editingEssay = false;
    this.editableEssay = null;
  }

  protected cancelEditor(): void {
    if (this.isCreatePage) {
      void this.router.navigate(['/essays']);
    } else {
      this.cancelEdit();
    }
  }

  protected openSignIn(): void {
    this.verificationDialog?.open();
  }

  protected handleEssaySaved(result: EssayEditorSavedEvent): void {
    if (this.isCreatePage && result.created) {
      this.creatingEssay = false;
      void this.router.navigate(['/essays', result.essay.slug]);
      return;
    }
    if (result.created || !this.essay || result.essay.slug !== this.essay.slug) {
      return;
    }
    this.essay = {
      ...this.essay,
      category: result.essay.category,
      title: result.essay.title,
      summary: result.essay.summary,
      author: result.essay.author,
      publishedAt: result.essay.publishedAt,
      file: result.essay.file,
      body: result.essay.html
    };
    this.editingEssay = false;
    this.editableEssay = null;
  }

  protected retryEssay(): void {
    const token = this.verifiedUser.getAccessToken();
    if (!token) {
      this.verificationDialog?.open();
      return;
    }
    this.requestedToken = null;
    this.synchronizeSession();
  }

  private synchronizeSession(): void {
    if (this.destroyed || !this.verifiedUser.ready()) {
      return;
    }
    if (this.isCreatePage) {
      this.loadController?.abort();
      this.essay = null;
      this.loadError = '';
      this.creatingEssay = this.verifiedUser.user()?.isAdmin === true;
      return;
    }
    const token = this.verifiedUser.getAccessToken();
    if (!token) {
      this.loadController?.abort();
      this.requestedToken = null;
      this.essay = null;
      this.loadingEssay = false;
      return;
    }
    if (token !== this.requestedToken) {
      this.requestedToken = token;
      this.essay = null;
      this.loadError = '';
      void this.loadEssay(token);
    }
  }

  private async loadEssay(accessToken: string): Promise<void> {
    this.loadController?.abort();
    const controller = new AbortController();
    this.loadController = controller;
    this.loadingEssay = true;
    this.loadError = '';
    try {
      if (!this.slug) {
        this.loadError = 'This essay could not be found.';
        return;
      }

      const profile = bundledAsset('assets/profile/profile.json');
      const endpoint = backendUrl(profile, 'essays');
      endpoint.searchParams.set('slug', this.slug);
      const response = await fetch(endpoint, {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: controller.signal
      });
      if (this.verifiedUser.getAccessToken() !== accessToken) {
        return;
      }
      if (response.status === 401) {
        this.verifiedUser.clear();
        this.verificationDialog?.open('Your session has expired or is no longer valid. Please sign in again.');
        return;
      }
      if (response.status === 404) {
        this.loadError = "This content isn't available right now.";
        window.alert(this.loadError);
        return;
      }
      if (!response.ok) {
        throw new Error(`Essay endpoint returned HTTP ${response.status}.`);
      }

      const result: unknown = await response.json();
      if (!isEssayApiResponse(result) || result.slug !== this.slug) {
        throw new Error('Essay endpoint returned an invalid response.');
      }
      if (this.verifiedUser.getAccessToken() !== accessToken) {
        return;
      }

      this.essay = {
        slug: result.slug,
        category: result.category,
        title: result.title,
        summary: result.summary,
        author: result.author,
        publishedAt: result.publishedAt,
        file: result.file,
        body: result.html
      };
      this.meta.updateTag({ name: 'author', content: result.author });
      this.meta.updateTag({ property: 'article:author', content: result.author });
      this.meta.updateTag({ property: 'article:published_time', content: result.publishedAt });
    } catch (error) {
      if (!controller.signal.aborted) {
        console.error('Could not load essay.', safeErrorDetail(error));
        this.loadError = 'This essay could not be loaded right now.';
      }
    } finally {
      if (this.loadController === controller) {
        this.loadingEssay = false;
        this.loadController = undefined;
      }
    }
  }

  protected formatPublishedAt(value: string): string {
    return new Intl.DateTimeFormat('en-IN', {
      dateStyle: 'long',
      timeStyle: 'short',
      timeZone: 'Asia/Kolkata'
    }).format(new Date(value)) + ' IST';
  }
}
