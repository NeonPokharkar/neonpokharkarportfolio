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
  // MARKER: ESSAY_PAGE_EXTERNAL_VIEW - Load the component template and styles from adjacent files
  templateUrl: './essay-page.component.html',
  styleUrl: './essay-page.component.css'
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
