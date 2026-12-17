import { describe, expect, it } from 'vitest';
import { demandsVisual, isAnswerable, usableOptionCounts, usableVisual } from './index.js';

/**
 * #911 — three questions reached a live Year 1–2 quiz with nothing to look at.
 *
 * The engine refuses to write them now. This is the half that protects the learner from the
 * questions already in the pool, which no prompt change can reach.
 */

describe('spotting a question that promises a picture', () => {
  it('knows the three that shipped without one', () => {
    expect(demandsVisual('How many stars can you see?')).toBe(true);
    expect(demandsVisual('Which picture shows exactly 6 circles?')).toBe(true);
    expect(demandsVisual('Which group has fewer items?')).toBe(true);
  });

  it('leaves alone the questions that are complete in words', () => {
    expect(demandsVisual('What is 3 add 4?')).toBe(false);
    expect(demandsVisual('Which word is a noun?')).toBe(false);
    // Answerable from knowledge: the question says where to look, so nothing is being shown.
    expect(demandsVisual('How many days are there in a week?')).toBe(false);
  });
});

describe('a picture we can actually draw', () => {
  it('takes a counting grid with something in it', () => {
    expect(usableVisual({ renderType: 'counting_objects', object: 'star', count: 8 })).toBeTruthy();
    expect(usableVisual({ renderType: 'counting_objects', count: 0 })).toBeNull();
  });

  it('takes two groups with a size each', () => {
    const groups = { renderType: 'compare_groups', groupLabels: ['A', 'B'], groupCounts: [3, 5] };
    expect(usableVisual(groups)).toBeTruthy();
    expect(usableVisual({ ...groups, groupCounts: [3] })).toBeNull();
    expect(usableVisual({ ...groups, groupLabels: ['A'], groupCounts: [3] })).toBeNull();
  });

  it('refuses a kind of picture nothing knows how to render', () => {
    // An unrecognised renderType draws nothing, which puts the learner back where they started.
    expect(usableVisual({ renderType: 'hologram', count: 8 })).toBeNull();
    expect(usableVisual(null)).toBeNull();
    expect(usableVisual('a drawing of eight stars')).toBeNull();
  });
});

describe('one picture per option', () => {
  it('takes four distinct counts for four choices', () => {
    expect(usableOptionCounts([6, 4, 5, 7], 4)).toEqual([6, 4, 5, 7]);
  });

  it('drops a set that does not line up with the choices', () => {
    expect(usableOptionCounts([6, 4], 4)).toEqual([]);
    expect(usableOptionCounts('six', 4)).toEqual([]);
  });

  it('drops two pictures that show the same thing, because that is two right answers', () => {
    expect(usableOptionCounts([6, 6, 5, 7], 4)).toEqual([]);
  });
});

describe('whether a learner can answer it from what is on the screen', () => {
  it('keeps a counting question that has its count', () => {
    expect(
      isAnswerable({
        text: 'How many stars can you see?',
        visual: { renderType: 'counting_objects', object: 'star', count: 8 },
      }),
    ).toBe(true);
  });

  it('keeps a "which picture" question that has its pictures', () => {
    expect(
      isAnswerable({ text: 'Which picture shows exactly 6 circles?', optionCounts: [6, 4, 5, 7] }),
    ).toBe(true);
  });

  it('drops the same questions when the picture is missing', () => {
    expect(isAnswerable({ text: 'How many stars can you see?' })).toBe(false);
    expect(isAnswerable({ text: 'Which group has fewer items?', optionCounts: [] })).toBe(false);
    expect(
      isAnswerable({ text: 'Which picture shows exactly 6 circles?', visual: { count: 6 } }),
    ).toBe(false);
  });

  it('never gets in the way of a question that needs no picture', () => {
    expect(isAnswerable({ text: 'What is 3 add 4?' })).toBe(true);
  });
});

/**
 * The two halves of this contract have to agree (#954).
 *
 * They drifted once and it cost a whole deck: the engine learned seven new kinds of picture, the
 * server did not, and every one of them was stripped on the way into the database. The card kept
 * its question and lost its diagram — "Name this 3D shape" with no shape on it.
 *
 * These are the same cases the Python tests run, written out here rather than imported, because
 * the point is that both sides answer them the same way without sharing an implementation.
 */
describe('the picture contract, as the server sees it', () => {
  it('knows every kind the engine can write', () => {
    // If the engine gains a kind, this list gains it in the same change — or the kind is
    // silently dropped and nobody finds out until a learner sees a card with a hole in it.
    for (const renderType of [
      'counting_objects',
      'compare_groups',
      'number_line',
      'fraction_bar',
      'shapes',
      'clock',
      'array',
      'bar_chart',
      'place_value',
      'angle',
      'fraction_shape',
    ]) {
      const sample: Record<string, unknown> = {
        renderType,
        count: 5,
        columns: 5,
        rows: 2,
        tens: 2,
        ones: 3,
        hour: 3,
        minute: 15,
        degrees: 45,
        parts: 4,
        shaded: 1,
        lineFrom: 0,
        lineTo: 20,
        shapes: ['cone'],
        groupLabels: ['A', 'B'],
        groupCounts: [2, 3],
      };
      expect(usableVisual(sample), `${renderType} was dropped`).not.toBeNull();
    }
  });

  it('spots a question that points at something that is not there', () => {
    expect(demandsVisual('Name this 3D shape.')).toBe(true);
    expect(demandsVisual('What is the name of this 3D shape?')).toBe(true);
    expect(demandsVisual('Which of these shapes is a cuboid?')).toBe(true);
    expect(demandsVisual('How many flat faces does this 3D shape have?')).toBe(true);
    expect(demandsVisual('What time does this clock show?')).toBe(true);
  });

  it('leaves alone a question that describes what it is asking about', () => {
    // These point at nothing: the sentence *is* the description.
    expect(demandsVisual('This shape has two circular flat faces and one curved surface.')).toBe(
      false,
    );
    expect(demandsVisual('Which 3D shape is perfectly round?')).toBe(false);
    expect(demandsVisual('Name the 3D shape with six rectangular faces.')).toBe(false);
    expect(demandsVisual('How many corners (vertices) can you find on a cuboid?')).toBe(false);
  });

  it('still refuses a kind nothing knows how to draw', () => {
    expect(usableVisual({ renderType: 'hologram', count: 8 })).toBeNull();
  });
});
