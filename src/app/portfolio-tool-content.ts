export const portfolioSources = {
  projects: 'assets/projects/projects.json',
  hobbies: 'assets/hobbies/hobbies.json',
  experience: 'assets/experience/experience.json',
  education: 'assets/education/education.json'
} as const;

export type PortfolioCategory = keyof typeof portfolioSources;

export function isPortfolioCategory(value: string): value is PortfolioCategory {
  return Object.hasOwn(portfolioSources, value);
}

export async function readPortfolioContent(category: PortfolioCategory): Promise<Record<string, unknown>[]> {
  const response = await fetch(portfolioSources[category]);
  if (!response.ok) {
    throw new Error(`Could not load ${category} (HTTP ${response.status}).`);
  }
  const data: unknown = await response.json();
  if (!data || typeof data !== 'object' || !(category in data)) {
    throw new Error(`Invalid ${category} content.`);
  }
  const entries: unknown = Reflect.get(data, category);
  if (!Array.isArray(entries) || entries.some(entry => !entry || typeof entry !== 'object' || Array.isArray(entry))) {
    throw new Error(`Invalid ${category} entries.`);
  }
  return entries as Record<string, unknown>[];
}

export function findPortfolioContent(entries: Record<string, unknown>[], query: string): Record<string, unknown>[] {
  const normalized = query.trim().toLocaleLowerCase();
  if (!normalized) {
    throw new Error('Search query must not be empty.');
  }
  return entries.filter(entry => JSON.stringify(entry).toLocaleLowerCase().includes(normalized)).slice(0, 10);
}
