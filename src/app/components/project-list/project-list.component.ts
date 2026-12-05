import { safeErrorDetail } from '../../utility/safe-error';
import { AfterViewInit, Component, ElementRef, OnDestroy, QueryList, ViewChildren } from '@angular/core';
import { BrowserTools, stringArgument } from '../../services/browser-tools';
import { bundledAsset } from '../../utility/bundled-assets';
import { ProjectEntry, ProjectManifest } from '../../utility/route-shared';

// MARKER: PROJECT_LIST_COMPONENT - Route component extracted from the route configuration
@Component({
  selector: 'app-project-list',
  standalone: true,
  // MARKER: PROJECT_LIST_EXTERNAL_VIEW - Load the component template and styles from adjacent files
  templateUrl: './project-list.component.html',
  styleUrl: './project-list.component.css'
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
