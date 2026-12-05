import { safeErrorDetail } from '../../utility/safe-error';
import { AfterViewInit, Component, effect, ElementRef, OnDestroy, QueryList, ViewChild, ViewChildren } from '@angular/core';
import { Meta } from '@angular/platform-browser';
import { VerifiedUserService } from '../../services/verified-user.service';
import { ShayariEditorComponent } from '../shayari-editor/shayari-editor.component';
import { BrowserTools } from '../../services/browser-tools';
import { backendUrl } from '../../utility/backend-config';
import { bundledAsset } from '../../utility/bundled-assets';
import { VerificationDialogComponent } from '../verification-dialog/verification-dialog.component';
import { ShayariCard, shayariDateValue } from '../../utility/route-shared';

// MARKER: SHAYARI_COMPONENT - Route component extracted from the route configuration
@Component({
  selector: 'app-shayari',
  standalone: true,
  imports: [VerificationDialogComponent, ShayariEditorComponent],
  // MARKER: SHAYARI_EXTERNAL_VIEW - Load the component template and styles from adjacent files
  templateUrl: './shayari.component.html',
  styleUrl: './shayari.component.css'
})
export class ShayariComponent implements AfterViewInit, OnDestroy {
  @ViewChildren('cardContent', { read: ElementRef })
  private cardContents!: QueryList<ElementRef<HTMLElement>>;
  @ViewChild(VerificationDialogComponent)
  private verificationDialog?: VerificationDialogComponent;
  protected shayari: ShayariCard[] = [];
  protected loadError = '';
  protected loadingShayari = true;
  protected masonry = typeof ResizeObserver !== 'undefined';
  protected showAllShayari = false;
  protected shayariFilter = '';
  protected showShayariForm = false;
  protected editorOpened = false;
  private resizeObserver?: ResizeObserver;
  private cardChanges?: { unsubscribe(): void };
  private loadController?: AbortController;
  private destroyed = false;
  private viewReady = false;
  private requestedToken: string | null = null;

  private readonly unregisterTool: () => void;

  constructor(private readonly meta: Meta, protected readonly verifiedUser: VerifiedUserService, browserTools: BrowserTools) {
    this.unregisterTool = browserTools.register({
      name: 'filter_shayari',
      description: 'Filter loaded shayari on the shayari page. Sign-in is required.',
      inputSchema: { type: 'object', properties: { query: { type: 'string', description: 'Search text or date; empty clears the filter.' } }, required: ['query'], additionalProperties: false },
      execute: input => {
        if (!this.verifiedUser.ready()) {
          throw new Error('Sign-in is still being checked.');
        }
        if (!this.verifiedUser.user() || !this.verifiedUser.getAccessToken()) {
          this.verificationDialog?.open();
          throw new Error('Sign in before filtering shayari.');
        }
        if (this.loadingShayari || this.loadError) {
          throw new Error('Shayari is not available yet.');
        }
        const query = input['query'];
        if (typeof query !== 'string') {
          throw new Error('Invalid shayari filter.');
        }
        this.shayariFilter = query.trim();
        this.showAllShayari = true;
        return { count: this.filteredShayari.length };
      }
    });
    this.meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });
    effect(() => {
      this.verifiedUser.ready();
      this.verifiedUser.user();
      queueMicrotask(() => this.synchronizeSession());
    });
  }

  protected get visibleShayari(): ShayariCard[] {
    return this.showAllShayari ? this.filteredShayari : this.filteredShayari.slice(0, 5);
  }

  protected get filteredShayari(): ShayariCard[] {
    const query = this.shayariFilter.trim().toLocaleLowerCase();
    return query ? this.shayari.filter(entry =>
      entry.text.toLocaleLowerCase().includes(query) || entry.date.toLocaleLowerCase().includes(query)) : this.shayari;
  }

  protected setShayariFilter(event: Event): void {
    if (event.target instanceof HTMLInputElement) {
      this.shayariFilter = event.target.value;
      this.showAllShayari = true;
    }
  }

  protected toggleShayariForm(): void {
    this.showShayariForm = !this.showShayariForm;
    this.editorOpened = true;
  }

  private synchronizeSession(): void {
    if (this.destroyed || !this.viewReady || !this.verifiedUser.ready()) {
      return;
    }
    const token = this.verifiedUser.getAccessToken();
    if (token) {
      if (token !== this.requestedToken) {
        this.showShayariForm = false;
        this.editorOpened = false;
        this.showAllShayari = false;
        this.shayariFilter = '';
        void this.loadShayari();
      }
    } else {
      this.loadController?.abort();
      this.requestedToken = null;
      this.shayari = [];
      this.showShayariForm = false;
      this.editorOpened = false;
      this.showAllShayari = false;
    }
  }

  ngAfterViewInit(): void {
    this.viewReady = true;
    queueMicrotask(() => this.synchronizeSession());
    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    this.resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const card = entry.target.parentElement;
        if (card) {
          // Account for the card border and the grid's 8px rows and 14px gaps.
          card.style.gridRowEnd = `span ${Math.ceil((entry.target.getBoundingClientRect().height + 2 + 14) / 22)}`;
        }
      }
    });
    const observeCards = () => {
      this.resizeObserver?.disconnect();
      this.cardContents.forEach((content) => this.resizeObserver?.observe(content.nativeElement));
    };
    this.cardChanges = this.cardContents.changes.subscribe(observeCards);
    observeCards();
  }

  ngOnDestroy(): void {
    this.unregisterTool();
    this.destroyed = true;
    this.loadController?.abort();
    this.cardChanges?.unsubscribe();
    this.resizeObserver?.disconnect();
    this.meta.removeTag('name="robots"');
  }

  protected async loadShayari(): Promise<void> {
    const accessToken = this.verifiedUser.getAccessToken();
    if (!accessToken) {
      this.verificationDialog?.open();
      return;
    }
    this.requestedToken = accessToken;
    this.loadController?.abort();
    const controller = new AbortController();
    this.loadController = controller;
    this.loadingShayari = true;
    this.loadError = '';
    try {
      const profile = bundledAsset('assets/profile/profile.json');
      const endpoint = backendUrl(profile, 'shayari');
      endpoint.searchParams.set('start_date', '0001-01-01');
      endpoint.searchParams.set('end_date', '9999-12-31');
      const response = await fetch(endpoint, {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: controller.signal
      });
      if (this.verifiedUser.getAccessToken() !== accessToken) {
        return;
      }
      if (response.status === 401) {
        this.verifiedUser.clear();
        this.shayari = [];
        this.showAllShayari = false;
        this.verificationDialog?.open('Your session has expired or is no longer valid. Please sign in again.');
        return;
      }
      if (response.status === 403) {
        this.loadError = 'Shayari is temporarily unavailable for this connection. Please try again later.';
        return;
      }
      if (!response.ok) {
        throw new Error(`Shayari endpoint returned HTTP ${response.status}.`);
      }
      const result: unknown = await response.json();
      if (!result || typeof result !== 'object' || !('shayari' in result) || !Array.isArray(result.shayari)) {
        throw new Error('Shayari endpoint returned an invalid response.');
      }
      const entries: unknown[] = result.shayari;
      if (this.verifiedUser.getAccessToken() !== accessToken) {
        return;
      }
      const accents: ShayariCard['accent'][] = ['orange', 'sand', 'rose', 'ink'];
      const dateFormatter = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
      this.shayari = entries.map((entry, index) => {
        if (!entry || typeof entry !== 'object' || !('text' in entry) || typeof entry.text !== 'string' ||
            !('date' in entry) || typeof entry.date !== 'string') {
          throw new Error('Shayari endpoint returned an invalid entry.');
        }
        const date = shayariDateValue(entry.date);
        const lines = entry.text.split('\n');
        const length = entry.text.length;
        const size: ShayariCard['size'] = length > 500 || lines.length > 20 ? 'long' : length < 180 && lines.length <= 7 ? 'short' : 'medium';
        const columns = size === 'long' ? 8 : size === 'short' ? 4 : 6;
        return { card: { text: entry.text, date: dateFormatter.format(date), size, columns, accent: accents[index % accents.length] }, date };
      }).sort((a, b) => b.date - a.date).map(({ card }) => card);
    } catch (error) {
      if (controller.signal.aborted) {
        return;
      }
      console.error('Could not load shayari.', safeErrorDetail(error));
      this.loadError = 'Shayari could not be loaded right now.';
    } finally {
      if (this.loadController === controller) {
        this.loadingShayari = false;
        this.loadController = undefined;
      }
    }
  }
}
