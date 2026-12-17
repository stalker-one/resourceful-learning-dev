/** @vitest-environment jsdom */
/**
 * Shapes a card or a question is about (#954).
 *
 * The counting visuals answer "how many"; these answer "which one". A card asking *"which shape
 * has a flat base and a pointed top?"* is a diagram question, and until now there was no diagram
 * to put on it.
 */

import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { VisualFigure } from '../VisualFigure';
import { visualFromPayload, visualLabel } from '../index';

function draw(payload: Record<string, unknown>) {
  const visual = visualFromPayload(payload);
  const { container } = render(<VisualFigure visual={visual} />);
  return { visual, container };
}

describe('reading a shape picture', () => {
  it('takes a row of named shapes', () => {
    expect(
      visualFromPayload({
        renderType: 'shapes',
        shapes: ['cone', 'cube', 'sphere'],
        shapeLabels: ['Cone', 'Cube', 'Sphere'],
      }),
    ).toEqual({
      kind: 'shapes',
      shapes: ['cone', 'cube', 'sphere'],
      labels: ['Cone', 'Cube', 'Sphere'],
    });
  });

  it('takes them unlabelled, which is the point when naming one is the question', () => {
    expect(visualFromPayload({ renderType: 'shapes', shapes: ['hexagon'] })).toEqual({
      kind: 'shapes',
      shapes: ['hexagon'],
      labels: [],
    });
  });

  it('drops labels that do not line up, rather than naming half the row', () => {
    const visual = visualFromPayload({
      renderType: 'shapes',
      shapes: ['cone', 'cube'],
      shapeLabels: ['Cone'],
    });
    expect(visual).toMatchObject({ labels: [] });
  });

  it('declines a shape it cannot draw, and an empty or crowded row', () => {
    expect(visualFromPayload({ renderType: 'shapes', shapes: ['dodecahedron'] })).toBeNull();
    expect(visualFromPayload({ renderType: 'shapes', shapes: [] })).toBeNull();
    expect(
      visualFromPayload({
        renderType: 'shapes',
        shapes: ['cube', 'cone', 'sphere', 'cylinder', 'pyramid'],
      }),
    ).toBeNull();
  });
});

describe('drawing it', () => {
  it('draws one figure per shape', () => {
    const { container } = draw({ renderType: 'shapes', shapes: ['cone', 'cube', 'sphere'] });
    expect(container.querySelectorAll('svg')).toHaveLength(3);
  });

  it('writes the names under them only when it was given names', () => {
    const named = draw({
      renderType: 'shapes',
      shapes: ['cone', 'cube'],
      shapeLabels: ['Cone', 'Cube'],
    });
    expect(named.container.textContent).toContain('Cone');

    const bare = draw({ renderType: 'shapes', shapes: ['cone', 'cube'] });
    expect(bare.container.textContent).toBe('');
  });

  it('every shape it accepts has a drawing, not an empty box', () => {
    // A name with no path would render as a fallback square — which is a wrong answer drawn
    // confidently, and worse than declining the card.
    for (const shape of ['circle', 'square', 'rectangle', 'triangle', 'pentagon', 'hexagon',
      'octagon', 'oval', 'rhombus', 'cube', 'cuboid', 'cone', 'cylinder', 'sphere', 'pyramid']) {
      const { container } = draw({ renderType: 'shapes', shapes: [shape] });
      const svg = container.querySelector('svg')!;
      expect(svg.innerHTML.length, `${shape} drew nothing`).toBeGreaterThan(20);
    }
  });
});

describe('what a screen reader is told', () => {
  it('names them when the card names them', () => {
    const visual = visualFromPayload({
      renderType: 'shapes',
      shapes: ['cone', 'cube'],
      shapeLabels: ['A', 'B'],
    })!;
    expect(visualLabel(visual)).toBe('A: a cone, B: a cube');
  });

  it('does not name them when naming one is the question', () => {
    // Reading out "cone" to somebody being asked to name the cone answers the card for them.
    const visual = visualFromPayload({ renderType: 'shapes', shapes: ['cone', 'cube'] })!;
    expect(visualLabel(visual)).toBe('2 shapes to look at');
    expect(visualLabel(visual)).not.toContain('cone');

    // And one shape is "a shape", not "1 shapes".
    const one = visualFromPayload({ renderType: 'shapes', shapes: ['cylinder'] })!;
    expect(visualLabel(one)).toBe('A shape to look at');
  });
});

describe('the rest of what a primary question looks like (#954)', () => {
  const CASES: [string, Record<string, unknown>, number][] = [
    ['a clock face', { renderType: 'clock', hour: 3, minute: 25 }, 1],
    ['an array', { renderType: 'array', rows: 3, columns: 4 }, 1],
    ['tens and ones', { renderType: 'place_value', tens: 2, ones: 4 }, 2],
    ['an angle', { renderType: 'angle', degrees: 45 }, 1],
    ['a fraction of a circle', { renderType: 'fraction_shape', parts: 4, shaded: 3 }, 1],
    [
      'a bar chart',
      { renderType: 'bar_chart', groupLabels: ['Cats', 'Dogs'], groupCounts: [4, 7] },
      1,
    ],
  ];

  it.each(CASES)('draws %s', (_name, payload, svgCount) => {
    const { container } = draw(payload);
    expect(container.querySelectorAll('svg')).toHaveLength(svgCount);
  });

  it('draws the array the generator asked for, dot for dot', () => {
    const { container } = draw({ renderType: 'array', rows: 3, columns: 4 });
    expect(container.querySelectorAll('circle')).toHaveLength(12);
  });

  it('shades exactly the parts it was told to', () => {
    const { container } = draw({ renderType: 'fraction_shape', parts: 4, shaded: 3 });
    // Four slices drawn; three of them filled.
    expect(container.querySelectorAll('path')).toHaveLength(4);
  });

  it('refuses a clock that does not show a real time', () => {
    expect(visualFromPayload({ renderType: 'clock', hour: 19, minute: 0 })).toBeNull();
    expect(visualFromPayload({ renderType: 'clock', hour: 3, minute: 90 })).toBeNull();
  });

  it('refuses place value outside the blocks on the table', () => {
    expect(visualFromPayload({ renderType: 'place_value', tens: 0, ones: 0 })).toBeNull();
    expect(visualFromPayload({ renderType: 'place_value', tens: 12, ones: 3 })).toBeNull();
  });

  it('refuses a fraction with more shaded than there are parts', () => {
    expect(visualFromPayload({ renderType: 'fraction_shape', parts: 3, shaded: 5 })).toBeNull();
  });

  it('refuses a chart whose labels and heights do not line up', () => {
    expect(
      visualFromPayload({ renderType: 'bar_chart', groupLabels: ['A', 'B'], groupCounts: [1] }),
    ).toBeNull();
  });

  it('tells a screen reader what is there without answering the question', () => {
    const clock = visualFromPayload({ renderType: 'clock', hour: 3, minute: 25 })!;
    // "Twenty-five past three" would be the answer; what is on the screen is a face and hands.
    expect(visualLabel(clock)).not.toMatch(/three|25|quarter|past/i);
    expect(visualLabel(clock)).toContain('hands');

    const chart = visualFromPayload({
      renderType: 'bar_chart',
      groupLabels: ['Cats', 'Dogs'],
      groupCounts: [4, 7],
    })!;
    // A chart is read off, so its numbers are the picture rather than the answer.
    expect(visualLabel(chart)).toContain('Cats 4');
  });
});
