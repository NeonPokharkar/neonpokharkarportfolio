import { BrowserTool, BrowserTools, stringArgument } from '../services/browser-tools';
import { findPortfolioContent, isPortfolioCategory, portfolioSources, readPortfolioContent } from './portfolio-tool-content';

interface PortfolioActions {
  currentPage(): unknown;
  navigate(page: string): Promise<unknown>;
  showSection(section: string): Promise<unknown>;
  showProject(project: string): Promise<unknown>;
  setTheme(theme: string): unknown;
  openChat(expanded: boolean): unknown;
  analyze(topic: string): Promise<unknown>;
  openSignIn(): unknown;
  downloadResume(): Promise<unknown>;
  emailResume(): Promise<unknown>;
  openProjectLink(project: string, kind: string): Promise<unknown>;
}

export function registerPortfolioTools(registry: BrowserTools, actions: PortfolioActions): () => void {
  const text = (description: string) => ({ type: 'string' as const, description });
  const category = {
    ...text('Content category.'),
    enum: Object.keys(portfolioSources)
  };
  const define = (
    name: string, description: string, properties: BrowserTool['inputSchema']['properties'],
    required: string[], execute: BrowserTool['execute'], readOnly = false, consequential = false
  ): BrowserTool => ({
    name, description,
    inputSchema: { type: 'object', properties, required, additionalProperties: false },
    annotations: { readOnlyHint: readOnly, consequentialHint: consequential },
    execute
  });
  const tools: BrowserTool[] = [
    define('get_current_page', 'Get the current page and a bounded sample of visible public content.', {}, [],
      () => actions.currentPage(), true),
    define('navigate_to_page', 'Navigate to a portfolio page.', {
      page: { ...text('Page path.'), enum: ['/', '/me', '/projects', '/experience', '/gallery', '/essays', '/vision-mission', '/invest', '/links', '/shayari'] }
    }, ['page'], input => actions.navigate(stringArgument(input, 'page'))),
    define('show_section', 'Scroll to a section on the current page by its heading or ID.', {
      section: text('Section heading or ID.')
    }, ['section'], input => actions.showSection(stringArgument(input, 'section'))),
    define('show_project', 'Open the projects page and scroll to a matching project.', {
      project: text('Project title or identifying text.')
    }, ['project'], input => actions.showProject(stringArgument(input, 'project'))),
    define('search_portfolio', 'Search public project, hobby, experience and education content.', {
      query: text('Text to search for.'), category
    }, ['query'], async input => {
      const query = stringArgument(input, 'query');
      const selected = input['category'];
      if (selected !== undefined && (typeof selected !== 'string' || !isPortfolioCategory(selected))) {
        throw new Error('Invalid content category.');
      }
      const categories = selected ? [selected] : Object.keys(portfolioSources).filter(isPortfolioCategory);
      const results = await Promise.all(categories.map(async name => ({
        category: name, matches: findPortfolioContent(await readPortfolioContent(name), query)
      })));
      return { results };
    }, true),
    define('get_portfolio_content', 'Get public details about matching projects, hobbies, experience or education.', {
      category, query: text('Name or other identifying text.')
    }, ['category', 'query'], async input => {
      const name = stringArgument(input, 'category');
      if (!isPortfolioCategory(name)) {
        throw new Error('Invalid content category.');
      }
      return { category: name, matches: findPortfolioContent(await readPortfolioContent(name), stringArgument(input, 'query')) };
    }, true),
    define('set_theme', 'Switch the site between day and night theme.', {
      theme: { ...text('Theme to activate.'), enum: ['day', 'night'] }
    }, ['theme'], input => actions.setTheme(stringArgument(input, 'theme'))),
    define('open_chat', 'Open the portfolio assistant or its expanded window.', {
      view: { ...text('Chat view.'), enum: ['embedded', 'expanded'] }
    }, ['view'], input => actions.openChat(stringArgument(input, 'view') === 'expanded')),
    define('analyze_in_chat', 'Open expanded chat and request a detailed analysis of a topic.', {
      topic: text('Topic to analyze.')
    }, ['topic'], input => actions.analyze(stringArgument(input, 'topic'))),
    define('open_sign_in', 'Open the Google sign-in prompt.', {}, [], () => actions.openSignIn()),
    define('download_resume', 'Start a download of the current resume.', {}, [],
      () => actions.downloadResume()),
    define('email_resume', 'Request the resume by email to the signed-in user, after confirmation.', {}, [],
      () => actions.emailResume(), false, true),
    define('open_project_link', 'Open a project GitHub or trial link after confirmation.', {
      project: text('Project title or identifying text.'),
      kind: { ...text('Link type.'), enum: ['github', 'trial'] }
    }, ['project', 'kind'], input => actions.openProjectLink(stringArgument(input, 'project'), stringArgument(input, 'kind')))
  ];
  const unregister = tools.map(tool => registry.register(tool));
  return () => unregister.forEach(dispose => dispose());
}
