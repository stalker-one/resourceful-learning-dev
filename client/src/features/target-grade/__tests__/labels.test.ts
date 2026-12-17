import { describe, expect, it } from 'vitest';
import { choiceSlots, defaultPapers, defaultTarget, gradesOf, paperLabel, pickInSlot, routeLabel, sourceName, tierHint } from '../labels';
import type { Tier } from '../types';

const tier = (over: Partial<Tier>): Tier => ({
  tier: null,
  max: 100,
  boundaries: {},
  components: [],
  slots: null,
  routes: [],
  estimate: false,
  ...over,
});

describe('labels', () => {
  it('lists a tier’s grades in the course’s order and picks a sensible target', () => {
    const order = ['9', '8', '7', '6', '5', '4', '3', '2', '1'];
    expect(gradesOf(order, { '1': 10, '5': 50, '3': 30 })).toEqual(['5', '3', '1']);
    expect(defaultTarget(['9', '8', '7', '6'])).toBe('7');
    expect(defaultTarget(['5', '4', '3'])).toBe('5');
    expect(defaultTarget(['A*', 'A', 'B'])).toBe('A');
    expect(tierHint(['5', '4', '3', '2', '1'])).toBe('Grades 5 to 1');
  });

  it('starts with the first papers of each slot, or the first route', () => {
    const slotted = tier({ slots: [{ choose: 1, from: ['X/1'] }, { choose: 2, from: ['X/2A', 'X/2B', 'X/2C'] }] });
    expect(defaultPapers(slotted)).toEqual(['X/1', 'X/2A', 'X/2B']);
    expect(choiceSlots(slotted)).toEqual([{ choose: 2, from: ['X/2A', 'X/2B', 'X/2C'] }]);
    expect(pickInSlot(['X/1', 'X/2A', 'X/2B'], slotted.slots![1], ['X/2C', 'X/2A'])).toEqual(['X/1', 'X/2C', 'X/2A']);
    expect(defaultPapers(tier({ routes: [{ components: ['Y/01', 'Y/03'] }] }))).toEqual(['Y/01', 'Y/03']);
  });

  it('names papers, routes and sources', () => {
    const papers = [
      { code: 'H245/Y540', name: 'Pure Core 1', max: 75, boundaries: {} },
      { code: 'H245/Y541', name: '', max: 75, boundaries: {} },
    ];
    expect(paperLabel(papers[0])).toBe('Pure Core 1 (Y540)');
    expect(paperLabel(papers[1])).toBe('Paper Y541');
    expect(routeLabel({ components: ['H245/Y540', 'H245/Y541'] }, papers)).toBe('Pure Core 1 + Y541');
    expect(sourceName('https://qualifications.pearson.com/x-notional-component-gcse.pdf')).toBe('Pearson (papers)');
  });
});
