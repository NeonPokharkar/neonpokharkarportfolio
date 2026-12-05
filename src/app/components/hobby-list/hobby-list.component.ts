import { Component, OnDestroy } from '@angular/core';
import { BrowserTools, stringArgument } from '../../services/browser-tools';
import { bundledAsset } from '../../utility/bundled-assets';
import { HobbyEntry, HobbyManifest } from '../../utility/route-shared';

// MARKER: HOBBY_LIST_COMPONENT - Route component extracted from the route configuration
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
      const manifest = bundledAsset('assets/hobbies/hobbies.json') as HobbyManifest;
      this.hobbies = manifest.hobbies;
    } catch {
      this.loadError = 'Hobbies could not be loaded right now.';
    }
  }
}
