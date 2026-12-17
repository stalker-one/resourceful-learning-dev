/**
 * A new import keeps the pictures already in a section (#1134).
 *
 * The engine returns every `imageUrl` empty, and the finished import used to replace the section's
 * data wholesale, so re-importing a page dropped every picture an admin had uploaded. Pictures are
 * carried across by place: list items match on `key` (or name / title), fields by name.
 */

type Json = unknown;

function isRecord(value: Json): value is Record<string, Json> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function identity(item: Record<string, Json>): string {
  for (const field of ['key', 'name', 'title', 'label', 'text']) {
    const value = item[field];
    if (typeof value === 'string' && value.trim()) return `${field}:${value.trim().toLowerCase()}`;
  }
  return '';
}

export function keepPictures(previous: Json, next: Json): Json {
  if (Array.isArray(next)) {
    if (!Array.isArray(previous)) return next;
    const byId = new Map<string, Json>();
    for (const old of previous) {
      if (isRecord(old) && identity(old)) byId.set(identity(old), old);
    }
    return next.map((item) => (isRecord(item) && byId.has(identity(item)) ? keepPictures(byId.get(identity(item)), item) : item));
  }
  if (!isRecord(next) || !isRecord(previous)) return next;
  const out: Record<string, Json> = { ...next };
  for (const [field, value] of Object.entries(next)) {
    const old = previous[field];
    if (/imageUrl$/i.test(field)) {
      if ((value === '' || value == null) && typeof old === 'string' && old) out[field] = old;
      continue;
    }
    out[field] = keepPictures(old, value);
  }
  return out;
}

// —— one picture, every page (#1186) ——

/** A picture each character and each theme already has, by key and by name. */
export type PictureLibrary = { characters: Map<string, string>; themes: Map<string, string> };

const norm = (value: unknown) => (typeof value === 'string' ? value.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() : '');

function index(items: unknown, nameField: string): Map<string, string> {
  const out = new Map<string, string>();
  if (!Array.isArray(items)) return out;
  for (const item of items) {
    if (!isRecord(item)) continue;
    const url = typeof item.imageUrl === 'string' ? item.imageUrl : '';
    if (!url) continue;
    for (const id of [norm(item.key), norm(item[nameField])]) if (id && !out.has(id)) out.set(id, url);
  }
  return out;
}

export function pictureLibrary(characters: Json, themes: Json): PictureLibrary {
  return {
    characters: index(isRecord(characters) ? characters.characters : null, 'name'),
    themes: index(isRecord(themes) ? themes.themes : null, 'title'),
  };
}

/** The picture an item would borrow: its character, else its theme. */
export function borrowedPicture(item: Record<string, Json>, library: PictureLibrary): string {
  const character = library.characters.get(norm(item.characterKey)) ?? library.characters.get(norm(item.name)) ?? library.characters.get(norm(item.speaker));
  if (character) return character;
  const themeKeys = Array.isArray(item.themeKeys) ? item.themeKeys : [];
  for (const key of [item.themeKey, ...themeKeys, item.title]) {
    const theme = library.themes.get(norm(key));
    if (theme) return theme;
  }
  return '';
}

/**
 * Every empty picture in a page filled from the Characters and Themes pages (#1186): a portrait
 * uploaded once on Characters shows on Key Quotations, Act by Act and the Overview too, so the
 * same picture is not uploaded for every page. A picture set on the page itself always wins.
 */
export function sharePictures(data: Json, library: PictureLibrary): Json {
  if (Array.isArray(data)) return data.map((item) => sharePictures(item, library));
  if (!isRecord(data)) return data;
  const out: Record<string, Json> = {};
  for (const [field, value] of Object.entries(data)) out[field] = sharePictures(value, library);
  if ('imageUrl' in data && !data.imageUrl) {
    const borrowed = borrowedPicture(data, library);
    if (borrowed) out.imageUrl = borrowed;
  }
  return out;
}
