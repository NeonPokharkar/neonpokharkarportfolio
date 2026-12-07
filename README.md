# Neon portfolio

A small Angular landing page for Neon, an independent creative studio.

## Run locally

```bash
npm install
npm start
```

Then open `http://localhost:4200` in your browser.

Application code is organized under `src/app/main` (root component and routes),
`src/app/components` (one folder per page or component), `src/app/services`
(injectable services), and `src/app/utility` (shared helpers and route types).
Each component has adjacent TypeScript, HTML, and CSS files. Component-specific
editor tests live alongside their components; run them with `npm run test:components`.

## Themes

Edit `src/app/main/theme.css` for the shared palette and day/night overrides,
including the generated pages. Component styles use the `portfolio-base`
cascade layer so the shared theme can override their defaults. The selected
theme is applied before the render-blocking stylesheet loads.

The Angular build embeds the site's static JSON manifests into its JavaScript
bundle; the app does not fetch them at runtime. Rebuild and redeploy after
editing these files. Backend API data remains live. Bundled data is public and
must not contain secrets; the build also continues to publish asset files for
compatibility.

The expanded chat supports dictation in browsers with the Web Speech API. Click the
microphone, allow access, and click it again to stop; dictated text is not sent
until you submit it. Speech recognition may use your browser's online service.
Edit `src/assets/chat/welcome.json` to change the expanded chat's welcome tagline
and suggested questions. Each suggestion has an icon, a visible label, and the
prompt sent to the assistant.

The expanded chat renders assistant responses as Markdown. Raw HTML is shown as
text, and images are shown as their alt text.

The embedded assistant's Voice mode uses a tap-to-listen microphone. It sends
the recognized command automatically after listening ends and reads the answer
aloud when speech synthesis is available. Voice mode preserves an existing text
draft. Switching back to text or closing the assistant stops listening and
playback. Browser speech recognition may send audio to the browser provider;
voice availability and microphone permissions depend on the browser.

## Browser tools

Backend requests use `backendBaseUri` and the named paths in `backendEndpoints`
in `src/assets/profile/profile.json`. The base must be an HTTP(S) origin and
each endpoint must be a root-relative path without a query or fragment. The
expanded chat uses `intelliChat`; embedded chat uses `mcpChat`, `mcpChatTools`
and `mcpChatContext`. Angular's build and development server derive the CSP
`connect-src` backend origin from the profile. Rebuild or restart the development
server after changing it. The backend must still allow the site's origin via CORS.
Contextual question suggestions use the fixed `/question-suggestions` path on
the same backend origin; localhost:8000 is only used when that origin is configured.
The CSP builder uses Angular's experimental index transformation hooks; check
the build and development server when upgrading Angular.
The production build prints suggested hosting headers from its generated CSP.
They must be applied and updated separately at a compatible CDN or proxy;
GitHub Pages cannot configure them.

Application error messages and logs omit URLs and untrusted exception details.
Browser-generated network errors and the developer tools network panel may still
show request URLs; this is controlled by the browser.

The site registers browser tools with WebMCP when `document.modelContext` is
available. They cover public portfolio search and details, page and section
navigation, project links, theme, chat, sign-in, and resume actions. Project,
hobby, shayari, and invest-page tools are available only while their respective
pages are open. Shayari filtering requires an authenticated session. Filling
the contact form, emailing the resume, and opening an external project link
require confirmation; filling the form never submits it.

The embedded chat uses the version 1 `/webmcp-chat` API on the configured API
origin. It validates the backend catalog and each call against both the
catalog and the local registry, then returns validated results to the backend.
The backend supplies the final response rather than streaming partial text.
If a request has an uncertain outcome, use Retry to resume it without repeating
a browser action; Cancel cannot undo an action that has already occurred.
Anonymous context credentials and the execution ledger stay in memory.

The expanded `/chat` page still uses the existing streaming `/intelli-chat`
API. It displays `chunk` event content as it arrives, ordered by the event's
`sequence`. Messages and drafts synchronize between windows, but backend conversation
history does not: the expanded chat has its own legacy context, and it cannot
execute tools in the portfolio window. Use one composer at a time.

WebMCP browser registration is experimental and may require a browser flag or
origin trial. The embedded chat can invoke its local registry even when the
browser does not support WebMCP.

Project details load independently of media. Gallery images load lazily, and
animated previews are prepared when their gallery approaches the viewport.

Shayari entries are fetched from the configured `shayari` endpoint, requesting dates
from `0001-01-01` through `9999-12-31`. The request uses the bearer token returned
by Google verification. The API must allow requests from this site via CORS,
including the `Authorization` header. The page chooses card colors, widths and
font sizes from the collection and sizes each card to its text. Entries appear
newest first, retaining the API's order for matching dates.
The Shayari page and the old JSON path are disallowed in `robots.txt`; the page also
uses `noindex, nofollow` and is excluded from the sitemap. These directives are
not access controls, and a crawler blocked by robots.txt cannot read noindex.
Before any entries are fetched, the visitor signs in with Google and the page
runs reCAPTCHA Enterprise. It sends
the configured `googleVerify` endpoint with JSON
`{ "id_token": "...", "recaptcha_token": "...", "recaptcha_action": "login" }`.
The backend must validate both tokens, allow requests from this site via CORS,
and return `verified: true`, the user profile, `access_token`, `token_type:
"Bearer"`, and `expires_in` only after successful verification. The site origin
must also be authorized for the Google OAuth client. The backend logs the user;
the site does not modify the visitor's Google profile. The profile and bearer token are shared
in memory between open same-origin tabs; they are not stored persistently.
`POST /auth/heartbeat` runs after sign-in and every 30 minutes while there has
been interaction in any tab during the preceding 30 minutes. Tabs coordinate
to avoid duplicate renewals; a lost response can still cause a retry. A 401
clears the session in every tab.
The browser must support BroadcastChannel, Web Locks and local storage for
cross-tab coordination. Only heartbeat timing and session identifiers are
stored in local storage, along with Shayari OTP failure and lockout metadata;
bearer tokens, profiles, drafts and OTPs are not stored there. If coordination or a
renewal fails, the page displays a warning. After signing in, the five newest
entries are initially displayed; the rest can be shown without signing in again.
The verification response may include a top-level boolean `is_admin`. Only an
explicit `true` shows the Add Shayari form; the flag is shared with the
in-memory session across tabs. Submitting the form requests an emailed code via
`POST /ingest/shayari/otp`; the six-digit code is sent in `X-Ingest-OTP` with a
bearer-authenticated `POST /ingest/shayari` for a single new entry. The API
must allow this header via CORS. Resending is subject to a 30-second cooldown,
and codes expire according to the response. Requesting a code in another
coordinated tab invalidates the previously displayed code locally as a
precaution. The backend verifies the code and
must enforce admin access; the frontend's visibility check is not authorization.
Ingest 401 responses are ambiguous between OTP and session failures, so each
counts toward a three-failure session limit; an OTP-request 401 clears the
session. The failure count and session-level block are coordinated across
supported same-origin tabs. A server 423 disables ingestion immediately; the
server's lock persists across sessions and requires its documented local reset.
Because an OTP can be consumed before a failed or interrupted ingestion, a new
code is required after an uncertain result. The list is refreshed and the user
is warned to check it before retrying, since a lost response could otherwise
lead to a duplicate. Drafts are not persisted.

Individual essay pages use the same verification prompt and shared session; the
essay listing remains open. Essays are still publicly served in static HTML and
assets and indexed by search engines, so the prompt is not an access control.
Prompt text is configured by context in `src/assets/verification/prompts.json`.
To use it on another page, add a context there, include
`VerificationDialogComponent`, and gate that page's content on
`VerifiedUserService.ready()` and `user()`. Adding JSON alone does not enable a
prompt on a route.

On desktop, hovering over portfolio content may show a hint. Press Alt+Q or
double right-click over content to open contextual questions. Select one to
open chat and send it; press Escape, right-click, or click outside to close.
The palette shows a loading indicator while requesting five AI-generated
questions for the content's category and heading. Generated questions may be
inaccurate. If the request fails or the separate 25-requests-per-IP rolling
24-hour limit is reached, the palette reports the error and loads local
question templates instead. The public API stores submitted topics and generated questions, so
do not use sensitive content as a topic. It requires no sign-in. For cross-origin
requests, the backend must expose `Retry-After` via CORS for the palette to show
the retry delay.

Local question templates are in `src/assets/context-questions.json`. Each of
`project`, `experience`, `essay`, `education`,
`vision`, `gallery`, `links`, `invest`, `home`, and `general` has a `generic`
array and a `specific` object. The generic array needs at least five distinct
non-empty questions. Specific lists can be any length, including empty. For example:

```json
"essay": {
  "generic": [
    "Summarize {topic}.",
    "What is the main idea behind {topic}?",
    "What inspired {topic}?",
    "What are the key takeaways from {topic}?",
    "How can the ideas in {topic} be applied?"
  ],
  "specific": {
    "designing-for-clarity": ["How does empathy help make technical products clearer?"]
  }
}
```

Use the exact project title, essay slug, experience firm, or education title from
its content manifest as the specific key. These keys work on both cards and
detail pages. Vision cards, gallery entries, and link cards use their titles;
the Invest page uses `overview`. Home sections use their HTML `id` (or `hero`
for the hero), and home service cards use their titles. Project, experience,
and education cards on the home page use their respective categories. For other
general content, use the section's HTML `id` if it has one; otherwise use its
displayed heading text. Keys are case-sensitive. `{topic}` is replaced with the
content heading. Each fallback randomly selects up to five distinct specific questions first, then
fills any remaining slots from that category's generic questions; the selected
questions are also displayed in random order. Content without a matching list
uses the generic questions.

## Build

```bash
npm run build
```

The production build generates `sitemap.xml` and static HTML for the projects
page, essay index, and each essay from the project and essay manifests. Angular
takes over when JavaScript loads. GitHub Pages also receives route entry points
for the other public pages. Update the public route list in
`scripts/generate-static.mjs` when adding or removing routes; new manifest
entries are picked up automatically on the next build. The sitemap and
`robots.txt` use `https://neonpokharkar.com` as the public site URL.
After building, run `npm run test:static` to verify the generated discovery
files and content.
