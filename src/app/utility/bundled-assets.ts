import chatWelcome from '../../assets/chat/welcome.json';
import contact from '../../assets/contact/contact.json';
import contextQuestions from '../../assets/context-questions.json';
import education from '../../assets/education/education.json';
import essays from '../../assets/essays/essays.json';
import experience from '../../assets/experience/experience.json';
import hobbies from '../../assets/hobbies/hobbies.json';
import legalDocuments from '../../assets/legal/legal-documents.json';
import links from '../../assets/links/links.json';
import profile from '../../assets/profile/profile.json';
import projects from '../../assets/projects/projects.json';
import verificationPrompts from '../../assets/verification/prompts.json';
import vision from '../../assets/vision/vision.json';

// MARKER: BUNDLED_JSON_ASSETS_START - Embed static manifests at build time and isolate consumer mutations
const assets: Record<string, unknown> = {
  'assets/chat/welcome.json': chatWelcome,
  'assets/contact/contact.json': contact,
  'assets/context-questions.json': contextQuestions,
  'assets/education/education.json': education,
  'assets/essays/essays.json': essays,
  'assets/experience/experience.json': experience,
  'assets/hobbies/hobbies.json': hobbies,
  'assets/legal/legal-documents.json': legalDocuments,
  'assets/links/links.json': links,
  'assets/profile/profile.json': profile,
  'assets/projects/projects.json': projects,
  'assets/verification/prompts.json': verificationPrompts,
  'assets/vision/vision.json': vision
};

export function bundledAsset(path: string): unknown {
  const key = path.startsWith('/') ? path.slice(1) : path;
  if (!Object.hasOwn(assets, key)) {
    throw new Error(`Unknown bundled JSON asset: ${path}`);
  }
  return structuredClone(assets[key]);
}
// MARKER: BUNDLED_JSON_ASSETS_END
