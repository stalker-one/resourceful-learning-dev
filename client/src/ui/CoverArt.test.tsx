/** @vitest-environment jsdom */
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CoverArt } from './CoverArt';

/**
 * The drawn panel a piece wears until it has a photograph (#997).
 *
 * The thing worth pinning is not how it looks — nobody can test that — but that the picture is
 * about *this* topic, that two panels on one page cannot share a pattern, and that none of it
 * reaches a screen reader.
 */
describe('CoverArt', () => {
  it('is decoration from top to bottom', () => {
    const { container } = render(<CoverArt motif="fractions" />);
    const art = container.firstElementChild!;
    expect(art).toHaveAttribute('aria-hidden', 'true');
    // Every drawing inside it is presentational too: a panel that announced "fractions, shapes,
    // fractions, shapes" forty times would be unusable with a screen reader on.
    for (const svg of container.querySelectorAll('svg')) {
      expect(svg.getAttribute('role') === 'presentation' || svg.getAttribute('aria-hidden') === 'true').toBe(true);
    }
  });

  it('tiles the topic, so two subjects do not get the same wallpaper', () => {
    const fractions = render(<CoverArt motif="fractions" />).container;
    const shapes = render(<CoverArt motif="shapes" />).container;

    const idOf = (root: HTMLElement) => root.querySelector('pattern')!.getAttribute('id');
    expect(idOf(fractions)).toContain('fractions');
    expect(idOf(shapes)).toContain('shapes');
    expect(idOf(fractions)).not.toBe(idOf(shapes));
  });

  it('gives each shade its own pattern id', () => {
    // Two panels of the same topic in one list would otherwise share a definition, and the
    // second would silently take the first one's tile.
    const a = render(<CoverArt motif="cells" shade={1} />).container;
    const b = render(<CoverArt motif="cells" shade={3} />).container;
    expect(a.querySelector('pattern')!.id).not.toBe(b.querySelector('pattern')!.id);
    expect(a.firstElementChild).toHaveAttribute('data-shade', '1');
  });
});
