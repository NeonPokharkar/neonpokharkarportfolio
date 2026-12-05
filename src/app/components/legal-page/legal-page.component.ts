import { safeErrorDetail } from '../../utility/safe-error';
import { Component, OnDestroy } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Meta, Title } from '@angular/platform-browser';
import { bundledAsset } from '../../utility/bundled-assets';

interface LegalSection {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

interface LegalDocument {
  title: string;
  accent: string;
  eyebrow: string;
  description: string;
  lastUpdated: string;
  sections: LegalSection[];
}

type LegalDocumentKey = 'privacy' | 'terms';

@Component({
  selector: 'app-legal-page',
  standalone: true,
  // MARKER: LEGAL_PAGE_EXTERNAL_VIEW - Load the component template and styles from adjacent files
  templateUrl: './legal-page.component.html',
  styleUrl: './legal-page.component.css'
})
export class LegalPageComponent implements OnDestroy {
  protected legalDocument: LegalDocument | null = null;
  protected loadError = '';
  private readonly documentKey: LegalDocumentKey;
  private readonly previousTitle: string;
  private readonly previousDescription: string | null;

  constructor(
    route: ActivatedRoute,
    private readonly meta: Meta,
    private readonly title: Title
  ) {
    const key = route.snapshot.data['legalDocument'];
    if (key !== 'privacy' && key !== 'terms') {
      throw new Error('The legal document route is not configured correctly.');
    }
    this.documentKey = key;
    this.previousTitle = this.title.getTitle();
    this.previousDescription = this.meta.getTag('name="description"')?.content ?? null;
    this.meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });
    void this.loadDocument();
  }

  ngOnDestroy(): void {
    this.meta.removeTag('name="robots"');
    if (this.previousDescription) {
      this.meta.updateTag({ name: 'description', content: this.previousDescription });
    } else {
      this.meta.removeTag('name="description"');
    }
    this.title.setTitle(this.previousTitle);
  }

  private async loadDocument(): Promise<void> {
    try {
      // MARKER: LEGAL_BUNDLED_CONTENT - Load legal documents embedded during the build
      const documents = bundledAsset('assets/legal/legal-documents.json') as Record<LegalDocumentKey, LegalDocument>;
      const document = documents[this.documentKey];
      if (!document || !Array.isArray(document.sections)) {
        throw new Error(`The ${this.documentKey} document is missing or invalid.`);
      }
      this.legalDocument = document;
      this.meta.updateTag({ name: 'description', content: document.description });
      this.title.setTitle(`${document.title} ${document.accent} | Aditya Pokharkar`);
    } catch (error: unknown) {
      console.error('Could not load the legal document.', safeErrorDetail(error));
      this.loadError = 'This document is unavailable right now. Please try again later.';
    }
  }
}
