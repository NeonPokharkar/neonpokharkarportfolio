// MARKER: STATIC_DISCOVERY_TESTS - Verify generated URLs and content without JavaScript
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import ts from 'typescript';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'dist', 'neon-portfolio', 'browser');
const read = (file) => readFile(path.join(root, file), 'utf8');
const built = (file) => readFile(path.join(output, file), 'utf8');
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[character]);

// MARKER: COMPONENT_EXTERNAL_VIEW_TEST - Require adjacent HTML and CSS for every Angular component
test('Angular components use adjacent template and style files', async () => {
  async function sourceFiles(directory) {
    const entries = await readdir(directory, { withFileTypes: true });
    const files = await Promise.all(entries.map((entry) => {
      const location = path.join(directory, entry.name);
      return entry.isDirectory() ? sourceFiles(location) : entry.name.endsWith('.ts') ? [location] : [];
    }));
    return files.flat();
  }
  const files = await sourceFiles(path.join(root, 'src', 'app'));
  let components = 0;
  for (const file of files) {
    const source = ts.createSourceFile(file, await readFile(file, 'utf8'), ts.ScriptTarget.Latest, true);
    for (const statement of source.statements) {
      if (!ts.isClassDeclaration(statement)) continue;
      for (const decorator of ts.getDecorators(statement) ?? []) {
        const call = decorator.expression;
        if (!ts.isCallExpression(call) || call.expression.getText(source) !== 'Component') continue;
        components++;
        const metadata = call.arguments[0];
        assert.ok(ts.isObjectLiteralExpression(metadata), `Invalid component metadata: ${file}`);
        const properties = new Map(metadata.properties.map((property) => [property.name?.getText(source), property]));
        assert.ok(!properties.has('template') && !properties.has('styles'), `Inline view in ${file}`);
        for (const [key, extension] of [['templateUrl', '.html'], ['styleUrl', '.css']]) {
          const property = properties.get(key);
          assert.ok(property && ts.isPropertyAssignment(property) && ts.isStringLiteral(property.initializer), `Missing ${key} in ${file}`);
          const expected = `./${path.basename(file, '.ts')}${extension}`;
          assert.equal(property.initializer.text, expected, `Unexpected ${key} in ${file}`);
          await readFile(path.join(path.dirname(file), expected), 'utf8');
        }
      }
    }
  }
  assert.ok(components > 0, 'No Angular components found');
});

test('agent discovery files expose only the public profile allowlist', async () => {
  const [llms, ard, profile] = await Promise.all([
    built('llms.txt'), built('.well-known/ard.json').then(JSON.parse), built('.well-known/portfolio-profile.json')
  ]);
  const sensitive = JSON.parse(await read('src/assets/profile/profile.json')).phone;
  assert.ok(ard.entries.length > 0 && ard.entries.every((entry) => /^urn:air:[^:]+:[^:]+:[^:]+$/.test(entry.identifier) && entry.url && !entry.data));
  assert.match(llms, /## Experience/);
  assert.ok(!llms.includes(sensitive) && !profile.includes(sensitive) && !/recommendation/i.test(profile));
  assert.match(await built('robots.txt'), /Agentmap: https:\/\/neonpokharkar\.com\/\.well-known\/ard\.json/);
});

test('sitemap links to existing public pages and every essay', async () => {
  const [sitemap, robots, manifest] = await Promise.all([
    built('sitemap.xml'), built('robots.txt'),
    read('src/assets/essays/essays.json').then(JSON.parse)
  ]);
  assert.match(robots, /Sitemap: https:\/\/neonpokharkar\.com\/sitemap\.xml/);
  const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  assert.equal(new Set(urls).size, urls.length);
  assert.ok(!urls.includes('https://neonpokharkar.com/chat/'));
  assert.ok(urls.includes('https://neonpokharkar.com/projects/'));
  assert.ok(urls.includes('https://neonpokharkar.com/essays/'));
  for (const essay of manifest.essays) {
    assert.ok(urls.includes(`https://neonpokharkar.com/essays/${essay.slug}/`));
  }
  for (const url of urls) {
    const parsed = new URL(url);
    assert.equal(parsed.origin, 'https://neonpokharkar.com');
    assert.ok((await built(path.join(parsed.pathname, 'index.html'))).includes('<app-root>'));
  }
});

test('shayari route is excluded from discovery but remains available', async () => {
  const [robots, sitemap, shayariPage, homePage] = await Promise.all([
    built('robots.txt'), built('sitemap.xml'), built('shayari/index.html'), built('index.html')
  ]);
  assert.match(robots, /^Disallow: \/shayari$/m);
  assert.match(robots, /^Disallow: \/assets\/shayari\/$/m);
  assert.ok(!sitemap.includes('https://neonpokharkar.com/shayari/'));
  assert.match(shayariPage, /<meta name="robots" content="noindex, nofollow">/);
  assert.ok(shayariPage.includes('<app-root>'));
  assert.doesNotMatch(homePage, /<meta name="robots" content="noindex/);
});

test('favicon links and manifest icons resolve in generated pages', async () => {
  const iconFiles = ['favicon.ico', 'favicon-16x16.png', 'favicon-32x32.png', 'apple-touch-icon.png'];
  for (const page of ['index.html', 'projects/index.html', 'essays/index.html']) {
    const html = await built(page);
    for (const file of iconFiles) {
      assert.ok(html.includes(`href="/assets/favicon_io/${file}"`), `${page} missing ${file}`);
    }
    assert.ok(html.includes('href="/assets/favicon_io/site.webmanifest"'));
  }
  const manifest = JSON.parse(await built('assets/favicon_io/site.webmanifest'));
  assert.equal(new URL(manifest.start_url, 'https://neonpokharkar.com/assets/favicon_io/site.webmanifest').pathname, '/');
  for (const icon of manifest.icons) {
    const url = new URL(icon.src, 'https://neonpokharkar.com/assets/favicon_io/site.webmanifest');
    assert.ok((await readFile(path.join(output, url.pathname))).length > 0);
  }
  for (const file of iconFiles) {
    assert.ok((await readFile(path.join(output, 'assets/favicon_io', file))).length > 0);
  }
});

test('legal documents are directly available but noindex and excluded from discovery', async () => {
  const [privacy, terms, sitemap, robots, home, appTemplate] = await Promise.all([
    built('privacy-policy/index.html'),
    built('terms-of-service/index.html'),
    built('sitemap.xml'),
    built('robots.txt'),
    built('index.html'),
    read('src/app/main/app.component.html')
  ]);
  assert.match(privacy, /<meta name="robots" content="noindex, nofollow">/);
  assert.match(privacy, /<h1>Privacy <em>policy\.<\/em><\/h1>/);
  assert.match(privacy, /Google sign-in/);
  assert.match(terms, /<meta name="robots" content="noindex, nofollow">/);
  assert.match(terms, /<h1>Terms of <em>service\.<\/em><\/h1>/);
  assert.match(terms, /Acceptable use/);
  assert.ok(!sitemap.includes('/privacy-policy/') && !sitemap.includes('/terms-of-service/'));
  assert.doesNotMatch(robots, /^Disallow: \/(privacy-policy|terms-of-service)$/m);
  assert.doesNotMatch(home, /href="\/(privacy-policy|terms-of-service)/);
  assert.doesNotMatch(appTemplate, /(?:routerLink|href)="[^"]*(?:privacy-policy|terms-of-service)/);
});

test('static essays and project index contain manifest content', async () => {
  const [essays, projects, essayIndex, projectIndex] = await Promise.all([
    read('src/assets/essays/essays.json').then(JSON.parse),
    read('src/assets/projects/projects.json').then(JSON.parse),
    built('essays/index.html'),
    built('projects/index.html')
  ]);
  for (const essay of essays.essays) {
    const page = await built(`essays/${essay.slug}/index.html`);
    assert.ok(essayIndex.includes(`href="/essays/${essay.slug}"`));
    assert.ok(page.includes(`<h1>${escapeHtml(essay.title)}</h1>`));
    assert.ok(page.includes('Sign in with Google to read this essay.'));
    assert.ok(page.includes(`href="https://neonpokharkar.com/essays/${essay.slug}/"`));
    assert.ok(page.includes(`<meta name="description" content="${escapeHtml(essay.summary)}">`));
  }
  for (const project of projects.projects) {
    assert.ok(projectIndex.includes(`<h2>${escapeHtml(project.title)}</h2>`));
    assert.ok(projectIndex.includes(escapeHtml(project.explanation)));
  }
});

test('essay list prompts for sign-in only after an explicit choice', async () => {
  const [essayList, essayPage] = await Promise.all([
    read('src/app/components/essay-list/essay-list.component.html'),
    read('src/app/components/essay-page/essay-page.component.html')
  ]);
  assert.match(essayList, /<app-verification-dialog context="essay" \[autoOpen\]="false" \/>/);
  assert.match(essayList, /\(click\)="openSignIn\(\)"/);
  assert.match(essayList, /\[routerLink\]="\['\/essays', essay\.slug\]"/);
  assert.match(essayPage, /<app-verification-dialog context="essay" \/>/);
});

test('built contextual question manifest contains usable templates', async () => {
  const [source, output] = await Promise.all([
    read('src/assets/context-questions.json').then(JSON.parse),
    built('assets/context-questions.json').then(JSON.parse)
  ]);
  assert.deepEqual(output, source);
  for (const category of ['project', 'experience', 'essay', 'education', 'vision', 'gallery', 'links', 'invest', 'home', 'general']) {
    const { generic, specific } = output[category];
    assert.ok(Array.isArray(generic), `Missing generic list: ${category}`);
    assert.ok(generic.every((question) => typeof question === 'string' && question.trim()));
    assert.ok(new Set(generic.map((question) => question.trim())).size >= 5);
    assert.ok(specific && typeof specific === 'object' && !Array.isArray(specific));
    for (const [key, questions] of Object.entries(specific)) {
      assert.ok(key.trim());
      assert.ok(Array.isArray(questions));
      assert.ok(questions.every((question) => typeof question === 'string' && question.trim()));
    }
  }
  const [projects, essays, experience, education, vision, hobbies, links, profile, home] = await Promise.all([
    read('src/assets/projects/projects.json').then(JSON.parse),
    read('src/assets/essays/essays.json').then(JSON.parse),
    read('src/assets/experience/experience.json').then(JSON.parse),
    read('src/assets/education/education.json').then(JSON.parse),
    read('src/assets/vision/vision.json').then(JSON.parse),
    read('src/assets/hobbies/hobbies.json').then(JSON.parse),
    read('src/assets/links/links.json').then(JSON.parse),
    read('src/assets/profile/profile.json').then(JSON.parse),
    read('src/app/main/app.component.html')
  ]);
  for (const key of Object.keys(output.project.specific)) {
    assert.ok(projects.projects.some((project) => project.title === key), `Unknown project: ${key}`);
  }
  for (const key of Object.keys(output.essay.specific)) {
    assert.ok(essays.essays.some((essay) => essay.slug === key), `Unknown essay: ${key}`);
  }
  for (const key of Object.keys(output.experience.specific)) {
    assert.ok(experience.experience.some((entry) => entry.firm === key), `Unknown experience: ${key}`);
  }
  for (const [category, items] of [
    ['education', education.education], ['vision', vision.cards],
    ['gallery', hobbies.hobbies], ['links', links.links]
  ]) {
    for (const key of Object.keys(output[category].specific)) {
      assert.ok(items.some((item) => item.title === key), `Unknown ${category} item: ${key}`);
    }
  }
  for (const key of Object.keys(output.home.specific)) {
    assert.ok(
      home.includes(`id="${key}"`) || home.includes(`data-context-key="${key}"`) ||
      profile.whatIBring.services.some((service) => service.title === key),
      `Unknown home section or service: ${key}`
    );
  }
});

// MARKER: THEME_FIRST_PAINT_TEST - Verify the saved theme precedes the render-blocking CSS
test('applies the saved theme before stylesheets can paint the page', async () => {
  const [themeScript, builtIndex] = await Promise.all([
    read('src/assets/theme-init.js'),
    built('index.html')
  ]);
  const document = { documentElement: { dataset: {} } };
  vm.runInNewContext(themeScript, {
    document,
    window: {
      localStorage: { getItem: (key) => key === 'aditya-portfolio-theme' ? 'night' : null },
      matchMedia: () => ({ matches: false })
    }
  });
  assert.equal(document.documentElement.dataset.theme, 'night');

  const stylesheet = builtIndex.match(/<link\b[^>]*rel="stylesheet"[^>]*href="(styles-[^"]+\.css)"/);
  const stylesheetIndex = stylesheet?.index ?? -1;
  assert.ok(stylesheetIndex > 0);
  assert.ok(builtIndex.slice(0, stylesheetIndex).includes('assets/theme-init.js'));
  assert.match(await built(stylesheet[1]), /color-scheme:\s*dark/);
});

// MARKER: THEME_CENTRALIZATION_TEST - Keep theme choices in the shared stylesheet
test('centralizes component colors and theme selectors', async () => {
  async function stylesheets(directory) {
    const entries = await readdir(directory, { withFileTypes: true });
    const files = await Promise.all(entries.map((entry) => {
      const location = path.join(directory, entry.name);
      return entry.isDirectory() ? stylesheets(location) : entry.name.endsWith('.css') ? [location] : [];
    }));
    return files.flat();
  }
  const sharedTheme = path.join(root, 'src', 'app', 'main', 'theme.css');
  const theme = await readFile(sharedTheme, 'utf8');
  assert.match(theme, /html\[data-theme='day'\]/);
  assert.match(theme, /html\[data-theme='night'\]/);
  assert.match(theme, /@layer portfolio-base/);
  for (const file of await stylesheets(path.join(root, 'src'))) {
    if (file === sharedTheme) continue;
    const source = await readFile(file, 'utf8');
    assert.doesNotMatch(source, /data-theme|#[\da-f]{3,8}\b|\b(?:rgba?|hsla?)\(\s*\d/i, file);
    if (source.includes('var(--theme-')) assert.match(source, /@layer portfolio-base/, file);
  }
  assert.doesNotMatch(await read('src/index.html'), /<style\b/i);
  assert.doesNotMatch(await read('scripts/generate-static.mjs'), /#[\da-f]{3,8}\b/i);
});

test('production stylesheets do not depend on inline event handlers', async () => {
  for (const page of ['index.html', 'essays/index.html']) {
    const html = await built(page);
    const stylesheet = html.match(/<link\b[^>]*rel="stylesheet"[^>]*href="styles-[^"]+\.css"[^>]*>/);
    assert.ok(stylesheet, `Missing global stylesheet in ${page}`);
    assert.doesNotMatch(stylesheet[0], /\b(?:onload|onerror)\s*=|\bmedia="print"/i);
  }
});

// MARKER: BUNDLED_VERIFICATION_TEST - Verify prompts come from the build instead of a runtime request
test('verification prompts use bundled data', async () => {
  const verification = await read('src/app/components/verification-dialog/verification-dialog.component.ts');
  assert.match(verification, /bundledAsset\('assets\/verification\/prompts\.json'\)/);
  assert.doesNotMatch(verification, /fetch\('assets\/verification\/prompts\.json'/);
});

test('production document restricts script sources and enforces Trusted Types', async () => {
  const [builtIndex, sourceIndex] = await Promise.all([
    built('index.html'),
    read('src/index.html')
  ]);
  assert.match(builtIndex, /http-equiv="Content-Security-Policy"/);
  const profile = JSON.parse(await read('src/assets/profile/profile.json'));
  const backendOrigin = new URL(profile.backendBaseUri).origin;
  const connectSources = builtIndex.match(/connect-src ([^;]+)/)?.[1].split(/\s+/) ?? [];
  assert.ok(connectSources.includes(backendOrigin));
  assert.ok(!connectSources.includes('*') && !connectSources.includes('https:'));
  assert.doesNotMatch(builtIndex, /__BACKEND_CONNECT_ORIGIN__/);
  for (const route of ['chat', 'essays', 'projects', 'privacy-policy', 'terms-of-service']) {
    const page = await built(`${route}/index.html`);
    assert.equal(page.match(/connect-src ([^;]+)/)?.[1], connectSources.join(' '));
  }
  assert.match(sourceIndex, /script-src 'self' https:\/\/accounts\.google\.com\/gsi\//);
  assert.match(sourceIndex, /script-src-attr 'none'/);
  assert.match(sourceIndex, /trusted-types angular angular#bundler portfolio-scripts goog#html recaptcha 'allow-duplicates';/);
  assert.match(builtIndex, /trusted-types angular angular#bundler portfolio-scripts goog#html recaptcha 'allow-duplicates';/);
  assert.match(sourceIndex, /require-trusted-types-for 'script'/);
  assert.match(sourceIndex, /default-src 'self'/);
  assert.match(sourceIndex, /object-src 'none'/);
  assert.match(sourceIndex, /frame-src https:\/\/accounts\.google\.com\/gsi\//);
  assert.match(sourceIndex, /name="referrer" content="strict-origin-when-cross-origin"/);
  assert.doesNotMatch(sourceIndex, /unsafe-eval/);
  const scriptTags = [...builtIndex.matchAll(/<script\b([^>]*)>/g)].map((match) => match[1]);
  assert.ok(scriptTags.length > 0 && scriptTags.every((attributes) => /\bsrc=/.test(attributes)));
});

// MARKER: SHARED_CHAT_PRIVACY_TEST - Ensure chat state stays in the in-memory coordinator
test('chat window handoff does not persist transcript or draft state in web storage', async () => {
  const [app, chatPage, sync, worker] = await Promise.all([
    read('src/app/main/app.component.ts'),
    read('src/app/components/chat-page/chat-page.component.ts'),
    read('src/app/utility/chat-session.ts'),
    read('src/assets/chat-coordinator.js')
  ]);
  assert.doesNotMatch(app, /sessionStorage\.(?:setItem|getItem)\(['"]aditya_chat_/);
  assert.doesNotMatch(chatPage, /sessionStorage\.(?:setItem|getItem)\(['"]aditya_chat_/);
  assert.match(sync, /createChatCoordinatorWorker/);
  assert.match(worker, /embedded:.*ports/);
  assert.match(worker, /expanded:.*ports/);
  assert.doesNotMatch(sync, /accessToken|Authorization/);
  assert.doesNotMatch(worker, /localStorage|sessionStorage|accessToken|Authorization/);
});

// MARKER: CHAT_VISITOR_NOTICE_TEST - Keep conversation implementation details out of both chat views
test('chat views do not show conversation-sharing notices', async () => {
  const [embedded, expanded] = await Promise.all([
    read('src/app/main/app.component.html'),
    read('src/app/components/chat-page/chat-page.component.html')
  ]);
  for (const template of [embedded, expanded]) {
    assert.doesNotMatch(template, /(?:Embedded|Expanded) chats share a conversation/i);
  }
});
