import { safeErrorDetail } from '../../utility/safe-error';
import { AfterViewInit, Component, ElementRef, OnDestroy, QueryList, ViewChildren } from '@angular/core';
import { BrowserTools, stringArgument } from '../../services/browser-tools';
import { bundledAsset } from '../../utility/bundled-assets';
import { ProjectEntry, ProjectManifest } from '../../utility/route-shared';

// MARKER: PROJECT_LIST_COMPONENT - Route component extracted from the route configuration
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
        console.error('Animated project preview could not be loaded.', safeErrorDetail(error));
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
      const manifest = bundledAsset('assets/projects/projects.json') as ProjectManifest;
      this.gifPhotos = Array.from(new Set(
        manifest.projects.flatMap(project => project.photos ?? []).filter(photo => this.isGif(photo))
      ));

      this.projects = manifest.projects;
    } catch (error) {
      if (!this.mediaAbort.signal.aborted) {
        console.error('Projects could not be loaded.', safeErrorDetail(error));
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
      throw new Error('Missing playback duration for animated project image.');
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
      throw new Error(`Could not load animated project image (HTTP ${response.status}).`);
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
              reject(new Error('Could not create an animated image preview.'));
              return;
            }

            context.drawImage(image, 0, 0);
            image.src = '';
            resolve(canvas.toDataURL('image/png'));
          } catch (error) {
            reject(error);
          }
        };
        image.onerror = () => reject(new Error('Could not load animated project image.'));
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
