import { Component, OnDestroy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BrowserTools, stringArgument } from '../../services/browser-tools';
import { bundledAsset } from '../../utility/bundled-assets';
import { ContactReason, ContactManifest } from '../../utility/route-shared';

// MARKER: INVEST_CONTACT_COMPONENT - Route component extracted from the route configuration
@Component({
  selector: 'app-invest-contact',
  standalone: true,
  imports: [FormsModule],
  template: `
    <main class="invest-page" data-context-category="invest" data-context-key="overview">
      <p class="eyebrow"><span class="eyebrow-line"></span> Open to meaningful conversations</p>
      <h1>Let's talk about <em>what comes next.</em></h1>
      <p class="invest-intro">Share a little context and I’ll help turn the conversation into a clear next step.</p>
      @if (loadError) {
        <p class="invest-load-error">{{ loadError }}</p>
      } @else if (manifest) {
        <form class="invest-form" (ngSubmit)="openEmailDraft()">
          <label>
            Your name
            <input name="name" type="text" [(ngModel)]="formValues['name']" required placeholder="Your full name">
          </label>
          <label>
            Your email
            <input name="email" type="email" [(ngModel)]="formValues['email']" required placeholder="you@example.com">
          </label>
          <label>
            Reason for reaching out
            <select name="reason" [(ngModel)]="selectedReason" (ngModelChange)="resetReasonFields()" required>
              <option value="" disabled>Select a reason</option>
              @for (reason of manifest.reasons; track reason.value) {
                <option [value]="reason.value">{{ reason.label }}</option>
              }
            </select>
          </label>
          @if (activeReason) {
            <div class="invest-reason-fields">
              @for (field of activeReason.fields; track field.key) {
                <label>
                  {{ field.label }}
                  @if (field.type === 'textarea') {
                    <textarea [name]="field.key" [(ngModel)]="formValues[field.key]" [required]="field.required ?? false" rows="4" [placeholder]="field.placeholder ?? ''"></textarea>
                  } @else {
                    <input [name]="field.key" [type]="field.type" [(ngModel)]="formValues[field.key]" [required]="field.required ?? false" [placeholder]="field.placeholder ?? ''">
                  }
                </label>
              }
            </div>
          }
          @if (formError) {
            <p class="invest-form-error" role="alert">{{ formError }}</p>
          }
          <button class="button button-dark" type="submit">Open Gmail draft <span aria-hidden="true">↗</span></button>
        </form>
      }
    </main>
  `,
  styles: [`
    .invest-page { margin: 0 auto; max-width: 900px; min-height: calc(100vh - 150px); padding: 110px 28px 130px; }
    .invest-page h1 { font-family: 'Space Grotesk', sans-serif; font-size: clamp(50px, 8vw, 100px); letter-spacing: -.07em; line-height: .9; margin: 0 0 32px; max-width: 820px; }
    .invest-page h1 em { color: #f45b36; font-style: normal; }
    .invest-intro { color: #716f6a; font-size: 18px; line-height: 1.7; margin: 0; max-width: 620px; }
    .invest-form { border: 1px solid #d8d3ca; display: grid; gap: 20px; margin-top: 65px; padding: 28px; }
    .invest-form label { color: #1c1b1a; display: grid; font-size: 12px; font-weight: 700; gap: 8px; }
    .invest-form input, .invest-form select, .invest-form textarea { background: #fff; border: 1px solid #b9b3aa; color: #1c1b1a; font: inherit; font-size: 14px; padding: 12px; resize: vertical; }
    .invest-form input:focus, .invest-form select:focus, .invest-form textarea:focus { border-color: #f45b36; outline: 0; }
    .invest-reason-fields { border-left: 2px solid #f45b36; display: grid; gap: 20px; padding-left: 20px; }
    .invest-form .button { justify-self: end; margin-top: 10px; }
    .invest-form-error { color: #b3261e; font-size: 13px; margin: 0; }
    .invest-load-error { color: #b3261e; margin-top: 50px; }
    @media (max-width: 800px) {
      .invest-page { padding: 75px 20px 90px; }
      .invest-form .button { justify-self: start; }
    }
  `]
})
export class InvestContactComponent implements OnDestroy {
  protected manifest: ContactManifest | null = null;
  protected selectedReason = '';
  protected formValues: Record<string, string> = { name: '', email: '' };
  protected loadError = '';
  protected formError = '';

  private readonly unregisterTool: () => void;

  constructor(browserTools: BrowserTools) {
    this.unregisterTool = browserTools.register({
      name: 'fill_invest_form',
      description: 'Fill the contact form without submitting it. Requires user confirmation.',
      inputSchema: {
        type: 'object',
        properties: {
          reason: { type: 'string', description: 'Reason value from the contact form.' },
          fields: { type: 'object', description: 'Form field names and values.', additionalProperties: { type: 'string' } }
        },
        required: ['reason', 'fields'],
        additionalProperties: false
      },
      execute: input => {
        const reason = stringArgument(input, 'reason');
        const fields = input['fields'];
        const selected = this.manifest?.reasons.find(item => item.value === reason);
        if (!selected || !fields || typeof fields !== 'object') {
          throw new Error('The requested contact form or reason is unavailable.');
        }
        const allowed = new Set(['name', 'email', ...selected.fields.map(field => field.key)]);
        if (Object.keys(fields).some(key => !allowed.has(key))) {
          throw new Error('The contact form contains an unknown field.');
        }
        if (!window.confirm('Fill the contact form with the provided details? Nothing will be sent.')) {
          throw new Error('Contact form filling was cancelled.');
        }
        this.selectedReason = reason;
        this.resetReasonFields();
        this.formValues = { ...this.formValues, ...fields };
        return { status: 'filled', reason, fields: Object.keys(fields), submitted: false };
      }
    });
    void this.loadContactConfig();
  }

  ngOnDestroy(): void {
    this.unregisterTool();
  }

  protected get activeReason(): ContactReason | undefined {
    return this.manifest?.reasons.find((reason) => reason.value === this.selectedReason);
  }

  protected resetReasonFields(): void {
    this.formError = '';
    for (const key of Object.keys(this.formValues)) {
      if (key !== 'name' && key !== 'email') {
        delete this.formValues[key];
      }
    }
  }

  protected openEmailDraft(): void {
    this.formError = '';
    const reason = this.activeReason;
    if (!this.manifest || !reason) {
      this.formError = 'Please select a reason for reaching out.';
      return;
    }

    if (!this.formValues['name']?.trim() || !this.formValues['email']?.trim()) {
      this.formError = 'Please complete your name and email.';
      return;
    }

    const missingField = reason.fields.find((field) => field.required && !this.formValues[field.key]?.trim());
    if (missingField) {
      this.formError = `Please complete: ${missingField.label}.`;
      return;
    }

    const details = [
      `Name: ${this.formValues['name']}`,
      `Email: ${this.formValues['email']}`,
      `Reason: ${reason.label}`,
      '',
      ...reason.fields.map((field) => `${field.label}: ${this.formValues[field.key] ?? ''}`)
    ].join('\n');
    const subject = `${reason.label} — Aditya Pokharkar`;
    const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(this.manifest.recipient)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(details)}`;
    window.open(gmailUrl, '_blank', 'noopener,noreferrer');
  }

  private async loadContactConfig(): Promise<void> {
    try {
      // MARKER: ROUTE_BUNDLED_CONTENT_START - Resolve static page data from the build
      this.manifest = bundledAsset('assets/contact/contact.json') as ContactManifest;
    } catch {
      this.loadError = 'The contact form could not be loaded right now.';
    }
  }
}
