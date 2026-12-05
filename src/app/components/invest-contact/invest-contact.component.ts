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
  // MARKER: INVEST_CONTACT_EXTERNAL_VIEW - Load the component template and styles from adjacent files
  templateUrl: './invest-contact.component.html',
  styleUrl: './invest-contact.component.css'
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
