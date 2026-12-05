import { Component, effect, HostListener } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { readIntelliChatFinalAnswer } from '../../utility/intelli-chat-stream';
import { VerifiedUserService } from '../../services/verified-user.service';
import { backendUrl } from '../../utility/backend-config';
import { bundledAsset } from '../../utility/bundled-assets';
import { VerificationDialogComponent } from '../verification-dialog/verification-dialog.component';
import { PageContent, LinksManifest, CardsManifest, ProfileManifest, EducationEntry, EducationManifest, ExperienceEntry, ExperienceManifest } from '../../utility/route-shared';
import { safeApiError, safeErrorDetail } from '../../utility/safe-error';

// MARKER: DUMMY_PAGE_COMPONENT - Route component extracted from the route configuration
@Component({
  selector: 'app-dummy-page',
  standalone: true,
  imports: [FormsModule, VerificationDialogComponent],
  // MARKER: DUMMY_PAGE_EXTERNAL_VIEW - Load the component template and styles from adjacent files
  templateUrl: './dummy-page.component.html',
  styleUrl: './dummy-page.component.css'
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
      const manifest = bundledAsset(source) as LinksManifest;
      this.links = manifest.links;
    } catch {
      this.linksLoadError = 'Links could not be loaded right now.';
    }
  }

  private async loadCards(source: string): Promise<void> {
    try {
      const manifest = bundledAsset(source) as CardsManifest;
      this.pageCards = manifest.cards;
    } catch (error) {
      console.error('Could not load bundled page cards.', safeErrorDetail(error));
    }
  }

  private async loadProfile(source: string): Promise<void> {
    try {
      this.profile = bundledAsset(source) as ProfileManifest;
    } catch (error) {
      console.error('Could not load bundled profile.', safeErrorDetail(error));
      this.profile = null;
    }
  }

  private async loadExperience(source: string): Promise<void> {
    try {
      const manifest = bundledAsset(source) as ExperienceManifest;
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
      if (!this.profile) {
        await this.loadProfile('assets/profile/profile.json');
      }

      const endpoint = backendUrl(this.profile, 'intelliChat');
      // MARKER: ROUTE_BACKEND_CONFIG_END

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
      // MARKER: ASSESSMENT_URL_FREE_FAILURE - Avoid exposing raw API errors
      this.qualitativeAssessmentErrors[firm.firm] = safeApiError(error, 'AI assessment could not be refreshed');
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
      const manifest = bundledAsset(source) as EducationManifest;
      // MARKER: ROUTE_BUNDLED_CONTENT_END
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
      this.phoneError = 'The request could not be saved in this browser.';
    }
  }
}
