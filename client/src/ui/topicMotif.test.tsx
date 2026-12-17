/** @vitest-environment jsdom */
/**
 * The picture a topic wears (#973).
 *
 * The thing worth testing is not which path is drawn — it is that two topics in one subject are
 * told apart, that the choice never changes between renders, and that nothing ever falls through
 * to a blank.
 */

import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TopicMotif } from './motifPaths';
import { MOTIF_SHADES, motifFor, motifShade } from './topicMotif';

describe('which picture a topic gets', () => {
  it('tells two topics in the same subject apart', () => {
    // The complaint that started this: twelve Maths decks, twelve identical calculators.
    const maths = [
      motifFor('4. Ordering fractions', 'Maths'),
      motifFor('Recognising 2D shapes — key terms', 'Maths'),
      motifFor('Telling the time to five minutes', 'Maths'),
      motifFor('Reading bar charts', 'Maths'),
      motifFor('Solving linear equations', 'Maths'),
      motifFor('Place value to 1000', 'Maths'),
    ];
    expect(new Set(maths).size).toBe(maths.length);
    expect(maths[0]).toBe('fractions');
    expect(maths[1]).toBe('shapes');
    expect(maths[2]).toBe('time');
    expect(maths[3]).toBe('graph');
    expect(maths[4]).toBe('algebra');

    // "4. Solving area problems — formulae" is an area lesson, not an algebra one: `shapes` is
    // tested before `algebra` so "formulae" in a title about area does not win.
    expect(motifFor('4. Solving area problems — formulae', 'Maths')).toBe('shapes');
  });

  it('prefers the more specific idea when a title holds two', () => {
    // "Fractions of shapes" is a fractions lesson; "area of a triangle" is a shapes one.
    expect(motifFor('Fractions of shapes', 'Maths')).toBe('fractions');
    expect(motifFor('Area of a triangle', 'Maths')).toBe('shapes');
    expect(motifFor('Vectors and Translations', 'Maths')).toBe('vectors');
  });

  it('reads the unit when the title alone says nothing', () => {
    // A real one: the title is a number and a noun, and the unit carries the subject matter.
    expect(motifFor('2. Comparing animal groups', 'Science')).toBe('animals');
    expect(
      motifFor('2. Comparing groups UNIT 6: Living Things & Habitats', 'Science'),
    ).toBe('animals');
  });

  it('falls back to the subject, and then to something generic — never to a letter', () => {
    expect(motifFor('Unit 3', 'Biology')).toBe('cells');
    expect(motifFor('Unit 3', 'History')).toBe('timeline');
    expect(motifFor('', '')).toBe('cards');
    expect(motifFor(null, null)).toBe('cards');
  });
});

describe('the shade inside a subject colour', () => {
  it('does not change between renders', () => {
    // A grid that re-sorts must not change colour while it does it.
    expect(motifShade('Ordering fractions')).toBe(motifShade('Ordering fractions'));
  });

  it('spreads a list across more than one shade, and never off the end', () => {
    const titles = [
      'Ordering fractions',
      'Recognising 2D shapes',
      'Telling the time',
      'Solving area problems',
      'Reading bar charts',
      'Linear equations',
      'Place value to 1000',
    ];
    const shades = titles.map(motifShade);
    expect(new Set(shades).size).toBeGreaterThan(1);
    expect(shades.every((shade) => shade >= 0 && shade < MOTIF_SHADES)).toBe(true);
  });
});

describe('the drawing itself', () => {
  it('is decoration, and takes its colour from whatever it sits in', () => {
    const { container } = render(<TopicMotif motif="fractions" />);
    const svg = container.querySelector('svg')!;
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg).toHaveAttribute('focusable', 'false');
    expect(svg.getAttribute('stroke')).toBe('currentColor');
  });

  it('draws something for every motif it can choose', () => {
    // A missing path is a blank square in a list, which is worse than the letter it replaced.
    const every = [
      'fractions', 'shapes', 'time', 'money', 'measure', 'graph', 'algebra', 'numbers',
      'vectors', 'cells', 'plants', 'animals', 'body', 'forces', 'energy', 'matter',
      'space', 'rocks', 'weather', 'maps', 'timeline', 'grammar', 'reading', 'writing',
      'speaking', 'code', 'music', 'art', 'cards',
    ] as const;
    for (const motif of every) {
      const { container, unmount } = render(<TopicMotif motif={motif} />);
      expect(container.querySelector('svg')!.children.length).toBeGreaterThan(0);
      unmount();
    }
  });
});
