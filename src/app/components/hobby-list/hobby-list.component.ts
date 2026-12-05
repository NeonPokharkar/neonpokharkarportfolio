import { Component, OnDestroy } from '@angular/core';
import { BrowserTools, stringArgument } from '../../services/browser-tools';
import { bundledAsset } from '../../utility/bundled-assets';
import { HobbyEntry, HobbyManifest } from '../../utility/route-shared';

// MARKER: HOBBY_LIST_COMPONENT - Route component extracted from the route configuration
@Component({
  selector: 'app-hobby-list',
  standalone: true,
  // MARKER: HOBBY_LIST_EXTERNAL_VIEW - Load the component template and styles from adjacent files
  templateUrl: './hobby-list.component.html',
  styleUrl: './hobby-list.component.css'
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
