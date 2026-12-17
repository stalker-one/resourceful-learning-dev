/** Fixed GCSE English hub shelves — match the learner filter pills. */
export const ENGLISH_HUB_CATEGORIES = [
  { id: 'shakespeare', label: 'Shakespeare' },
  { id: 'nineteenth-century', label: '19th-Century Novel' },
  { id: 'modern', label: 'Modern Text' },
  { id: 'poetry', label: 'Poetry' },
  { id: 'unseen', label: 'Unseen Analysis' },
  { id: 'language', label: 'Language' },
] as const;

export type EnglishHubCategoryId = (typeof ENGLISH_HUB_CATEGORIES)[number]['id'];

export const ENGLISH_HUB_CATEGORY_IDS = ENGLISH_HUB_CATEGORIES.map((c) => c.id);

export function isEnglishHubCategory(value: string): value is EnglishHubCategoryId {
  return (ENGLISH_HUB_CATEGORY_IDS as readonly string[]).includes(value);
}
