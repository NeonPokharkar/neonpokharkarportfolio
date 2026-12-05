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
  template: `
    <main class="dummy-page" [attr.data-context-category]="content.contextCategory ?? null">
      <p class="eyebrow"><span class="eyebrow-line"></span> {{ content.eyebrow }}</p>
      <h1>{{ content.title }} <em>{{ content.accent }}</em></h1>
      @if (content.biography) {
        <div class="profile-photo-wrap" [style.--vignette-strength]="vignetteStrength">
          <img class="profile-photo" src="assets/Me.jpg" alt="Aditya Pokharkar">
          <div class="profile-vignette" aria-hidden="true"></div>
          @if (content.biography) {
            <div class="biography-overlay" [style.opacity]="overlayOpacity">
              <p class="biography-overlay-label">Autobiography</p>
              <p>{{ content.biography }}</p>
            </div>
          }
          @if (profile) {
            <div class="profile-overlay" [style.opacity]="toolkitOpacity">
              <p><strong>Toolkit</strong>{{ profile.toolkit.join(', ') }}.</p>
              <p><strong>Interests</strong>{{ profile.interests.join(', ') }}.</p>
            </div>
          }
        </div>
      }

      @if (content.experienceSource && experience.length) {
        <section class="experience-block">
          <p class="story-label">Experience</p>
          <div class="experience-list">
            @for (firm of experience; track firm.firm) {
              <article class="experience-firm" data-context-category="experience" [attr.data-context-key]="firm.firm">
                <div class="experience-firm-header">
                  <div>
                    <span class="experience-period">{{ firm.period }}</span>
                    <h2>{{ firm.firm }}</h2>
                    <p class="experience-role">{{ firm.role }} · {{ firm.location }}</p>
                  </div>
                </div>
                <p class="experience-summary">{{ firm.summary }}</p>
                <section class="experience-qualitative">
                  <div class="experience-qualitative-header">
                    <div>
                      <p class="experience-qualitative-label">Qualitative assessment</p>
                      <p class="experience-qualitative-disclaimer">AI-generated from the experience details shown. Review for accuracy.</p>
                    </div>
                    <button
                      class="experience-reload-button"
                      type="button"
                      [disabled]="qualitativeAssessmentLoading === firm.firm"
                      [attr.aria-busy]="qualitativeAssessmentLoading === firm.firm"
                      (click)="reloadQualitativeAssessment(firm)"
                      title="Generate an updated AI assessment from this experience."
                      aria-label="Reload AI assessment">
                      {{ qualitativeAssessmentLoading === firm.firm ? 'Generating...' : 'Reload AI assessment' }}
                    </button>
                  </div>
                  @if (qualitativeAssessmentErrors[firm.firm]) {
                    <p class="experience-assessment-error" role="alert">{{ qualitativeAssessmentErrors[firm.firm] }}</p>
                  }
                  @if (firm.qualitativeAssessment?.length) {
                    <ul>
                      @for (detail of firm.qualitativeAssessment; track $index) {
                        <li>{{ detail }}</li>
                      }
                    </ul>
                  } @else if (qualitativeAssessmentLoading === firm.firm) {
                    <p class="experience-assessment-status" aria-live="polite">Generating an assessment...</p>
                  } @else {
                    <p class="experience-assessment-status">No assessment is available yet. Select “Reload AI assessment” to generate one.</p>
                  }
                </section>
                @if (firm.recommendations?.length) {
                  <details class="experience-recommendations">
                    <summary>Recommendations <span aria-hidden="true">+</span></summary>
                    <div class="recommendation-list">
                      @for (recommendation of firm.recommendations; track recommendation.name) {
                        <blockquote class="recommendation">
                          <p class="recommendation-comment">“{{ recommendation.comment }}”</p>
                          <footer><a [href]="recommendation.linkedin" target="_blank" rel="noreferrer">{{ recommendation.name }}</a><span>{{ recommendation.relation }}</span></footer>
                        </blockquote>
                      }
                    </div>
                  </details>
                }
                <div class="experience-projects">
                  @for (project of firm.projects; track project.title) {
                    <details class="experience-project">
                      <summary>
                        <span class="experience-project-label">Project</span>
                        <span class="experience-project-title">{{ project.title }}</span>
                        <span class="experience-project-toggle" aria-hidden="true">+</span>
                      </summary>
                      <ul>
                        @for (detail of project.details; track detail) {
                          <li>{{ detail.text }} @if (detail.metric) { <strong class="experience-metric">{{ detail.metric }}</strong> }{{ detail.suffix }}</li>
                        }
                      </ul>
                    </details>
                  }
                </div>
              </article>
            }
          </div>
        </section>
      }
      @if (experienceLoadError) {
        <p class="experience-load-error">{{ experienceLoadError }}</p>
      }

      @if (content.educationSource && education.length) {
        <section class="education-block" data-context-category="education">
          <p class="story-label">Education</p>
          <div class="education-list">
            @for (item of education; track item.period) {
              <article class="education-item">
                <span class="education-period">{{ item.period }}</span>
                <h2>{{ item.title }}</h2>
                <p>{{ item.detail }} @if (item.metric) { <strong class="education-metric">{{ item.metric }}</strong> }</p>

                @if (item.grades?.length) {
                  <div class="grades-table-wrap">
                    <table class="grades-table">
                      <tbody>
                        <tr class="grades-row semesters">
                          @for (grade of item.grades; track grade.semester) {
                            <th>{{ grade.semester }}</th>
                          }
                        </tr>
                        <tr class="grades-row values">
                          @for (grade of item.grades; track grade.semester) {
                            <td>{{ grade.sgpa }}</td>
                          }
                        </tr>
                      </tbody>
                    </table>
                  </div>
                }

                @if (item.achievements) {
                  <div class="education-achievements">
                    <p class="education-achievements-label">College achievements</p>
                    <ul>
                      @for (achievement of item.achievements; track $index) {
                        <li>{{ achievement.text }} @if (achievement.metric) { <strong class="education-metric">{{ achievement.metric }}</strong> }{{ achievement.suffix }}</li>
                      }
                    </ul>
                  </div>
                }
              </article>
            }
          </div>
        </section>
      }
      @if (educationLoadError) {
        <p class="education-load-error">{{ educationLoadError }}</p>
      }

      @if (content.whereToNext) {
        <section class="next-block">
          <p class="story-label">Where to next</p>
          <p class="next-copy">{{ content.whereToNext }}</p>
          @if (content.nextLinks?.length) {
            <nav class="next-links" aria-label="Explore more">
              @for (link of content.nextLinks; track link.href) {
                <a [href]="link.href">{{ link.label }} <span aria-hidden="true">↗</span></a>
              }
            </nav>
          }
        </section>
      }

      @if (content.reminder) {
        <section class="next-block links-reminder">
            <p class="story-label">A small reminder</p>
            <p class="next-copy">{{ content.reminder }}</p>
            @if (content.reminderLink) {
              <nav class="next-links" aria-label="Contact">
                <a [href]="content.reminderLink.href">{{ content.reminderLink.label }} <span aria-hidden="true">↗</span></a>
              </nav>
            }
        </section>
      }
      @if (pageCards.length) {
        <div class="dummy-grid">
          @for (card of pageCards; track card.title) {
            <article class="dummy-card">
              <h2>{{ card.title }}</h2>
              <p>{{ card.description }}</p>
            </article>
          }
        </div>
      }
      @if (links.length) {
        <div class="dummy-grid">
            @for (card of links; track card.title) {
              <article class="dummy-card">
                @if (card.requiresReveal) {
                  <h2><button class="dummy-card-link dummy-card-button" type="button" (click)="openPhoneDialog(card.requiresOAuth)">Phone <span aria-hidden="true">↗</span></button></h2>
                } @else if (card.href) {
                  <h2><a class="dummy-card-link" [href]="card.href" target="_blank" rel="noreferrer" (click)="requireOAuth($event, card.requiresOAuth)">{{ card.title }} <span aria-hidden="true">↗</span></a></h2>
                } @else {
                  <h2>{{ card.title }}</h2>
                }
                <p>{{ card.description }}</p>
              </article>
              }
        </div>
      }
    </main>
    @if (showLinksVerification) {
      <app-verification-dialog context="links" />
    }
    @if (phoneDialogOpen) {
      <div class="phone-dialog-backdrop" role="presentation" (click)="closePhoneDialog()">
        <section class="phone-dialog" role="dialog" aria-modal="true" aria-labelledby="phone-dialog-title" (click)="$event.stopPropagation()">
          <button class="phone-dialog-close" type="button" (click)="closePhoneDialog()" aria-label="Close phone request dialog">×</button>
          @if (!phoneRevealed) {
            <p class="eyebrow"><span class="eyebrow-line"></span> Before we connect</p>
            <h2 id="phone-dialog-title">Tell me a little<br><em>about the call.</em></h2>
            <p class="phone-dialog-copy">Share your purpose and callback number. The request will be saved in this browser before my phone number is revealed.</p>
            <form (ngSubmit)="submitPhoneRequest()">
              <label>
                Purpose of the call
                <textarea name="purpose" [(ngModel)]="phonePurpose" required rows="3" placeholder="What would you like to discuss?"></textarea>
              </label>
              <label>
                Your phone number
                <input name="callbackNumber" [(ngModel)]="callbackNumber" required type="tel" placeholder="+91 ...">
              </label>
              @if (phoneError) {
                <p class="phone-error">{{ phoneError }}</p>
              }
              <button class="button button-dark" type="submit">Send request & reveal <span aria-hidden="true">↗</span></button>
            </form>
          } @else {
            <p class="eyebrow"><span class="eyebrow-line"></span> Request prepared</p>
            <h2 id="phone-dialog-title">Here is my<br><em>number.</em></h2>
            <p class="revealed-phone"><a [href]="'tel:' + (profile?.phone ?? '')">{{ profile?.phone }}</a></p>
            <p class="phone-dialog-copy">Your request was saved locally in this browser. A server would be needed to send it to Aditya automatically.</p>
            <button class="button button-dark" type="button" (click)="closePhoneDialog()">Done <span aria-hidden="true">×</span></button>
          }
        </section>
      </div>
    }
  `,
  styles: [`
    .dummy-page { margin: 0 auto; max-width: 1176px; min-height: calc(100vh - 150px); padding: 110px 28px 130px; }
    .eyebrow { align-items: center; color: #716f6a; display: flex; font-size: 11px; font-weight: 700; gap: 12px; letter-spacing: .12em; margin: 0 0 28px; text-transform: uppercase; }
    .eyebrow-line { background: #f45b36; display: inline-block; height: 1px; width: 26px; }
    .dummy-page h1 { font-family: 'Space Grotesk', sans-serif; font-size: clamp(55px, 9vw, 112px); letter-spacing: -.07em; line-height: .9; margin: 0 0 35px; max-width: 850px; }
    .dummy-page h1 em { color: #f45b36; font-style: normal; }
    .profile-photo-wrap { --vignette-strength: .08; margin: 42px calc((1176px - 100vw) / 2) 0; position: relative; }
    .profile-photo { display: block; height: auto; width: 100%; }
    .profile-vignette { background: radial-gradient(ellipse at center, transparent 32%, rgba(0, 0, 0, var(--vignette-strength)) 100%); inset: 0; pointer-events: none; position: absolute; }
    .profile-overlay, .biography-overlay { background: #1c1b1af2; color: #fff; position: absolute; transition: opacity .15s ease-out; width: 40%; z-index: 2; }
    .profile-overlay { align-content: center; bottom: 24px; display: grid; gap: 18px; min-height: 220px; padding: 24px; right: 24px; text-align: right; }
    .profile-overlay p { font-size: 13px; line-height: 1.55; margin: 0; }
    .profile-overlay strong { color: #f45b36; display: block; font-size: 11px; letter-spacing: .12em; margin-bottom: 5px; text-transform: uppercase; }
    .biography-overlay { left: 24px; padding: 24px; top: 24px; }
    .biography-overlay p { font-size: 14px; line-height: 1.6; margin: 0; }
    .biography-overlay-label { color: #f45b36; font-size: 11px !important; font-weight: 700; letter-spacing: .12em; margin-bottom: 10px !important; text-transform: uppercase; }
    .story-block, .education-block { border-top: 1px solid #d8d3ca; margin-top: 50px; padding-top: 28px; }
    .experience-block { border-top: 1px solid #d8d3ca; margin-top: 50px; padding-top: 28px; }
    .experience-list { display: grid; gap: 24px; margin-top: 24px; }
    .experience-firm { border: 1px solid #d8d3ca; padding: 28px; }
    .experience-period { color: #f45b36; display: inline-block; font-size: 12px; font-weight: 700; letter-spacing: .08em; margin-bottom: 10px; text-transform: uppercase; }
    .experience-firm h2 { font-family: 'Space Grotesk', sans-serif; font-size: clamp(28px, 4vw, 44px); letter-spacing: -.05em; line-height: 1; margin: 0 0 8px; }
    .experience-role, .experience-summary { color: #716f6a; font-size: 15px; line-height: 1.6; margin: 0; }
    .experience-summary { color: #1c1b1a; margin-top: 20px; max-width: 850px; }
    .experience-qualitative { background: #fffaf7; border: 1px solid #e7dfd7; margin-top: 24px; padding: 20px 22px; }
    .experience-qualitative-header { align-items: flex-start; display: flex; gap: 22px; justify-content: space-between; }
    .experience-qualitative-label { color: #f45b36; font-size: 11px; font-weight: 700; letter-spacing: .12em; margin: 0 0 10px; text-transform: uppercase; }
    .experience-qualitative-disclaimer { color: #716f6a; font-size: 12px; line-height: 1.5; margin: 0; max-width: 650px; }
    .experience-reload-button { background: transparent; border: 1px solid #d8d3ca; color: #716f6a; cursor: pointer; flex: 0 0 auto; font: inherit; font-size: 10px; font-weight: 700; letter-spacing: .08em; padding: 9px 11px; text-transform: uppercase; }
    .experience-reload-button:hover { border-color: #f45b36; color: #f45b36; }
    .experience-reload-button:disabled { cursor: wait; opacity: .6; }
    .experience-assessment-error { color: #bd3c23; font-size: 12px; line-height: 1.5; margin: 0 0 12px; }
    .experience-assessment-status { color: #716f6a; font-size: 13px; line-height: 1.5; margin: 0; }
    .experience-qualitative ul { display: grid; gap: 8px; margin: 0; padding-left: 18px; }
    .experience-qualitative li { color: #716f6a; font-size: 14px; line-height: 1.6; padding-left: 4px; }
    .experience-recommendations { border-top: 1px solid #e7dfd7; margin-top: 28px; padding-top: 18px; }
    .experience-recommendations summary { color: #f45b36; cursor: pointer; font-size: 11px; font-weight: 700; letter-spacing: .12em; list-style: none; text-transform: uppercase; }
    .experience-recommendations summary::-webkit-details-marker { display: none; }
    .experience-recommendations summary span { float: right; font-size: 18px; font-weight: 400; line-height: .6; }
    .experience-recommendations[open] summary span { transform: rotate(45deg); }
    .recommendation-list { display: grid; gap: 16px; margin-top: 18px; }
    .recommendation { border-left: 2px solid #f45b36; margin: 0; padding: 4px 0 4px 18px; }
    .recommendation-comment { color: #1c1b1a; font-size: 15px; line-height: 1.65; margin: 0 0 10px; }
    .recommendation footer { align-items: baseline; display: flex; flex-wrap: wrap; gap: 10px; }
    .recommendation footer a { color: #1c1b1a; font-size: 13px; font-weight: 700; text-decoration: none; }
    .recommendation footer a:hover { color: #f45b36; }
    .recommendation footer span { color: #716f6a; font-size: 12px; }
    .experience-projects { display: grid; gap: 18px; margin-top: 28px; }
    .experience-project { border-left: 2px solid #f45b36; padding: 4px 0 4px 20px; }
    .experience-project summary { cursor: pointer; list-style: none; padding-right: 28px; position: relative; }
    .experience-project summary::-webkit-details-marker { display: none; }
    .experience-project-label { color: #f45b36; display: block; font-size: 11px; font-weight: 700; letter-spacing: .12em; margin: 0 0 8px; text-transform: uppercase; }
    .experience-project-title { display: block; font-family: 'Space Grotesk', sans-serif; font-size: 24px; letter-spacing: -.04em; }
    .experience-project-toggle { color: #f45b36; font-size: 22px; font-weight: 400; position: absolute; right: 0; top: 14px; }
    .experience-project[open] .experience-project-toggle { transform: rotate(45deg); }
    .experience-project ul { display: grid; gap: 8px; margin: 18px 0 0; padding-left: 18px; }
    .experience-project li { color: #1c1b1a; font-size: 15px; line-height: 1.6; padding-left: 4px; }
    .experience-metric { color: #1c1b1a; font-weight: 800; }
    .experience-project:hover .experience-metric { color: #f45b36; }
    .experience-load-error { color: #b3261e; margin-top: 28px; }
    .education-load-error { color: #b3261e; margin-top: 28px; }
    .story-label { color: #f45b36; font-size: 11px; font-weight: 700; letter-spacing: .12em; margin: 0 0 18px; text-transform: uppercase; }
    .story-copy { color: #1c1b1a; font-size: clamp(16px, 1.35vw, 20px); line-height: 1.7; margin: 0; max-width: 820px; }
    .compact-profile { display: grid; gap: 7px; margin: 0 0 34px auto; max-width: 650px; text-align: center; }
    .compact-profile p { color: #716f6a; display: grid; font-size: 13px; grid-template-columns: 1fr auto; line-height: 1.55; margin: 0; text-align: right; }
    .compact-profile strong { color: #f45b36; font-size: 11px; letter-spacing: .1em; margin-left: 8px; text-transform: uppercase; }
    .education-list { display: grid; gap: 20px; margin-top: 24px; }
    .education-item { border: 1px solid #d8d3ca; padding: 24px 26px; transition: background-color .2s ease, border-color .2s ease, box-shadow .2s ease; }
    .education-item:hover { background: #fffaf7; border-color: #f45b36; box-shadow: 0 16px 34px rgba(244, 91, 54, 0.1); }
    .education-period { color: #f45b36; display: inline-block; font-size: 12px; font-weight: 700; letter-spacing: .08em; margin-bottom: 10px; text-transform: uppercase; }
    .education-item h2 { font-family: 'Space Grotesk', sans-serif; font-size: 26px; letter-spacing: -.04em; margin: 0 0 10px; }
    .education-item p { color: #716f6a; font-size: 15px; line-height: 1.6; margin: 0; }
    .education-metric { color: #1c1b1a; font-weight: 800; }
    .education-item:hover .education-metric { color: #f45b36; }
    .education-achievements { border-left: 2px solid #f45b36; margin-top: 24px; padding-left: 16px; }
    .education-achievements-label { color: #f45b36 !important; font-size: 11px !important; font-weight: 700; letter-spacing: .12em; margin-bottom: 8px !important; text-transform: uppercase; }
    .education-achievements ul { display: grid; gap: 8px; margin: 0; padding-left: 18px; }
    .education-achievements li { color: #1c1b1a; font-size: 15px; line-height: 1.6; padding-left: 4px; }
    .next-block { border-top: 1px solid #d8d3ca; margin-top: 70px; padding-top: 28px; }
    .next-copy { color: #1c1b1a; font-size: clamp(16px, 1.35vw, 20px); line-height: 1.7; margin: 0 0 0 32px; max-width: 900px; }
    .next-links { display: flex; flex-wrap: wrap; gap: 24px; margin: 24px 0 0 32px; }
    .next-links a { color: #f45b36; font-size: 12px; font-weight: 700; letter-spacing: .1em; text-decoration: none; text-transform: uppercase; }
    .next-links a:hover { color: inherit; }
    .grades-table-wrap { margin-top: 18px; overflow-x: auto; overscroll-behavior: contain; touch-action: pan-x; -webkit-overflow-scrolling: touch; }
    .grades-table {
      background: linear-gradient(180deg, #fffaf7 0%, #fff 100%);
      border: 1px solid #e7dfd7;
      border-collapse: separate;
      border-spacing: 0;
      box-shadow: 0 14px 34px rgba(28, 27, 26, 0.04);
      min-width: 560px;
      width: 100%;
    }
    .grades-table th, .grades-table td {
      border: 1px solid #e7dfd7;
      padding: 14px 16px;
      text-align: center;
      white-space: nowrap;
    }
    .grades-table .semesters th {
      background: #f5f0eb;
      color: #1c1b1a;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: .12em;
      text-transform: uppercase;
    }
    .grades-table .values td {
      color: #f45b36;
      font-size: 15px;
      font-weight: 700;
    }
    .dummy-grid { display: grid; gap: 16px; grid-template-columns: repeat(2, minmax(0, 1fr)); margin: 85px 0 45px; }
    .dummy-card { border: 1px solid #d8d3ca; min-height: 210px; min-width: 0; padding: 28px 32px; }
    .dummy-card:nth-child(odd), .dummy-card:nth-child(even) { border-right: 1px solid #d8d3ca; padding-left: 32px; padding-right: 32px; }
    .button { align-items: center; display: inline-flex; font-size: 13px; font-weight: 700; gap: 28px; padding: 16px 20px; }
    .button-dark { background: #1c1b1a; color: #fff; }
    .dummy-card h2 { font-family: 'Space Grotesk', sans-serif; font-size: 27px; letter-spacing: -.04em; margin: 35px 0 12px; }
    .dummy-card p { color: #716f6a; font-size: 14px; line-height: 1.6; max-width: 400px; overflow-wrap: anywhere; }
    @media (max-width: 800px) {
      .dummy-page { margin: 0; padding: 75px 20px 90px; }
      .education-item { min-width: 0; }
      .grades-table-wrap { max-width: 100%; }
      .profile-photo-wrap { margin: 28px 0 0; }
      .profile-vignette { display: none; }
      .biography-overlay {
        background: transparent;
        border-top: 1px solid #d8d3ca;
        color: #1c1b1a;
        left: auto;
        margin-top: 40px;
        opacity: 1 !important;
        padding: 28px 0 0;
        position: static;
        right: auto;
        top: auto;
        bottom: auto;
        transition: none;
        width: 100%;
        z-index: auto;
      }
      .biography-overlay-label {
        color: #f45b36;
        font-size: 11px !important;
        font-weight: 700;
        letter-spacing: .12em;
        margin-bottom: 16px !important;
        text-transform: uppercase;
      }
      .biography-overlay p {
        color: #1c1b1a;
        font-size: 15px;
        line-height: 1.65;
        margin: 0;
      }
      .profile-overlay {
        align-content: stretch;
        background: transparent;
        border-top: 1px solid #d8d3ca;
        bottom: auto;
        color: #1c1b1a;
        display: grid;
        gap: 24px;
        left: auto;
        margin-top: 40px;
        min-height: 0;
        opacity: 1 !important;
        padding: 28px 0 0;
        position: static;
        right: auto;
        text-align: left;
        top: auto;
        transition: none;
        width: 100%;
        z-index: auto;
      }
      .profile-overlay p {
        color: #716f6a;
        font-size: 15px;
        line-height: 1.65;
        margin: 0;
      }
      .profile-overlay strong {
        color: #f45b36;
        display: block;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: .12em;
        margin-bottom: 8px;
        text-transform: uppercase;
      }
      .dummy-grid { grid-template-columns: 1fr; margin-top: 60px; }
      .dummy-card:nth-child(odd), .dummy-card:nth-child(even) { border-right: 0; padding-left: 0; padding-right: 0; }
      .experience-qualitative-header { display: block; }
      .experience-reload-button { margin-top: 16px; }
    }
    .dummy-card-button { background: transparent; border: 0; color: inherit; cursor: pointer; font: inherit; padding: 0; text-align: left; }
    .dummy-card-button:hover { color: #f45b36; }
    .phone-dialog-backdrop { align-items: center; background: #1c1b1acc; display: flex; inset: 0; justify-content: center; padding: 20px; position: fixed; z-index: 20; }
    .phone-dialog { background: #f7f5f0; box-shadow: 0 20px 70px #0006; max-width: 510px; padding: 42px; position: relative; width: 100%; }
    .phone-dialog h2 { font-family: 'Space Grotesk', sans-serif; font-size: 48px; letter-spacing: -.06em; line-height: .95; margin: 0 0 22px; }
    .phone-dialog h2 em { color: #f45b36; font-style: normal; }
    .phone-dialog-close { background: transparent; border: 0; color: #1c1b1a; cursor: pointer; font-size: 28px; position: absolute; right: 18px; top: 14px; }
    .phone-dialog-copy { color: #716f6a; font-size: 14px; line-height: 1.55; }
    .phone-dialog form { display: grid; gap: 16px; margin-top: 24px; }
    .phone-dialog label { color: #1c1b1a; display: grid; font-size: 12px; font-weight: 700; gap: 7px; }
    .phone-dialog input, .phone-dialog textarea { background: #fff; border: 1px solid #b9b3aa; color: #1c1b1a; font: inherit; font-size: 13px; padding: 11px; resize: vertical; }
    .phone-dialog input:focus, .phone-dialog textarea:focus { border-color: #f45b36; outline: 0; }
    .phone-error { color: #bd3c23; font-size: 12px; margin: 0; }
    .revealed-phone { font-family: 'Space Grotesk', sans-serif; font-size: 32px; margin: 30px 0; }
    .revealed-phone a { color: #f45b36; }
    @media (max-width: 800px) { .phone-dialog { padding: 32px 24px; } .phone-dialog h2 { font-size: 40px; } }
  `]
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
      // MARKER: ASSESSMENT_URL_FREE_FAILURE - Show the HTTP status without raw API errors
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
