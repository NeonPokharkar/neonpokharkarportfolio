# 🎯 Marker System - Master Reference

**Status:** ✅ Complete | **Markers:** 34+ | **Build:** Passing  
**Last Updated:** November 24, 2026

---

## 📋 Quick Start

1. **New to this?** → Read the section below: "How It Works"
2. **Want to edit something?** → Jump to: "Common Tasks" 
3. **Adding new code?** → Follow: ".COPILOT_INSTRUCTIONS.md"
4. **Need details?** → Check: "All Markers by File"

---

## 🏷️ How It Works

Every important section in your code has a **marker comment**:

```typescript
// MARKER: FEATURE_NAME - What this does
```

**To find any section:**
1. Press `Ctrl+F` in VS Code
2. Type: `MARKER: SECTION_NAME`
3. Jump directly to it

**That's it!** No more scrolling through hundreds of lines.

---

## 🚀 Common Tasks (Copy the Marker Name to Search)

| Task | Marker to Search | File | Edit |
|------|-----------------|------|------|
| Update email | `MARKER: PROFILE_DATA_SECTION` | `src/assets/profile/profile.json` | email field |
| Update phone | `MARKER: PROFILE_DATA_SECTION` | `src/assets/profile/profile.json` | phone field |
| Change availability | `MARKER: PROFILE_DATA_SECTION` | `src/assets/profile/profile.json` | availability object |
| Add work experience | - | `src/assets/experience/experience.json` | Add entry |
| Add education | - | `src/assets/education/education.json` | Add entry |
| Add project | - | `src/assets/projects/projects.json` | Add entry |
| Update hero headline | `MARKER: HERO_BACKGROUND_AND_COPY` | `src/app/main/app.component.html` | <h1> text |
| Change intro text | `MARKER: INTRO_SECTION` | `src/app/main/app.component.html` | <p> text |
| Modify availability indicator | `MARKER: CURRENT_FOCUS_SECTION` | `src/assets/profile/profile.json` | state/label/activity |
| Update nav menu | `MARKER: MAIN_NAVIGATION` | `src/app/main/app.component.html` | <a> tags |
| Modify PDF resume | `MARKER: PDF_GENERATION_SECTION_START` | `src/app/main/app.component.ts` | generateResumePdf() |
| Change theme colors | `MARKER: THEME_PALETTE_START` | `src/app/main/theme.css` | Palette and day/night overrides |
| Modify AI chat | `MARKER: CHAT_SYSTEM_START` | `src/app/main/app.component.ts` | sendChatMessage() |
| Update social links | `MARKER: PROFILE_DATA_SECTION` | `src/assets/profile/profile.json` | linkedin/github |

**Note:** Items without markers are in JSON files - edit directly!

---

## 📍 All Markers by File

### IntelliChat streaming

| Marker | Purpose | File | Edit For |
|--------|---------|------|----------|
| `INTELLI_CHAT_ORDERED_CHUNKS_START/END` | Store chunks by sequence | `src/app/utility/intelli-chat-stream.ts` | Chunk assembly |
| `INTELLI_CHAT_STATUS_EVENTS` | Forward progress events without mixing them into answers | `src/app/utility/intelli-chat-stream.ts` | Stream progress |
| `INTELLI_CHAT_CHUNK_EVENTS_START/END` | Validate and render ordered chunk events | `src/app/utility/intelli-chat-stream.ts` | Stream protocol |
| `EXPANDED_CHAT_STREAM_UPDATE` | Render and synchronize partial answers in Angular | `src/app/components/chat-page/chat-page.component.ts` | Expanded chat updates |
| `SHARED_CHAT_PROGRESS` | Allow transient progress in shared chat messages | `src/app/utility/chat-session.ts` | Shared progress schema |
| `EXPANDED_CHAT_PROGRESS_STATE` | Store progress independently from the answer | `src/app/components/chat-page/chat-page.component.ts` | Progress state |
| `EXPANDED_CHAT_PROGRESS_SYNC` | Publish progress to expanded chat windows | `src/app/components/chat-page/chat-page.component.ts` | Progress synchronization |
| `EXPANDED_CHAT_STATUS_UPDATE` | Update progress until the answer arrives | `src/app/components/chat-page/chat-page.component.ts` | Progress updates |
| `EXPANDED_CHAT_STATUS_VIEW` | Display progress in the thinking indicator | `src/app/components/chat-page/chat-page.component.html` | Progress display |
| `INTELLI_CHAT_STREAM_TESTS` | Exercise streaming, ordering, and legacy responses | `scripts/intelli-chat-stream.test.mjs` | Stream regression tests |
| `INTELLI_CHAT_STATUS_TESTS` | Verify streamed progress is separate from answers | `scripts/intelli-chat-stream.test.mjs` | Progress regression tests |
| `CHAT_COORDINATOR_PROGRESS_TEST` | Verify expanded progress is synchronized separately | `scripts/chat-session.test.mjs` | Shared progress regression |
| `CHAT_STREAM_FADE_RANGES_START/END` | Track buffered and queued visible text | `src/app/utility/chat-stream-fade.ts` | Fade timing and ordering |
| `CHAT_STREAM_SENTENCE_QUEUE_START/END` | Queue 500ms, left-to-right sentence reveals | `src/app/utility/chat-stream-fade.ts` | Sentence grouping and reveal timing |
| `CHAT_STREAM_FADE_RENDER_START/END` | Wrap new text in the sanitized Markdown DOM | `src/app/utility/chat-stream-fade.ts` | Fade rendering |
| `EXPANDED_CHAT_STREAM_FADE_START/END` | Animate updated Markdown while a response streams | `src/app/components/chat-page/chat-page.component.ts` | Streaming animation lifecycle |
| `EXPANDED_CHAT_FADE_FALLBACK` | Reveal unfinished sentences after a short wait | `src/app/components/chat-page/chat-page.component.ts` | Streaming fallback timing |
| `EXPANDED_CHAT_STREAM_FADE_VIEW` | Bind the active response to its fade directive | `src/app/components/chat-page/chat-page.component.html` | Streaming presentation |
| `EXPANDED_CHAT_STREAM_FADE_STYLES` | Style chunk fades and reduced motion | `src/app/components/chat-page/chat-page.component.css` | Fade appearance |
| `CHAT_STREAM_FADE_TESTS` | Exercise fade ranges and Unicode updates | `scripts/chat-stream-fade.test.mjs` | Fade regression tests |

### Contextual suggestions API

| Marker | Purpose | File | Edit For |
|--------|---------|------|----------|
| `QUESTION_SUGGESTIONS_API_START/END` | Request and validate public API suggestions | `src/app/utility/question-suggestions.ts` | API contract and errors |
| `CONTEXT_SUGGESTION_REQUEST` | Track cancellation of an active request | `src/app/main/app.component.ts` | Request lifecycle |
| `CONTEXT_SUGGESTIONS_LOADING_START/END` | Load API questions before falling back to local templates | `src/app/main/app.component.ts` | Palette loading and fallback |
| `CONTEXT_LOCAL_FALLBACK_START/END` | Select bundled questions only after API failure | `src/app/main/app.component.ts` | Fallback selection |
| `CONTEXT_LOADING_FOCUS` | Retain keyboard focus while questions are loading | `src/app/main/app.component.ts` | Palette keyboard access |
| `CONTEXT_LOADING_SPINNER` | Show a loading indicator in the palette | `src/app/main/app.component.html` | Loading indicator |
| `CONTEXT_LOADING_SPINNER_STYLES` | Style the loading indicator and reduced-motion state | `src/app/main/app.component.css` | Loading appearance |
| `CONTEXT_HOVER_HINT` | Separate the pointer hint from dialog instructions | `src/app/main/app.component.html` | Pointer hint |
| `CONTEXT_HOVER_HINT_STYLES` | Position the pointer hint independently | `src/app/main/app.component.css` | Hint appearance |
| `CONTEXT_SUGGESTIONS_STATUS` | Announce request status in the palette | `src/app/main/app.component.html` | Loading and error messages |
| `QUESTION_SUGGESTIONS_TESTS` | Exercise API requests, failures, and palette lifecycle | `scripts/question-suggestions.test.mjs` | Suggestions regression tests |

### Mobile drawer profile

| Marker | Purpose | File | Edit For |
|--------|---------|------|----------|
| `MOBILE_DRAWER_PROFILE_START/END` | Show signed-in account details and sign-out in the drawer | `src/app/main/app.component.html` | Drawer account options |
| `MOBILE_DRAWER_PROFILE_STYLES` | Hide drawer account options on desktop | `src/app/main/app.component.css` | Desktop visibility |
| `MOBILE_DRAWER_PROFILE_LAYOUT` | Lay out account options and scrollable drawer items | `src/app/main/app.component.css` | Mobile drawer appearance |
| `MOBILE_DRAWER_RESUME_START/END` | Offer download or email at the end of the drawer | `src/app/main/app.component.html` | Drawer resume action |
| `MOBILE_DRAWER_RESUME_VISIBILITY` | Hide the drawer resume action on desktop | `src/app/main/app.component.css` | Desktop visibility |
| `MOBILE_DRAWER_RESUME_LAYOUT` | Style and position the drawer resume action | `src/app/main/app.component.css` | Mobile drawer appearance |

### Shared day and night theme

| Marker | Purpose | File | Edit For |
|--------|---------|------|----------|
| `THEME_PALETTE_START/END` | Define shared color values | `src/app/main/theme.css` | Shared palette |
| `THEME_CASCADE` | Keep component defaults below theme overrides | `src/app/main/theme.css` | Cascade layer |
| `DAY_THEME_RULES` | Configure day theme native controls | `src/app/main/theme.css` | Day mode |
| `NIGHT_THEME_RULES_START/END` | Define global night overrides | `src/app/main/theme.css` | Night mode |
| `COMPONENT_THEME_RULES_START/END` | Define component day/night overrides | `src/app/main/theme.css` | Component themes |
| `STATIC_PAGE_THEMES` | Theme generated pages without JavaScript | `src/app/main/theme.css` | Static page colors |
| `GLOBAL_THEME_PALETTE` | Import the shared theme for global styles | `src/styles.css` | Global styling |
| `LEGACY_NIGHT_THEME_IMPORT` | Preserve the old stylesheet import path | `src/night-theme.css` | Compatibility import |
| `THEME_FIRST_PAINT` | Initialize the selected theme before CSS loads | `src/index.html` | First paint |
| `STATIC_PAGE_LAYOUT` | Keep generated-page layout separate from theme colors | `scripts/generate-static.mjs` | Static page layout |
| `THEME_FIRST_PAINT_TEST` | Verify theme initialization and stylesheet order | `scripts/static.test.mjs` | First-paint regression |
| `THEME_CENTRALIZATION_TEST` | Check that color values and theme selectors stay centralized | `scripts/static.test.mjs` | Theme regression |
| `THEME_PALETTE_ROOT` | Use shared palette in root component styles | `src/app/main/app.component.css` | Root component layout |
| `THEME_PALETTE_CHAT_PAGE` | Use shared palette in chat | `src/app/components/chat-page/chat-page.component.css` | Chat layout |
| `THEME_PALETTE_DUMMY_PAGE` | Use shared palette in profile pages | `src/app/components/dummy-page/dummy-page.component.css` | Profile layout |
| `THEME_PALETTE_ESSAY_EDITOR` | Use shared palette in essay editor | `src/app/components/essay-editor/essay-editor.component.css` | Essay editor layout |
| `THEME_PALETTE_ESSAY_LIST` | Use shared palette in essay list | `src/app/components/essay-list/essay-list.component.css` | Essay list layout |
| `THEME_PALETTE_ESSAY_PAGE` | Use shared palette in essay pages | `src/app/components/essay-page/essay-page.component.css` | Essay layout |
| `THEME_PALETTE_HOBBY_LIST` | Use shared palette in gallery | `src/app/components/hobby-list/hobby-list.component.css` | Gallery layout |
| `THEME_PALETTE_INVEST_CONTACT` | Use shared palette in contact page | `src/app/components/invest-contact/invest-contact.component.css` | Contact layout |
| `THEME_PALETTE_LEGAL_PAGE` | Use shared palette in legal pages | `src/app/components/legal-page/legal-page.component.css` | Legal page layout |
| `THEME_PALETTE_PROJECT_LIST` | Use shared palette in projects | `src/app/components/project-list/project-list.component.css` | Project layout |
| `THEME_PALETTE_SHAYARI` | Use shared palette in shayari | `src/app/components/shayari/shayari.component.css` | Shayari layout |
| `THEME_PALETTE_SHAYARI_EDITOR` | Use shared palette in shayari editor | `src/app/components/shayari-editor/shayari-editor.component.css` | Shayari editor layout |
| `THEME_PALETTE_VERIFICATION_DIALOG` | Use shared palette in verification dialogs | `src/app/components/verification-dialog/verification-dialog.component.css` | Verification layout |

### Mobile voice chat

| Marker | Purpose | File | Edit For |
|--------|---------|------|----------|
| `MOBILE_VOICE_STATE` | Track the mobile voice session and history entry | `src/app/main/app.component.ts` | Mobile voice state |
| `MOBILE_VOICE_CONTROLS_START/END` | Handle recording, double tap, Back, and resize | `src/app/main/app.component.ts` | Mobile voice behavior |
| `MOBILE_PROJECT_CHAT` | Keep project prompts available without a mobile panel | `src/app/main/app.component.ts` | Mobile project chat |
| `MOBILE_VOICE_LAUNCHER_START/END` | Provide the audio-only button and recovery messages | `src/app/main/app.component.html` | Mobile voice interface |
| `MOBILE_VOICE_LAUNCHER_STYLES_START/END` | Style the circular control and compact messages | `src/app/main/app.component.css` | Mobile voice appearance |
| `MOBILE_VOICE_TESTS` | Test voice taps, cancellation, Back, and readiness | `scripts/mobile-voice.test.mjs` | Mobile voice regression tests |
| `VOICE_USAGE_HINT` | Define temporary voice-assistant guidance | `src/app/main/app.component.ts` | Voice guidance text |
| `VOICE_USAGE_HINT_TIMER` | Hide voice guidance after a short interval | `src/app/main/app.component.ts` | Guidance timing |
| `MOBILE_VOICE_USAGE_HINT` | Show voice guidance beside the mobile control | `src/app/main/app.component.html` | Mobile voice guidance |
| `DESKTOP_VOICE_USAGE_HINT` | Show voice guidance in the desktop panel | `src/app/main/app.component.html` | Desktop voice guidance |
| `VOICE_USAGE_HINT_STYLE` | Style desktop voice guidance | `src/app/main/app.component.css` | Voice guidance appearance |
| `VOICE_USAGE_HINT_TESTS` | Verify guidance timing and cleanup | `scripts/mobile-voice.test.mjs` | Voice guidance regression tests |
| `VOICE_CAPTION_STATE` | Store the latest spoken message and expiration timer | `src/app/main/app.component.ts` | Voice caption state |
| `VOICE_CAPTION_TIMING_START/END` | Replace and clear temporary captions | `src/app/main/app.component.ts` | Caption timing |
| `MOBILE_VOICE_CAPTION_START/END` | Stack spoken captions and recovery notices on mobile | `src/app/main/app.component.html` | Mobile captions |
| `DESKTOP_VOICE_CAPTION` | Display one temporary spoken message in voice mode | `src/app/main/app.component.html` | Desktop captions |
| `VOICE_CONTROL_TAP_FEEDBACK` | Suppress touch selection flashes while retaining keyboard focus | `src/app/main/app.component.css` | Voice control feedback |
| `MOBILE_VOICE_CAPTION_STYLES` | Style and constrain captions above the mobile launcher | `src/app/main/app.component.css` | Mobile caption appearance |
| `VOICE_CAPTION_TEST_FIXTURE` | Control speech playback and timers in voice tests | `scripts/mobile-voice.test.mjs` | Voice test setup |
| `VOICE_CAPTION_TESTS` | Verify spoken captions, expiration, and cleanup | `scripts/mobile-voice.test.mjs` | Voice caption regression tests |
| `VOICE_CAPTURE_ERROR_CLEANUP` | End and abort failed speech recognition immediately | `src/app/utility/speech-recognition.ts` | Voice capture failure handling |
| `VOICE_PLAYBACK_INPUT_GUARD` | Block new voice input while the assistant speaks | `src/app/main/app.component.ts` | Voice turn isolation |
| `MOBILE_VOICE_TURN_STATES` | Style idle, listening, and playback states | `src/app/main/app.component.css` | Mobile voice feedback |
| `DESKTOP_VOICE_TURN_STATES` | Match listening and playback feedback on desktop | `src/app/main/app.component.css` | Desktop voice feedback |
| `VOICE_CAPTURE_ERROR_TEST` | Verify immediate cleanup and late-event isolation after capture errors | `scripts/speech-recognition.test.mjs` | Voice capture regression tests |
| `VOICE_TURN_ISOLATION_TESTS` | Verify new taps are required and playback blocks input | `scripts/mobile-voice.test.mjs` | Voice turn regression tests |

### Chat turn scrolling

| Marker | Purpose | File | Edit For |
|--------|---------|------|----------|
| `CHAT_TURN_SCROLL_START/END` | Anchor the latest question while respecting manual scrolling | `src/app/utility/chat-turn-scroll.ts` | Shared scroll behavior |
| `EXPANDED_CHAT_TURN_SCROLL` | Apply turn anchoring in expanded chat | `src/app/components/chat-page/chat-page.component.ts` | Expanded chat scrolling |
| `EXPANDED_CHAT_SCROLL_ANCHOR` | Prevent browser scroll anchoring from moving the response | `src/app/components/chat-page/chat-page.component.css` | Expanded chat layout |
| `EMBEDDED_CHAT_TURN_SCROLL` | Store the embedded scroll controller | `src/app/main/app.component.ts` | Embedded chat scrolling |
| `EMBEDDED_CHAT_SCROLL_HANDLERS_START/END` | Update and track embedded chat scrolling | `src/app/main/app.component.ts` | Embedded scroll events |
| `EMBEDDED_CHAT_TURN_VIEW` | Connect the embedded message panel to turn scrolling | `src/app/main/app.component.html` | Embedded chat view |
| `VOICE_CHAT_TURN_VIEW` | Start each voice transcript at its question | `src/app/main/app.component.html` | Voice chat view |
| `EMBEDDED_CHAT_SCROLL_ANCHOR` | Prevent browser scroll anchoring from moving the response | `src/app/main/app.component.css` | Embedded chat layout |
| `EMBEDDED_CHAT_SCROLL_SPACER` | Align short embedded turns | `src/app/main/app.component.css` | Embedded chat layout |
| `CHAT_TURN_SCROLL_TESTS` | Test turn anchoring and manual scrolling | `scripts/chat-turn-scroll.test.mjs` | Scroll regression tests |

### Profile-based content security policy

| Marker | Purpose | File | Edit For |
|--------|---------|------|----------|
| `PROFILE_CSP_TRANSFORM_START/END` | Validate and insert the profile backend origin | `scripts/csp-builder/csp.cjs` | CSP origin validation |
| `PROFILE_CSP_BUILD` | Generate the CSP during Angular builds | `scripts/csp-builder/build.cjs` | Build integration |
| `PROFILE_CSP_SERVE` | Generate the CSP for the development server | `scripts/csp-builder/serve.cjs` | Development integration |
| `PROFILE_CSP_PLACEHOLDER` | CSP template filled by the Angular builder | `src/index.html` | CSP directives |
| `PROFILE_CSP_TESTS` | Test origin selection and CSP injection rejection | `scripts/csp-builder.test.mjs` | CSP regression tests |
| `PROFILE_SECURITY_HEADERS_START/END` | Derive suggested hosting headers from the built CSP | `scripts/security-headers.mjs` | Hosting header generation |
| `PROFILE_SECURITY_HEADERS_TEST` | Verify hosting headers follow the built profile CSP | `scripts/csp-builder.test.mjs` | Hosting CSP regression tests |
| `CHAT_VISITOR_NOTICE_TEST` | Verify both chat views omit conversation-sharing notices | `scripts/static.test.mjs` | Chat UI regression tests |

### URL-free error reporting

| Marker | Purpose | File | Edit For |
|--------|---------|------|----------|
| `URL_FREE_ERROR_DETAILS` | Omit exception text and HTTP status | `src/app/utility/safe-error.ts` | Error diagnostics |
| `BOOTSTRAP_URL_FREE_FAILURE` | Avoid logging raw startup exceptions | `src/main.ts` | Startup errors |
| `SPEECH_URL_FREE_FAILURE` | Restrict speech errors to known codes | `src/app/utility/speech-recognition.ts` | Voice errors |
| `CHAT_URL_FREE_FAILURE` | Avoid displaying backend error codes or messages | `src/app/utility/webmcp-chat.ts` | Embedded chat failures |
| `EMBEDDED_URL_FREE_FAILURE` | Restrict embedded chat errors to safe messages | `src/app/main/app.component.ts` | Embedded chat errors |
| `EXPANDED_URL_FREE_FAILURE` | Hide endpoints in expanded chat errors | `src/app/components/chat-page/chat-page.component.ts` | Expanded chat errors |
| `ASSESSMENT_URL_FREE_FAILURE` | Hide API errors in assessment messages | `src/app/components/dummy-page/dummy-page.component.ts` | Assessment errors |
| `RESUME_URL_FREE_FAILURE` | Avoid displaying backend resume error details | `src/app/main/app.component.ts` | Resume email errors |
| `URL_FREE_ERROR_TESTS` | Test URL-free exception diagnostics | `scripts/safe-error.test.mjs` | Error regression tests |
| `WEBMCP_URL_FREE_FAILURE_TEST` | Test untrusted chat failure fields | `scripts/webmcp-chat.test.mjs` | Chat error tests |
| `SPEECH_URL_FREE_FAILURE_TEST` | Test untrusted speech error details | `scripts/speech-recognition.test.mjs` | Voice error tests |

### Application organization

| Marker | Purpose | File | Edit For |
|--------|---------|------|----------|
| `APPLICATION_ROUTES` | Configure routes and lazy-loaded pages | `src/app/main/app.routes.ts` | Routing |
| `ROUTE_SHARED_DECLARATIONS_START/END` | Route data types and shared helpers | `src/app/utility/route-shared.ts` | Shared route data |
| `INVEST_CONTACT_COMPONENT` | Contact route | `src/app/components/invest-contact/invest-contact.component.ts` | Contact page |
| `PROJECT_LIST_COMPONENT` | Projects route | `src/app/components/project-list/project-list.component.ts` | Projects page |
| `HOBBY_LIST_COMPONENT` | Gallery route | `src/app/components/hobby-list/hobby-list.component.ts` | Gallery page |
| `VERIFICATION_DIALOG_COMPONENT` | Shared verification dialog | `src/app/components/verification-dialog/verification-dialog.component.ts` | Verification |
| `SHAYARI_COMPONENT` | Shayari route | `src/app/components/shayari/shayari.component.ts` | Shayari page |
| `HOME_ROUTE_COMPONENT` | Home route outlet | `src/app/components/home-route/home-route.component.ts` | Home route |
| `ESSAY_LIST_COMPONENT` | Essay listing | `src/app/components/essay-list/essay-list.component.ts` | Essay list |
| `ESSAY_EDITOR_OUTLET_COMPONENT` | Lazy essay editor outlet | `src/app/components/essay-editor-outlet/essay-editor-outlet.component.ts` | Essay editor loading |
| `ESSAY_PAGE_COMPONENT` | Essay page | `src/app/components/essay-page/essay-page.component.ts` | Essay page |
| `DUMMY_PAGE_COMPONENT` | Shared informational pages | `src/app/components/dummy-page/dummy-page.component.ts` | Informational pages |
| `DUMMY_PAGE_EXTERNAL_VIEW`, `DUMMY_PAGE_TEMPLATE_START/END`, `DUMMY_PAGE_STYLES_START/END` | External view files | `src/app/components/dummy-page/` | Dummy page view |
| `ESSAY_EDITOR_EXTERNAL_VIEW`, `ESSAY_EDITOR_TEMPLATE_START/END`, `ESSAY_EDITOR_STYLES_START/END` | External view files | `src/app/components/essay-editor/` | Essay editor view |
| `ESSAY_EDITOR_OUTLET_EXTERNAL_VIEW`, `ESSAY_EDITOR_OUTLET_TEMPLATE_START/END`, `ESSAY_EDITOR_OUTLET_STYLES_START/END` | External view files | `src/app/components/essay-editor-outlet/` | Essay editor outlet view |
| `ESSAY_LIST_EXTERNAL_VIEW`, `ESSAY_LIST_TEMPLATE_START/END`, `ESSAY_LIST_STYLES_START/END` | External view files | `src/app/components/essay-list/` | Essay list view |
| `ESSAY_PAGE_EXTERNAL_VIEW`, `ESSAY_PAGE_TEMPLATE_START/END`, `ESSAY_PAGE_STYLES_START/END` | External view files | `src/app/components/essay-page/` | Essay page view |
| `HOBBY_LIST_EXTERNAL_VIEW`, `HOBBY_LIST_TEMPLATE_START/END`, `HOBBY_LIST_STYLES_START/END` | External view files | `src/app/components/hobby-list/` | Gallery view |
| `HOME_ROUTE_EXTERNAL_VIEW`, `HOME_ROUTE_TEMPLATE_START/END`, `HOME_ROUTE_STYLES_START/END` | External view files | `src/app/components/home-route/` | Home route view |
| `INVEST_CONTACT_EXTERNAL_VIEW`, `INVEST_CONTACT_TEMPLATE_START/END`, `INVEST_CONTACT_STYLES_START/END` | External view files | `src/app/components/invest-contact/` | Contact view |
| `LEGAL_PAGE_EXTERNAL_VIEW`, `LEGAL_PAGE_TEMPLATE_START/END`, `LEGAL_PAGE_STYLES_START/END` | External view files | `src/app/components/legal-page/` | Legal page view |
| `PROJECT_LIST_EXTERNAL_VIEW`, `PROJECT_LIST_TEMPLATE_START/END`, `PROJECT_LIST_STYLES_START/END` | External view files | `src/app/components/project-list/` | Projects view |
| `SHAYARI_EXTERNAL_VIEW`, `SHAYARI_TEMPLATE_START/END`, `SHAYARI_STYLES_START/END` | External view files | `src/app/components/shayari/` | Shayari view |
| `SHAYARI_EDITOR_EXTERNAL_VIEW`, `SHAYARI_EDITOR_TEMPLATE_START/END`, `SHAYARI_EDITOR_STYLES_START/END` | External view files | `src/app/components/shayari-editor/` | Shayari editor view |
| `VERIFICATION_DIALOG_EXTERNAL_VIEW`, `VERIFICATION_DIALOG_TEMPLATE_START/END`, `VERIFICATION_DIALOG_STYLES_START/END` | External view files | `src/app/components/verification-dialog/` | Verification view |
| `COMPONENT_EXTERNAL_VIEW_TEST` | Verify each component has adjacent view files | `scripts/static.test.mjs` | Component layout |

### Bundled JSON data

| Marker | Purpose | File | Edit For |
|--------|---------|------|----------|
| `BUNDLED_JSON_ASSETS_START/END` | Embed and clone static JSON manifests | `src/app/utility/bundled-assets.ts` | Adding a JSON asset |
| `HOME_BUNDLED_CONTENT` | Load bundled home manifests | `src/app/main/app.component.ts` | Home data |
| `PROFILE_BUNDLED_CONTENT` | Load bundled profile data | `src/app/main/app.component.ts` | Profile data |
| `RESUME_BUNDLED_CONTENT` | Use bundled resume data | `src/app/main/app.component.ts` | Resume data |
| `QUESTIONS_BUNDLED_CONTENT` | Validate bundled context questions | `src/app/main/app.component.ts` | Context questions |
| `ROUTE_BUNDLED_CONTENT_START/END` | Load static route data and API configuration | `src/app/components/invest-contact/invest-contact.component.ts` (start), `src/app/components/dummy-page/dummy-page.component.ts` (end) | Route data |
| `AUTH_BUNDLED_CONFIG_START/END` | Load bundled authentication configuration | `src/app/services/verified-user.service.ts` | Authentication |
| `ESSAY_BUNDLED_CONFIG` | Load bundled essay API configuration | `src/app/components/essay-editor/essay-editor.component.ts` | Essay ingestion |
| `SHAYARI_BUNDLED_CONFIG` | Load bundled shayari API configuration | `src/app/components/shayari-editor/shayari-editor.component.ts` | Shayari ingestion |
| `EXPANDED_CHAT_BUNDLED_CONTENT_START/END` | Load bundled chat welcome and profile | `src/app/components/chat-page/chat-page.component.ts` | Expanded chat |
| `LEGAL_BUNDLED_CONTENT` | Load bundled legal documents | `src/app/components/legal-page/legal-page.component.ts` | Legal pages |
| `TOOL_BUNDLED_CONTENT` | Search bundled portfolio content | `src/app/utility/portfolio-tool-content.ts` | Browser tools |
| `BUNDLED_JSON_TESTS` | Verify all manifests and isolated copies | `scripts/bundled-assets.test.mjs` | JSON bundling tests |
| `BUNDLED_VERIFICATION_TEST` | Verify prompt data is not fetched at runtime | `scripts/static.test.mjs` | Verification prompt bundling |

### Embedded voice mode

| Marker | Purpose | File | Edit For |
|--------|---------|------|----------|
| `SPEECH_RECOGNITION_SHARED_START/END` | Browser speech types and errors shared by both chat views | `src/app/utility/speech-recognition.ts` | Speech browser support |
| `ONE_SHOT_VOICE_CAPTURE_START/END` | Capture one completed command without submitting errors | `src/app/utility/speech-recognition.ts` | Voice capture behavior |
| `EXPANDED_SPEECH_HELPER` | Reuse browser speech support in expanded chat | `src/app/components/chat-page/chat-page.component.ts` | Expanded dictation |
| `EMBEDDED_VOICE_STATE` | Keep voice state within the originating window | `src/app/main/app.component.ts` | Voice state |
| `EMBEDDED_CHAT_GREETING` | Introduce navigation and the expanded chat | `src/app/main/app.component.ts` | Embedded welcome message |
| `EMBEDDED_VOICE_CONTROLS_START/END` | Manage microphone, playback and cleanup | `src/app/main/app.component.ts` | Voice interaction |
| `VOICE_CHAT_SUBMISSION` | Send speech without replacing the text draft | `src/app/main/app.component.ts` | Voice submissions |
| `VOICE_MODE_LAUNCHER` | Switch between embedded text and voice modes | `src/app/main/app.component.html` | Voice entry |
| `EMBEDDED_VOICE_VIEW_START/END` | Voice orb, transcript and microphone controls | `src/app/main/app.component.html` | Voice interface |
| `EMBEDDED_VOICE_STYLES_START/END` | Orb animation and voice layout | `src/app/main/app.component.css` | Voice appearance |
| `NIGHT_EMBEDDED_VOICE` | Voice guidance contrast in night mode | `src/app/main/theme.css` | Night voice styling |
| `ONE_SHOT_VOICE_TESTS` | Test completed, cancelled and failed capture | `scripts/speech-recognition.test.mjs` | Voice regression tests |

### Backend configuration

| Marker | Purpose | File | Edit For |
|--------|---------|------|----------|
| `BACKEND_ENDPOINT_CONFIG_START/END` | Validate and resolve configured backend URLs | `src/app/utility/backend-config.ts` | API URL validation |
| `PROFILE_BACKEND_CONFIG` | Store the profile and resolved embedded chat endpoints | `src/app/main/app.component.ts` | Embedded chat configuration |
| `WEBMCP_ENDPOINTS` | Separate chat, catalog and context URLs | `src/app/utility/webmcp-chat.ts` | Embedded chat routes |
| `EXPANDED_CHAT_BACKEND` | Resolve the expanded chat endpoint | `src/app/components/chat-page/chat-page.component.ts` | Expanded chat configuration |
| `ROUTE_BACKEND_CONFIG_START/END` | Resolve verification, content and assessment endpoints | `src/app/components/verification-dialog/verification-dialog.component.ts` (start), `src/app/components/dummy-page/dummy-page.component.ts` (end) | Route API calls |
| `ESSAY_BACKEND_ENDPOINTS_START/END` | Select essay ingestion endpoints | `src/app/components/essay-editor/essay-editor.component.ts` | Essay ingestion |
| `SHAYARI_BACKEND_ENDPOINTS_START/END` | Select shayari ingestion endpoints | `src/app/components/shayari-editor/shayari-editor.component.ts` | Shayari ingestion |
| `AUTH_BACKEND_ENDPOINTS_START/END` | Resolve heartbeat and logout endpoints | `src/app/services/verified-user.service.ts` | Session API calls |
| `BACKEND_CONFIG_TESTS` | Validate profile URL resolution | `scripts/backend-config.test.mjs` | Configuration tests |
| `CONFIGURED_MCP_ROUTES_TEST` | Verify each configured MCP route | `scripts/webmcp-chat.test.mjs` | Chat configuration tests |
| `ESSAY_CONFIG_TEST_FIXTURE` | Supply configured essay routes in tests | `src/app/components/essay-editor/essay-editor.component.test.mjs` | Essay tests |
| `SHAYARI_CONFIG_TEST_FIXTURE` | Supply configured shayari routes in tests | `src/app/components/shayari-editor/shayari-editor.component.test.mjs` | Shayari tests |
| `AUTH_CONFIG_TEST_FIXTURE` | Supply configured authentication routes in tests | `scripts/shayari-auth.test.mjs` | Authentication tests |
| `CHAT_CONNECTION_DIAGNOSTICS` | Explain browser-hidden network and CORS errors | `src/app/utility/webmcp-chat.ts` | Chat connection errors |
| `CHAT_CONNECTION_DIAGNOSTICS_TEST` | Verify connection and unreadable-response errors | `scripts/webmcp-chat.test.mjs` | Chat error tests |

### Static generation (`scripts/generate-static.mjs`)

| Marker | Purpose | Edit For |
|--------|---------|----------|
| `STATIC_DISCOVERY_START/END` | Build-time sitemap and crawlable project and essay pages | Public routes or static page generation |
| `STATIC_DISCOVERY_TESTS` | Checks generated sitemap and page content | Static generation tests |
| `STATIC_DISCOVERY_CI` | Runs static checks before deploying GitHub Pages | Deployment validation |

### Browser agent integration

| Marker | Purpose | File | Edit For |
|--------|---------|------|----------|
| `WEBMCP_CHAT_PROTOCOL_START/END` | Backend turn loop and in-memory tool execution ledger | `src/app/utility/webmcp-chat.ts` | Chat protocol and retry safety |
| `CHAT_TOOL_DISCOVERY` | Lists registered tools in the current document | `src/app/services/browser-tools.ts` | Tool availability |
| `EMBEDDED_AGENT_STATE` | Keeps embedded chat credentials and pending calls local | `src/app/main/app.component.ts` | Embedded chat state |
| `EMBEDDED_AGENT_RETRY_START/END` | Retries or cancels an uncertain chat request | `src/app/main/app.component.ts` | Recovery behavior |
| `AGENT_WINDOW_CLOSURE` | Releases the expanded composer when the portfolio window leaves | `src/app/main/app.component.ts` | Cross-window recovery |
| `EMBEDDED_AGENT_RETRY` | Retry and cancel controls | `src/app/main/app.component.html` | Recovery UI |
| `EXPANDED_CHAT_AGENT_NOTICE` | Preserved location of removed chat-context notice | `src/app/components/chat-page/chat-page.component.html` | Expanded chat guidance |
| `WEBMCP_CHAT_TESTS` | Tests protocol, credentials and replay safety | `scripts/webmcp-chat.test.mjs` | Agent regression tests |
| `NIGHT_CHAT_COMPOSER` | Keeps embedded chat input readable in night mode | `src/app/main/theme.css` | Night-mode composer colors |

### TypeScript Component (`src/app/main/app.component.ts`)

| Marker | Purpose | Edit For | Line ~ |
|--------|---------|----------|--------|
| `COMPONENT_START` | Main component entry | Reference | ~1 |
| `INTERFACES_SECTION` | TypeScript data types | Adding new data structures | ~6 |
| `THEME_SYSTEM_START/END` | Day/night theme toggle | Theme colors, default theme | ~120-130 |
| `LIFECYCLE_AND_ROUTING` | Constructor & route checks | Adding route handlers | ~135 |
| `SCROLL_AND_MOUSE_TRACKING` | Animation triggers | Modifying animations | ~160 |
| `PROFILE_DATA_SECTION` | Contact info, links, availability | Profile data, email, phone | ~165-180 |
| `CHAT_SYSTEM_START/END` | AI chat state management | Chat behavior, messages | ~185-200 |
| `PORTFOLIO_ARRAYS_SECTION` | Skills, projects, experience, education | Understanding data flow | ~215 |
| `DATA_LOADING_SECTION` | JSON file fetching | Changing file paths | ~220-280 |
| `PROFILE_LOADING` | Load profile.json | Profile loading logic | ~265 |
| `PDF_GENERATION_SECTION_START/END` | Resume PDF creation | PDF styling, layout, sections | ~285-460 |
| `EVENT_LISTENERS_START/END` | Mouse/scroll/keyboard events | Adding event handlers | ~575-590 |
| `NAVIGATION_AND_UI_HANDLERS` | Menu, theme, logo interactions | UI behavior | ~595 |
| `THEME_INITIALIZATION_AND_APPLICATION` | Theme detection & storage | Theme persistence | ~615 |
| `CHAT_SYSTEM_END` | Chat API integration | Chat behavior | ~760 |

### Project page

| Marker | Purpose | File | Edit For |
|--------|---------|------|----------|
| `PROJECT_MEDIA_LAZY` | Lazy-load project gallery images | `src/app/components/project-list/project-list.component.html` | Gallery markup |
| `PROJECT_MEDIA_OBSERVER_START/END` | Prepare animated previews near the viewport | `src/app/components/project-list/project-list.component.ts` | Gallery loading behavior |

### HTML Template (`src/app/main/app.component.html`)

| Marker | Purpose | Edit For | Line ~ |
|--------|---------|----------|--------|
| `HEADER_SECTION_START/END` | Navigation bar | Header structure | 1-30 |
| `MAIN_NAVIGATION` | Menu links | Nav items | ~20 |
| `HEADER_ACTIONS` | Theme toggle + Resume | Button text, icons | ~35 |
| `RESUME_ERROR_ALERT` | Error message display | Error text | ~45 |
| `CLICK_POINTER_ANIMATION` | Logo click effect | Animation style | ~55 |
| `MAIN_CONTENT_AREA` | Homepage wrapper | Layout structure | ~60 |
| `HERO_BACKGROUND_AND_COPY` | Hero headline & CTAs | Headline text, description | ~70 |
| `HERO_ANIMATION` | Black hole animation | Animation visuals | ~95 |
| `INTRO_SECTION` | About/intro area | About text | ~110 |
| `SERVICES_SECTION` | What I bring cards | Loaded from JSON | ~125 |
| `CURRENT_FOCUS_SECTION` | Availability status | Loaded from JSON | ~140 |
| `SKILLS_SECTION` | Toolkit & interests | Loaded from arrays | ~160 |
| `PROJECTS_SECTION` | Portfolio projects | Loaded from JSON | ~180 |
| `EXPERIENCE_SECTION` | Work history | Loaded from JSON | ~195 |
| `EDUCATION_SECTION` | Academic background | Loaded from JSON | ~210 |
| `CONTACT_SECTION` | Final CTA & links | Email, social links | ~225 |
| `CUSTOM_CURSOR_ANIMATION` | Mouse cursor animation | Cursor visuals | ~235 |
| `CHAT_LAUNCHER_BUTTON` | AI chat button | Button text | ~250 |
| `CHAT_PANEL` | Chat sidebar | Chat interface | ~260-290 |
| `FOOTER_SECTION` | Copyright & links | Copyright year, tagline | ~295-300 |
| `DYNAMIC_PAGES` | Sub-pages outlet | Route handling | ~305 |

---

## 📊 Data Files (No Markers - Edit Directly)

| File | Contains | Edit For |
|------|----------|----------|
| `src/assets/profile/profile.json` | Contact, skills, availability | Email, phone, links, skills |
| `src/assets/experience/experience.json` | Work history | Adding/updating jobs |
| `src/assets/education/education.json` | Academic background | Adding/updating degrees |
| `src/assets/projects/projects.json` | Portfolio projects | Adding/updating projects |
| `src/assets/vision/vision.json` | Mission statement | Updating mission |
| `src/assets/links/links.json` | Social media URLs | Updating social links |
| `src/assets/hobbies/hobbies.json` | Hobbies | Updating interests |
| `src/assets/essays/essays.json` | Essay metadata | Adding essays |

---

## 🔄 Data Flow

```
JSON Files (Content)
    ↓
    Loaded by TypeScript Component
    (src/app/main/app.component.ts - See MARKER: DATA_LOADING_SECTION)
    ↓
    Displayed in HTML Template
    (src/app/main/app.component.html - See specific MARKER)
    ↓
    Styled by CSS
    (src/styles.css, src/app/main/app.component.css)
```

**Key:** To update content, usually edit JSON files, not code!

---

## ✅ Implementation Details

✅ **34+ markers placed** in TypeScript and HTML  
✅ **Build verified** - no errors introduced  
✅ **Searchable** - use Ctrl+F to find any section  
✅ **Well-organized** - markers grouped by functionality  
✅ **Production-ready** - markers stripped in build  

---

## 🚀 For New Code (Copilot & Future Edits)

**Golden Rules:**
1. Add `// MARKER: NAME - Description` to all new sections
2. Add `/* MARKER: NAME_START/END */` for multi-line sections
3. Update this file (MARKERS.md) with new marker entries
4. Run `npm run build` - must pass
5. Run `npm start` - test locally
6. Commit with marker reference in message

**Example:**
```typescript
// MARKER: NEW_FEATURE_NAME - What this does
protected newFeature(): void {
  // implementation
}
```

**See:** `.COPILOT_INSTRUCTIONS.md` for detailed guidelines

---

## 📞 Quick Reference

| Need | Action |
|------|--------|
| Find section | `Ctrl+F → MARKER: NAME` |
| List all markers | Search `MARKER:` |
| Add new code | Add marker comment + update this file |
| Update content | Edit JSON in `src/assets/` |
| Test changes | `npm start` |
| Build verify | `npm run build` |
| See all tasks | Read "Common Tasks" section above |

---

## 🎯 Marker Naming Convention

**Format:** `MARKER: DESCRIPTIVE_NAME - Short description`

**Rules:**
- Use SCREAMING_SNAKE_CASE
- Be specific (not just `MARKER: FIX`)
- Include START/END for multi-line sections
- Keep descriptions under 50 characters

**Examples:**
- ✅ `MARKER: THEME_SYSTEM_START` / `MARKER: THEME_SYSTEM_END`
- ✅ `MARKER: PROFILE_DATA_SECTION`
- ✅ `MARKER: PDF_GENERATION_SECTION_START`
- ❌ `marker: fix` (lowercase, vague)
- ❌ `Marker: Random` (wrong format)

---

## 📋 When Adding a Marker

Add entry to this file (MARKERS.md) in the correct "All Markers by File" section:

```markdown
| `MARKER: NEW_NAME` | What it does | Edit for | ~LINE |
```

Then commit with message like:
```
Added [feature] with marker: MARKER: NEW_NAME
```

---

## 💡 Pro Tips

| Tip | Benefit |
|-----|---------|
| `Ctrl+F → MARKER:` | See all markers in file |
| `Ctrl+Shift+F → MARKER:` | Search project-wide |
| Keep this file open | Quick reference |
| Reference markers in commits | Easy to track changes |
| Test after each change | Catch bugs early |

---

## 🎓 Key Principles

1. **Markers are comments** - no performance impact
2. **GPS navigation** - search to find any section instantly
3. **Data-driven** - content in JSON, component displays it
4. **Self-documenting** - markers explain what code does
5. **Maintainable** - easy to find, understand, and modify

---

## ✨ What You Have

✅ **34+ markers** throughout codebase  
✅ **Easy navigation** - search to find sections  
✅ **Clear documentation** - this file  
✅ **Copilot guidelines** - `.COPILOT_INSTRUCTIONS.md`  
✅ **Build verified** - no errors  
✅ **Ready to extend** - add markers to new features  

---

## 🚀 Next Steps

1. ✅ Understand this file (MARKERS.md)
2. ✅ Read `.COPILOT_INSTRUCTIONS.md` for future edits
3. ✅ Try searching for a marker: `Ctrl+F → MARKER: PROFILE`
4. ✅ Make a test edit (e.g., change email)
5. ✅ Run `npm start` to verify
6. ✅ When adding code, add markers!

---

**Happy coding!** 🎉

*Keep this file updated when adding new markers*  
*All markers are searchable with Ctrl+F*  
*Build must pass before committing*
