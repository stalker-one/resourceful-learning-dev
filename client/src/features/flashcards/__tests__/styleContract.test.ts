/**
 * Every class the markup names has a rule behind it.
 *
 * This is the bug that keeps getting through. A CSS module is a plain object: `styles.stepLabel`
 * where the stylesheet never defined `.stepLabel` is `undefined`, which React renders as no class
 * at all. TypeScript does not object, and the suite maps CSS modules to an identity proxy, so
 * every other test passes while the element renders unstyled.
 *
 * It has landed four separate times on this feature: `toneFor()` returning a literal
 * `'tone-blue'` that no hashed class matched, four header classes with no rules at all, a
 * `.level-gcse` rule keyed on a label rather than the code the class is built from, and
 * `.stepLabel`. None of them failed a test; all four were found by eye, one of them twice.
 *
 * Checked by reading the files, because that is the only place the evidence exists — a render
 * cannot see it through the identity proxy. Each component is resolved against the stylesheets it
 * actually imports, under the aliases it imports them as, so a file pulling in both its own
 * module and the feature's shared one is held to each.
 */

import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));
const feature = join(here, '..');

const COMPONENTS = [
  'pages/MakeCardsPage.tsx',
  'pages/StudyPage.tsx',
  'pages/AllFlashcardsPage.tsx',
  'components/ExploreRows.tsx',
  'components/DeckCard.tsx',
];

const read = (abs: string) => readFileSync(abs, 'utf8');

/** `import x from './y.module.css'` → alias, resolved path. */
function sheetsOf(file: string, source: string): Map<string, string> {
  const found = new Map<string, string>();
  for (const m of source.matchAll(/import\s+(\w+)\s+from\s+'([^']+\.module\.css)'/g)) {
    found.set(m[1]!, resolve(dirname(file), m[2]!));
  }
  return found;
}

/**
 * Class names asked of one alias, both `styles.name` and `styles['the-name']`.
 *
 * The alias is interpolated into the pattern, so it is escaped first — a dot in an alias would
 * otherwise widen the match to anything.
 */
function namesFor(source: string, alias: string): Set<string> {
  const safe = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const names = new Set<string>();
  for (const m of source.matchAll(new RegExp(`\\b${safe}\\.([A-Za-z0-9_]+)`, 'g'))) {
    names.add(m[1]!);
  }
  for (const m of source.matchAll(new RegExp(`\\b${safe}\\[['"]([A-Za-z0-9_-]+)['"]\\]`, 'g'))) {
    names.add(m[1]!);
  }
  return names;
}

function definedIn(css: string): Set<string> {
  const names = new Set<string>();
  for (const m of css.matchAll(/\.([A-Za-z_][A-Za-z0-9_-]*)/g)) names.add(m[1]!);
  return names;
}

describe.each(COMPONENTS)('%s names only classes that exist', (rel) => {
  it('has a rule behind every class it asks for', () => {
    const file = join(feature, rel);
    const source = read(file);
    const sheets = sheetsOf(file, source);
    expect(sheets.size).toBeGreaterThan(0);

    const missing: string[] = [];
    for (const [alias, path] of sheets) {
      const have = definedIn(read(path));
      const asked = namesFor(source, alias);
      /*
       * A component that imports a module and asks it for nothing is the same bug wearing a
       * different hat, so an empty set is a failure rather than a pass by default.
       */
      expect(asked.size).toBeGreaterThan(0);
      for (const name of asked) {
        if (!have.has(name)) missing.push(`${alias}.${name}`);
      }
    }
    /*
     * Names built from a template (`level-${code}`) are resolved at runtime and cannot be seen
     * here; the rendering tests cover those.
     */
    expect(missing).toEqual([]);
  });
});
