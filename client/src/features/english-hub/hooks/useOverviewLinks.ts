import { useEffect, useState } from 'react';
import { getActs, getThemes } from '../api';
import type { ActSummary, EnglishHubBlock, ThemeSummary } from '../types';

/** Lower case, words only, no leading "the": "The Supernatural" and "supernatural" match. */
function norm(value: string | undefined): string {
  return (value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/^the /, '');
}

function numberIn(value: string | undefined): string | null {
  return /\b(\d+)\b/.exec(value || '')?.[1] ?? null;
}

export type OverviewLinks = {
  /** The act a plot row is about, matched by its label, its number, then its position. */
  act: (block: Pick<EnglishHubBlock, 'eyebrow' | 'title' | 'marker'>, index: number) => { href: string; label: string | null };
  /** The theme page for a theme card's title, or the themes list when no theme matches. */
  themeHref: (title: string) => string;
};

/**
 * Where the Overview's plot rows and theme cards lead (#997). An admin's own link always wins;
 * this fills the rows that have none from the acts and themes published for the text, and falls
 * back to the Act by Act / Themes page when a row matches nothing (or they are not published yet).
 */
export function useOverviewLinks(slug: string): OverviewLinks {
  const [acts, setActs] = useState<ActSummary[]>([]);
  const [themes, setThemes] = useState<ThemeSummary[]>([]);

  useEffect(() => {
    let cancelled = false;
    getActs(slug)
      .then((res) => {
        if (!cancelled) setActs(res.acts);
      })
      .catch(() => undefined);
    getThemes(slug)
      .then((res) => {
        if (!cancelled) setThemes(res.themes);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const actBase = `/english-hub/${slug}/act-by-act`;
  const themeBase = `/english-hub/${slug}/themes`;

  return {
    act(block, index) {
      const names = [norm(block.eyebrow), norm(block.title)].filter(Boolean);
      const wanted = numberIn(block.eyebrow) ?? numberIn(block.marker);
      const found =
        acts.find((a) => names.includes(norm(a.label)) || names.includes(norm(a.title))) ??
        (wanted ? acts.find((a) => numberIn(a.label) === wanted || numberIn(a.key) === wanted) : undefined) ??
        acts[index];
      return found
        ? { href: `${actBase}?act=${encodeURIComponent(found.key)}`, label: found.label || null }
        : { href: actBase, label: null };
    },
    themeHref(title) {
      const want = norm(title);
      const found =
        themes.find((t) => norm(t.title) === want) ??
        themes.find((t) => {
          const have = norm(t.title);
          return Boolean(want && have && (have.includes(want) || want.includes(have)));
        });
      return found ? `${themeBase}?theme=${encodeURIComponent(found.key)}` : themeBase;
    },
  };
}
