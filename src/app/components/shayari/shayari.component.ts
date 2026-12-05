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
  template: `
    <main class="shayari-page">
      <p class="eyebrow"><span class="eyebrow-line"></span> Poetry and shayari</p>
      <h1>Words I <em>keep.</em></h1>
      <p class="shayari-intro">A growing collection of shayari, arranged as fragments of feeling, memory, and observation.</p>
      @if (verifiedUser.ready() && verifiedUser.user()?.isAdmin === true) {
        @if (!verifiedUser.shayariIngestState()?.blocked || showShayariForm) {
          <button class="shayari-verify-button shayari-add" type="button" (click)="toggleShayariForm()" [attr.aria-expanded]="showShayariForm" [attr.aria-controls]="editorOpened ? 'shayari-editor' : null">
            {{ showShayariForm ? 'Close form' : 'Add Shayari' }}
          </button>
        }
        @if (verifiedUser.shayariIngestState()?.blocked; as reason) {
          <p class="shayari-load-error" role="alert">
            @if (reason === 'lockout') {
              Shayari ingestion is locked on the server. An administrator must reset the OTP lock on the server.
            } @else if (reason === 'forbidden') {
              This account is not authorized to add shayari. Admin mode is disabled for this session.
            } @else if (reason === 'coordination') {
              Admin mode is unavailable because session coordination failed. Check your browser storage settings.
            } @else {
              Admin mode is disabled for this session after three unsuccessful verification attempts. The server may also require its OTP lock to be reset.
            }
          </p>
        }
        @defer (when editorOpened) {
          <app-shayari-editor [hidden]="!showShayariForm" (refreshRequested)="loadShayari()" />
        } @error {
          <p class="shayari-load-error" role="alert">The Shayari form could not be loaded. Please reload the page and try again.</p>
        }
      }
      @if (!verifiedUser.ready()) {
        <p class="shayari-intro" role="status">Checking your session...</p>
      } @else if (verifiedUser.user() && loadError) {
        <p class="shayari-load-error" role="alert">{{ loadError }}</p>
        <button class="shayari-verify-button" type="button" (click)="loadShayari()">Try again</button>
      } @else if (verifiedUser.user() && loadingShayari) {
        <p class="shayari-intro" role="status">Loading shayari...</p>
      } @else if (verifiedUser.user() && shayari.length === 0) {
        <p class="shayari-intro">No shayari found.</p>
      } @else if (verifiedUser.user()) {
        <label class="shayari-filter">Filter shayari
          <input type="search" [value]="shayariFilter" (input)="setShayariFilter($event)" placeholder="Search text or date">
        </label>
        @if (!filteredShayari.length) {
          <p role="status">No shayari match this filter.</p>
        }
        <div class="shayari-grid" [class.masonry]="masonry">
          @for (entry of visibleShayari; track $index) {
            <article
              class="shayari-card"
              [class.wide]="entry.columns === 8"
              [class.compact]="entry.columns === 4"
              [class.verse-short]="entry.size === 'short'"
              [class.verse-long]="entry.size === 'long'"
              [class.accent-orange]="entry.accent === 'orange'"
              [class.accent-ink]="entry.accent === 'ink'"
              [class.accent-sand]="entry.accent === 'sand'"
              [class.accent-rose]="entry.accent === 'rose'">
              <div #cardContent class="shayari-content">
                <p>{{ entry.text }}</p>
                <time>{{ entry.date }}</time>
              </div>
            </article>
          }
        </div>
        @if (filteredShayari.length > 5 && !showAllShayari) {
          <div class="shayari-more">
            <button type="button" (click)="showAllShayari = true">See more shayari</button>
          </div>
        }
      }
      <app-verification-dialog context="shayari" />
    </main>
  `,
  styles: [`
    .shayari-page { margin: 0 auto; max-width: 1176px; min-height: calc(100vh - 150px); padding: 110px 28px 130px; }
    .shayari-page h1 { font-family: 'Space Grotesk', sans-serif; font-size: clamp(55px, 9vw, 112px); letter-spacing: -.07em; line-height: .9; margin: 0 0 35px; max-width: 850px; }
    .shayari-page h1 em { color: #f45b36; font-style: normal; }
    .shayari-intro { color: #716f6a; font-size: 16px; line-height: 1.7; margin: 0; max-width: 680px; }
    .shayari-filter { display: grid; gap: 8px; margin-top: 45px; max-width: 360px; font-size: 12px; font-weight: 700; }
    .shayari-filter input { background: transparent; border: 1px solid #b9b3aa; color: inherit; font: inherit; padding: 12px; }
    .shayari-grid { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 14px; margin-top: 55px; }
    .shayari-grid.masonry { grid-auto-flow: row; grid-auto-rows: 8px; }
    .shayari-card { background: rgba(244,91,54,.15); border: 1px solid rgba(244,91,54,.28); border-radius: 12px; color: #fff; grid-column: span 6; min-width: 0; }
    .shayari-card.compact { grid-column: span 4; }
    .shayari-card.wide { grid-column: span 8; }
    .shayari-content { padding: 26px 28px; }
    .shayari-card p { font-family: 'Space Grotesk', sans-serif; font-size: clamp(19px, 1.6vw, 23px); letter-spacing: -.02em; line-height: 1.5; margin: 0; overflow-wrap: anywhere; white-space: pre-line; }
    .shayari-card.verse-short p { font-size: clamp(21px, 2vw, 27px); line-height: 1.4; }
    .shayari-card.verse-long p { font-size: clamp(18px, 1.45vw, 20px); line-height: 1.55; }
    .shayari-card time { border-top: 1px solid rgba(255,255,255,.24); display: block; font-size: 11px; font-weight: 700; letter-spacing: .12em; margin-top: 18px; padding-top: 12px; text-transform: uppercase; }
    .accent-orange { background: rgba(244,91,54,.15); border-color: rgba(244,91,54,.28); }
    .accent-ink { background: rgba(28,27,26,.18); border-color: rgba(216,211,202,.16); }
    .accent-sand { background: rgba(217,199,168,.16); border-color: rgba(217,199,168,.25); }
    .accent-rose { background: rgba(234,217,211,.16); border-color: rgba(234,217,211,.25); }
    :host-context(html[data-theme='day']) .shayari-card { color: #1c1b1a; }
    :host-context(html[data-theme='day']) .accent-orange { background: rgba(244,91,54,.28); border-color: rgba(244,91,54,.38); }
    :host-context(html[data-theme='day']) .accent-ink { background: rgba(28,27,26,.10); border-color: rgba(28,27,26,.18); }
    :host-context(html[data-theme='day']) .accent-sand { background: rgba(217,199,168,.58); border-color: rgba(217,199,168,.68); }
    :host-context(html[data-theme='day']) .accent-rose { background: rgba(234,217,211,.72); border-color: rgba(234,217,211,.82); }
    :host-context(html[data-theme='day']) .shayari-card time { border-top-color: rgba(28,27,26,.18); }
    .shayari-load-error { color: #b3261e; margin-top: 50px; }
    .shayari-more { margin-top: 36px; text-align: center; }
    .shayari-more button, .shayari-verify-button { background: #f45b36; border: 0; border-radius: 8px; color: #fff; cursor: pointer; font: inherit; font-weight: 700; padding: 16px 24px; }
    .shayari-verify-button:disabled { cursor: wait; opacity: .7; }
    .shayari-more button:focus-visible, .shayari-verify-button:focus-visible { outline: 2px solid #f45b36; outline-offset: 4px; }
    .shayari-add { margin-top: 30px; }
    :host-context(html[data-theme='night']) .shayari-load-error { color: #ffb49f; }
    @media (max-width: 800px) {
      .shayari-page { margin: 0; padding: 75px 20px 90px; }
      .shayari-card.compact, .shayari-card.wide { grid-column: span 6; }
      .shayari-content { padding: 22px; }
    }
    @media (max-width: 600px) {
      .shayari-card, .shayari-card.compact, .shayari-card.wide { grid-column: span 12; }
    }
  `]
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
