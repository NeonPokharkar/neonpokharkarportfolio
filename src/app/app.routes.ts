import { AfterViewInit, Component, ComponentRef, effect, ElementRef, EventEmitter, HostListener, Input, OnChanges, OnDestroy, OnInit, Output, QueryList, SimpleChanges, ViewChild, ViewChildren, ViewContainerRef } from '@angular/core';
import { ActivatedRoute, Router, RouterLink, Routes } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Meta } from '@angular/platform-browser';
import { Subscription } from 'rxjs';
import { readIntelliChatFinalAnswer } from './intelli-chat-stream';
import { isFriendLookupStatus, isValidFriendDetails, VerifiedUserService } from './verified-user.service';
import { setTrustedScriptUrl } from './trusted-script-url';
import { loadGoogleIdentity, renderGoogleSignInButton } from './google-identity';
import type { EssayEditorComponent, EssayEditorRecord, EssayEditorSavedEvent } from './essay-editor.component';
import { ShayariEditorComponent } from './shayari-editor.component';
import { BrowserTools, stringArgument } from './browser-tools';

interface PageContent {
  eyebrow: string;
  title: string;
  accent: string;
  description: string;
  biography?: string;
  technicalToolkit?: string;
  interests?: string;
  experienceSource?: string;
  whereToNext?: string;
  nextLinks?: Array<{ label: string; href: string }>;
  reminder?: string;
  reminderLink?: { label: string; href: string };
  linksSource?: string;
  cardsSource?: string;
  profileSource?: string;
  educationSource?: string;
  contextCategory?: 'vision' | 'links';
  cards: Array<{ title: string; description: string; href?: string; requiresReveal?: boolean; requiresOAuth?: boolean }>;
}

interface LinksManifest {
  links: Array<{ title: string; description: string; href?: string; requiresReveal?: boolean; requiresOAuth?: boolean }>;
}

interface CardsManifest {
  cards: Array<{ title: string; description: string; href?: string; requiresReveal?: boolean; requiresOAuth?: boolean }>;
}

interface ProfileManifest {
  toolkit: string[];
  interests: string[];
  resumePath: string;
  email: string;
  phone: string;
  linkedin: string;
  intelliChatEndpoint: string;
}

interface EducationEntry {
  period: string;
  title: string;
  detail: string;
  metric?: string;
  grades?: Array<{ semester: string; sgpa: string }>;
  achievements?: Array<{ text: string; metric?: string; suffix?: string }>;
}

interface EducationManifest {
  education: EducationEntry[];
}

interface ProjectEntry {
  title: string;
  timeline: string;
  trialLink: string;
  githubLink: string;
  tags: string;
  photos?: string[];
  placeholder?: { src: string; alt: string };
  explanation: string;
  thoughtProcess: string;
  resultsSummary: string;
  createdWith: 'solely' | 'group' | 'ai';
  architectureDetails?: {
    approach: string;
    highlights: Array<{ title: string; description: string }>;
  };
}

interface ProjectManifest {
  projects: ProjectEntry[];
}

interface ContactField {
  key: string;
  label: string;
  type: 'text' | 'email' | 'textarea' | 'number';
  placeholder?: string;
  required?: boolean;
}

interface ContactReason {
  value: string;
  label: string;
  fields: ContactField[];
}

interface ContactManifest {
  recipient: string;
  reasons: ContactReason[];
}

@Component({
  selector: 'app-invest-contact',
  standalone: true,
  imports: [FormsModule],
  template: `
    <main class="invest-page" data-context-category="invest" data-context-key="overview">
      <p class="eyebrow"><span class="eyebrow-line"></span> Open to meaningful conversations</p>
      <h1>Let's talk about <em>what comes next.</em></h1>
      <p class="invest-intro">Share a little context and I’ll help turn the conversation into a clear next step.</p>
      @if (loadError) {
        <p class="invest-load-error">{{ loadError }}</p>
      } @else if (manifest) {
        <form class="invest-form" (ngSubmit)="openEmailDraft()">
          <label>
            Your name
            <input name="name" type="text" [(ngModel)]="formValues['name']" required placeholder="Your full name">
          </label>
          <label>
            Your email
            <input name="email" type="email" [(ngModel)]="formValues['email']" required placeholder="you@example.com">
          </label>
          <label>
            Reason for reaching out
            <select name="reason" [(ngModel)]="selectedReason" (ngModelChange)="resetReasonFields()" required>
              <option value="" disabled>Select a reason</option>
              @for (reason of manifest.reasons; track reason.value) {
                <option [value]="reason.value">{{ reason.label }}</option>
              }
            </select>
          </label>
          @if (activeReason) {
            <div class="invest-reason-fields">
              @for (field of activeReason.fields; track field.key) {
                <label>
                  {{ field.label }}
                  @if (field.type === 'textarea') {
                    <textarea [name]="field.key" [(ngModel)]="formValues[field.key]" [required]="field.required ?? false" rows="4" [placeholder]="field.placeholder ?? ''"></textarea>
                  } @else {
                    <input [name]="field.key" [type]="field.type" [(ngModel)]="formValues[field.key]" [required]="field.required ?? false" [placeholder]="field.placeholder ?? ''">
                  }
                </label>
              }
            </div>
          }
          @if (formError) {
            <p class="invest-form-error" role="alert">{{ formError }}</p>
          }
          <button class="button button-dark" type="submit">Open Gmail draft <span aria-hidden="true">↗</span></button>
        </form>
      }
    </main>
  `,
  styles: [`
    .invest-page { margin: 0 auto; max-width: 900px; min-height: calc(100vh - 150px); padding: 110px 28px 130px; }
    .invest-page h1 { font-family: 'Space Grotesk', sans-serif; font-size: clamp(50px, 8vw, 100px); letter-spacing: -.07em; line-height: .9; margin: 0 0 32px; max-width: 820px; }
    .invest-page h1 em { color: #f45b36; font-style: normal; }
    .invest-intro { color: #716f6a; font-size: 18px; line-height: 1.7; margin: 0; max-width: 620px; }
    .invest-form { border: 1px solid #d8d3ca; display: grid; gap: 20px; margin-top: 65px; padding: 28px; }
    .invest-form label { color: #1c1b1a; display: grid; font-size: 12px; font-weight: 700; gap: 8px; }
    .invest-form input, .invest-form select, .invest-form textarea { background: #fff; border: 1px solid #b9b3aa; color: #1c1b1a; font: inherit; font-size: 14px; padding: 12px; resize: vertical; }
    .invest-form input:focus, .invest-form select:focus, .invest-form textarea:focus { border-color: #f45b36; outline: 0; }
    .invest-reason-fields { border-left: 2px solid #f45b36; display: grid; gap: 20px; padding-left: 20px; }
    .invest-form .button { justify-self: end; margin-top: 10px; }
    .invest-form-error { color: #b3261e; font-size: 13px; margin: 0; }
    .invest-load-error { color: #b3261e; margin-top: 50px; }
    @media (max-width: 800px) {
      .invest-page { padding: 75px 20px 90px; }
      .invest-form .button { justify-self: start; }
    }
  `]
})
export class InvestContactComponent implements OnDestroy {
  protected manifest: ContactManifest | null = null;
  protected selectedReason = '';
  protected formValues: Record<string, string> = { name: '', email: '' };
  protected loadError = '';
  protected formError = '';

  private readonly unregisterTool: () => void;

  constructor(browserTools: BrowserTools) {
    this.unregisterTool = browserTools.register({
      name: 'fill_invest_form',
      description: 'Fill the contact form without submitting it. Requires user confirmation.',
      inputSchema: {
        type: 'object',
        properties: {
          reason: { type: 'string', description: 'Reason value from the contact form.' },
          fields: { type: 'object', description: 'Form field names and values.', additionalProperties: { type: 'string' } }
        },
        required: ['reason', 'fields'],
        additionalProperties: false
      },
      execute: input => {
        const reason = stringArgument(input, 'reason');
        const fields = input['fields'];
        const selected = this.manifest?.reasons.find(item => item.value === reason);
        if (!selected || !fields || typeof fields !== 'object') {
          throw new Error('The requested contact form or reason is unavailable.');
        }
        const allowed = new Set(['name', 'email', ...selected.fields.map(field => field.key)]);
        if (Object.keys(fields).some(key => !allowed.has(key))) {
          throw new Error('The contact form contains an unknown field.');
        }
        if (!window.confirm('Fill the contact form with the provided details? Nothing will be sent.')) {
          throw new Error('Contact form filling was cancelled.');
        }
        this.selectedReason = reason;
        this.resetReasonFields();
        this.formValues = { ...this.formValues, ...fields };
        return { status: 'filled', reason, fields: Object.keys(fields), submitted: false };
      }
    });
    void this.loadContactConfig();
  }

  ngOnDestroy(): void {
    this.unregisterTool();
  }

  protected get activeReason(): ContactReason | undefined {
    return this.manifest?.reasons.find((reason) => reason.value === this.selectedReason);
  }

  protected resetReasonFields(): void {
    this.formError = '';
    for (const key of Object.keys(this.formValues)) {
      if (key !== 'name' && key !== 'email') {
        delete this.formValues[key];
      }
    }
  }

  protected openEmailDraft(): void {
    this.formError = '';
    const reason = this.activeReason;
    if (!this.manifest || !reason) {
      this.formError = 'Please select a reason for reaching out.';
      return;
    }

    if (!this.formValues['name']?.trim() || !this.formValues['email']?.trim()) {
      this.formError = 'Please complete your name and email.';
      return;
    }

    const missingField = reason.fields.find((field) => field.required && !this.formValues[field.key]?.trim());
    if (missingField) {
      this.formError = `Please complete: ${missingField.label}.`;
      return;
    }

    const details = [
      `Name: ${this.formValues['name']}`,
      `Email: ${this.formValues['email']}`,
      `Reason: ${reason.label}`,
      '',
      ...reason.fields.map((field) => `${field.label}: ${this.formValues[field.key] ?? ''}`)
    ].join('\n');
    const subject = `${reason.label} — Aditya Pokharkar`;
    const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(this.manifest.recipient)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(details)}`;
    window.open(gmailUrl, '_blank', 'noopener,noreferrer');
  }

  private async loadContactConfig(): Promise<void> {
    try {
      const response = await fetch('assets/contact/contact.json');
      if (!response.ok) {
        this.loadError = 'The contact form could not be loaded right now.';
        return;
      }

      this.manifest = await response.json() as ContactManifest;
    } catch {
      this.loadError = 'The contact form could not be loaded right now.';
    }
  }
}

@Component({
  selector: 'app-project-list',
  standalone: true,
  template: `
    <main class="project-page">
      <p class="eyebrow"><span class="eyebrow-line"></span> Selected work</p>
      <h1>Projects built <em>along the way.</em></h1>
      <p class="project-intro">A selection of projects spanning native development, optimisation, enterprise workflows, and collaborative software.</p>
      @if (mediaLoadError) {
        <p class="project-load-error" role="status">{{ mediaLoadError }}</p>
      }
      @if (loadError) {
        <p class="project-load-error">{{ loadError }}</p>
      } @else {
        <label class="project-filter">Filter projects
          <input type="search" [value]="projectFilter" (input)="setProjectFilter($event)" placeholder="Search projects">
        </label>
        @if (projects.length && !filteredProjects.length) {
          <p role="status">No projects match this filter.</p>
        }
        <div class="project-list">
          @for (project of filteredProjects; track project.title) {
            <article class="project-entry" data-context-category="project" [attr.data-context-key]="project.title">
              <div class="project-entry-header">
                <div>
                  <span class="project-timeline">{{ project.timeline }}</span>
                  <h2>{{ project.title }}</h2>
                </div>
              </div>
              <p class="project-created-with">Created {{ project.createdWith === 'solely' ? 'solely' : project.createdWith === 'group' ? 'in a group' : 'with help from AI' }}</p>
              @if (project.photos?.length) {
                <!-- MARKER: PROJECT_MEDIA_LAZY - Defer gallery media until it approaches the viewport -->
                <div #projectGallery class="project-photos">
                  @for (photo of project.photos; track photo) {
                    <img #projectPhoto [attr.data-gif-photo]="isGif(photo) ? photo : null"
                      [attr.src]="projectPhotoSource(photo, project.placeholder?.src)" [alt]="project.title + ' project example'"
                      loading="lazy" decoding="async"
                      [class.inactive-gif]="isInactiveProjectGif(photo)"
                      [class.active-gif]="isActiveProjectGif(photo)"
                      (mouseenter)="selectProjectGif(photo)" (mouseleave)="resumeProjectGifCycle()">
                  }
                </div>
              } @else if (project.placeholder) {
                <div class="project-photos project-placeholder">
                  <img [src]="project.placeholder.src" [alt]="project.placeholder.alt" loading="lazy" decoding="async">
                </div>
              }
              <div class="project-sections">
                <section><p>Explanation</p><div>{{ project.explanation }}</div></section>
                <section><p>Thought process</p><div>{{ project.thoughtProcess }}</div></section>
                <section><p>Results summary</p><div>{{ project.resultsSummary }}</div></section>
              </div>
              <div class="project-links">
                @if (project.architectureDetails) {
                  <div class="architecture-dropdown-wrapper">
                    <button class="architecture-dropdown-toggle" type="button" (click)="toggleArchitectureDetails(project.title)" [attr.aria-expanded]="expandedProjects[project.title] || false">
                      Architecture <span class="architecture-dropdown-icon" aria-hidden="true">▼</span>
                    </button>
                  </div>
                }
                <a [href]="project.trialLink" target="_blank" rel="noreferrer">Try it ↗</a>
                <a [href]="project.githubLink" target="_blank" rel="noreferrer">GitHub ↗</a>
                <button type="button" (click)="askAiAboutProject(project)">Ask AI in detail ↗</button>
              </div>
              @if (project.architectureDetails && expandedProjects[project.title]) {
                <div class="architecture-dropdown-panel">
                  <div class="architecture-approach">
                    <p class="architecture-label">Approach</p>
                    <div class="architecture-text">{{ project.architectureDetails.approach }}</div>
                  </div>
                  <div class="architecture-highlights">
                    <p class="architecture-label">Key Highlights</p>
                    @for (highlight of project.architectureDetails.highlights; track highlight.title) {
                      <div class="highlight-item">
                        <h4>{{ highlight.title }}</h4>
                        <p>{{ highlight.description }}</p>
                      </div>
                    }
                  </div>
                </div>
              }
            </article>
          }
        </div>
      }
    </main>
  `,
  styles: [`
    .project-page { margin: 0 auto; max-width: 1176px; min-height: calc(100vh - 150px); padding: 110px 0 130px; }
    .project-page h1 { font-family: 'Space Grotesk', sans-serif; font-size: clamp(55px, 9vw, 112px); letter-spacing: -.07em; line-height: .9; margin: 0 0 35px; max-width: 850px; }
    .project-page h1 em { color: #f45b36; font-style: normal; }
    .project-intro { color: #716f6a; font-size: 16px; line-height: 1.7; margin: 0; max-width: 680px; }
    .project-filter { display: grid; gap: 8px; margin-top: 45px; max-width: 360px; font-size: 12px; font-weight: 700; }
    .project-filter input { background: transparent; border: 1px solid #b9b3aa; color: inherit; font: inherit; padding: 12px; }
    .project-list { border-top: 1px solid #d8d3ca; margin-top: 25px; }
    .project-entry { border-bottom: 1px solid #d8d3ca; padding: 34px 0 42px; }
    .project-entry-header { align-items: flex-start; display: flex; gap: 24px; justify-content: space-between; }
    .project-timeline { color: #f45b36; font-size: 12px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
    .project-created-with { color: #716f6a; font-size: 12px; margin: 14px 0 0; }
    .project-entry h2 { font-family: 'Space Grotesk', sans-serif; font-size: clamp(28px, 4vw, 48px); letter-spacing: -.05em; line-height: 1; margin: 12px 0 0; }
    .project-links { display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-start; margin-top: 30px; align-items: flex-start; position: relative; overflow: visible; }
    .project-links a, .project-links button { background: transparent; border: 0; color: #f45b36; cursor: pointer; font: inherit; font-size: 11px; font-weight: 700; letter-spacing: .1em; padding: 0; text-decoration: none; text-transform: uppercase; }
    .project-links a:hover, .project-links button:hover { color: inherit; }
    .architecture-dropdown-wrapper { position: static; margin-right: auto; }
    .architecture-dropdown-toggle { background: transparent; border: 0; color: #f45b36; cursor: pointer; font: inherit; font-size: 11px; font-weight: 700; letter-spacing: .1em; padding: 0; text-decoration: none; text-transform: uppercase; display: flex; align-items: center; gap: 6px; }
    .architecture-dropdown-toggle:hover { color: inherit; }
    .architecture-dropdown-icon { font-size: 8px; transition: transform .2s ease; display: inline-block; }
    .architecture-dropdown-toggle[aria-expanded="true"] .architecture-dropdown-icon { transform: rotate(180deg); }
    .architecture-dropdown-panel { margin-top: 20px; background: #fafaf8; padding: 24px 20px; border-radius: 4px; box-shadow: 0 4px 12px rgba(0, 0, 0, .08); }
    .architecture-approach { margin-bottom: 16px; }
    .architecture-highlights { margin-top: 14px; }
    .architecture-label { color: #f45b36; font-size: 10px; font-weight: 700; letter-spacing: .12em; margin: 0 0 10px; text-transform: uppercase; }
    .architecture-text { color: #1c1b1a; font-size: 13px; line-height: 1.6; }
    .highlight-item { margin-bottom: 14px; }
    .highlight-item:last-child { margin-bottom: 0; }
    .highlight-item h4 { color: #1c1b1a; font-family: 'Space Grotesk', sans-serif; font-size: 12px; font-weight: 600; margin: 0 0 4px; letter-spacing: .03em; }
    .highlight-item p { color: #1c1b1a; font-size: 12px; line-height: 1.55; margin: 0; }
    .project-photos { display: grid; gap: 14px; grid-auto-columns: calc((100% - 28px) / 3); grid-auto-flow: column; margin-top: 28px; overflow-x: auto; overscroll-behavior-x: contain; padding-bottom: 8px; scroll-snap-type: x proximity; scrollbar-color: #a9a39a transparent; scrollbar-width: thin; }
    .project-photos img { aspect-ratio: auto; background: #f5f0eb; height: auto; object-fit: contain; scroll-snap-align: start; transition: filter .2s ease, box-shadow .2s ease; width: 100%; }
    .project-photos img.inactive-gif { filter: brightness(.78) blur(1px); }
    .project-photos img.active-gif { box-shadow: 0 0 0 2px #f45b36; filter: none; }
    .project-placeholder { grid-auto-columns: 100%; max-width: 760px; }
    .project-sections { display: grid; gap: 22px; grid-template-columns: repeat(3, 1fr); margin-top: 32px; }
    .project-sections section { border-left: 2px solid #f45b36; padding-left: 18px; }
    .project-sections p { color: #f45b36; font-size: 11px; font-weight: 700; letter-spacing: .12em; margin: 0 0 10px; text-transform: uppercase; }
    .project-sections div { color: #1c1b1a; font-size: 15px; line-height: 1.65; }
    .project-load-error { color: #b3261e; margin-top: 50px; }
    :host-context(html[data-theme='night']) .architecture-dropdown-panel { background: #191816; box-shadow: 0 4px 12px rgba(0, 0, 0, .4); }
    :host-context(html[data-theme='night']) .architecture-label { color: #ff8d32; }
    :host-context(html[data-theme='night']) .architecture-text { color: #e4dfd7; }
    :host-context(html[data-theme='night']) .highlight-item h4 { color: #f2efe9; }
    :host-context(html[data-theme='night']) .highlight-item p { color: #e4dfd7; }
    @media (max-width: 800px) {
      .project-page { margin: 0 20px; padding: 75px 0 90px; }
      .project-entry-header { display: block; }
      .project-links { margin-top: 20px; flex-direction: column; align-items: flex-end; }
      .project-photos { grid-auto-columns: min(80%, 360px); }
      .project-placeholder { grid-auto-columns: 100%; }
      .project-sections { grid-template-columns: 1fr; }
    }
  `]
})
export class ProjectListComponent implements AfterViewInit, OnDestroy {
  protected projects: ProjectEntry[] = [];
  protected projectFilter = '';
  protected loadError = '';
  protected mediaLoadError = '';
  protected expandedProjects: { [key: string]: boolean } = {};
  private readonly gifPosters = new Map<string, string>();
  private readonly gifDurations = new Map<string, number>();
  private readonly gifUrls = new Map<string, string>();
  private readonly requestedGifs = new Set<string>();
  private readonly mediaAbort = new AbortController();
  private mediaObserver?: IntersectionObserver;
  private gifPhotos: string[] = [];
  private activeGif = '';
  private hoveredGif = '';
  private gifRotation?: ReturnType<typeof setTimeout>;

  @ViewChildren('projectPhoto', { read: ElementRef })
  private projectPhotoElements!: QueryList<ElementRef<HTMLImageElement>>;

  @ViewChildren('projectGallery', { read: ElementRef })
  private projectGalleries!: QueryList<ElementRef<HTMLElement>>;

  private readonly unregisterTools: Array<() => void>;
  private readonly projectsReady: Promise<void>;

  constructor(browserTools: BrowserTools) {
    this.unregisterTools = [
      browserTools.register({
        name: 'filter_projects',
        description: 'Filter the projects displayed on the current projects page.',
        inputSchema: { type: 'object', properties: { query: { type: 'string', description: 'Search text; empty clears the filter.' } }, required: ['query'], additionalProperties: false },
        execute: input => {
          const query = input['query'];
          if (typeof query !== 'string') {
            throw new Error('Invalid project filter.');
          }
          if (this.loadError || !this.projects.length) {
            throw new Error('Projects are not available yet.');
          }
          this.projectFilter = query.trim();
          return { filter: this.projectFilter, count: this.filteredProjects.length };
        }
      }),
      browserTools.register({
        name: 'scroll_to_project',
        description: 'Scroll to a project on the current projects page.',
        inputSchema: { type: 'object', properties: { project: { type: 'string', description: 'Project title.' } }, required: ['project'], additionalProperties: false },
        execute: async input => {
          await this.projectsReady;
          const query = stringArgument(input, 'project').toLocaleLowerCase();
          const matches = this.projects.filter(project => project.title.toLocaleLowerCase().includes(query));
          if (matches.length !== 1) {
            throw new Error('Please identify exactly one loaded project.');
          }
          this.projectFilter = '';
          await new Promise<void>(resolve => setTimeout(resolve, 0));
          const element = Array.from(document.querySelectorAll<HTMLElement>('.project-entry'))
            .find(item => item.dataset['contextKey'] === matches[0].title);
          if (!element) {
            throw new Error('The project could not be displayed.');
          }
          element.scrollIntoView({ behavior: 'smooth', block: 'start' });
          return { project: matches[0].title };
        }
      })
    ];
    this.projectsReady = this.loadProjects();
  }

  protected get filteredProjects(): ProjectEntry[] {
    const query = this.projectFilter.trim().toLocaleLowerCase();
    return query ? this.projects.filter(project =>
      [project.title, project.tags, project.explanation, project.thoughtProcess, project.resultsSummary]
        .some(value => value.toLocaleLowerCase().includes(query))) : this.projects;
  }

  protected setProjectFilter(event: Event): void {
    if (event.target instanceof HTMLInputElement) {
      this.projectFilter = event.target.value;
    }
  }

  // MARKER: PROJECT_MEDIA_OBSERVER_START - Prepare GIF previews only for nearby galleries
  ngAfterViewInit(): void {
    if (typeof IntersectionObserver !== 'undefined') {
      this.mediaObserver = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            this.mediaObserver?.unobserve(entry.target);
            this.prepareGallery(entry.target);
          }
        }
      }, { rootMargin: '250px' });
    }

    this.observeGalleries();
    this.projectGalleries.changes.subscribe(() => this.observeGalleries());
  }

  ngOnDestroy(): void {
    this.unregisterTools.forEach(unregister => unregister());
    this.mediaObserver?.disconnect();
    this.mediaAbort.abort();
    this.clearGifRotation();
    this.gifUrls.forEach(url => URL.revokeObjectURL(url));
  }

  private observeGalleries(): void {
    for (const gallery of this.projectGalleries) {
      if (this.mediaObserver) {
        this.mediaObserver.observe(gallery.nativeElement);
      } else {
        this.prepareGallery(gallery.nativeElement);
      }
    }
  }

  private prepareGallery(gallery: Element): void {
    gallery.querySelectorAll<HTMLImageElement>('[data-gif-photo]').forEach((image) => {
      const photo = image.getAttribute('data-gif-photo');
      if (photo && !this.requestedGifs.has(photo)) {
        this.requestedGifs.add(photo);
        void this.prepareGif(photo);
      }
    });
  }

  private async prepareGif(photo: string): Promise<void> {
    try {
      const preview = await this.createGifPoster(photo);
      if (this.mediaAbort.signal.aborted) {
        URL.revokeObjectURL(preview.url);
        return;
      }
      this.gifPosters.set(photo, preview.poster);
      this.gifDurations.set(photo, preview.durationMs);
      this.gifUrls.set(photo, preview.url);
      if (!this.activeGif && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        this.activeGif = photo;
        this.scheduleNextGif();
      }
    } catch (error) {
      if (!this.mediaAbort.signal.aborted) {
        console.error(`Animated project preview could not be loaded: ${photo}`, error);
        this.mediaLoadError = 'Some animated project previews could not be loaded.';
      }
    }
  }
  // MARKER: PROJECT_MEDIA_OBSERVER_END

  protected projectPhotoSource(photo: string, placeholder?: string): string | null {
    if (!this.isGif(photo)) {
      return photo;
    }

    if (this.activeGif === photo) {
      return this.gifUrls.get(photo) ?? null;
    }

    return this.gifPosters.get(photo) ?? placeholder ?? null;
  }

  protected isInactiveProjectGif(photo: string): boolean {
    return this.isGif(photo) && this.activeGif !== photo;
  }

  protected isActiveProjectGif(photo: string): boolean {
    return this.isGif(photo) && this.activeGif === photo;
  }

  protected selectProjectGif(photo: string): void {
    if (!this.isGif(photo) || !this.gifDurations.has(photo)) {
      return;
    }

    this.hoveredGif = photo;
    this.activeGif = photo;
    this.clearGifRotation();
  }

  protected resumeProjectGifCycle(): void {
    this.hoveredGif = '';
    this.scheduleNextGif();
  }

  protected askAiAboutProject(project: ProjectEntry): void {
    window.dispatchEvent(new CustomEvent('open-ai-project', {
      detail: {
        prompt: `Tell me in detail about the ${project.title} project, including its timeline, explanation, thought process, implementation decisions, and results.`
      }
    }));
  }

  protected toggleArchitectureDetails(projectTitle: string): void {
    this.expandedProjects[projectTitle] = !this.expandedProjects[projectTitle];
  }

  private async loadProjects(): Promise<void> {
    try {
      const response = await fetch('assets/projects/projects.json', { signal: this.mediaAbort.signal });
      if (!response.ok) {
        this.loadError = 'Projects could not be loaded right now.';
        return;
      }

      const manifest = await response.json() as ProjectManifest;
      this.gifPhotos = Array.from(new Set(
        manifest.projects.flatMap(project => project.photos ?? []).filter(photo => this.isGif(photo))
      ));

      this.projects = manifest.projects;
    } catch (error) {
      if (!this.mediaAbort.signal.aborted) {
        console.error('Projects could not be loaded.', error);
        this.loadError = 'Projects could not be loaded right now.';
      }
    }
  }

  protected isGif(photo: string): boolean {
    return /\.gif$/i.test(photo);
  }

  private scheduleNextGif(): void {
    this.clearGifRotation();
    const readyPhotos = this.gifPhotos.filter(photo => this.gifDurations.has(photo));
    if (!readyPhotos.length || this.hoveredGif || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    const durationMs = this.gifDurations.get(this.activeGif);
    if (durationMs === undefined) {
      throw new Error(`Missing playback duration for animated project image: ${this.activeGif}`);
    }

    this.gifRotation = setTimeout(() => {
      this.gifRotation = undefined;
      const readyPhotos = this.gifPhotos.filter(photo => this.gifDurations.has(photo));
      const currentIndex = readyPhotos.indexOf(this.activeGif);
      this.activeGif = readyPhotos[(currentIndex + 1) % readyPhotos.length];
      this.scrollActiveGifIntoView();
      this.scheduleNextGif();
    }, durationMs);
  }

  private clearGifRotation(): void {
    if (this.gifRotation !== undefined) {
      clearTimeout(this.gifRotation);
      this.gifRotation = undefined;
    }
  }

  private scrollActiveGifIntoView(): void {
    window.setTimeout(() => {
      const activeImage = this.projectPhotoElements.find(
        element => element.nativeElement.getAttribute('data-gif-photo') === this.activeGif
      )?.nativeElement;
      const gallery = activeImage?.parentElement;
      if (!activeImage || !gallery) {
        return;
      }

      const imageBounds = activeImage.getBoundingClientRect();
      const galleryBounds = gallery.getBoundingClientRect();
      const scrollPosition = gallery.scrollLeft + imageBounds.left - galleryBounds.left;
      gallery.scrollLeft = Math.max(0, Math.min(scrollPosition, gallery.scrollWidth - gallery.clientWidth));
    });
  }

  private async createGifPoster(photo: string): Promise<{ poster: string; durationMs: number; url: string }> {
    const response = await fetch(photo, { signal: this.mediaAbort.signal });
    if (!response.ok) {
      throw new Error(`Could not load animated project image: ${photo}`);
    }

    const imageBlob = await response.blob();
    const durationMs = this.readGifDuration(new Uint8Array(await imageBlob.arrayBuffer()));
    const imageUrl = URL.createObjectURL(imageBlob);

    try {
      const poster = await new Promise<string>((resolve, reject) => {
        const image = new Image();
        image.onload = () => {
          try {
            const canvas = document.createElement('canvas');
            canvas.width = image.naturalWidth;
            canvas.height = image.naturalHeight;
            const context = canvas.getContext('2d');
            if (!context) {
              reject(new Error(`Could not create a preview for ${photo}.`));
              return;
            }

            context.drawImage(image, 0, 0);
            image.src = '';
            resolve(canvas.toDataURL('image/png'));
          } catch (error) {
            reject(error);
          }
        };
        image.onerror = () => reject(new Error(`Could not load animated project image: ${photo}`));
        image.src = imageUrl;
      });

      return { poster, durationMs, url: imageUrl };
    } catch (error) {
      URL.revokeObjectURL(imageUrl);
      throw error;
    }
  }

  private readGifDuration(bytes: Uint8Array): number {
    const signature = String.fromCharCode(...bytes.subarray(0, 6));
    if ((signature !== 'GIF87a' && signature !== 'GIF89a') || bytes.length < 13) {
      throw new Error('Invalid GIF header while reading project image duration.');
    }

    let offset = 13;
    const screenPacked = bytes[10];
    if (screenPacked & 0x80) {
      offset += 3 * 2 ** ((screenPacked & 0x07) + 1);
    }

    let durationMs = 0;
    let hasTrailer = false;
    while (offset < bytes.length) {
      const blockType = bytes[offset++];
      if (blockType === 0x3b) {
        hasTrailer = true;
        break;
      }

      if (blockType === 0x21) {
        if (offset >= bytes.length) {
          throw new Error('Truncated GIF extension block.');
        }

        const extensionType = bytes[offset++];
        if (extensionType === 0xf9) {
          if (offset >= bytes.length) {
            throw new Error('Truncated GIF graphics control extension.');
          }

          const blockSize = bytes[offset++];
          if (blockSize !== 4 || offset + blockSize > bytes.length) {
            throw new Error('Invalid GIF graphics control extension.');
          }

          const delay = bytes[offset + 1] | (bytes[offset + 2] << 8);
          durationMs += delay * 10;
          offset += blockSize;
        }

        offset = this.skipGifSubBlocks(bytes, offset);
        continue;
      }

      if (blockType === 0x2c) {
        if (offset + 9 > bytes.length) {
          throw new Error('Truncated GIF image descriptor.');
        }

        const imagePacked = bytes[offset + 8];
        offset += 9;
        if (imagePacked & 0x80) {
          offset += 3 * 2 ** ((imagePacked & 0x07) + 1);
        }

        if (offset >= bytes.length) {
          throw new Error('Truncated GIF image data.');
        }

        offset += 1;
        offset = this.skipGifSubBlocks(bytes, offset);
        continue;
      }

      throw new Error('Unexpected GIF block while reading project image duration.');
    }

    if (!hasTrailer || durationMs <= 0) {
      throw new Error('GIF has no valid playback duration.');
    }

    return durationMs;
  }

  private skipGifSubBlocks(bytes: Uint8Array, offset: number): number {
    while (offset < bytes.length) {
      const blockSize = bytes[offset++];
      if (blockSize === 0) {
        return offset;
      }

      offset += blockSize;
      if (offset > bytes.length) {
        break;
      }
    }

    throw new Error('Truncated GIF data block.');
  }
}

interface HobbyEntry {
  title: string;
  associatedHobby: string;
  act: string;
  process: string;
  results: string;
  photos?: string[];
  resultLinks?: Array<{ label: string; url: string }>;
}

interface HobbyManifest {
  hobbies: HobbyEntry[];
}

@Component({
  selector: 'app-hobby-list',
  standalone: true,
  template: `
    <main class="hobby-page" data-context-category="gallery">
      <p class="eyebrow"><span class="eyebrow-line"></span> Personal practice</p>
      <h1>Hobbies and <em>creative work.</em></h1>
      <p class="hobby-intro">A collection of activities, experiments, and outcomes beyond my professional work.</p>
      @if (loadError) {
        <p class="hobby-load-error">{{ loadError }}</p>
      } @else {
        <nav class="hobby-filters" aria-label="Filter hobbies">
          @for (filter of filters; track filter) {
            <button type="button" [class.active]="selectedHobby === filter" (click)="selectedHobby = filter">{{ filter }}</button>
          }
        </nav>
        <div class="hobby-list">
          @for (hobby of filteredHobbies; track hobby.title) {
            <article class="hobby-entry">
              <p class="hobby-type">{{ hobby.associatedHobby }}</p>
              <h2>{{ hobby.title }}</h2>
              @if (hobby.photos?.length) {
                <div class="hobby-photos">
                  @for (photo of hobby.photos; track photo) {
                    <img [src]="photo" [alt]="hobby.title + ' example'">
                  }
                </div>
              }
              <div class="hobby-sections">
                <section><p>The act</p><div>{{ hobby.act }}</div></section>
                <section><p>The process</p><div>{{ hobby.process }}</div></section>
                <section><p>The results</p><div>{{ hobby.results }}</div></section>
              </div>
              @if (hobby.resultLinks?.length) {
                <div class="hobby-result-links">
                  <span>Results</span>
                  @for (link of hobby.resultLinks; track link.url) {
                    <a [href]="link.url" target="_blank" rel="noreferrer">{{ link.label }} ↗</a>
                  }
                </div>
              }
            </article>
          }
        </div>
      }
    </main>
  `,
  styles: [`
    .hobby-page { margin: 0 auto; max-width: 1176px; min-height: calc(100vh - 150px); padding: 110px 28px 130px; }
    .hobby-page h1 { font-family: 'Space Grotesk', sans-serif; font-size: clamp(55px, 9vw, 112px); letter-spacing: -.07em; line-height: .9; margin: 0 0 35px; max-width: 850px; }
    .hobby-page h1 em { color: #f45b36; font-style: normal; }
    .hobby-intro { color: #716f6a; font-size: 16px; line-height: 1.7; margin: 0; max-width: 680px; }
    .hobby-filters { display: flex; flex-wrap: wrap; gap: 10px; margin: 55px 0 30px; }
    .hobby-filters button { background: transparent; border: 1px solid #d8d3ca; color: #716f6a; cursor: pointer; font: inherit; font-size: 11px; font-weight: 700; letter-spacing: .1em; padding: 10px 13px; text-transform: uppercase; }
    .hobby-filters button.active, .hobby-filters button:hover { background: #1c1b1a; border-color: #1c1b1a; color: #fff; }
    .hobby-list { display: grid; gap: 16px; }
    .hobby-entry { border: 1px solid #d8d3ca; min-width: 0; padding: 34px 32px 42px; }
    .hobby-type { color: #f45b36; font-size: 11px; font-weight: 700; letter-spacing: .12em; margin: 0 0 12px; text-transform: uppercase; }
    .hobby-entry h2 { font-family: 'Space Grotesk', sans-serif; font-size: clamp(30px, 5vw, 58px); letter-spacing: -.06em; line-height: 1; margin: 0; }
    .hobby-photos { display: grid; gap: 14px; grid-template-columns: repeat(3, 1fr); margin-top: 28px; }
    .hobby-photos img { aspect-ratio: 16 / 9; background: #f5f0eb; object-fit: cover; width: 100%; }
    .hobby-sections { display: grid; gap: 22px; grid-template-columns: repeat(3, minmax(0, 1fr)); margin-top: 32px; }
    .hobby-sections section { border-left: 2px solid #f45b36; padding-left: 18px; }
    .hobby-sections p, .hobby-result-links span { color: #f45b36; font-size: 11px; font-weight: 700; letter-spacing: .12em; margin: 0 0 10px; text-transform: uppercase; }
    .hobby-sections div { color: #1c1b1a; font-size: 15px; line-height: 1.65; overflow-wrap: anywhere; }
    .hobby-result-links { align-items: baseline; display: flex; flex-wrap: wrap; gap: 18px; margin-top: 30px; }
    .hobby-result-links a { color: #f45b36; font-size: 11px; font-weight: 700; letter-spacing: .1em; text-decoration: none; text-transform: uppercase; }
    .hobby-result-links a:hover { color: inherit; }
    .hobby-load-error { color: #b3261e; margin-top: 50px; }
    @media (max-width: 800px) {
      .hobby-page { margin: 0; padding: 75px 20px 90px; }
      .hobby-entry { padding: 28px 20px 32px; }
      .hobby-photos, .hobby-sections { grid-template-columns: 1fr; }
    }
  `]
})
export class HobbyListComponent implements OnDestroy {
  protected hobbies: HobbyEntry[] = [];
  protected selectedHobby = 'All';
  protected loadError = '';

  protected get filters(): string[] {
    return ['All', ...new Set(this.hobbies.map((hobby) => hobby.associatedHobby))];
  }

  protected get filteredHobbies(): HobbyEntry[] {
    return this.selectedHobby === 'All'
      ? this.hobbies
      : this.hobbies.filter((hobby) => hobby.associatedHobby === this.selectedHobby);
  }

  private readonly unregisterTool: () => void;

  constructor(browserTools: BrowserTools) {
    this.unregisterTool = browserTools.register({
      name: 'filter_hobbies',
      description: 'Select an existing hobby category on the hobbies page.',
      inputSchema: { type: 'object', properties: { category: { type: 'string', description: 'Hobby category, or All.' } }, required: ['category'], additionalProperties: false },
      execute: input => {
        const category = stringArgument(input, 'category');
        const selected = this.filters.find(filter => filter.toLocaleLowerCase() === category.toLocaleLowerCase());
        if (!selected || (selected === 'All' && !this.hobbies.length)) {
          throw new Error('Hobby category is unavailable.');
        }
        this.selectedHobby = selected;
        return { category: selected, count: this.filteredHobbies.length };
      }
    });
    void this.loadHobbies();
  }

  ngOnDestroy(): void {
    this.unregisterTool();
  }

  private async loadHobbies(): Promise<void> {
    try {
      const response = await fetch('assets/hobbies/hobbies.json');
      if (!response.ok) {
        this.loadError = 'Hobbies could not be loaded right now.';
        return;
      }

      const manifest = await response.json() as HobbyManifest;
      this.hobbies = manifest.hobbies;
    } catch {
      this.loadError = 'Hobbies could not be loaded right now.';
    }
  }
}

interface ShayariEntry {
  text: string;
  date: string;
}

interface ShayariCard extends ShayariEntry {
  columns: number;
  size: 'short' | 'medium' | 'long';
  accent: 'orange' | 'ink' | 'sand' | 'rose';
}

interface RecaptchaEnterprise {
  ready(callback: () => void): void;
  execute(siteKey: string, options: { action: string }): Promise<string>;
}

declare global {
  interface Window {
    grecaptcha?: { enterprise?: RecaptchaEnterprise };
  }
}

const recaptchaSiteKey = '6LcEODUuAAAAAOltRtSI5hDjxPhK_KM7ELXXz10Q';
const recaptchaAction = 'login';

function loadRecaptcha(): Promise<RecaptchaEnterprise> {
  return new Promise((resolve, reject) => {
    let script: HTMLScriptElement | undefined;
    const timer = window.setTimeout(() => {
      script?.remove();
      reject(new Error('reCAPTCHA did not load in time.'));
    }, 15000);
    const ready = () => {
      const recaptcha = window.grecaptcha?.enterprise;
      if (!recaptcha) {
        window.clearTimeout(timer);
        script?.remove();
        reject(new Error('reCAPTCHA is unavailable.'));
        return;
      }
      recaptcha.ready(() => {
        window.clearTimeout(timer);
        resolve(recaptcha);
      });
    };
    if (window.grecaptcha?.enterprise) {
      ready();
    } else {
      script = document.createElement('script');
      setTrustedScriptUrl(
        script,
        `https://www.google.com/recaptcha/enterprise.js?render=${encodeURIComponent(recaptchaSiteKey)}&trustedtypes=true`
      );
      script.async = true;
      script.onload = ready;
      script.onerror = () => {
        window.clearTimeout(timer);
        script?.remove();
        reject(new Error('Could not load reCAPTCHA.'));
      };
      document.head.appendChild(script);
    }
  });
}

function executeRecaptcha(recaptcha: RecaptchaEnterprise): Promise<string> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('reCAPTCHA verification timed out.')), 15000);
    recaptcha.execute(recaptchaSiteKey, { action: recaptchaAction }).then(
      (token) => { window.clearTimeout(timer); resolve(token); },
      (error: unknown) => { window.clearTimeout(timer); reject(error); }
    );
  });
}

interface VerificationPrompt {
  eyebrow: string;
  title: string;
  accent: string;
  description: string;
  trigger: string;
}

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
      const response = await fetch('assets/verification/prompts.json', { cache: 'no-cache' });
      if (!response.ok) {
        throw new Error(`Verification prompts returned HTTP ${response.status}.`);
      }
      const data: unknown = await response.json();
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
      console.error('Could not load verification prompt.', error);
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
      console.error('Could not load Google Sign-In.', error);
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
        const profileResponse = await fetch('assets/profile/profile.json', { signal: controller.signal });
        if (!profileResponse.ok) {
          throw new Error(`Could not load API configuration (HTTP ${profileResponse.status}).`);
        }
        const profile: Pick<ProfileManifest, 'intelliChatEndpoint'> = await profileResponse.json();
        const endpoint = new URL('/auth/google/verify', profile.intelliChatEndpoint);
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
      console.error('Could not verify Google Sign-In.', error);
      this.verificationError = 'Verification is unavailable right now. Please try again later.';
    } finally {
      this.verifying = false;
    }
  }
}

function shayariDateValue(date: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error(`Invalid shayari date: ${date}`);
  }
  const timestamp = Date.parse(`${date}T00:00:00Z`);
  const parsed = new Date(timestamp);
  if (!Number.isFinite(timestamp) || parsed.toISOString().slice(0, 10) !== date || date.startsWith('0000-')) {
    throw new Error(`Invalid shayari date: ${date}`);
  }
  return timestamp;
}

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
      const profileResponse = await fetch('assets/profile/profile.json', { signal: controller.signal });
      if (!profileResponse.ok) {
        throw new Error(`Could not load API configuration (HTTP ${profileResponse.status}).`);
      }
      const profile: Pick<ProfileManifest, 'intelliChatEndpoint'> = await profileResponse.json();
      const endpoint = new URL('/shayari', profile.intelliChatEndpoint);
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
      console.error('Could not load shayari.', error);
      this.loadError = 'Shayari could not be loaded right now.';
    } finally {
      if (this.loadController === controller) {
        this.loadingShayari = false;
        this.loadController = undefined;
      }
    }
  }
}

interface ExperienceEntry {
  period: string;
  firm: string;
  role: string;
  location: string;
  summary: string;
  projects: Array<{ title: string; details: Array<{ text: string; metric?: string; suffix?: string }> }>;
  qualitativeAssessment?: string[];
  recommendations?: Array<{ name: string; relation: string; linkedin: string; comment: string }>;
}

interface ExperienceManifest {
  experience: ExperienceEntry[];
}

@Component({
  selector: 'app-home-route',
  standalone: true,
  template: ''
})
export class HomeRouteComponent {}

interface EssayIndexItem {
  slug: string;
  category: string;
  title: string;
  summary: string;
  author: string;
  publishedAt: string;
  file: string | null;
  timeZone?: string;
}

interface EssayContent extends EssayIndexItem {
  body: string;
}

interface EssayApiResponse extends EssayIndexItem {
  html: string;
  proof: unknown;
  updatedAt?: string;
  updatedTimeZone?: string;
}

function isEssayIndexItem(value: unknown): value is EssayIndexItem {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const essay = value as Record<string, unknown>;
  return typeof essay['slug'] === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(essay['slug']) &&
    ['category', 'title', 'author'].every((field) =>
      typeof essay[field] === 'string' && Boolean(essay[field].trim())
    ) && typeof essay['summary'] === 'string' &&
    typeof essay['publishedAt'] === 'string' && Number.isFinite(Date.parse(essay['publishedAt'])) &&
    'file' in essay && (essay['file'] === null || typeof essay['file'] === 'string') &&
    (!('timeZone' in essay) || typeof essay['timeZone'] === 'string');
}

function isEssayApiResponse(value: unknown): value is EssayApiResponse {
  if (!isEssayIndexItem(value)) {
    return false;
  }
  return 'html' in value && typeof value.html === 'string' &&
    'proof' in value && typeof value.proof === 'object' && value.proof !== null && !Array.isArray(value.proof);
}

function isEssayListResponse(value: unknown): value is { essays: EssayIndexItem[] } {
  if (!value || typeof value !== 'object' || !('essays' in value) || !Array.isArray(value.essays)) {
    return false;
  }
  return value.essays.every(isEssayIndexItem);
}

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
      const response = await fetch('assets/essays/essays.json');
      if (!response.ok) {
        throw new Error(`Essay index returned HTTP ${response.status}.`);
      }
      const manifest: unknown = await response.json();
      if (!manifest || typeof manifest !== 'object' || !('essays' in manifest) ||
          !Array.isArray(manifest.essays) || !manifest.essays.every(isEssayIndexItem)) {
        throw new Error('Essay index has an invalid shape.');
      }
      this.defaultEssays = manifest.essays;
      this.refreshList();
    } catch (error: unknown) {
      if (!this.destroyed) {
        console.error('Could not load the public essay index.', error);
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
      const profileResponse = await fetch('assets/profile/profile.json', { signal: controller.signal });
      if (!profileResponse.ok) {
        throw new Error(`Could not load API configuration (HTTP ${profileResponse.status}).`);
      }
      const profile: unknown = await profileResponse.json();
      if (!profile || typeof profile !== 'object' || !('intelliChatEndpoint' in profile) ||
          typeof profile.intelliChatEndpoint !== 'string') {
        throw new Error('Invalid API configuration.');
      }
      const response = await fetch(new URL('/essays/list', profile.intelliChatEndpoint), {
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
        console.error('Could not load authenticated essays.', error);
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

@Component({
  selector: 'app-essay-editor-outlet',
  standalone: true,
  template: `
    <ng-container #editorOutlet></ng-container>
    @if (loadError) {
      <p class="essay-load-error" role="alert">{{ loadError }}</p>
    }
  `
})
export class EssayEditorOutletComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input() essay: EssayEditorRecord | null = null;
  @Output() readonly saved = new EventEmitter<EssayEditorSavedEvent>();
  @Output() readonly cancelled = new EventEmitter<void>();
  @ViewChild('editorOutlet', { read: ViewContainerRef }) private editorOutlet!: ViewContainerRef;
  protected loadError = '';
  private editorRef?: ComponentRef<EssayEditorComponent>;
  private subscriptions = new Subscription();
  private destroyed = false;

  ngAfterViewInit(): void {
    void this.loadEditor();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['essay']) {
      this.editorRef?.setInput('essay', this.essay);
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.subscriptions.unsubscribe();
  }

  private async loadEditor(): Promise<void> {
    try {
      const { EssayEditorComponent } = await import('./essay-editor.component');
      if (this.destroyed) {
        return;
      }
      this.editorRef = this.editorOutlet.createComponent(EssayEditorComponent);
      this.editorRef.setInput('essay', this.essay);
      this.subscriptions.add(this.editorRef.instance.saved.subscribe((result) => this.saved.emit(result)));
      this.subscriptions.add(this.editorRef.instance.cancelled.subscribe(() => this.cancelled.emit()));
    } catch (error: unknown) {
      if (!this.destroyed) {
        console.error('The essay editor could not be loaded.', error);
        this.loadError = 'The essay editor could not be loaded. Please try again.';
      }
    }
  }
}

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

      const profileResponse = await fetch('assets/profile/profile.json', { signal: controller.signal });
      if (!profileResponse.ok) {
        throw new Error(`Could not load API configuration (HTTP ${profileResponse.status}).`);
      }
      const profile: Pick<ProfileManifest, 'intelliChatEndpoint'> = await profileResponse.json();
      const endpoint = new URL('/essays', profile.intelliChatEndpoint);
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
        console.error('Could not load essay.', error);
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

@Component({
  selector: 'app-dummy-page',
  standalone: true,
  imports: [FormsModule, VerificationDialogComponent],
  template: `
    <main class="dummy-page" [attr.data-context-category]="content.contextCategory ?? null">
      <p class="eyebrow"><span class="eyebrow-line"></span> {{ content.eyebrow }}</p>
      <h1>{{ content.title }} <em>{{ content.accent }}</em></h1>
      @if (content.biography) {
        <div class="profile-photo-wrap" [style.--vignette-strength]="vignetteStrength">
          <img class="profile-photo" src="assets/Me.jpg" alt="Aditya Pokharkar">
          <div class="profile-vignette" aria-hidden="true"></div>
          @if (content.biography) {
            <div class="biography-overlay" [style.opacity]="overlayOpacity">
              <p class="biography-overlay-label">Autobiography</p>
              <p>{{ content.biography }}</p>
            </div>
          }
          @if (profile) {
            <div class="profile-overlay" [style.opacity]="toolkitOpacity">
              <p><strong>Toolkit</strong>{{ profile.toolkit.join(', ') }}.</p>
              <p><strong>Interests</strong>{{ profile.interests.join(', ') }}.</p>
            </div>
          }
        </div>
      }

      @if (content.experienceSource && experience.length) {
        <section class="experience-block">
          <p class="story-label">Experience</p>
          <div class="experience-list">
            @for (firm of experience; track firm.firm) {
              <article class="experience-firm" data-context-category="experience" [attr.data-context-key]="firm.firm">
                <div class="experience-firm-header">
                  <div>
                    <span class="experience-period">{{ firm.period }}</span>
                    <h2>{{ firm.firm }}</h2>
                    <p class="experience-role">{{ firm.role }} · {{ firm.location }}</p>
                  </div>
                </div>
                <p class="experience-summary">{{ firm.summary }}</p>
                <section class="experience-qualitative">
                  <div class="experience-qualitative-header">
                    <div>
                      <p class="experience-qualitative-label">Qualitative assessment</p>
                      <p class="experience-qualitative-disclaimer">AI-generated from the experience details shown. Review for accuracy.</p>
                    </div>
                    <button
                      class="experience-reload-button"
                      type="button"
                      [disabled]="qualitativeAssessmentLoading === firm.firm"
                      [attr.aria-busy]="qualitativeAssessmentLoading === firm.firm"
                      (click)="reloadQualitativeAssessment(firm)"
                      title="Generate an updated AI assessment from this experience."
                      aria-label="Reload AI assessment">
                      {{ qualitativeAssessmentLoading === firm.firm ? 'Generating...' : 'Reload AI assessment' }}
                    </button>
                  </div>
                  @if (qualitativeAssessmentErrors[firm.firm]) {
                    <p class="experience-assessment-error" role="alert">{{ qualitativeAssessmentErrors[firm.firm] }}</p>
                  }
                  @if (firm.qualitativeAssessment?.length) {
                    <ul>
                      @for (detail of firm.qualitativeAssessment; track $index) {
                        <li>{{ detail }}</li>
                      }
                    </ul>
                  } @else if (qualitativeAssessmentLoading === firm.firm) {
                    <p class="experience-assessment-status" aria-live="polite">Generating an assessment...</p>
                  } @else {
                    <p class="experience-assessment-status">No assessment is available yet. Select “Reload AI assessment” to generate one.</p>
                  }
                </section>
                @if (firm.recommendations?.length) {
                  <details class="experience-recommendations">
                    <summary>Recommendations <span aria-hidden="true">+</span></summary>
                    <div class="recommendation-list">
                      @for (recommendation of firm.recommendations; track recommendation.name) {
                        <blockquote class="recommendation">
                          <p class="recommendation-comment">“{{ recommendation.comment }}”</p>
                          <footer><a [href]="recommendation.linkedin" target="_blank" rel="noreferrer">{{ recommendation.name }}</a><span>{{ recommendation.relation }}</span></footer>
                        </blockquote>
                      }
                    </div>
                  </details>
                }
                <div class="experience-projects">
                  @for (project of firm.projects; track project.title) {
                    <details class="experience-project">
                      <summary>
                        <span class="experience-project-label">Project</span>
                        <span class="experience-project-title">{{ project.title }}</span>
                        <span class="experience-project-toggle" aria-hidden="true">+</span>
                      </summary>
                      <ul>
                        @for (detail of project.details; track detail) {
                          <li>{{ detail.text }} @if (detail.metric) { <strong class="experience-metric">{{ detail.metric }}</strong> }{{ detail.suffix }}</li>
                        }
                      </ul>
                    </details>
                  }
                </div>
              </article>
            }
          </div>
        </section>
      }
      @if (experienceLoadError) {
        <p class="experience-load-error">{{ experienceLoadError }}</p>
      }

      @if (content.educationSource && education.length) {
        <section class="education-block" data-context-category="education">
          <p class="story-label">Education</p>
          <div class="education-list">
            @for (item of education; track item.period) {
              <article class="education-item">
                <span class="education-period">{{ item.period }}</span>
                <h2>{{ item.title }}</h2>
                <p>{{ item.detail }} @if (item.metric) { <strong class="education-metric">{{ item.metric }}</strong> }</p>

                @if (item.grades?.length) {
                  <div class="grades-table-wrap">
                    <table class="grades-table">
                      <tbody>
                        <tr class="grades-row semesters">
                          @for (grade of item.grades; track grade.semester) {
                            <th>{{ grade.semester }}</th>
                          }
                        </tr>
                        <tr class="grades-row values">
                          @for (grade of item.grades; track grade.semester) {
                            <td>{{ grade.sgpa }}</td>
                          }
                        </tr>
                      </tbody>
                    </table>
                  </div>
                }

                @if (item.achievements) {
                  <div class="education-achievements">
                    <p class="education-achievements-label">College achievements</p>
                    <ul>
                      @for (achievement of item.achievements; track $index) {
                        <li>{{ achievement.text }} @if (achievement.metric) { <strong class="education-metric">{{ achievement.metric }}</strong> }{{ achievement.suffix }}</li>
                      }
                    </ul>
                  </div>
                }
              </article>
            }
          </div>
        </section>
      }
      @if (educationLoadError) {
        <p class="education-load-error">{{ educationLoadError }}</p>
      }

      @if (content.whereToNext) {
        <section class="next-block">
          <p class="story-label">Where to next</p>
          <p class="next-copy">{{ content.whereToNext }}</p>
          @if (content.nextLinks?.length) {
            <nav class="next-links" aria-label="Explore more">
              @for (link of content.nextLinks; track link.href) {
                <a [href]="link.href">{{ link.label }} <span aria-hidden="true">↗</span></a>
              }
            </nav>
          }
        </section>
      }

      @if (content.reminder) {
        <section class="next-block links-reminder">
            <p class="story-label">A small reminder</p>
            <p class="next-copy">{{ content.reminder }}</p>
            @if (content.reminderLink) {
              <nav class="next-links" aria-label="Contact">
                <a [href]="content.reminderLink.href">{{ content.reminderLink.label }} <span aria-hidden="true">↗</span></a>
              </nav>
            }
        </section>
      }
      @if (pageCards.length) {
        <div class="dummy-grid">
          @for (card of pageCards; track card.title) {
            <article class="dummy-card">
              <h2>{{ card.title }}</h2>
              <p>{{ card.description }}</p>
            </article>
          }
        </div>
      }
      @if (links.length) {
        <div class="dummy-grid">
            @for (card of links; track card.title) {
              <article class="dummy-card">
                @if (card.requiresReveal) {
                  <h2><button class="dummy-card-link dummy-card-button" type="button" (click)="openPhoneDialog(card.requiresOAuth)">Phone <span aria-hidden="true">↗</span></button></h2>
                } @else if (card.href) {
                  <h2><a class="dummy-card-link" [href]="card.href" target="_blank" rel="noreferrer" (click)="requireOAuth($event, card.requiresOAuth)">{{ card.title }} <span aria-hidden="true">↗</span></a></h2>
                } @else {
                  <h2>{{ card.title }}</h2>
                }
                <p>{{ card.description }}</p>
              </article>
              }
        </div>
      }
    </main>
    @if (showLinksVerification) {
      <app-verification-dialog context="links" />
    }
    @if (phoneDialogOpen) {
      <div class="phone-dialog-backdrop" role="presentation" (click)="closePhoneDialog()">
        <section class="phone-dialog" role="dialog" aria-modal="true" aria-labelledby="phone-dialog-title" (click)="$event.stopPropagation()">
          <button class="phone-dialog-close" type="button" (click)="closePhoneDialog()" aria-label="Close phone request dialog">×</button>
          @if (!phoneRevealed) {
            <p class="eyebrow"><span class="eyebrow-line"></span> Before we connect</p>
            <h2 id="phone-dialog-title">Tell me a little<br><em>about the call.</em></h2>
            <p class="phone-dialog-copy">Share your purpose and callback number. The request will be saved in this browser before my phone number is revealed.</p>
            <form (ngSubmit)="submitPhoneRequest()">
              <label>
                Purpose of the call
                <textarea name="purpose" [(ngModel)]="phonePurpose" required rows="3" placeholder="What would you like to discuss?"></textarea>
              </label>
              <label>
                Your phone number
                <input name="callbackNumber" [(ngModel)]="callbackNumber" required type="tel" placeholder="+91 ...">
              </label>
              @if (phoneError) {
                <p class="phone-error">{{ phoneError }}</p>
              }
              <button class="button button-dark" type="submit">Send request & reveal <span aria-hidden="true">↗</span></button>
            </form>
          } @else {
            <p class="eyebrow"><span class="eyebrow-line"></span> Request prepared</p>
            <h2 id="phone-dialog-title">Here is my<br><em>number.</em></h2>
            <p class="revealed-phone"><a [href]="'tel:' + (profile?.phone ?? '')">{{ profile?.phone }}</a></p>
            <p class="phone-dialog-copy">Your request was saved locally in this browser. A server would be needed to send it to Aditya automatically.</p>
            <button class="button button-dark" type="button" (click)="closePhoneDialog()">Done <span aria-hidden="true">×</span></button>
          }
        </section>
      </div>
    }
  `,
  styles: [`
    .dummy-page { margin: 0 auto; max-width: 1176px; min-height: calc(100vh - 150px); padding: 110px 28px 130px; }
    .eyebrow { align-items: center; color: #716f6a; display: flex; font-size: 11px; font-weight: 700; gap: 12px; letter-spacing: .12em; margin: 0 0 28px; text-transform: uppercase; }
    .eyebrow-line { background: #f45b36; display: inline-block; height: 1px; width: 26px; }
    .dummy-page h1 { font-family: 'Space Grotesk', sans-serif; font-size: clamp(55px, 9vw, 112px); letter-spacing: -.07em; line-height: .9; margin: 0 0 35px; max-width: 850px; }
    .dummy-page h1 em { color: #f45b36; font-style: normal; }
    .profile-photo-wrap { --vignette-strength: .08; margin: 42px calc((1176px - 100vw) / 2) 0; position: relative; }
    .profile-photo { display: block; height: auto; width: 100%; }
    .profile-vignette { background: radial-gradient(ellipse at center, transparent 32%, rgba(0, 0, 0, var(--vignette-strength)) 100%); inset: 0; pointer-events: none; position: absolute; }
    .profile-overlay, .biography-overlay { background: #1c1b1af2; color: #fff; position: absolute; transition: opacity .15s ease-out; width: 40%; z-index: 2; }
    .profile-overlay { align-content: center; bottom: 24px; display: grid; gap: 18px; min-height: 220px; padding: 24px; right: 24px; text-align: right; }
    .profile-overlay p { font-size: 13px; line-height: 1.55; margin: 0; }
    .profile-overlay strong { color: #f45b36; display: block; font-size: 11px; letter-spacing: .12em; margin-bottom: 5px; text-transform: uppercase; }
    .biography-overlay { left: 24px; padding: 24px; top: 24px; }
    .biography-overlay p { font-size: 14px; line-height: 1.6; margin: 0; }
    .biography-overlay-label { color: #f45b36; font-size: 11px !important; font-weight: 700; letter-spacing: .12em; margin-bottom: 10px !important; text-transform: uppercase; }
    .story-block, .education-block { border-top: 1px solid #d8d3ca; margin-top: 50px; padding-top: 28px; }
    .experience-block { border-top: 1px solid #d8d3ca; margin-top: 50px; padding-top: 28px; }
    .experience-list { display: grid; gap: 24px; margin-top: 24px; }
    .experience-firm { border: 1px solid #d8d3ca; padding: 28px; }
    .experience-period { color: #f45b36; display: inline-block; font-size: 12px; font-weight: 700; letter-spacing: .08em; margin-bottom: 10px; text-transform: uppercase; }
    .experience-firm h2 { font-family: 'Space Grotesk', sans-serif; font-size: clamp(28px, 4vw, 44px); letter-spacing: -.05em; line-height: 1; margin: 0 0 8px; }
    .experience-role, .experience-summary { color: #716f6a; font-size: 15px; line-height: 1.6; margin: 0; }
    .experience-summary { color: #1c1b1a; margin-top: 20px; max-width: 850px; }
    .experience-qualitative { background: #fffaf7; border: 1px solid #e7dfd7; margin-top: 24px; padding: 20px 22px; }
    .experience-qualitative-header { align-items: flex-start; display: flex; gap: 22px; justify-content: space-between; }
    .experience-qualitative-label { color: #f45b36; font-size: 11px; font-weight: 700; letter-spacing: .12em; margin: 0 0 10px; text-transform: uppercase; }
    .experience-qualitative-disclaimer { color: #716f6a; font-size: 12px; line-height: 1.5; margin: 0; max-width: 650px; }
    .experience-reload-button { background: transparent; border: 1px solid #d8d3ca; color: #716f6a; cursor: pointer; flex: 0 0 auto; font: inherit; font-size: 10px; font-weight: 700; letter-spacing: .08em; padding: 9px 11px; text-transform: uppercase; }
    .experience-reload-button:hover { border-color: #f45b36; color: #f45b36; }
    .experience-reload-button:disabled { cursor: wait; opacity: .6; }
    .experience-assessment-error { color: #bd3c23; font-size: 12px; line-height: 1.5; margin: 0 0 12px; }
    .experience-assessment-status { color: #716f6a; font-size: 13px; line-height: 1.5; margin: 0; }
    .experience-qualitative ul { display: grid; gap: 8px; margin: 0; padding-left: 18px; }
    .experience-qualitative li { color: #716f6a; font-size: 14px; line-height: 1.6; padding-left: 4px; }
    .experience-recommendations { border-top: 1px solid #e7dfd7; margin-top: 28px; padding-top: 18px; }
    .experience-recommendations summary { color: #f45b36; cursor: pointer; font-size: 11px; font-weight: 700; letter-spacing: .12em; list-style: none; text-transform: uppercase; }
    .experience-recommendations summary::-webkit-details-marker { display: none; }
    .experience-recommendations summary span { float: right; font-size: 18px; font-weight: 400; line-height: .6; }
    .experience-recommendations[open] summary span { transform: rotate(45deg); }
    .recommendation-list { display: grid; gap: 16px; margin-top: 18px; }
    .recommendation { border-left: 2px solid #f45b36; margin: 0; padding: 4px 0 4px 18px; }
    .recommendation-comment { color: #1c1b1a; font-size: 15px; line-height: 1.65; margin: 0 0 10px; }
    .recommendation footer { align-items: baseline; display: flex; flex-wrap: wrap; gap: 10px; }
    .recommendation footer a { color: #1c1b1a; font-size: 13px; font-weight: 700; text-decoration: none; }
    .recommendation footer a:hover { color: #f45b36; }
    .recommendation footer span { color: #716f6a; font-size: 12px; }
    .experience-projects { display: grid; gap: 18px; margin-top: 28px; }
    .experience-project { border-left: 2px solid #f45b36; padding: 4px 0 4px 20px; }
    .experience-project summary { cursor: pointer; list-style: none; padding-right: 28px; position: relative; }
    .experience-project summary::-webkit-details-marker { display: none; }
    .experience-project-label { color: #f45b36; display: block; font-size: 11px; font-weight: 700; letter-spacing: .12em; margin: 0 0 8px; text-transform: uppercase; }
    .experience-project-title { display: block; font-family: 'Space Grotesk', sans-serif; font-size: 24px; letter-spacing: -.04em; }
    .experience-project-toggle { color: #f45b36; font-size: 22px; font-weight: 400; position: absolute; right: 0; top: 14px; }
    .experience-project[open] .experience-project-toggle { transform: rotate(45deg); }
    .experience-project ul { display: grid; gap: 8px; margin: 18px 0 0; padding-left: 18px; }
    .experience-project li { color: #1c1b1a; font-size: 15px; line-height: 1.6; padding-left: 4px; }
    .experience-metric { color: #1c1b1a; font-weight: 800; }
    .experience-project:hover .experience-metric { color: #f45b36; }
    .experience-load-error { color: #b3261e; margin-top: 28px; }
    .education-load-error { color: #b3261e; margin-top: 28px; }
    .story-label { color: #f45b36; font-size: 11px; font-weight: 700; letter-spacing: .12em; margin: 0 0 18px; text-transform: uppercase; }
    .story-copy { color: #1c1b1a; font-size: clamp(16px, 1.35vw, 20px); line-height: 1.7; margin: 0; max-width: 820px; }
    .compact-profile { display: grid; gap: 7px; margin: 0 0 34px auto; max-width: 650px; text-align: center; }
    .compact-profile p { color: #716f6a; display: grid; font-size: 13px; grid-template-columns: 1fr auto; line-height: 1.55; margin: 0; text-align: right; }
    .compact-profile strong { color: #f45b36; font-size: 11px; letter-spacing: .1em; margin-left: 8px; text-transform: uppercase; }
    .education-list { display: grid; gap: 20px; margin-top: 24px; }
    .education-item { border: 1px solid #d8d3ca; padding: 24px 26px; transition: background-color .2s ease, border-color .2s ease, box-shadow .2s ease; }
    .education-item:hover { background: #fffaf7; border-color: #f45b36; box-shadow: 0 16px 34px rgba(244, 91, 54, 0.1); }
    .education-period { color: #f45b36; display: inline-block; font-size: 12px; font-weight: 700; letter-spacing: .08em; margin-bottom: 10px; text-transform: uppercase; }
    .education-item h2 { font-family: 'Space Grotesk', sans-serif; font-size: 26px; letter-spacing: -.04em; margin: 0 0 10px; }
    .education-item p { color: #716f6a; font-size: 15px; line-height: 1.6; margin: 0; }
    .education-metric { color: #1c1b1a; font-weight: 800; }
    .education-item:hover .education-metric { color: #f45b36; }
    .education-achievements { border-left: 2px solid #f45b36; margin-top: 24px; padding-left: 16px; }
    .education-achievements-label { color: #f45b36 !important; font-size: 11px !important; font-weight: 700; letter-spacing: .12em; margin-bottom: 8px !important; text-transform: uppercase; }
    .education-achievements ul { display: grid; gap: 8px; margin: 0; padding-left: 18px; }
    .education-achievements li { color: #1c1b1a; font-size: 15px; line-height: 1.6; padding-left: 4px; }
    .next-block { border-top: 1px solid #d8d3ca; margin-top: 70px; padding-top: 28px; }
    .next-copy { color: #1c1b1a; font-size: clamp(16px, 1.35vw, 20px); line-height: 1.7; margin: 0 0 0 32px; max-width: 900px; }
    .next-links { display: flex; flex-wrap: wrap; gap: 24px; margin: 24px 0 0 32px; }
    .next-links a { color: #f45b36; font-size: 12px; font-weight: 700; letter-spacing: .1em; text-decoration: none; text-transform: uppercase; }
    .next-links a:hover { color: inherit; }
    .grades-table-wrap { margin-top: 18px; overflow-x: auto; overscroll-behavior: contain; touch-action: pan-x; -webkit-overflow-scrolling: touch; }
    .grades-table {
      background: linear-gradient(180deg, #fffaf7 0%, #fff 100%);
      border: 1px solid #e7dfd7;
      border-collapse: separate;
      border-spacing: 0;
      box-shadow: 0 14px 34px rgba(28, 27, 26, 0.04);
      min-width: 560px;
      width: 100%;
    }
    .grades-table th, .grades-table td {
      border: 1px solid #e7dfd7;
      padding: 14px 16px;
      text-align: center;
      white-space: nowrap;
    }
    .grades-table .semesters th {
      background: #f5f0eb;
      color: #1c1b1a;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: .12em;
      text-transform: uppercase;
    }
    .grades-table .values td {
      color: #f45b36;
      font-size: 15px;
      font-weight: 700;
    }
    .dummy-grid { display: grid; gap: 16px; grid-template-columns: repeat(2, minmax(0, 1fr)); margin: 85px 0 45px; }
    .dummy-card { border: 1px solid #d8d3ca; min-height: 210px; min-width: 0; padding: 28px 32px; }
    .dummy-card:nth-child(odd), .dummy-card:nth-child(even) { border-right: 1px solid #d8d3ca; padding-left: 32px; padding-right: 32px; }
    .button { align-items: center; display: inline-flex; font-size: 13px; font-weight: 700; gap: 28px; padding: 16px 20px; }
    .button-dark { background: #1c1b1a; color: #fff; }
    .dummy-card h2 { font-family: 'Space Grotesk', sans-serif; font-size: 27px; letter-spacing: -.04em; margin: 35px 0 12px; }
    .dummy-card p { color: #716f6a; font-size: 14px; line-height: 1.6; max-width: 400px; overflow-wrap: anywhere; }
    @media (max-width: 800px) {
      .dummy-page { margin: 0; padding: 75px 20px 90px; }
      .education-item { min-width: 0; }
      .grades-table-wrap { max-width: 100%; }
      .profile-photo-wrap { margin: 28px 0 0; }
      .profile-vignette { display: none; }
      .biography-overlay {
        background: transparent;
        border-top: 1px solid #d8d3ca;
        color: #1c1b1a;
        left: auto;
        margin-top: 40px;
        opacity: 1 !important;
        padding: 28px 0 0;
        position: static;
        right: auto;
        top: auto;
        bottom: auto;
        transition: none;
        width: 100%;
        z-index: auto;
      }
      .biography-overlay-label {
        color: #f45b36;
        font-size: 11px !important;
        font-weight: 700;
        letter-spacing: .12em;
        margin-bottom: 16px !important;
        text-transform: uppercase;
      }
      .biography-overlay p {
        color: #1c1b1a;
        font-size: 15px;
        line-height: 1.65;
        margin: 0;
      }
      .profile-overlay {
        align-content: stretch;
        background: transparent;
        border-top: 1px solid #d8d3ca;
        bottom: auto;
        color: #1c1b1a;
        display: grid;
        gap: 24px;
        left: auto;
        margin-top: 40px;
        min-height: 0;
        opacity: 1 !important;
        padding: 28px 0 0;
        position: static;
        right: auto;
        text-align: left;
        top: auto;
        transition: none;
        width: 100%;
        z-index: auto;
      }
      .profile-overlay p {
        color: #716f6a;
        font-size: 15px;
        line-height: 1.65;
        margin: 0;
      }
      .profile-overlay strong {
        color: #f45b36;
        display: block;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: .12em;
        margin-bottom: 8px;
        text-transform: uppercase;
      }
      .dummy-grid { grid-template-columns: 1fr; margin-top: 60px; }
      .dummy-card:nth-child(odd), .dummy-card:nth-child(even) { border-right: 0; padding-left: 0; padding-right: 0; }
      .experience-qualitative-header { display: block; }
      .experience-reload-button { margin-top: 16px; }
    }
    .dummy-card-button { background: transparent; border: 0; color: inherit; cursor: pointer; font: inherit; padding: 0; text-align: left; }
    .dummy-card-button:hover { color: #f45b36; }
    .phone-dialog-backdrop { align-items: center; background: #1c1b1acc; display: flex; inset: 0; justify-content: center; padding: 20px; position: fixed; z-index: 20; }
    .phone-dialog { background: #f7f5f0; box-shadow: 0 20px 70px #0006; max-width: 510px; padding: 42px; position: relative; width: 100%; }
    .phone-dialog h2 { font-family: 'Space Grotesk', sans-serif; font-size: 48px; letter-spacing: -.06em; line-height: .95; margin: 0 0 22px; }
    .phone-dialog h2 em { color: #f45b36; font-style: normal; }
    .phone-dialog-close { background: transparent; border: 0; color: #1c1b1a; cursor: pointer; font-size: 28px; position: absolute; right: 18px; top: 14px; }
    .phone-dialog-copy { color: #716f6a; font-size: 14px; line-height: 1.55; }
    .phone-dialog form { display: grid; gap: 16px; margin-top: 24px; }
    .phone-dialog label { color: #1c1b1a; display: grid; font-size: 12px; font-weight: 700; gap: 7px; }
    .phone-dialog input, .phone-dialog textarea { background: #fff; border: 1px solid #b9b3aa; color: #1c1b1a; font: inherit; font-size: 13px; padding: 11px; resize: vertical; }
    .phone-dialog input:focus, .phone-dialog textarea:focus { border-color: #f45b36; outline: 0; }
    .phone-error { color: #bd3c23; font-size: 12px; margin: 0; }
    .revealed-phone { font-family: 'Space Grotesk', sans-serif; font-size: 32px; margin: 30px 0; }
    .revealed-phone a { color: #f45b36; }
    @media (max-width: 800px) { .phone-dialog { padding: 32px 24px; } .phone-dialog h2 { font-size: 40px; } }
  `]
})
export class DummyPageComponent {
  private readonly phoneRequestStorageKey = 'aditya-portfolio-phone-requests';
  protected readonly content: PageContent;
  protected pageCards: PageContent['cards'] = [];
  protected links: PageContent['cards'] = [];
  protected profile: ProfileManifest | null = null;
  protected experience: ExperienceEntry[] = [];
  protected experienceLoadError = '';
  protected qualitativeAssessmentLoading = '';
  protected qualitativeAssessmentErrors: Record<string, string> = {};
  protected linksLoadError = '';
  protected education: EducationEntry[] = [];
  protected educationLoadError = '';
  protected vignetteStrength = 0.08;
  protected overlayOpacity = 1;
  protected toolkitOpacity = 1;
  protected phoneDialogOpen = false;
  protected phoneRevealed = false;
  protected phonePurpose = '';
  protected callbackNumber = '';
  protected phoneError = '';
  protected showLinksVerification = false;

  constructor(route: ActivatedRoute, protected readonly verifiedUser: VerifiedUserService) {
    effect(() => {
      if (this.verifiedUser.user()) {
        this.showLinksVerification = false;
      } else {
        this.phoneDialogOpen = false;
        this.phoneRevealed = false;
      }
    });
    this.content = route.snapshot.data['content'] as PageContent;
    this.pageCards = this.content.cards;
    this.links = this.content.cards;
    if (this.content.cardsSource) {
      void this.loadCards(this.content.cardsSource);
    }
    if (this.content.linksSource) {
      void this.loadLinks(this.content.linksSource);
    }
    if (this.content.profileSource) {
      void this.loadProfile(this.content.profileSource);
    }
    if (this.content.experienceSource) {
      void this.loadExperience(this.content.experienceSource);
    }

    if (this.content.educationSource) {
      void this.loadEducation(this.content.educationSource);
    }
  }

  private async loadLinks(source: string): Promise<void> {
    try {
      const response = await fetch(source);
      if (!response.ok) {
        this.linksLoadError = 'Links could not be loaded right now.';
        return;
      }

      const manifest = await response.json() as LinksManifest;
      this.links = manifest.links;
    } catch {
      this.linksLoadError = 'Links could not be loaded right now.';
    }
  }

  private async loadCards(source: string): Promise<void> {
    try {
      const response = await fetch(source);
      if (!response.ok) {
        return;
      }

      const manifest = await response.json() as CardsManifest;
      this.pageCards = manifest.cards;
    } catch {
      // Keep the route's configured cards when the optional manifest is unavailable.
    }
  }

  private async loadProfile(source: string): Promise<void> {
    try {
      const response = await fetch(source);
      if (!response.ok) {
        return;
      }

      this.profile = await response.json() as ProfileManifest;
    } catch {
      this.profile = null;
    }
  }

  private async loadExperience(source: string): Promise<void> {
    try {
      const response = await fetch(source);
      if (!response.ok) {
        this.experienceLoadError = 'Experience details could not be loaded right now.';
        return;
      }

      const manifest = await response.json() as ExperienceManifest;
      this.experience = manifest.experience;
    } catch {
      this.experienceLoadError = 'Experience details could not be loaded right now.';
    }
  }

  protected async reloadQualitativeAssessment(firm: ExperienceEntry): Promise<void> {
    if (this.qualitativeAssessmentLoading) {
      return;
    }

    this.qualitativeAssessmentLoading = firm.firm;
    this.qualitativeAssessmentErrors[firm.firm] = '';

    try {
      if (!this.profile?.intelliChatEndpoint) {
        await this.loadProfile('assets/profile/profile.json');
      }

      const endpoint = this.profile?.intelliChatEndpoint;
      if (!endpoint) {
        throw new Error('The AI chat endpoint could not be loaded.');
      }

      const projectContext = firm.projects.flatMap((project) => [
        `Project: ${project.title}`,
        ...project.details.map((detail) =>
          `- ${[detail.text, detail.metric, detail.suffix].filter(Boolean).join(' ')}`
        )
      ]);
      const experienceContext = [
        `Company: ${firm.firm}`,
        `Role: ${firm.role}`,
        `Period: ${firm.period}`,
        `Location: ${firm.location}`,
        `Summary: ${firm.summary}`,
        ...projectContext
      ].join('\n');

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: `Generate a recruiter-friendly qualitative assessment of ${firm.role} at ${firm.firm}. Return exactly four concise factual bullet points, each prefixed with "- ". Focus on engineering scope, ownership, collaboration, and impact. Use only the supplied facts; do not invent metrics, include reasoning or tool activity, add placeholders, or ask questions.`,
          conversation_summary: `Experience details:\n${experienceContext}`,
          last_relevant_conversation: `Existing qualitative assessment:\n${firm.qualitativeAssessment?.join('\n') ?? 'Not available.'}`
        })
      });

      if (!response.ok) {
        throw new Error(`The AI chat server returned HTTP ${response.status}.`);
      }

      const assessment = this.formatQualitativeAssessment(await readIntelliChatFinalAnswer(response));
      if (!assessment.length) {
        throw new Error('The AI chat server returned no assessment points.');
      }

      firm.qualitativeAssessment = assessment;
    } catch (error: unknown) {
      this.qualitativeAssessmentErrors[firm.firm] = error instanceof Error
        ? `AI assessment could not be refreshed. ${error.message}`
        : 'AI assessment could not be refreshed.';
    } finally {
      this.qualitativeAssessmentLoading = '';
    }
  }

  private formatQualitativeAssessment(answer: string): string[] {
    const items: string[] = [];
    for (const line of answer.split(/\r?\n/).map((part) => part.trim()).filter(Boolean)) {
      const bullet = line.match(/^(?:[-*•]|\d+[.)])\s*(.+)$/);
      if (bullet) {
        items.push(bullet[1].trim());
      } else if (items.length) {
        items[items.length - 1] = `${items[items.length - 1]} ${line}`;
      }
    }

    return items.length
      ? items
      : answer.split(/\n{2,}/).map((paragraph) => paragraph.replace(/\s+/g, ' ').trim()).filter(Boolean);
  }

  private async loadEducation(source: string): Promise<void> {
    try {
      const response = await fetch(source);
      if (!response.ok) {
        this.educationLoadError = 'Education details could not be loaded right now.';
        return;
      }

      const manifest = await response.json() as EducationManifest;
      this.education = manifest.education;
    } catch {
      this.educationLoadError = 'Education details could not be loaded right now.';
    }
  }

  @HostListener('window:scroll')
  protected updateVignette(): void {
    const delayedScroll = Math.max(window.scrollY - 180, 0);
    const scrollProgress = Math.min(delayedScroll / 900, 1);
    this.vignetteStrength = 0.08 + (scrollProgress * 0.42);
    this.overlayOpacity = Math.max(0, 1 - (scrollProgress * 1.25));
    const toolkitProgress = Math.min(delayedScroll / 3000, 1);
    this.toolkitOpacity = Math.max(0, 1 - toolkitProgress);
  }

  protected requireOAuth(event: Event, required = false): void {
    if (required && !this.verifiedUser.user()) {
      event.preventDefault();
      this.showLinksVerification = true;
    }
  }

  protected openPhoneDialog(requiresOAuth = false): void {
    if (requiresOAuth && !this.verifiedUser.user()) {
      this.showLinksVerification = true;
      return;
    }
    this.phoneDialogOpen = true;
    this.phoneError = '';
  }

  protected closePhoneDialog(): void {
    this.phoneDialogOpen = false;
  }

  protected submitPhoneRequest(): void {
    if (!this.phonePurpose.trim() || !this.callbackNumber.trim()) {
      this.phoneError = 'Please provide both your purpose and phone number.';
      return;
    }

    const request = {
      purpose: this.phonePurpose.trim(),
      callbackNumber: this.callbackNumber.trim(),
      createdAt: new Date().toISOString()
    };

    try {
      const existingRequests = JSON.parse(
        localStorage.getItem(this.phoneRequestStorageKey) ?? '[]'
      ) as unknown;
      const requests = Array.isArray(existingRequests) ? existingRequests : [];
      localStorage.setItem(
        this.phoneRequestStorageKey,
        JSON.stringify([...requests, request])
      );
      this.phoneRevealed = true;
      this.phoneError = '';
    } catch (error: unknown) {
      this.phoneError = error instanceof Error
        ? `The request could not be saved: ${error.message}`
        : 'The request could not be saved in this browser.';
    }
  }
}

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    component: HomeRouteComponent
  },
  {
    path: 'chat',
    pathMatch: 'full',
    loadComponent: () => import('./chat-page.component').then(module => module.ChatPageComponent)
  },
  {
    path: 'home',
    redirectTo: '/',
    pathMatch: 'full'
  },
  {
    path: 'me',
    component: DummyPageComponent,
    data: {
      content: {
        eyebrow: 'A little about me',
        title: 'About',
        accent: 'Aditya.',
        description: 'A Full Stack Developer with 3+ years of experience building scalable backend systems and intuitive frontend experiences.',
        biography: 'I grew up curious about how systems work, how products are shaped, and why some experiences feel effortless while others create friction. That curiosity led me into engineering, where I learned to enjoy both the logic of backend systems and the clarity of thoughtful interfaces. I care about building technology that is useful, reliable, and genuinely improves the way people work and learn. During my time at IIT BHU, I also developed a strong interest in creative expression and leadership, which led me to contribute to the Film and Media Council and the Cine Club through storytelling, cinematography, and community building.',
        profileSource: 'assets/profile/profile.json',
        whereToNext: 'I am learning how human experience grows alongside products, and how businesses can grow sustainably with themselves, society, and the consumers they serve. Currently, I am working in engineering and taking a low-level view of overarching systems: understanding how their foundations, interactions, and constraints shape the experiences built on top of them.',
        nextLinks: [
          { label: 'Read more about my vision', href: '/vision-mission' },
          { label: 'Read my thoughts in detail', href: '/essays' }
        ],
        educationSource: 'assets/education/education.json',
        cards: []
      }
    },
  },
  {
    path: 'about',
    redirectTo: '/me',
    pathMatch: 'full'
  },
  {
    path: 'projects',
    component: ProjectListComponent
  },
  {
    path: 'experience',
    component: DummyPageComponent,
    data: {
      content: {
        eyebrow: 'The journey so far',
        title: 'Experience that',
        accent: 'shaped me.',
        description: 'Professional experience focused on backend engineering, API design, databases, performance, and collaborative product development.',
        experienceSource: 'assets/experience/experience.json',
        cards: []
      }
    }
  },
  {
    path: 'vision-mission',
    component: DummyPageComponent,
    data: {
      content: {
        eyebrow: 'Personal direction',
        title: 'Personal vision and',
        accent: 'mission.',
        description: 'A space for the principles, ambitions, and long-term direction that guide Aditya’s work.',
        contextCategory: 'vision',
        cardsSource: 'assets/vision/vision.json',
        cards: []
      }
    }
  },
  {
    path: 'essays',
    component: EssayListComponent
  },
  {
    path: 'essays/new',
    component: EssayPageComponent,
    data: { createEssay: true }
  },
  {
    path: 'essays/:slug',
    component: EssayPageComponent
  },
  {
    path: 'invest',
    component: InvestContactComponent
  },
  {
    path: 'privacy-policy',
    loadComponent: () => import('./legal-page.component').then(module => module.LegalPageComponent),
    data: { legalDocument: 'privacy' }
  },
  {
    path: 'terms-of-service',
    loadComponent: () => import('./legal-page.component').then(module => module.LegalPageComponent),
    data: { legalDocument: 'terms' }
  },
  {
    path: 'gallery',
    component: HobbyListComponent
  },
  {
    path: 'shayari',
    component: ShayariComponent
  },
  {
    path: 'links',
    component: DummyPageComponent,
    data: {
      content: {
        eyebrow: 'Find me elsewhere',
        title: 'Useful',
        accent: 'links.',
        description: 'A simple directory for professional profiles, code, writing, and other places to connect with Aditya.',
        contextCategory: 'links',
        reminder: 'It is better to contact me here, as I am likely to respond faster.',
        reminderLink: { label: 'Visit the Invest page', href: '/invest' },
        linksSource: 'assets/links/links.json',
        cards: []
      }
    }
  },
  { path: '**', redirectTo: '/' }
];
