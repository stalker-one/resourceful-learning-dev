import type { EnglishHubCategory, EnglishHubCategoryId } from './types';

/** Fallback shelves when the API is slow or offline — keep in sync with the server module. */
export const ENGLISH_HUB_CATEGORIES: EnglishHubCategory[] = [
  { id: 'shakespeare', label: 'Shakespeare' },
  { id: 'nineteenth-century', label: '19th-Century Novel' },
  { id: 'modern', label: 'Modern Text' },
  { id: 'poetry', label: 'Poetry' },
  { id: 'unseen', label: 'Unseen Analysis' },
  { id: 'language', label: 'Language' },
];

export function labelForCategory(id: EnglishHubCategoryId, list: EnglishHubCategory[] = ENGLISH_HUB_CATEGORIES): string {
  return list.find((c) => c.id === id)?.label ?? id;
}
