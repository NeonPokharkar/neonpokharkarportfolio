import { AfterViewChecked, Component, Directive, effect, ElementRef, HostListener, Input, NgZone, OnDestroy, OnInit, Pipe, PipeTransform, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Marked } from 'marked';
import { Subscription } from 'rxjs';
import { chatAuthenticationPrompt, createChatRequestHeaders, isChatAuthenticationRequired } from '../../utility/chat-auth';
import { ChatSessionChannel, ChatSessionState, ChatSessionUpdate, createChatSessionChannel } from '../../utility/chat-session';
import { readIntelliChatFinalAnswer } from '../../utility/intelli-chat-stream';
import { VerifiedUserService } from '../../services/verified-user.service';
import { backendUrl } from '../../utility/backend-config';
import { BrowserSpeechRecognition, getSpeechRecognition, speechRecognitionError } from '../../utility/speech-recognition';
import { bundledAsset } from '../../utility/bundled-assets';
import { safeApiError, safeErrorDetail } from '../../utility/safe-error';
import { ChatTurnScroll } from '../../utility/chat-turn-scroll';
import { renderChatStreamFades, scheduleChatStreamFades, updateChatStreamFades } from '../../utility/chat-stream-fade';

const chatMarkdown = new Marked({
  gfm: true,
  breaks: true,
  renderer: {
    html: ({ text }) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'),
    image: ({ text }) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  }
});

@Pipe({ name: 'chatMarkdown', standalone: true })
class ChatMarkdownPipe implements PipeTransform {
  transform(content: string): string {
    return chatMarkdown.parse(content, { async: false });
  }
}

// MARKER: EXPANDED_CHAT_STREAM_FADE_START - Animate newly rendered Markdown text while a response streams
@Directive({ selector: '[streamFade]', standalone: true })
class ChatStreamFadeDirective implements AfterViewChecked, OnDestroy {
  @Input() streamFade = '';
  @Input() streamFadeActive = false;
  private renderedHtml: string | null = null;
  private wasActive = false;
  private previousText = '';
  private ranges: ReturnType<typeof updateChatStreamFades> = [];
  private fadeTimer?: ReturnType<typeof setTimeout>;

  constructor(private element: ElementRef<HTMLElement>) {}

  ngAfterViewChecked(): void {
    if (this.renderedHtml === this.streamFade && this.wasActive === this.streamFadeActive) return;
    const now = Date.now();
    const text = this.element.nativeElement.textContent ?? '';
    this.ranges = updateChatStreamFades(this.previousText, text, this.ranges, this.streamFadeActive, now);
    this.ranges = scheduleChatStreamFades(text, this.ranges, now, this.wasActive && !this.streamFadeActive);
    renderChatStreamFades(this.element.nativeElement, this.ranges, now);
    this.previousText = text;
    this.renderedHtml = this.streamFade;
    this.wasActive = this.streamFadeActive;
    this.updateFadeTimer();
  }

  private updateFadeTimer(): void {
    if (!this.ranges.some(range => range.startedAt === null)) {
      clearTimeout(this.fadeTimer);
      this.fadeTimer = undefined;
    } else if (!this.fadeTimer) {
      // MARKER: EXPANDED_CHAT_FADE_FALLBACK - Reveal unfinished sentences without waiting indefinitely
      this.fadeTimer = setTimeout(() => {
        this.fadeTimer = undefined;
        const now = Date.now();
        this.ranges = scheduleChatStreamFades(this.previousText, this.ranges, now, true);
        renderChatStreamFades(this.element.nativeElement, this.ranges, now);
      }, 700);
    }
  }

  ngOnDestroy(): void {
    clearTimeout(this.fadeTimer);
  }
}
// MARKER: EXPANDED_CHAT_STREAM_FADE_END

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  // MARKER: EXPANDED_CHAT_PROGRESS_STATE - Keep tool progress separate from the assistant's answer
  status?: string;
}

interface WelcomeContent {
  tagline: string;
  suggestions: { icon: string; label: string; prompt: string }[];
}

function isWelcomeContent(value: unknown): value is WelcomeContent {
  if (typeof value !== 'object' || value === null || !('tagline' in value) || !('suggestions' in value)) {
    return false;
  }
  return typeof value.tagline === 'string' && value.tagline.trim().length > 0 &&
    Array.isArray(value.suggestions) && value.suggestions.every((suggestion: unknown) =>
      typeof suggestion === 'object' && suggestion !== null &&
      'icon' in suggestion && typeof suggestion.icon === 'string' &&
      'label' in suggestion && typeof suggestion.label === 'string' && suggestion.label.trim().length > 0 &&
      'prompt' in suggestion && typeof suggestion.prompt === 'string' && suggestion.prompt.trim().length > 0
    );
}

@Component({
  selector: 'app-chat-page',
  standalone: true,
  imports: [FormsModule, ChatMarkdownPipe, ChatStreamFadeDirective],
  templateUrl: './chat-page.component.html',
  styleUrl: './chat-page.component.css'
})
export class ChatPageComponent implements OnInit, OnDestroy {
  protected intelliChatEndpoint = '';
  protected chatBusy = false;
  protected chatInput = '';
  protected chatError = '';
  protected chatRequiresSignIn = false;
  protected voiceError = '';
  protected actionNotice = '';
  protected welcomeContent: WelcomeContent | null = null;
  protected welcomeError = '';
  protected voiceListening = false;
  protected voiceStopping = false;
  protected isWelcomeState = true;
  protected hasNewTurn = false;
  protected readonly chatMessages: ChatMessage[] = [
    {
      role: 'assistant',
      content: 'Hi! I am Aditya\'s AI assistant. Ask me about his experience, projects, or technical skills.'
    }
  ];

  private conversationSummary = '';
  private lastRelevantConversation = '';
  private recognition: BrowserSpeechRecognition | null = null;
  // MARKER: EXPANDED_CHAT_TURN_SCROLL - Anchor new turns without interrupting manual scrolling
  private readonly conversationScroll = new ChatTurnScroll();
  private promptSubscription?: Subscription;
  private initialPromptHandled = false;
  private destroyed = false;
  private chatSessionSync?: ChatSessionChannel;
  protected chatCoordinatorReady = false;
  private chatInFlight = false;
  private chatAcquiring = false;
  @ViewChild('messagesContainer') private messagesContainer?: ElementRef<HTMLDivElement>;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private zone: NgZone,
    protected readonly verifiedUser: VerifiedUserService
  ) {
    effect(() => {
      if (this.verifiedUser.user()) {
        this.chatRequiresSignIn = false;
      }
    });
  }

  async ngOnInit(): Promise<void> {
    this.initializeChatSessionSync();
    void this.loadWelcomeContent();
    await this.loadProfile();
    try {
      await this.chatSessionSync?.ready;
    } catch {
      this.chatError = 'Shared chat is unavailable.';
    }
    if (this.destroyed) {
      return;
    }

    this.promptSubscription = this.route.queryParamMap.subscribe(params => {
      const prompt = params.get('prompt');
      if (prompt) {
        this.chatInput = prompt;
        this.publishChatSessionState();
        if (params.get('autoSend') === '1' && !this.initialPromptHandled) {
          this.initialPromptHandled = true;
          void this.submitInitialPrompt();
        }
      }
    });

    // Auto-focus the input field
    setTimeout(() => {
      const input = document.querySelector<HTMLTextAreaElement>('textarea[name="chatInput"]');
      input?.focus();
    }, 100);
  }

  private async loadWelcomeContent(): Promise<void> {
    try {
      // MARKER: EXPANDED_CHAT_BUNDLED_CONTENT_START - Use build-time welcome and profile data
      const content = bundledAsset('assets/chat/welcome.json');
      if (!isWelcomeContent(content)) {
        throw new Error('Welcome content has an invalid format.');
      }
      this.welcomeContent = content;
    } catch (error) {
      console.error('Could not load chat welcome content.', safeErrorDetail(error));
      this.welcomeError = 'Could not load the welcome message and suggested questions. You can still type a question below.';
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.chatSessionSync?.close();
    this.promptSubscription?.unsubscribe();
    this.cancelDictation();
  }

  protected onChatInputChange(value: string): void {
    this.chatInput = value;
    this.publishChatSessionState();
  }

  // MARKER: EXPANDED_CHAT_SYNC_START - Share the legacy conversation only with expanded windows
  private initializeChatSessionSync(): void {
    try {
      const channel = createChatSessionChannel('expanded',
        update => this.zone.run(() => this.receiveChatSessionState(update)),
        message => this.zone.run(() => { this.chatCoordinatorReady = false; this.chatError = message; }));
      this.chatSessionSync = channel;
      void channel.ready.then(() => this.zone.run(() => { this.chatCoordinatorReady = true; }))
        .catch(() => this.zone.run(() => { this.chatError = 'Shared chat is unavailable.'; }));
    } catch {
      this.chatError = 'Shared chat is unavailable in this browser.';
    }
  }

  private receiveChatSessionState(update: ChatSessionUpdate): void {
    if (this.chatInFlight) return;
    if (update.state) this.applyChatSessionState(update.state);
    this.chatBusy = update.busy;
    if (update.notice) this.chatError = update.notice;
  }

  private getChatSessionState(): ChatSessionState {
    return {
      // MARKER: EXPANDED_CHAT_PROGRESS_SYNC - Share progress with other expanded chat windows
      messages: this.chatMessages.slice(1).map(({ role, content, status }) =>
        status === undefined ? { role, content } : { role, content, status }),
      draft: this.chatInput,
      conversationSummary: this.conversationSummary,
      lastRelevantConversation: this.lastRelevantConversation,
      busy: this.chatBusy,
      requiresSignIn: this.chatRequiresSignIn
    };
  }

  private applyChatSessionState(state: ChatSessionState): void {
    const previousQuestions = this.chatMessages.filter(message => message.role === 'user').length;
    const nextQuestions = state.messages.filter(message => message.role === 'user').length;
    if (nextQuestions > previousQuestions) this.conversationScroll.startTurn();
    this.chatMessages.splice(1, this.chatMessages.length - 1, ...state.messages);
    this.chatInput = state.draft;
    this.conversationSummary = state.conversationSummary;
    this.lastRelevantConversation = state.lastRelevantConversation;
    this.chatRequiresSignIn = state.requiresSignIn;
    this.isWelcomeState = !state.messages.some(message => message.content.trim().length > 0);
    this.hasNewTurn = state.messages.length > 0;
    this.updateConversationScroll();
  }

  private publishChatSessionState(): void {
    this.chatSessionSync?.publish(this.getChatSessionState());
  }
  // MARKER: EXPANDED_CHAT_SYNC_END

  // MARKER: EXPANDED_CHAT_LIFECYCLE - Release and rejoin the expanded group on page transitions
  @HostListener('window:pagehide')
  protected closeChatSession(): void {
    this.chatSessionSync?.close();
    this.chatSessionSync = undefined;
    this.chatCoordinatorReady = false;
  }

  @HostListener('window:pageshow', ['$event'])
  protected reconnectChatSession(event: PageTransitionEvent): void {
    if (event.persisted && !this.chatSessionSync) this.initializeChatSessionSync();
  }

  private async submitInitialPrompt(): Promise<void> {
    try {
      const cleared = await this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { prompt: null, autoSend: null },
        queryParamsHandling: 'merge',
        replaceUrl: true
      });
      if (!cleared) {
        throw new Error('Could not clear the initial chat prompt.');
      }
      if (!this.destroyed) {
        await this.sendChatMessage();
      }
    } catch (error) {
      console.error('Could not submit the initial chat prompt.', safeErrorDetail(error));
      this.chatError = 'Could not submit the question automatically. Please send it manually.';
    }
  }

  protected toggleDictation(): void {
    if (this.recognition) {
      if (!this.voiceStopping) {
        this.voiceStopping = true;
        this.recognition.stop();
      }
      return;
    }

    // MARKER: EXPANDED_SPEECH_HELPER - Reuse the browser speech support and error messages
    const SpeechRecognition = getSpeechRecognition();
    if (!SpeechRecognition) {
      this.voiceError = 'Voice input is not supported in this browser. Try a supported browser such as Chrome or Edge.';
      return;
    }

    this.voiceError = '';
    const recognition = new SpeechRecognition();
    const finalResults = new Set<number>();
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.lang = navigator.language || 'en-US';
    recognition.onresult = (event) => this.zone.run(() => {
      if (this.recognition !== recognition) return;
      for (let index = event.resultIndex; index < event.results.length; index++) {
        const result = event.results[index];
        if (result.isFinal && !finalResults.has(index)) {
          finalResults.add(index);
          const transcript = result[0].transcript.trim();
          if (transcript) {
            this.chatInput += `${this.chatInput && !/\s$/.test(this.chatInput) ? ' ' : ''}${transcript}`;
          }
        }
      }
    });
    recognition.onerror = (event) => this.zone.run(() => {
      if (this.recognition !== recognition) return;
      this.voiceError = speechRecognitionError(event.error);
    });
    recognition.onend = () => this.zone.run(() => {
      if (this.recognition !== recognition) return;
      this.recognition = null;
      this.voiceListening = false;
      this.voiceStopping = false;
    });
    this.recognition = recognition;
    this.voiceListening = true;
    try {
      recognition.start();
    } catch (error) {
      this.recognition = null;
      this.voiceListening = false;
      this.voiceError = 'Could not start voice input. Check your microphone and try again.';
      console.error('Could not start voice input.', safeErrorDetail(error));
    }
  }

  private cancelDictation(): void {
    const recognition = this.recognition;
    this.recognition = null;
    this.voiceListening = false;
    this.voiceStopping = false;
    recognition?.abort();
  }

  private async loadProfile(): Promise<void> {
    try {
      // MARKER: EXPANDED_CHAT_BACKEND - Resolve the configured legacy chat endpoint
      const profile = bundledAsset('assets/profile/profile.json');
      // MARKER: EXPANDED_CHAT_BUNDLED_CONTENT_END
      this.intelliChatEndpoint = backendUrl(profile, 'intelliChat').href;
    } catch {
      this.chatError = 'Failed to load profile configuration.';
    }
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

  protected async sendChatMessage(): Promise<void> {
    const content = this.chatInput.trim();
    if (!content || this.chatBusy || this.chatRequiresSignIn || this.chatAcquiring) {
      return;
    }

    if (!this.verifiedUser.ready()) {
      this.chatError = 'Checking your sign-in session. Please try again in a moment.';
      return;
    }

    if (!this.intelliChatEndpoint) {
      this.chatError = 'The AI chat endpoint is not available yet. Please try again shortly.';
      return;
    }

    const channel = this.chatSessionSync;
    if (!channel || !this.chatCoordinatorReady) {
      this.chatError = 'Shared chat is unavailable. Reload the page to try again.';
      return;
    }
    this.chatBusy = true;
    this.chatAcquiring = true;
    try {
      const acquired = await channel.acquire();
      if (!acquired) {
        this.chatError = 'Another expanded chat is processing a request.';
        this.chatBusy = false;
        return;
      }
      this.chatInFlight = true;
      if (acquired.state) this.applyChatSessionState(acquired.state);
    } catch {
      this.chatError = 'Could not acquire the shared chat.';
      this.chatBusy = false;
      return;
    } finally {
      this.chatAcquiring = false;
    }
    if (!this.chatInFlight) {
      this.chatBusy = false;
      return;
    }
    this.cancelDictation();
    this.isWelcomeState = false; // Switch to conversation view when first message is sent
    this.chatMessages.push({ role: 'user', content });
    this.chatInput = '';
    this.chatError = '';
    this.chatRequiresSignIn = false;
    this.actionNotice = '';
    this.chatBusy = true;
    const assistantMessage: ChatMessage = { role: 'assistant', content: '' };
    this.chatMessages.push(assistantMessage);
    this.publishChatSessionState();

    this.hasNewTurn = true;
    this.conversationScroll.startTurn();
    this.updateConversationScroll();

    try {
      const accessToken = this.verifiedUser.getAccessToken();
      const response = await fetch(this.intelliChatEndpoint, {
        method: 'POST',
        headers: createChatRequestHeaders(accessToken),
        body: JSON.stringify({
          query: content,
          conversation_summary: this.conversationSummary,
          last_relevant_conversation: this.lastRelevantConversation
        })
      });

      if (await isChatAuthenticationRequired(response)) {
        if (accessToken) {
          this.verifiedUser.clear();
        }
        this.chatMessages.splice(this.chatMessages.indexOf(assistantMessage), 1);
        this.chatRequiresSignIn = true;
        this.publishChatSessionState();
        this.updateConversationScroll();
        return;
      }

      if (!response.ok) {
        throw new Error(`The AI chat server returned HTTP ${response.status}.`);
      }

      assistantMessage.content = await readIntelliChatFinalAnswer(
        response,
        (answer) => {
          // MARKER: EXPANDED_CHAT_STREAM_UPDATE - Render and synchronize each streamed answer
          this.zone.run(() => {
            assistantMessage.content = answer;
            if (answer.trim()) delete assistantMessage.status;
            this.publishChatSessionState();
            this.updateConversationScroll();
          });
        },
        (status) => {
          // MARKER: EXPANDED_CHAT_STATUS_UPDATE - Display the latest progress until answer text arrives
          this.zone.run(() => {
            if (assistantMessage.content.trim()) return;
            assistantMessage.status = status;
            this.publishChatSessionState();
            this.updateConversationScroll();
          });
        }
      );

      this.conversationSummary = [this.conversationSummary, this.lastRelevantConversation]
        .filter(Boolean)
        .join('\n');
      this.lastRelevantConversation = `User: ${content}\nAssistant: ${assistantMessage.content}`;
      this.publishChatSessionState();
      this.updateConversationScroll();
    } catch (error: unknown) {
      const assistantMessageIndex = this.chatMessages.indexOf(assistantMessage);
      if (assistantMessageIndex !== -1) {
        this.chatMessages.splice(assistantMessageIndex, 1);
      }
      // MARKER: EXPANDED_URL_FREE_FAILURE - Avoid exposing the endpoint or exception
      this.chatError = safeApiError(error, 'The AI chat request failed. Check your connection and try again');
      this.publishChatSessionState();
      this.updateConversationScroll();
    } finally {
      this.chatBusy = false;
      try {
        await channel.finish(this.getChatSessionState(), null);
      } catch {
        this.chatError = 'Could not save the shared chat state.';
        channel.close();
        this.chatCoordinatorReady = false;
      } finally {
        this.chatInFlight = false;
      }
    }
  }

  protected openGoogleSignIn(): void {
    window.dispatchEvent(new CustomEvent('open-chat-signin'));
  }

  protected get chatAuthenticationMessage(): string {
    return chatAuthenticationPrompt;
  }

  protected submitSuggestion(suggestion: string): void {
    this.cancelDictation();
    this.chatInput = suggestion;
    this.publishChatSessionState();
    // Send the message after a brief delay to allow Angular change detection
    setTimeout(() => {
      this.sendChatMessage();
    }, 0);
  }

  protected onConversationScroll(): void {
    const container = this.messagesContainer?.nativeElement;
    if (container) {
      this.conversationScroll.onScroll(container, '.chat-message-expanded-user');
    }
  }

  @HostListener('window:resize')
  protected onConversationResize(): void {
    if (this.hasNewTurn) {
      this.updateConversationScroll();
    }
  }

  private updateConversationScroll(): void {
    setTimeout(() => {
      const container = this.messagesContainer?.nativeElement;
      if (container) this.conversationScroll.update(container, '.chat-message-expanded-user', '.chat-message-expanded');
    }, 0);
  }

  protected async copyToClipboard(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.actionNotice = 'Response copied.';
    } catch (error) {
      console.error('Failed to copy response.', safeErrorDetail(error));
      this.actionNotice = 'Could not copy the response. Check your browser permissions.';
    }
  }

  protected async shareResponse(text: string): Promise<void> {
    if (!navigator.share) {
      await this.copyToClipboard(text);
      if (this.actionNotice === 'Response copied.') {
        this.actionNotice = 'Sharing is unavailable here; response copied instead.';
      }
      return;
    }

    try {
      await navigator.share({ text });
      this.actionNotice = '';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      console.error('Failed to share response.', safeErrorDetail(error));
      this.actionNotice = 'Could not share the response. Please try again.';
    }
  }
}
