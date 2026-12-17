import { getCompletedUnits, resolveUnitTrophyImage } from '../../utils/profile.js';

/**
 * Everything the Trophy Gallery shows (#1069): a trophy per Skills Quest unit the student has
 * started (unlocked once the unit is complete or its quiz passed, with the unit's own picture), and
 * the official milestone trophies. Read from what the profile already stores — nothing new is
 * fetched or saved.
 */

export type TrophySubject = 'maths' | 'english' | 'science' | 'other';

export type GalleryTrophy = {
  id: string;
  name: string;
  /** The subject chip: "Chemistry", "Maths", "General". */
  label: string;
  subject: TrophySubject;
  image: string | null;
  /** An official trophy shows a badge instead of a picture. */
  badgeTone?: string;
  unlocked: boolean;
  /** Topics still to finish for a unit trophy; 0 once unlocked or for an official one. */
  remaining: number;
  updatedAt: number;
  hint?: string;
};

type UnitRecord = {
  unitId: string;
  unitName: string;
  gradeName: string;
  subjectName: string;
  topicsCompleted: number;
  totalTopics: number;
  quizStatus: string;
  trophyImageUrl: string;
  updatedAt: number;
};

type Official = { id: string; name: string; tone: string; hint?: string; unlocked: boolean };

export function subjectOf(name: string): TrophySubject {
  const s = name.toLowerCase();
  if (s.includes('math')) return 'maths';
  if (s.includes('english') || s.includes('literature')) return 'english';
  if (/science|biology|chem|phys/.test(s)) return 'science';
  return 'other';
}

function unitUnlocked(u: UnitRecord): boolean {
  const passed = ['champion', 'passed'].includes(String(u.quizStatus || '').toLowerCase());
  return passed || (u.totalTopics > 0 && u.topicsCompleted >= u.totalTopics);
}

/** `_earned`: the earned unit trophies, passed so a caller rebuilds the gallery when one is won. */
export function buildGallery(official: Official[], _earned?: unknown): GalleryTrophy[] {
  const units = (getCompletedUnits() as UnitRecord[]) || [];
  const seen = new Set<string>();
  const fromUnits: GalleryTrophy[] = [];
  for (const u of units) {
    const id = `unit-${u.unitId || u.unitName}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const art = resolveUnitTrophyImage({
      gradeName: u.gradeName,
      subjectName: u.subjectName,
      unitName: u.unitName,
      trophyImageUrl: u.trophyImageUrl,
    }) as { src?: string; kind?: string } | null;
    const unlocked = unitUnlocked(u);
    fromUnits.push({
      id,
      name: u.unitName || 'Unit trophy',
      label: u.subjectName || 'General',
      subject: subjectOf(u.subjectName || ''),
      // No picture for this unit comes back as `{ src: 'trophy', kind: 'icon' }`: that is a
      // badge, not a file, and used as one it drew a broken image.
      image: art?.kind === 'image' && art.src ? art.src : null,
      unlocked,
      remaining: unlocked ? 0 : Math.max(0, (u.totalTopics || 0) - (u.topicsCompleted || 0)),
      updatedAt: Number(u.updatedAt || 0),
    });
  }
  const fromOfficial: GalleryTrophy[] = official.map((t) => ({
    id: `official-${t.id}`,
    name: t.name,
    label: 'General',
    subject: 'other',
    image: null,
    badgeTone: t.tone,
    unlocked: t.unlocked,
    remaining: 0,
    updatedAt: 0,
    hint: t.hint,
  }));
  return [...fromUnits, ...fromOfficial];
}

export type GallerySort = 'latest' | 'az' | 'locked';

export function sortGallery(items: GalleryTrophy[], sort: GallerySort): GalleryTrophy[] {
  const copy = [...items];
  if (sort === 'az') return copy.sort((a, b) => a.name.localeCompare(b.name));
  if (sort === 'locked') return copy.sort((a, b) => Number(a.unlocked) - Number(b.unlocked) || a.remaining - b.remaining);
  // Latest unlocked first, then the nearest to unlocking.
  return copy.sort(
    (a, b) =>
      Number(b.unlocked) - Number(a.unlocked) ||
      (a.unlocked ? b.updatedAt - a.updatedAt : (a.remaining || 99) - (b.remaining || 99)) ||
      a.name.localeCompare(b.name),
  );
}

/** The locked trophy closest to unlocking, and what it takes. */
export function nextTrophy(items: GalleryTrophy[]): { name: string; text: string } | null {
  const units = items.filter((t) => !t.unlocked && t.remaining > 0).sort((a, b) => a.remaining - b.remaining);
  const near = units[0];
  if (near) {
    return {
      name: near.name,
      text: `Complete ${near.remaining} more ${near.remaining === 1 ? 'topic' : 'topics'} to unlock ${near.name}!`,
    };
  }
  const official = items.find((t) => !t.unlocked && t.hint);
  return official ? { name: official.name, text: `${official.hint} to unlock ${official.name}!` } : null;
}
