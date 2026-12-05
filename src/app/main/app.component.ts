// MARKER: COMPONENT_START - Main app component with portfolio, navigation, theme, and AI chat
import { Component, effect, ElementRef, HostListener, NgZone, OnDestroy, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, NavigationStart, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { chatAuthenticationPrompt } from '../utility/chat-auth';
import { WebMcpChat, WebMcpChatError, WebMcpEndpoints } from '../utility/webmcp-chat';
import { backendUrl } from '../utility/backend-config';
import { VerifiedUserService } from '../services/verified-user.service';
import { VerificationDialogComponent } from '../components/verification-dialog/verification-dialog.component';
import { ChatSessionChannel, ChatSessionState, ChatSessionUpdate, clearLegacyChatSnapshots, createChatSessionChannel } from '../utility/chat-session';
import { BrowserTools } from '../services/browser-tools';
import { registerPortfolioTools } from '../utility/portfolio-browser-tools';
import { findPortfolioContent, readPortfolioContent } from '../utility/portfolio-tool-content';
import { OneShotVoiceCapture } from '../utility/speech-recognition';
import { bundledAsset } from '../utility/bundled-assets';
import { safeApiError, safeErrorDetail } from '../utility/safe-error';
import { ChatTurnScroll } from '../utility/chat-turn-scroll';
import { QuestionSuggestionsError, requestQuestionSuggestions } from '../utility/question-suggestions';

// MARKER: INTERFACES_SECTION - Data structure definitions for portfolio content
interface PortfolioItem {
  number: string;
  title: string;
  description: string;
  tags: string;
  placeholder: ProjectPlaceholder;
}

interface ProjectPlaceholder {
  src: string;
  alt: string;
}

interface ProjectManifestEntry {
  title: string;
  explanation: string;
  tags?: string;
  placeholder: ProjectPlaceholder;
}

interface ExperienceManifestEntry {
  period: string;
  firm: string;
  role: string;
  location: string;
  summary: string;
  qualitativeAssessment?: string[];
  projects?: Array<{
    title: string;
    details: Array<{
      text: string;
      metric?: string;
      suffix?: string;
    }>;
  }>;
}

interface ExperienceManifest {
  experience: ExperienceManifestEntry[];
  skills?: string[];
  interests?: string[];
}

interface EducationManifestEntry {
  period: string;
  title: string;
  detail: string;
  metric?: string;
}

interface ResumeManifest {
  toolkit: string[];
  email: string;
  phone: string;
  linkedin: string;
}

type AvailabilityState = 'available' | 'limited' | 'booked';

interface ProfileAvailability {
  state: AvailabilityState;
  label: string;
  activity: string;
  message: string;
}

interface ProfileFocusItem {
  label: string;
  text: string;
}

interface ProfileFocus {
  eyebrow: string;
  headline: string;
  highlight: string;
  items: ProfileFocusItem[];
}

interface ProfileService {
  eyebrow: string;
  title: string;
  description: string;
}

interface WhatIBring {
  eyebrow: string;
  headline: string;
  highlight: string;
  services: ProfileService[];
}

interface ProfileManifest {
  toolkit: string[];
  interests: string[];
  resumePath: string;
  copyrightYear: string;
  email: string;
  phone: string;
  linkedin: string;
  github: string;
  availability: ProfileAvailability;
  currentFocus: ProfileFocus;
  whatIBring: WhatIBring;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

const contextQuestionCategories = [
  'project', 'experience', 'essay', 'education', 'vision', 'gallery', 'links', 'invest', 'home', 'general'
] as const;
type ContextQuestionCategory = typeof contextQuestionCategories[number];
type ContextQuestions = Record<ContextQuestionCategory, { generic: string[]; specific: Record<string, string[]> }>;

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [FormsModule, RouterLink, RouterLinkActive, RouterOutlet, VerificationDialogComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css'
})
export class AppComponent implements OnDestroy {
  // MARKER: THEME_SYSTEM_START - Theme toggle (day/night) with localStorage persistence
  protected themeMode: 'day' | 'night' = 'day';
  private readonly themePreferenceKey = 'aditya-portfolio-theme';
  private hasManualThemePreference = false;
  private systemThemeQuery: MediaQueryList | null = null;
  private automaticThemeTimeout: number | undefined;
  private readonly handleSystemThemeChange = (): void => {
    if (!this.hasManualThemePreference) {
      this.applyAutomaticTheme();
    }
  };
  // MARKER: THEME_SYSTEM_END

  // MARKER: LIFECYCLE_AND_ROUTING - Constructor, route checks (home vs essays vs dynamic)
  constructor(
    protected readonly router: Router,
    protected readonly verifiedUser: VerifiedUserService,
    private readonly zone: NgZone,
    private readonly browserTools: BrowserTools
  ) {
    clearLegacyChatSnapshots();
    this.initializeEmbeddedChatSync();
    effect(() => {
      if (this.verifiedUser.user()) {
        this.chatRequiresSignIn = false;
      }
    });
    this.initializeTheme();
    this.unregisterPortfolioTools = registerPortfolioTools(this.browserTools, {
      currentPage: () => {
        const path = this.router.url.split(/[?#]/)[0];
        const publicPages = ['/', '/me', '/projects', '/experience', '/gallery', '/vision-mission'];
        const visibleContent = publicPages.includes(path)
          ? Array.from(document.querySelectorAll<HTMLElement>('main article, main section'))
            .filter(element => {
              const rect = element.getBoundingClientRect();
              return rect.width > 0 && rect.height > 0 && rect.top < window.innerHeight && rect.bottom > 0;
            })
            .map(element => element.innerText.trim())
            .filter(Boolean)
            .slice(0, 3)
            .map(text => text.slice(0, 1500))
          : [];
        return {
          path,
          heading: document.querySelector<HTMLElement>('main h1')?.innerText.trim() || document.title,
          visibleContent
        };
      },
      navigate: async page => {
        if (!await this.router.navigateByUrl(page)) {
          throw new Error('Navigation was cancelled.');
        }
        return { page };
      },
      showSection: async section => {
        const needle = section.toLocaleLowerCase();
        const elements = Array.from(document.querySelectorAll<HTMLElement>('main [id], main [data-context-key], main h1, main h2, main h3'));
        const match = elements.find(element =>
          element.id.toLocaleLowerCase() === needle ||
          element.dataset['contextKey']?.toLocaleLowerCase() === needle ||
          (/^H[123]$/.test(element.tagName) && element.innerText.trim().toLocaleLowerCase() === needle)
        );
        if (!match) {
          throw new Error('Section not found on the current page.');
        }
        match.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return { section };
      },
      showProject: async project => {
        if (this.router.url.split(/[?#]/)[0] !== '/projects' && !await this.router.navigateByUrl('/projects')) {
          throw new Error('Navigation to projects was cancelled.');
        }
        await this.browserTools.waitFor('scroll_to_project');
        return this.browserTools.execute('scroll_to_project', { project });
      },
      setTheme: theme => {
        if (this.themeMode !== theme) {
          this.toggleTheme();
        }
        return { theme: this.themeMode };
      },
      openChat: expanded => {
        if (this.isChatRoute) {
          return { view: 'expanded', alreadyOpen: true };
        }
        if (expanded) {
          if (!this.expandChat()) {
            throw new Error(this.chatError || 'Could not open the expanded chat.');
          }
        } else if (this.isMobileChat) {
          this.openMobileVoiceSession();
        } else {
          this.chatOpen = true;
        }
        return { view: expanded ? 'expanded' : 'embedded' };
      },
      analyze: async topic => {
        if (this.isChatRoute || this.chatBusy || this.chatRequiresSignIn || !this.verifiedUser.ready() || !this.mcpEndpoints) {
          throw new Error('The embedded chat is not ready to start an analysis.');
        }
        if (!this.expandChat(`Give me a detailed analysis of ${topic}.`)) {
          throw new Error(this.chatError || 'Could not open the expanded chat.');
        }
        return { status: 'started' };
      },
      openSignIn: () => {
        if (this.verifiedUser.user()) {
          return { status: 'already_signed_in' };
        }
        if (!this.signInDialog) {
          throw new Error('Sign-in is unavailable.');
        }
        this.signInDialog.open();
        return { status: 'prompt_opened' };
      },
      downloadResume: async () => {
        this.prepareResumeDownload();
        await this.resumePreparation;
        if (!this.resumeHref) {
          throw new Error('The resume is unavailable.');
        }
        const link = document.createElement('a');
        link.href = this.resumeHref;
        link.download = 'Aditya-Pokharkar-Resume.pdf';
        link.click();
        return { status: 'download_requested' };
      },
      emailResume: async () => {
        if (!this.verifiedUser.getAccessToken()) {
          this.signInDialog?.open();
          throw new Error('Sign in before requesting a resume email.');
        }
        if (!window.confirm('Email the resume to your verified Google address?')) {
          throw new Error('Resume email cancelled.');
        }
        if (this.resumeEmailSending) {
          throw new Error('A resume email is already in progress.');
        }
        await this.emailResume();
        if (!this.resumeEmailMessage) {
          throw new Error(this.resumeEmailError || 'The resume email could not be confirmed.');
        }
        return { status: 'sent' };
      },
      openProjectLink: async (project, kind) => {
        const matches = findPortfolioContent(await readPortfolioContent('projects'), project);
        if (matches.length !== 1) {
          throw new Error('Please identify exactly one project.');
        }
        const value = matches[0][kind === 'github' ? 'githubLink' : 'trialLink'];
        if (typeof value !== 'string') {
          throw new Error('Project link is unavailable.');
        }
        const url = new URL(value);
        if (url.protocol !== 'https:') {
          throw new Error('Project link is not a secure HTTPS URL.');
        }
        if (!window.confirm(`Open the ${kind} link for ${String(matches[0]['title'])}?\n${url.origin}`)) {
          throw new Error('Opening the project link was cancelled.');
        }
        const link = document.createElement('a');
        link.href = url.href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.click();
        return { status: 'open_requested' };
      }
    });
    void this.loadHomeData();
    void this.loadProfile();
    this.routerEvents = this.router.events.subscribe((event) => {
      if (event instanceof NavigationStart) {
        if (event.url.split(/[?#]/)[0] === '/chat') {
          this.closeMobileVoiceSession(false);
          this.stopEmbeddedVoice();
          this.voiceMode = false;
        }
        this.cancelContextHover();
        this.closeContextMenu();
        this.closeProfileMenu();
        this.hoveredContext = null;
        this.dismissedContext = null;
      } else if (event instanceof NavigationEnd && this.mobileVoiceOpen &&
          window.history.state?.mobileVoiceHistoryId !== this.mobileVoiceHistoryId) {
        this.markMobileVoiceHistory();
      }
    });
  }

  private readonly routerEvents;
  private readonly unregisterPortfolioTools: () => void;

  ngOnDestroy(): void {
    this.closeMobileVoiceSession(false);
    this.stopEmbeddedVoice();
    this.contextSuggestionRequest?.abort();
    this.unregisterPortfolioTools();
    this.chatSessionSync?.close();
    this.cancelContextHover();
    if (this.contextStatusTimer !== undefined) {
      clearTimeout(this.contextStatusTimer);
    }
    this.routerEvents.unsubscribe();
  }

  protected get isHomeRoute(): boolean {
    return this.router.url.split(/[?#]/)[0] === '/';
  }

  protected get isEssayRoute(): boolean {
    return this.router.url.split(/[?#]/)[0].startsWith('/essays/');
  }

  protected get isChatRoute(): boolean {
    return this.router.url.split(/[?#]/)[0] === '/chat';
  }
  protected failedProfilePicture = '';
  // MARKER: LIFECYCLE_AND_ROUTING_END

  // MARKER: SCROLL_AND_MOUSE_TRACKING - Cursor position, scroll progress for animations
  protected scrollProgress = 0;
  protected cursorX = 0;
  protected cursorY = 0;
  protected readonly logoCharacters = [...'ADITYA'];
  protected clickPointerVisible = false;
  protected clickPointerX = 0;
  protected clickPointerY = 0;
  protected menuOpen = false;
  protected profileMenuOpen = false;
  private clickPointerTimer: ReturnType<typeof setTimeout> | undefined;
  protected contextMenu: { title: string; questions: string[]; loading: boolean } | null = null;
  protected contextStatus = '';
  private contextHoverTimer: ReturnType<typeof setTimeout> | undefined;
  private hoveredContext: HTMLElement | null = null;
  private dismissedContext: HTMLElement | null = null;
  private contextPreviousFocus: HTMLElement | null = null;
  private contextStatusTimer: ReturnType<typeof setTimeout> | undefined;
  // MARKER: CONTEXT_SUGGESTION_REQUEST - Cancel obsolete requests when the palette closes
  private contextSuggestionRequest: AbortController | null = null;
  protected contextHint: { x: number; y: number } | null = null;
  private contextHintTimer: ReturnType<typeof setTimeout> | undefined;
  private lastContextRightClick: number | null = null;

  protected get dialogueSide(): 'left' | 'right' {
    const orbitAngle = ((-32 + this.scrollProgress * 300) % 360 + 360) % 360;
    return orbitAngle > 90 && orbitAngle < 270 ? 'right' : 'left';
  }
  // MARKER: SCROLL_AND_MOUSE_TRACKING_END

  // MARKER: PROFILE_DATA_SECTION - Contact, resume, links, availability
  protected resumePath = '';
  protected copyrightYear = '';
  protected resumeDownloadUrl = '';
  protected get resumeHref(): string {
    const includePhone = Boolean(this.verifiedUser.user());
    return this.resumeIncludesPhone === includePhone
      ? this.resumeDownloadUrl || this.resumePath
      : this.resumePath;
  }
  protected email = '';
  protected phone = '';
  protected linkedin = '';
  protected github = '';
  // MARKER: PROFILE_BACKEND_CONFIG - Keep resolved MCP routes and profile configuration together
  private apiProfile?: unknown;
  private mcpEndpoints?: WebMcpEndpoints;
  protected availability: ProfileAvailability | undefined;
  protected currentFocus: ProfileFocus | undefined;
  protected whatIBring: WhatIBring | undefined;
  // MARKER: PROFILE_DATA_SECTION_END

  // MARKER: CHAT_SYSTEM_START - AI chat state, messages, input, busy state
  private conversationSummary = '';
  private lastRelevantConversation = '';
  // MARKER: EMBEDDED_AGENT_STATE - Keep backend credentials and pending calls within this document
  private webMcpChat?: WebMcpChat;
  private pendingAssistantIndex = -1;
  private agentInFlight = false;
  protected chatOpen = false;
  protected chatBusy = false;
  protected chatInput = '';
  protected chatError = '';
  protected chatRequiresSignIn = false;
  protected readonly chatAuthenticationMessage = chatAuthenticationPrompt;
  private chatSessionSync?: ChatSessionChannel;
  protected chatCoordinatorReady = false;
  private chatAcquiring = false;
  private sharedAgentRetryable = false;
  // MARKER: EMBEDDED_CHAT_TURN_SCROLL - Anchor the latest turn in the embedded conversation
  private readonly conversationScroll = new ChatTurnScroll();
  @ViewChild('embeddedMessages') private embeddedMessages?: ElementRef<HTMLDivElement>;
  @ViewChild('voiceMessages') private voiceMessages?: ElementRef<HTMLDivElement>;
  // MARKER: EMBEDDED_VOICE_STATE - Keep microphone and speech playback local to this window
  protected voiceMode = false;
  protected voiceListening = false;
  protected voiceSpeaking = false;
  protected voiceError = '';
  // MARKER: VOICE_CAPTION_STATE - Show only the latest spoken message for a limited time
  protected voiceCaption: { role: 'user' | 'assistant'; content: string } | null = null;
  private voiceCaptionTimer: number | undefined;
  // MARKER: VOICE_USAGE_HINT - Briefly explain what the embedded voice assistant can do
  protected readonly voiceUsageHint = 'Use voice to navigate pages or ask questions about Aditya.';
  protected showVoiceUsageHint = false;
  private voiceUsageHintTimer: number | undefined;
  private readonly voiceCapture = new OneShotVoiceCapture();
  private voiceUtterance: SpeechSynthesisUtterance | null = null;
  private voiceReplyPending = false;
  // MARKER: MOBILE_VOICE_STATE - Track the compact voice session and its history entry
  protected mobileVoiceOpen = false;
  private mobileVoiceHistoryId = 0;
  private mobileVoiceLastTap = 0;
  private mobileVoiceSubmitTimer: number | undefined;
  // MARKER: EMBEDDED_CHAT_GREETING - Introduce navigation and the expanded chat
  protected readonly chatMessages: ChatMessage[] = [
    {
      role: 'assistant',
      content: 'Hi! I am Aditya\'s AI assistant. I can help you navigate the site, or open a chat window for detailed questions and discussion.'
    }
  ];
  @ViewChild(VerificationDialogComponent)
  private chatVerificationDialog?: VerificationDialogComponent;
  @ViewChild('signInDialog')
  private signInDialog?: VerificationDialogComponent;
  // MARKER: CHAT_SYSTEM_END

  // MARKER: PORTFOLIO_ARRAYS_SECTION - Skills, interests, projects, experience, education
  protected skills: string[] = [];

  protected interests: string[] = [];

  protected resumeError = '';
  protected resumeEmailError = '';
  protected resumeEmailMessage = '';
  protected resumeEmailSending = false;
  private resumePreparation: Promise<void> | undefined;
  private resumeIncludesPhone: boolean | undefined;

  protected projects: PortfolioItem[] = [];

  protected experience: Array<{ period: string; role: string; firm: string; company: string; description: string }> = [];

  protected education: Array<{ period: string; role: string; company: string }> = [];
  // MARKER: PORTFOLIO_ARRAYS_SECTION_END

  // MARKER: DATA_LOADING_SECTION_START - Fetch JSON files for projects, experience, education
  private async loadHomeData(): Promise<void> {
    try {
      // MARKER: HOME_BUNDLED_CONTENT - Load portfolio manifests from the application bundle
      const projectsData = bundledAsset('assets/projects/projects.json') as { projects: ProjectManifestEntry[] };
      const experienceData = bundledAsset('assets/experience/experience.json') as ExperienceManifest;
      const educationData = bundledAsset('assets/education/education.json') as { education: EducationManifestEntry[] };

      this.projects = projectsData.projects.map((project, index) => ({
        number: String(index + 1).padStart(2, '0'),
        title: project.title,
        description: project.explanation,
        tags: project.tags ?? '',
        placeholder: project.placeholder
      }));

      this.experience = experienceData.experience.map((entry) => ({
        period: entry.period.replace('June', 'Jun'),
        role: entry.role,
        firm: entry.firm,
        company: `${entry.firm} · ${entry.location}`,
        description: entry.summary
      }));
      this.education = educationData.education.map((entry) => ({
        period: entry.period,
        role: entry.title,
        company: `${entry.detail} ${entry.metric ?? ''}`.trim()
      }));
    } catch (error) {
      console.error('Could not load bundled home content.', safeErrorDetail(error));
    }

  }

  // MARKER: PROFILE_LOADING - Fetch profile.json with contact info, skills, availability
  private async loadProfile(): Promise<void> {
    try {
      // MARKER: PROFILE_BUNDLED_CONTENT - Use the profile embedded during the build
      const profile = bundledAsset('assets/profile/profile.json') as ProfileManifest;
      this.resumePath = profile.resumePath;
      this.copyrightYear = profile.copyrightYear;
      this.email = profile.email;
      this.phone = profile.phone;
      this.linkedin = profile.linkedin;
      this.github = profile.github;
      this.availability = profile.availability;
      this.currentFocus = profile.currentFocus;
      this.whatIBring = profile.whatIBring;
      this.skills = profile.toolkit;
      this.interests = profile.interests;
      this.apiProfile = profile;
      this.mcpEndpoints = {
        chat: backendUrl(profile, 'mcpChat').href,
        tools: backendUrl(profile, 'mcpChatTools').href,
        context: backendUrl(profile, 'mcpChatContext').href
      };
    } catch (error) {
      console.error('Could not load profile configuration.', safeErrorDetail(error));
      this.chatError = 'Could not load the AI chat configuration.';
    }
  }
  // MARKER: DATA_LOADING_SECTION_END

  // MARKER: PDF_GENERATION_SECTION_START - Resume PDF download functionality
  protected prepareResumeDownload(): void {
    const includePhone = Boolean(this.verifiedUser.user());
    if (!this.resumePreparation || this.resumeIncludesPhone !== includePhone) {
      this.resumeIncludesPhone = includePhone;
      this.resumePreparation = this.createResumeDownload(includePhone);
    }
  }

  protected async emailResume(): Promise<void> {
    const accessToken = this.verifiedUser.getAccessToken();
    if (this.resumeEmailSending) {
      return;
    }
    if (!accessToken) {
      this.resumeEmailError = 'Sign in with Google to email yourself a resume.';
      this.resumeEmailMessage = '';
      return;
    }

    this.resumeEmailSending = true;
    this.resumeEmailError = '';
    this.resumeEmailMessage = '';
    try {
      let profile = this.apiProfile;
      if (!profile) {
        profile = bundledAsset('assets/profile/profile.json');
      }

      const response = await fetch(backendUrl(profile, 'resumeGenerate'), {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      if (this.verifiedUser.getAccessToken() !== accessToken) {
        return;
      }

      const result = await this.readResumeEmailResponse(response);
      if (response.status === 401) {
        this.verifiedUser.clear();
        this.resumeEmailError = 'Your sign-in has expired. Sign in with Google again to email your resume.';
      } else if (response.status === 403) {
        this.resumeEmailError = 'Your Google account does not have a verified email address.';
      } else if (response.status === 429) {
        this.resumeEmailError = 'Please wait five minutes before requesting another resume.';
      } else if (response.status === 503) {
        this.resumeEmailError = 'Resume generation or email delivery is unavailable. Delivery may be uncertain; check your inbox before trying again.';
      } else if (!response.ok) {
        // MARKER: RESUME_URL_FREE_FAILURE - Do not expose backend-provided error details
        this.resumeEmailError = 'The resume email request failed. Please try again.';
      } else if (result.sent === true) {
        this.resumeEmailMessage = 'Resume emailed to your verified Google address. Check your inbox.';
      } else {
        this.resumeEmailError = 'The server did not confirm that your resume was emailed.';
      }
    } catch (error) {
      console.error('Resume email request failed.', safeErrorDetail(error));
      this.resumeEmailError = 'Could not confirm whether the resume request completed. Check your inbox before trying again.';
    } finally {
      this.resumeEmailSending = false;
    }
  }

  private async readResumeEmailResponse(response: Response): Promise<{ sent?: boolean }> {
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      return {};
    }
    if (!payload || typeof payload !== 'object') {
      return {};
    }
    return {
      sent: 'sent' in payload && typeof payload.sent === 'boolean' ? payload.sent : undefined
    };
  }

  private async createResumeDownload(includePhone: boolean): Promise<void> {
    this.resumeError = '';

    try {
      // MARKER: RESUME_BUNDLED_CONTENT - Generate resumes from the bundled manifests
      const profile = bundledAsset('assets/profile/profile.json') as ResumeManifest;
      const experience = bundledAsset('assets/experience/experience.json') as ExperienceManifest;
      const education = bundledAsset('assets/education/education.json') as { education: EducationManifestEntry[] };
      const resumeProfile = { ...profile, phone: includePhone ? profile.phone : '' };
      const resumeBlob = await this.generateResumePdf(resumeProfile, experience.experience, education.education);
      this.resumeDownloadUrl = URL.createObjectURL(resumeBlob);
    } catch (error) {
      console.error('Resume generation failed.', safeErrorDetail(error));
      this.resumeError = 'The generated resume is unavailable. The existing resume remains available to download.';
    }
  }

  private async generateResumePdf(
    profile: ResumeManifest,
    experience: ExperienceManifestEntry[],
    education: EducationManifestEntry[]
  ): Promise<Blob> {
    const { jsPDF } = await import('jspdf');
    const pdf = new jsPDF({ format: 'a4', unit: 'mm' });
    pdf.setProperties({
      title: 'Aditya Pokharkar - Resume',
      author: 'Aditya Pokharkar',
      subject: 'Software Engineer Resume'
    });

    const margin = 16;
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const contentWidth = pageWidth - margin * 2;
    const navy: [number, number, number] = [31, 45, 61];
    const blue: [number, number, number] = [38, 84, 132];
    const body: [number, number, number] = [48, 56, 66];
    const muted: [number, number, number] = [100, 108, 117];
    const rule: [number, number, number] = [207, 215, 223];
    let cursorY = 17;

    const normalizeText = (text: string): string => text
      .replace(/[–—]/g, '-')
      .replace(/·/g, '|')
      .replace(/[^\x20-\x7E]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const addContinuationHeader = (): void => {
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(8);
      pdf.setTextColor(...muted);
      pdf.text('ADITYA POKHARKAR | SOFTWARE ENGINEER', margin, cursorY);
      cursorY += 3;
      pdf.setDrawColor(...rule);
      pdf.line(margin, cursorY, pageWidth - margin, cursorY);
      cursorY += 6;
    };

    const ensureSpace = (height: number): void => {
      if (cursorY + height > pageHeight - margin) {
        pdf.addPage();
        cursorY = margin;
        addContinuationHeader();
      }
    };

    const addWrappedText = (
      text: string,
      fontSize = 9,
      bold = false,
      indent = 0,
      after = 1
    ): void => {
      const normalizedText = normalizeText(text);
      if (!normalizedText) {
        return;
      }

      pdf.setFont('helvetica', bold ? 'bold' : 'normal');
      pdf.setFontSize(fontSize);
      pdf.setTextColor(...body);
      const lines = pdf.splitTextToSize(normalizedText, contentWidth - indent);
      const lineHeight = fontSize * 0.46;
      ensureSpace(lines.length * lineHeight + after);

      for (const line of lines) {
        pdf.text(line, margin + indent, cursorY);
        cursorY += lineHeight;
      }
      cursorY += after;
    };

    const addLabeledText = (label: string, value: string): void => {
      const normalizedValue = normalizeText(value);
      if (!normalizedValue) {
        return;
      }

      const labelText = `${label}: `;
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(8.5);
      const labelWidth = pdf.getTextWidth(labelText);
      pdf.setFont('helvetica', 'normal');
      const lines = pdf.splitTextToSize(normalizedValue, contentWidth - labelWidth);
      const lineHeight = 4;
      ensureSpace(lines.length * lineHeight + 1);
      pdf.setTextColor(...navy);
      pdf.setFont('helvetica', 'bold');
      pdf.text(labelText, margin, cursorY);
      pdf.setTextColor(...body);
      pdf.setFont('helvetica', 'normal');
      pdf.text(lines[0], margin + labelWidth, cursorY);
      cursorY += lineHeight;

      for (const line of lines.slice(1)) {
        pdf.text(line, margin + labelWidth, cursorY);
        cursorY += lineHeight;
      }
      cursorY += 1;
    };

    const addBullet = (text: string): void => {
      const normalizedText = normalizeText(text);
      if (!normalizedText) {
        return;
      }

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8.7);
      const lines = pdf.splitTextToSize(normalizedText, contentWidth - 5);
      const lineHeight = 4;
      ensureSpace(lines.length * lineHeight + 1);
      pdf.setTextColor(...blue);
      pdf.text('-', margin + 1, cursorY);
      pdf.setTextColor(...body);
      for (const line of lines) {
        pdf.text(line, margin + 5, cursorY);
        cursorY += lineHeight;
      }
      cursorY += 1;
    };

    const addSection = (title: string): void => {
      ensureSpace(10);
      cursorY += 1;
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(10);
      pdf.setTextColor(...navy);
      pdf.text(title.toUpperCase(), margin, cursorY);
      cursorY += 2;
      pdf.setDrawColor(...rule);
      pdf.line(margin, cursorY, pageWidth - margin, cursorY);
      cursorY += 4;
    };

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(23);
    pdf.setTextColor(...navy);
    pdf.text('Aditya Pokharkar', margin, cursorY);
    cursorY += 8;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(10);
    pdf.setTextColor(...blue);
    pdf.text('SOFTWARE ENGINEER | BACKEND & FULL-STACK', margin, cursorY);
    cursorY += 5;

    const contactDetails = [
      profile.email,
      profile.phone,
      experience[0]?.location,
      profile.linkedin.replace(/^https?:\/\//, '').replace(/\/$/, '')
    ].filter((detail): detail is string => Boolean(detail));
    addWrappedText(contactDetails.join(' | '), 8.3, false, 0, 2);
    pdf.setDrawColor(...navy);
    pdf.setLineWidth(0.5);
    pdf.line(margin, cursorY, pageWidth - margin, cursorY);
    cursorY += 5;

    addSection('Professional Summary');
    addWrappedText(
      'Software Engineer building enterprise workflow platforms across backend and frontend. Experienced in Java, Spring Boot, Angular, Oracle, REST APIs, configurable workflows, and real-time collaboration, from system design through production delivery.',
      9,
      false,
      0,
      1
    );

    addSection('Professional Experience');
    for (const entry of experience) {
      const period = normalizeText(entry.period);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(10);
      pdf.setTextColor(...navy);
      pdf.text(normalizeText(entry.role), margin, cursorY);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8.5);
      pdf.setTextColor(...muted);
      pdf.text(period, pageWidth - margin, cursorY, { align: 'right' });
      cursorY += 4.5;
      addWrappedText(`${entry.firm} | ${entry.location}`, 8.8, false, 0, 2);

      for (const project of entry.projects ?? []) {
        addWrappedText(project.title, 9, true, 0, 1);
        for (const detail of project.details) {
          addBullet(`${detail.text} ${detail.metric ?? ''} ${detail.suffix ?? ''}`);
        }
      }

      for (const assessment of entry.qualitativeAssessment ?? []) {
        addBullet(assessment);
      }
    }

    addSection('Education');
    for (const entry of education) {
      addWrappedText(`${entry.title} | ${entry.period}`, 9, true, 0, 0.5);
      const institution = normalizeText(entry.detail.replace(/[·,\s]+$/, ''));
      const result = entry.metric?.split('·').pop()?.trim();
      addWrappedText(
        `${institution}${result ? ` | ${result}` : ''}`,
        8.5,
        false,
        0,
        1.5
      );
    }

    addSection('Technical Skills');
    const skillCategories: Array<{ label: string; skills: string[] }> = [
      { label: 'Languages', skills: ['Java', 'TypeScript', 'JavaScript', 'Python', 'Dart'] },
      { label: 'Frameworks', skills: ['Spring Boot', 'Angular', 'Flutter'] },
      { label: 'Data & Real-time', skills: ['Oracle & SQL', 'WebSockets'] },
      { label: 'Tools & Practices', skills: ['AOP', 'JUnit', 'Splunk', 'Datical'] }
    ];
    const categorizedSkills = new Set(skillCategories.flatMap((category) => category.skills));
    const remainingSkills = profile.toolkit.filter((skill) => !categorizedSkills.has(skill));
    if (remainingSkills.length) {
      skillCategories[skillCategories.length - 1].skills.push(...remainingSkills);
    }

    for (const category of skillCategories) {
      const categorySkills = category.skills.filter((skill) => profile.toolkit.includes(skill));
      if (categorySkills.length) {
        addLabeledText(category.label, categorySkills.join(', '));
      }
    }

    const pageCount = pdf.getNumberOfPages();
    for (let page = 1; page <= pageCount; page += 1) {
      pdf.setPage(page);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7.5);
      pdf.setTextColor(...muted);
      pdf.text(`${page} / ${pageCount}`, pageWidth - margin, pageHeight - 8, { align: 'right' });
    }

    return pdf.output('blob');
  }
  // MARKER: PDF_GENERATION_SECTION_END

  // MARKER: EVENT_LISTENERS_START - @HostListener for scroll, mouse, keyboard
  @HostListener('window:scroll')
  protected updateScrollProgress(): void {
    this.closeProfileMenu();
    this.cancelContextHover();
    if (!this.contextMenu) {
      this.hoveredContext = null;
    }
    const scrollableHeight = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1);
    this.scrollProgress = Math.min(window.scrollY / scrollableHeight, 1);
  }

  @HostListener('document:click', ['$event'])
  protected closeProfileMenuOnOutsideClick(event: MouseEvent): void {
    if (this.profileMenuOpen && event.target instanceof Element &&
        !event.target.closest('.user-profile-menu')) {
      this.closeProfileMenu();
    }
  }

  @HostListener('document:keydown.escape')
  protected closeProfileMenuOnEscape(): void {
    this.closeProfileMenu();
  }

  protected openProfileMenu(): void {
    this.profileMenuOpen = true;
  }

  protected closeProfileMenu(): void {
    this.profileMenuOpen = false;
  }

  protected closeProfileMenuOnFocusOut(event: FocusEvent): void {
    if (!(event.currentTarget instanceof HTMLElement) ||
        !(event.relatedTarget instanceof Node) ||
        !event.currentTarget.contains(event.relatedTarget)) {
      this.closeProfileMenu();
    }
  }

  protected signOut(): void {
    void this.verifiedUser.logout();
    this.closeProfileMenu();
  }

  @HostListener('document:mousemove', ['$event'])
  protected updateCursorPosition(event: MouseEvent): void {
    this.cursorX = event.clientX;
    this.cursorY = event.clientY;
    if (this.contextMenu) {
      return;
    }

    const context = event.buttons ? null : this.findContext(event.target);
    if (context === this.hoveredContext) {
      return;
    }

    this.cancelContextHover();
    this.hoveredContext = context;
    if (context !== this.dismissedContext) {
      this.dismissedContext = null;
    }
    // Only occasionally nudge the user toward the palette instead of opening it on hover.
    if (context && !this.dismissedContext && Math.random() < 0.3) {
      this.contextHoverTimer = setTimeout(() => {
        this.contextHoverTimer = undefined;
        this.showContextHint();
      }, 1500);
    }
  }

  private findContext(target: EventTarget | null): HTMLElement | null {
    const element = target instanceof Element ? target : null;
    const candidate = this.canUseContextMenu() &&
      !element?.closest('a, button, input, textarea, select, summary, [contenteditable], nav, form, [role="dialog"]')
      ? element?.closest('main article, main section, main')
      : null;
    return candidate instanceof HTMLElement ? candidate.closest<HTMLElement>('article') ?? candidate : null;
  }

  private showContextHint(): void {
    if (this.contextMenu || !this.hoveredContext) {
      return;
    }
    this.contextHint = { x: this.cursorX, y: this.cursorY };
    this.contextHintTimer = setTimeout(() => {
      this.contextHint = null;
      this.contextHintTimer = undefined;
    }, 4000);
  }

  private hideContextHint(): void {
    this.contextHint = null;
    if (this.contextHintTimer !== undefined) {
      clearTimeout(this.contextHintTimer);
      this.contextHintTimer = undefined;
    }
  }

  @HostListener('document:keydown.escape')
  protected closeMenu(): void {
    if (this.contextMenu) {
      this.closeContextMenu();
    }
    this.cancelContextHover();
    this.menuOpen = false;
  }

  @HostListener('document:keydown', ['$event'])
  protected handleContextKeydown(event: KeyboardEvent): void {
    if (this.contextMenu && event.key === 'Tab') {
      const dialog = document.querySelector<HTMLElement>('.context-dialog');
      const buttons = dialog?.querySelectorAll<HTMLButtonElement>('button:not([disabled])');
      if (buttons?.length) {
        const first = buttons[0];
        const last = buttons[buttons.length - 1];
        if (document.activeElement === dialog) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        } else if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      } else {
        // MARKER: CONTEXT_LOADING_FOCUS - Keep keyboard focus in the dialog while no questions exist
        event.preventDefault();
        dialog?.focus();
      }
      return;
    }
    const active = document.activeElement;
    if (event.altKey && !event.ctrlKey && !event.metaKey && event.key.toLowerCase() === 'q' &&
        !(active instanceof Element && active.closest('input, textarea, select, [contenteditable]')) &&
        this.hoveredContext && this.canUseContextMenu()) {
      event.preventDefault();
      this.lastContextRightClick = null;
      void this.openContextMenu(this.hoveredContext);
    }
  }

  @HostListener('document:pointerdown', ['$event'])
  protected handleContextPointerDown(event: PointerEvent): void {
    this.cancelContextHover();
    if (!this.contextMenu && (event.button !== 2 || this.lastContextRightClick === null)) {
      this.hoveredContext = null;
    }
    if (event.button !== 2) {
      this.lastContextRightClick = null;
    }
  }

  @HostListener('document:contextmenu', ['$event'])
  protected handleContextMenuDismiss(event: MouseEvent): void {
    const now = performance.now();
    if (this.contextMenu) {
      event.preventDefault();
      this.closeContextMenu();
      this.lastContextRightClick = event.button === 2 ? now : null;
    } else if (event.button === 2 && this.lastContextRightClick !== null &&
        now - this.lastContextRightClick <= 600) {
      this.lastContextRightClick = null;
      const context = this.findContext(event.target);
      if (context) {
        event.preventDefault();
        this.cancelContextHover();
        this.hoveredContext = context;
        void this.openContextMenu(context);
      }
    } else {
      this.lastContextRightClick = event.button === 2 ? now : null;
    }
  }

  protected cancelContextHover(): void {
    this.hideContextHint();
    if (this.contextHoverTimer !== undefined) {
      clearTimeout(this.contextHoverTimer);
      this.contextHoverTimer = undefined;
    }
  }

  @HostListener('window:resize')
  protected checkContextViewport(): void {
    if (!this.canUseContextMenu()) {
      this.cancelContextHover();
      this.closeContextMenu();
      this.hoveredContext = null;
    }
  }

  private canUseContextMenu(): boolean {
    const active = document.activeElement;
    const path = this.router.url.split(/[?#]/)[0];
    return !this.isChatRoute && path !== '/shayari' && !this.chatOpen && !this.menuOpen &&
      !(active instanceof Element && active.closest('input, textarea, select, [contenteditable]')) &&
      !document.querySelector('[role="dialog"]') &&
      window.matchMedia('(min-width: 801px) and (hover: hover) and (pointer: fine)').matches;
  }

  private async loadContextQuestions(): Promise<ContextQuestions | null> {
    try {
      // MARKER: QUESTIONS_BUNDLED_CONTENT - Validate the questions embedded in the build
      const data = bundledAsset('assets/context-questions.json');
      if (!data || typeof data !== 'object') {
        throw new Error('Question manifest must be an object.');
      }
      const readList = (value: unknown, label: string): string[] => {
        if (!Array.isArray(value) ||
            !value.every((entry: unknown): entry is string => typeof entry === 'string' && entry.trim().length > 0)) {
          throw new Error(`Question list "${label}" must contain only non-empty strings.`);
        }
        return [...new Set(value.map((entry) => entry.trim()))];
      };
      const questions: ContextQuestions = {
        project: { generic: [], specific: {} },
        experience: { generic: [], specific: {} },
        essay: { generic: [], specific: {} },
        education: { generic: [], specific: {} },
        vision: { generic: [], specific: {} },
        gallery: { generic: [], specific: {} },
        links: { generic: [], specific: {} },
        invest: { generic: [], specific: {} },
        home: { generic: [], specific: {} },
        general: { generic: [], specific: {} }
      };
      for (const category of contextQuestionCategories) {
        const group: unknown = Reflect.get(data, category);
        if (!group || typeof group !== 'object' || Array.isArray(group)) {
          throw new Error(`Question category "${category}" must be an object.`);
        }
        const generic = readList(Reflect.get(group, 'generic'), `${category}.generic`);
        if (generic.length < 5) {
          throw new Error(`Question category "${category}" must contain at least five distinct generic questions.`);
        }
        const specific: unknown = Reflect.get(group, 'specific');
        if (!specific || typeof specific !== 'object' || Array.isArray(specific)) {
          throw new Error(`Question category "${category}" must have a specific question map.`);
        }
        const entries = Object.entries(specific).map(([key, value]) => {
          if (!key.trim()) {
            throw new Error(`Question category "${category}" has an empty content key.`);
          }
          return [key, readList(value, `${category}.specific.${key}`)] as const;
        });
        questions[category] = { generic, specific: Object.fromEntries(entries) };
      }
      return questions;
    } catch (error) {
      console.error('Could not load contextual questions.', safeErrorDetail(error));
      return null;
    }
  }

  private async openContextMenu(context: HTMLElement): Promise<void> {
    this.cancelContextHover();
    if (context !== this.hoveredContext ||
        !context.isConnected || !this.canUseContextMenu() || window.getSelection()?.toString()) {
      return;
    }
    const article = context.closest('article');
    const subject = article ?? context;
    const title = (subject.dataset['contextTitle'] || subject.querySelector<HTMLElement>('h1, h2, h3')?.innerText ||
      subject.closest('main')?.querySelector<HTMLElement>('h1')?.innerText || '').replace(/\s+/g, ' ').replace(/\s*↗\s*$/, '').trim();
    if (!title) {
      return;
    }

    const topic = title.length > 100 ? `${title.slice(0, 97).trimEnd()}...` : title;
    const path = this.router.url.split(/[?#]/)[0];
    const identified = subject.closest<HTMLElement>('[data-context-category]');
    const explicitCategory = contextQuestionCategories.find((category) => category === identified?.dataset['contextCategory']);
    let category: ContextQuestionCategory;
    if (explicitCategory) {
      category = explicitCategory;
    } else if (subject.matches('.project-card, .project-entry') || subject.closest('.projects-section')) {
      category = 'project';
    } else if (subject.matches('.experience-firm, .experience-item') && !subject.closest('.education-section')) {
      category = 'experience';
    } else if (subject.matches('.essay-list-card') || path.startsWith('/essays')) {
      category = 'essay';
    } else {
      category = 'general';
    }
    const key = subject.dataset['contextKey'] || identified?.dataset['contextKey'] || subject.id || title;
    this.contextPreviousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (this.contextStatusTimer !== undefined) {
      clearTimeout(this.contextStatusTimer);
      this.contextStatusTimer = undefined;
    }
    this.contextStatus = 'Loading AI-generated suggestions...';
    this.contextMenu = { title: topic, questions: [], loading: true };
    setTimeout(() => document.querySelector<HTMLElement>('.context-dialog')?.focus());
    // MARKER: CONTEXT_SUGGESTIONS_LOADING_START - Load API suggestions before using local fallback
    const controller = new AbortController();
    this.contextSuggestionRequest = controller;
    const rawApiTopic = category === 'experience' && subject.dataset['contextKey']
      ? `${category} ${title} at ${subject.dataset['contextKey']}`
      : `${category} ${topic}`;
    const apiTopic = [...rawApiTopic].slice(0, 300).join('').trim();
    try {
      const suggestions = await requestQuestionSuggestions(this.apiProfile, apiTopic, controller.signal);
      if (this.contextSuggestionRequest !== controller || !this.contextMenu) {
        return;
      }
      this.contextMenu.questions = suggestions;
      this.contextMenu.loading = false;
      this.contextStatus = 'AI-generated questions may be inaccurate.';
    } catch (error) {
      if (controller.signal.aborted || this.contextSuggestionRequest !== controller || !this.contextMenu) {
        return;
      }
      console.error('Could not load AI-generated contextual questions.', safeErrorDetail(error));
      const questions = await this.localContextQuestions(category, key, topic);
      if (controller.signal.aborted || this.contextSuggestionRequest !== controller || !this.contextMenu) {
        return;
      }
      this.contextMenu.questions = questions;
      this.contextMenu.loading = false;
      const fallback = questions.length ? ' Showing local questions.' : '';
      if (error instanceof QuestionSuggestionsError && error.status === 429) {
        const retry = error.retryAfterSeconds !== undefined
          ? ` Try again in ${error.retryAfterSeconds} seconds.`
          : ' Try again later.';
        this.contextStatus = `Question suggestion rate limit exceeded.${retry}${fallback}`;
      } else {
        this.contextStatus = `AI-generated suggestions are unavailable.${fallback}`;
      }
    } finally {
      if (this.contextSuggestionRequest === controller) {
        this.contextSuggestionRequest = null;
      }
    }
    // MARKER: CONTEXT_SUGGESTIONS_LOADING_END
  }

  // MARKER: CONTEXT_LOCAL_FALLBACK_START - Select bundled questions only after an API failure
  private async localContextQuestions(category: ContextQuestionCategory, key: string, topic: string): Promise<string[]> {
    const manifest = await this.loadContextQuestions();
    const group = manifest?.[category];
    const specific = group && Object.hasOwn(group.specific, key) ? group.specific[key] : [];
    const render = (questions: string[]): string[] =>
      [...new Set(questions.map((question) => question.replaceAll('{topic}', topic)))];
    const shuffle = (questions: string[]): string[] => {
      for (let index = questions.length - 1; index > 0; index -= 1) {
        const selected = Math.floor(Math.random() * (index + 1));
        [questions[index], questions[selected]] = [questions[selected], questions[index]];
      }
      return questions;
    };
    const itemQuestions = shuffle(render(specific));
    const genericQuestions = shuffle(render(group?.generic ?? [])).filter((question) => !itemQuestions.includes(question));
    const questions = shuffle([...itemQuestions, ...genericQuestions].slice(0, 5));
    if (manifest && questions.length < 5) {
      console.error('Not enough distinct local contextual questions for the selected category.');
    }
    return questions;
  }
  // MARKER: CONTEXT_LOCAL_FALLBACK_END

  protected closeContextMenu(): void {
    this.contextSuggestionRequest?.abort();
    this.contextSuggestionRequest = null;
    if (!this.contextMenu) {
      return;
    }
    this.dismissedContext = this.hoveredContext;
    this.contextMenu = null;
    this.contextStatus = '';
    this.contextPreviousFocus?.focus();
    this.contextPreviousFocus = null;
  }

  protected askContextQuestion(question: string): void {
    const params = new URLSearchParams({ prompt: question, autoSend: '1' });
    const chatWindow = window.open(`/chat?${params.toString()}`, '_blank', 'width=900,height=700,resizable=yes,scrollbars=yes');
    if (!chatWindow) {
      this.contextStatus = 'Could not open the chat window. Allow pop-ups and try again.';
      return;
    }
    this.closeContextMenu();
  }
  // MARKER: EVENT_LISTENERS_END

  // MARKER: NAVIGATION_AND_UI_HANDLERS - Menu toggle, click pointer, logo animation
  protected toggleMenu(): void {
    this.menuOpen = !this.menuOpen;
  }

  protected showClickPointer(event: MouseEvent): void {
    const clickedCharacter = event.target instanceof HTMLElement
      ? event.target.closest('.logo-character')
      : null;
    if (clickedCharacter) {
      const characterBounds = clickedCharacter.getBoundingClientRect();
      this.clickPointerX = characterBounds.right - 1;
      this.clickPointerY = characterBounds.top + (characterBounds.height / 2);
    } else {
      this.clickPointerX = event.clientX;
      this.clickPointerY = event.clientY;
    }
    this.clickPointerVisible = true;
    if (this.clickPointerTimer) {
      clearTimeout(this.clickPointerTimer);
    }
    this.clickPointerTimer = setTimeout(() => {
      this.clickPointerVisible = false;
      this.clickPointerTimer = undefined;
    }, 1200);
  }

  protected toggleTheme(): void {
    this.themeMode = this.themeMode === 'day' ? 'night' : 'day';
    this.hasManualThemePreference = true;
    this.systemThemeQuery?.removeEventListener('change', this.handleSystemThemeChange);
    if (this.automaticThemeTimeout !== undefined) {
      window.clearTimeout(this.automaticThemeTimeout);
      this.automaticThemeTimeout = undefined;
    }
    this.applyTheme();

    try {
      window.localStorage.setItem(this.themePreferenceKey, this.themeMode);
    } catch (error) {
      console.warn('Theme preference could not be saved.', safeErrorDetail(error));
    }
  }

  // MARKER: THEME_INITIALIZATION_AND_APPLICATION - Theme detection, localStorage, system preference
  private initializeTheme(): void {
    if (typeof document === 'undefined' || typeof window === 'undefined') {
      return;
    }

    let savedPreference: string | null = null;
    try {
      savedPreference = window.localStorage.getItem(this.themePreferenceKey);
    } catch (error) {
      console.warn('Theme preference could not be loaded.', safeErrorDetail(error));
    }

    if (savedPreference === 'day' || savedPreference === 'night') {
      this.hasManualThemePreference = true;
      this.themeMode = savedPreference;
      this.applyTheme();
      return;
    }

    if (typeof window.matchMedia === 'function') {
      this.systemThemeQuery = window.matchMedia('(prefers-color-scheme: dark)');
      this.systemThemeQuery.addEventListener('change', this.handleSystemThemeChange);
    }

    this.applyAutomaticTheme();
    this.scheduleAutomaticThemeChange();
  }

  private applyAutomaticTheme(): void {
    const prefersNight = this.systemThemeQuery?.matches ?? false;
    this.themeMode = prefersNight ? 'night' : this.getTimeBasedTheme();
    this.applyTheme();
  }

  private getTimeBasedTheme(): 'day' | 'night' {
    const localHour = new Date().getHours();
    return localHour >= 6 && localHour < 18 ? 'day' : 'night';
  }

  private scheduleAutomaticThemeChange(): void {
    if (this.hasManualThemePreference || typeof window === 'undefined') {
      return;
    }

    const now = new Date();
    const nextChange = new Date(now);
    if (now.getHours() < 6) {
      nextChange.setHours(6, 0, 0, 0);
    } else if (now.getHours() < 18) {
      nextChange.setHours(18, 0, 0, 0);
    } else {
      nextChange.setDate(nextChange.getDate() + 1);
      nextChange.setHours(6, 0, 0, 0);
    }

    const delay = Math.max(nextChange.getTime() - now.getTime(), 1);
    this.automaticThemeTimeout = window.setTimeout(() => {
      this.applyAutomaticTheme();
      this.scheduleAutomaticThemeChange();
    }, delay);
  }

  private applyTheme(): void {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset['theme'] = this.themeMode;
    }
  }

  protected toggleChat(): void {
    this.chatOpen = !this.chatOpen;
    this.chatError = '';
    if (!this.chatOpen) {
      this.stopEmbeddedVoice();
      this.voiceMode = false;
    } else {
      this.conversationScroll.startTurn();
      this.updateEmbeddedConversationScroll();
    }
  }

  // MARKER: MOBILE_VOICE_CONTROLS_START - Toggle recording, cancel on double tap, and close on Back
  protected get isMobileChat(): boolean {
    return window.matchMedia('(max-width: 800px)').matches;
  }

  protected onMobileVoiceTap(event: MouseEvent): void {
    // MARKER: VOICE_PLAYBACK_INPUT_GUARD - Do not start another command while the assistant speaks
    if (this.voiceSpeaking) return;
    const now = Date.now();
    if (event.detail !== 0 && this.mobileVoiceLastTap && now - this.mobileVoiceLastTap < 350) {
      this.closeMobileVoiceSession();
      return;
    }
    this.mobileVoiceLastTap = event.detail === 0 ? 0 : now;
    if (!this.mobileVoiceOpen) this.openMobileVoiceSession();

    if (this.voiceListening && event.detail !== 0) {
      this.mobileVoiceSubmitTimer = window.setTimeout(() => {
        this.mobileVoiceSubmitTimer = undefined;
        if (this.mobileVoiceOpen && this.voiceListening) this.toggleVoiceListening();
      }, 350);
      return;
    }
    if (this.chatRequiresSignIn) {
      this.chatError = 'Sign in to continue the voice conversation.';
    } else if (this.canRetryAgent) {
      this.chatError = 'Retry or cancel the previous request before asking again.';
    } else if (this.chatBusy) {
      this.chatError = 'Please wait for the current response.';
    } else if (!this.chatCoordinatorReady || !this.verifiedUser.ready()) {
      this.chatError = 'Chat is not ready yet. Please try again.';
    } else {
      this.chatError = '';
      this.toggleVoiceListening();
    }
  }

  private openMobileVoiceSession(): void {
    if (this.mobileVoiceOpen) return;
    this.mobileVoiceOpen = true;
    this.chatOpen = true;
    this.voiceMode = true;
    this.chatError = '';
    this.voiceError = '';
    this.mobileVoiceHistoryId = Date.now();
    this.markMobileVoiceHistory();
    this.showVoiceHint();
  }

  private markMobileVoiceHistory(): void {
    window.history.pushState({ ...window.history.state, mobileVoiceHistoryId: this.mobileVoiceHistoryId }, '');
  }

  private closeMobileVoiceSession(removeHistory = true): void {
    if (!this.mobileVoiceOpen) return;
    this.mobileVoiceOpen = false;
    this.chatOpen = false;
    this.voiceMode = false;
    this.mobileVoiceLastTap = 0;
    if (this.mobileVoiceSubmitTimer !== undefined) window.clearTimeout(this.mobileVoiceSubmitTimer);
    this.mobileVoiceSubmitTimer = undefined;
    this.stopEmbeddedVoice();
    if (removeHistory && window.history.state?.mobileVoiceHistoryId === this.mobileVoiceHistoryId) {
      window.history.back();
    }
  }

  @HostListener('window:popstate')
  protected onMobileVoiceBack(): void {
    this.closeMobileVoiceSession(false);
  }

  @HostListener('window:keydown.escape')
  protected onMobileVoiceEscape(): void {
    this.closeMobileVoiceSession();
  }

  @HostListener('window:resize')
  protected onMobileVoiceResize(): void {
    if (!this.isMobileChat) {
      this.closeMobileVoiceSession();
    } else if (this.chatOpen && !this.mobileVoiceOpen) {
      this.toggleChat();
    }
  }
  // MARKER: MOBILE_VOICE_CONTROLS_END

  // MARKER: EMBEDDED_VOICE_CONTROLS_START - Tap once to listen and send the completed command
  protected toggleVoiceMode(): void {
    this.voiceMode = !this.voiceMode;
    this.voiceError = '';
    if (!this.voiceMode) {
      this.stopEmbeddedVoice();
      this.conversationScroll.startTurn();
      this.updateEmbeddedConversationScroll();
    } else {
      this.resetVoiceConversationScroll();
      this.showVoiceHint();
    }
  }

  protected toggleVoiceListening(): void {
    if (this.voiceListening) {
      try {
        this.voiceCapture.stop();
      } catch (error) {
        this.voiceCapture.cancel();
        this.voiceListening = false;
        this.voiceError = 'Could not stop voice input. Please try again.';
        console.error('Could not stop voice input.', safeErrorDetail(error));
      }
      return;
    }
    if (this.voiceSpeaking || this.chatBusy || this.chatRequiresSignIn || this.canRetryAgent || !this.chatCoordinatorReady || !this.verifiedUser.ready()) return;
    this.showVoiceHint();
    this.stopVoicePlayback();
    this.voiceError = '';
    this.clearVoiceCaption();
    this.voiceListening = true;
    try {
      this.voiceCapture.start(
        transcript => this.zone.run(() => {
          this.showVoiceCaption('user', transcript);
          void this.sendChatMessage(transcript);
        }),
        message => this.zone.run(() => { this.voiceError = message; }),
        () => this.zone.run(() => { this.voiceListening = false; })
      );
    } catch (error) {
      this.voiceListening = false;
      this.voiceError = error instanceof Error && error.message === 'Voice input is not supported in this browser. Try a supported browser such as Chrome or Edge.'
        ? error.message
        : 'Could not start voice input.';
      console.error('Could not start voice input.', safeErrorDetail(error));
    }
  }

  private stopVoicePlayback(): void {
    if (this.voiceUtterance) {
      this.voiceUtterance = null;
      window.speechSynthesis.cancel();
    }
    this.voiceSpeaking = false;
  }

  private stopEmbeddedVoice(): void {
    if (this.voiceUsageHintTimer !== undefined) window.clearTimeout(this.voiceUsageHintTimer);
    this.voiceUsageHintTimer = undefined;
    this.showVoiceUsageHint = false;
    this.voiceCapture.cancel();
    this.voiceListening = false;
    this.voiceReplyPending = false;
    this.stopVoicePlayback();
    this.clearVoiceCaption();
  }

  // MARKER: VOICE_CAPTION_TIMING_START - Replace captions and clear them after a readable interval
  private showVoiceCaption(role: 'user' | 'assistant', content: string): void {
    if (!content.trim()) return;
    this.voiceCaption = { role, content };
    this.scheduleVoiceCaptionClear(Math.max(8000, Math.min(120000, content.length * 100)));
    this.resetVoiceConversationScroll();
  }

  private scheduleVoiceCaptionClear(delay: number): void {
    if (this.voiceCaptionTimer !== undefined) window.clearTimeout(this.voiceCaptionTimer);
    this.voiceCaptionTimer = window.setTimeout(() => this.clearVoiceCaption(), delay);
  }

  private clearVoiceCaption(): void {
    if (this.voiceCaptionTimer !== undefined) window.clearTimeout(this.voiceCaptionTimer);
    this.voiceCaptionTimer = undefined;
    this.voiceCaption = null;
  }
  // MARKER: VOICE_CAPTION_TIMING_END

  // MARKER: VOICE_USAGE_HINT_TIMER - Hide the guidance after a short interval
  private showVoiceHint(): void {
    if (this.voiceUsageHintTimer !== undefined) window.clearTimeout(this.voiceUsageHintTimer);
    this.showVoiceUsageHint = true;
    this.voiceUsageHintTimer = window.setTimeout(() => {
      this.showVoiceUsageHint = false;
      this.voiceUsageHintTimer = undefined;
    }, 6000);
  }

  private speakVoiceAnswer(answer: string): void {
    if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
      this.voiceError = this.mobileVoiceOpen
        ? 'Spoken responses are not supported in this browser. Read the answer on screen or open the full chat.'
        : 'Spoken responses are not supported in this browser. You can read the answer below.';
      return;
    }
    this.stopVoicePlayback();
    const utterance = new SpeechSynthesisUtterance(answer);
    this.voiceUtterance = utterance;
    this.voiceSpeaking = true;
    utterance.onend = () => this.zone.run(() => {
      if (this.voiceUtterance === utterance) {
        this.voiceUtterance = null;
        this.voiceSpeaking = false;
        if (this.voiceCaption?.role === 'assistant' && this.voiceCaption.content === answer) {
          this.scheduleVoiceCaptionClear(8000);
        }
      }
    });
    utterance.onerror = () => this.zone.run(() => {
      if (this.voiceUtterance === utterance) {
        this.voiceUtterance = null;
        this.voiceSpeaking = false;
        this.voiceError = this.mobileVoiceOpen
          ? 'Could not play the spoken response. Read the answer on screen or open the full chat.'
          : 'Could not play the spoken response. You can read the answer below.';
      }
    });
    try {
      window.speechSynthesis.speak(utterance);
    } catch (error) {
      this.voiceUtterance = null;
      this.voiceSpeaking = false;
      this.voiceError = this.mobileVoiceOpen
        ? 'Could not play the spoken response. Read the answer on screen or open the full chat.'
        : 'Could not play the spoken response. You can read the answer below.';
      console.error('Could not play the spoken response.', safeErrorDetail(error));
    }
  }
  // MARKER: EMBEDDED_VOICE_CONTROLS_END

  // MARKER: SEPARATE_CHAT_WINDOW - Open the expanded chat without sharing the embedded session
  protected expandChat(prompt?: string): boolean {
    const chatUrl = new URL('/chat', window.location.origin);
    if (prompt) {
      chatUrl.searchParams.set('prompt', prompt);
      chatUrl.searchParams.set('autoSend', '1');
    }
    const chatWindow = window.open(chatUrl.href, 'AditysAI', 'width=900,height=700,resizable=yes,scrollbars=yes');
    if (!chatWindow) {
      this.chatError = 'Allow pop-ups for this site to open the full chat window.';
      return false;
    }
    return true;
  }

  protected onChatInputChange(value: string): void {
    this.chatInput = value;
    this.publishChatSessionState();
  }

  private getChatSessionState(): ChatSessionState {
    return {
      messages: this.chatMessages.slice(1).map(({ role, content }) => ({ role, content })),
      draft: this.chatInput,
      conversationSummary: this.conversationSummary,
      lastRelevantConversation: this.lastRelevantConversation,
      busy: this.chatBusy || this.canRetryAgent,
      requiresSignIn: this.chatRequiresSignIn
    };
  }

  private applyChatSessionState(state: ChatSessionState): void {
    const previousQuestions = this.chatMessages.filter(message => message.role === 'user').length;
    const nextQuestions = state.messages.filter(message => message.role === 'user').length;
    if (nextQuestions > previousQuestions) {
      this.conversationScroll.startTurn();
      this.resetVoiceConversationScroll();
    }
    this.chatMessages.splice(1, this.chatMessages.length - 1, ...state.messages);
    this.chatInput = state.draft;
    this.conversationSummary = state.conversationSummary;
    this.lastRelevantConversation = state.lastRelevantConversation;
    this.chatRequiresSignIn = state.requiresSignIn;
    this.updateEmbeddedConversationScroll();
  }

  // MARKER: EMBEDDED_CHAT_SYNC_START - Join the embedded group and serialize turns across tabs
  private initializeEmbeddedChatSync(): void {
    try {
      const channel = createChatSessionChannel('embedded',
        update => this.zone.run(() => this.receiveEmbeddedChatState(update)),
        message => this.zone.run(() => { this.chatCoordinatorReady = false; this.chatError = message; }));
      this.chatSessionSync = channel;
      void channel.ready.then(() => this.zone.run(() => { this.chatCoordinatorReady = true; }))
        .catch(() => this.zone.run(() => { this.chatError = 'Shared chat is unavailable.'; }));
    } catch {
      this.chatError = 'Shared chat is unavailable in this browser.';
    }
  }

  private receiveEmbeddedChatState(update: ChatSessionUpdate): void {
    this.sharedAgentRetryable = update.retryable;
    if (!this.agentInFlight) {
      if (update.state) this.applyChatSessionState(update.state);
      this.chatBusy = update.busy;
      if (update.notice) this.chatError = update.notice;
    }
  }

  private async acquireEmbeddedAgent(): Promise<WebMcpChat> {
    if (!this.mcpEndpoints) throw new WebMcpChatError('The AI chat endpoint is not available yet.');
    const channel = this.chatSessionSync;
    if (!channel || !this.chatCoordinatorReady || this.chatAcquiring) throw new WebMcpChatError('Shared chat is unavailable or already starting a request.');
    this.chatAcquiring = true;
    let acquired: Awaited<ReturnType<ChatSessionChannel['acquire']>>;
    try {
      acquired = await channel.acquire();
    } finally {
      this.chatAcquiring = false;
    }
    if (!acquired) throw new WebMcpChatError('Another embedded chat is processing a request.');
    this.agentInFlight = true;
    if (acquired.state) this.applyChatSessionState(acquired.state);
    const agent = new WebMcpChat(
      this.mcpEndpoints,
      this.browserTools,
      () => this.verifiedUser.getAccessToken(),
      () => this.router.url,
      async () => {
        try {
          await channel.checkpoint(this.getChatSessionState(), agent.snapshot(this.verifiedUser.getChatSessionId()));
        } catch {
          throw new WebMcpChatError('Could not save chat progress.', true);
        }
      }
    );
    try {
      agent.restore(acquired.agent, this.verifiedUser.getChatSessionId());
    } catch (error) {
      await channel.finish(this.getChatSessionState(), acquired.agent);
      this.agentInFlight = false;
      throw error;
    }
    this.webMcpChat = agent;
    this.pendingAssistantIndex = agent.canRetry ? this.chatMessages.length - 1 : -1;
    return agent;
  }

  private async finishEmbeddedAgent(agent: WebMcpChat): Promise<void> {
    const channel = this.chatSessionSync;
    try {
      if (!channel) throw new Error('The shared chat connection is closed.');
      this.sharedAgentRetryable = agent.canRetry;
      await channel.finish(this.getChatSessionState(), agent.snapshot(this.verifiedUser.getChatSessionId()));
    } catch {
      this.chatError = 'Could not save the shared chat state.';
      channel?.close();
      this.chatCoordinatorReady = false;
    } finally {
      this.agentInFlight = false;
      this.chatBusy = false;
    }
  }
  // MARKER: EMBEDDED_CHAT_SYNC_END

  private publishChatSessionState(): void {
    this.chatSessionSync?.publish(this.getChatSessionState());
  }

  // MARKER: EMBEDDED_CHAT_SCROLL_HANDLERS_START - Follow new turns while respecting manual scrolling
  protected onEmbeddedConversationScroll(): void {
    const container = this.embeddedMessages?.nativeElement;
    if (container) this.conversationScroll.onScroll(container, '.chat-message-user');
  }

  @HostListener('window:resize')
  protected onEmbeddedConversationResize(): void {
    this.updateEmbeddedConversationScroll();
  }

  private updateEmbeddedConversationScroll(): void {
    setTimeout(() => {
      const container = this.embeddedMessages?.nativeElement;
      if (container) this.conversationScroll.update(container, '.chat-message-user', '.chat-message');
    }, 0);
  }

  private resetVoiceConversationScroll(): void {
    setTimeout(() => {
      const container = this.voiceMessages?.nativeElement;
      if (container) container.scrollTop = 0;
    }, 0);
  }
  // MARKER: EMBEDDED_CHAT_SCROLL_HANDLERS_END

  // MARKER: AGENT_WINDOW_CLOSURE - Release the embedded turn when this document leaves
  @HostListener('window:pagehide')
  protected releaseChatOnPageHide(): void {
    this.stopEmbeddedVoice();
    this.chatSessionSync?.close();
    this.chatSessionSync = undefined;
    this.chatCoordinatorReady = false;
  }

  // MARKER: EMBEDDED_CHAT_RECONNECT - Rejoin after a back-forward cache restore
  @HostListener('window:pageshow', ['$event'])
  protected reconnectEmbeddedChat(event: PageTransitionEvent): void {
    if (event.persisted && !this.chatSessionSync) this.initializeEmbeddedChatSync();
  }

  // MARKER: CHAT_SYSTEM_START - AI chat message handling with Intelli Chat API
  @HostListener('window:open-ai-project', ['$event'])
  protected openProjectAssistant(event: Event): void {
    const prompt = (event as CustomEvent<{ prompt: string }>).detail.prompt;
    // MARKER: MOBILE_PROJECT_CHAT - Keep project prompts available without opening a mobile panel
    if (this.isMobileChat) {
      void this.router.navigate(['/chat'], { queryParams: { prompt } });
      return;
    }
    this.chatOpen = true;
    this.chatInput = prompt;
    this.chatError = '';
  }

  @HostListener('window:open-chat-signin')
  protected openChatSignIn(): void {
    this.chatVerificationDialog?.open();
  }

  protected onChatInputKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) {
      return;
    }

    event.preventDefault();
    void this.sendChatMessage();
  }

  protected resizeChatInput(event: Event): void {
    const textarea = event.target;
    if (!(textarea instanceof HTMLTextAreaElement)) {
      return;
    }

    textarea.style.height = 'auto';
    const maxHeight = Number.parseFloat(getComputedStyle(textarea).maxHeight);
    const contentHeight = textarea.scrollHeight;
    textarea.style.height = `${Math.min(contentHeight, maxHeight)}px`;
    textarea.style.overflowY = contentHeight > maxHeight ? 'auto' : 'hidden';
  }

  protected async sendChatMessage(voiceContent?: string): Promise<void> {
    // MARKER: VOICE_CHAT_SUBMISSION - Preserve the text draft when sending a spoken command
    const content = (voiceContent ?? this.chatInput).trim();
    if (!content || this.chatBusy || this.chatRequiresSignIn) {
      if (voiceContent && (this.chatBusy || this.chatRequiresSignIn)) {
        this.voiceError = 'Chat is busy or requires sign-in. Your spoken command was not sent.';
      }
      return;
    }

    if (!this.verifiedUser.ready()) {
      this.chatError = 'Checking your sign-in session. Please try again in a moment.';
      return;
    }

    if (!this.mcpEndpoints) {
      this.chatError = 'The AI chat endpoint is not available yet. Please try again shortly.';
      return;
    }
    if (content.length > 4000) {
      this.chatError = 'Messages must be no longer than 4,000 characters.';
      return;
    }

    let agent: WebMcpChat;
    try {
      agent = await this.acquireEmbeddedAgent();
    } catch (error) {
      this.chatError = error instanceof WebMcpChatError ? error.message : 'Could not acquire the shared chat.';
      return;
    }
    if (agent.canRetry) {
      this.chatError = 'Retry the previous request before sending a new message.';
      await this.finishEmbeddedAgent(agent);
      return;
    }
    if (voiceContent !== undefined && !this.voiceMode) {
      await this.finishEmbeddedAgent(agent);
      return;
    }

    this.chatMessages.push({ role: 'user', content });
    if (voiceContent === undefined) this.chatInput = '';
    this.voiceReplyPending = voiceContent !== undefined;
    this.chatError = '';
    this.chatRequiresSignIn = false;
    this.chatBusy = true;
    const assistantMessage: ChatMessage = { role: 'assistant', content: '' };
    this.pendingAssistantIndex = this.chatMessages.length;
    this.chatMessages.push(assistantMessage);
    this.publishChatSessionState();
    this.conversationScroll.startTurn();
    this.updateEmbeddedConversationScroll();
    this.resetVoiceConversationScroll();

    try {
      this.completeAgentAnswer(await agent.start(content));
    } catch (error: unknown) {
      this.handleAgentError(error);
    } finally {
      this.chatBusy = false;
      await this.finishEmbeddedAgent(agent);
    }
  }

  // MARKER: EMBEDDED_AGENT_RETRY_START - Retry the exact request without repeating browser actions
  protected get canRetryAgent(): boolean {
    return this.agentInFlight ? !!this.webMcpChat?.canRetry : this.sharedAgentRetryable;
  }

  protected async retryAgent(): Promise<void> {
    if (!this.canRetryAgent || this.chatBusy) {
      return;
    }
    let agent: WebMcpChat;
    try {
      agent = await this.acquireEmbeddedAgent();
    } catch (error) {
      this.chatError = error instanceof WebMcpChatError ? error.message : 'Could not acquire the shared chat.';
      return;
    }
    this.chatBusy = true;
    this.chatError = '';
    this.publishChatSessionState();
    try {
      this.completeAgentAnswer(await agent.resume());
    } catch (error: unknown) {
      this.handleAgentError(error);
    } finally {
      this.chatBusy = false;
      await this.finishEmbeddedAgent(agent);
    }
  }

  protected async cancelAgent(): Promise<void> {
    if (!this.canRetryAgent || this.chatBusy) {
      return;
    }
    let agent: WebMcpChat;
    try {
      agent = await this.acquireEmbeddedAgent();
    } catch (error) {
      this.chatError = error instanceof WebMcpChatError ? error.message : 'Could not acquire the shared chat.';
      return;
    }
    this.chatBusy = true;
    this.publishChatSessionState();
    try {
      const cancelled = await agent.cancel();
      this.handleAgentError(new WebMcpChatError(cancelled
        ? 'Request cancelled. Any action already started may still have occurred.'
        : 'Request abandoned; the server may still process it. Any action already started may still have occurred.'));
    } catch (error: unknown) {
      this.handleAgentError(error);
    } finally {
      this.chatBusy = false;
      await this.finishEmbeddedAgent(agent);
    }
  }

  private completeAgentAnswer(answer: string): void {
    const message = this.chatMessages[this.pendingAssistantIndex];
    if (!message || message.role !== 'assistant') {
      throw new Error('The chat conversation changed while the response was being processed.');
    }
    message.content = answer;
    this.updateEmbeddedConversationScroll();
    const question = this.chatMessages[this.pendingAssistantIndex - 1]?.content ?? '';
    this.conversationSummary = [this.conversationSummary, this.lastRelevantConversation].filter(Boolean).join('\n');
    this.lastRelevantConversation = `User: ${question}\nAssistant: ${answer}`;
    this.pendingAssistantIndex = -1;
    if (this.voiceReplyPending && this.voiceMode && this.chatOpen) {
      this.showVoiceCaption('assistant', answer);
      this.speakVoiceAnswer(answer);
    }
    this.voiceReplyPending = false;
  }

  private handleAgentError(error: unknown): void {
    if (error instanceof WebMcpChatError && error.invalidSession) {
      this.verifiedUser.clear();
    }
    this.chatRequiresSignIn = error instanceof WebMcpChatError && error.signInRequired;
    // MARKER: EMBEDDED_URL_FREE_FAILURE - Only locally constructed agent errors are shown verbatim
    this.chatError = error instanceof WebMcpChatError
      ? error.message
      : safeApiError(error, 'The chat request failed');
    if (!this.canRetryAgent) {
      this.voiceReplyPending = false;
      const message = this.chatMessages[this.pendingAssistantIndex];
      if (message?.role === 'assistant' && !message.content) {
        this.chatMessages.splice(this.pendingAssistantIndex, 1);
      }
      this.pendingAssistantIndex = -1;
    }
  }
  // MARKER: EMBEDDED_AGENT_RETRY_END
  // MARKER: CHAT_SYSTEM_END
}
