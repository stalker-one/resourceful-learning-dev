import { describe, expect, it } from 'vitest';
import { stored } from './service.js';

/**
 * Answer tiles arriving from the engine (#1022).
 *
 * The engine already drops a malformed set, and this drops it again — not out of distrust, but
 * because the engine is not the only thing that can put a card in a deck, and a card that loses
 * its tiles is still a perfectly good card.
 */

const CARD = { id: 'c1', front: 'Which word rhymes with cat?', back: 'bat' };

const good = [
  { label: 'cap', icon: '🧢' },
  { label: 'bat', icon: '🦇', correct: true },
  { label: 'dog', icon: '🐶' },
];

describe('carrying answer tiles through', () => {
  it('keeps a good set, with its pictures', () => {
    const card = stored({ ...CARD, options: good } as never);

    expect(card?.options).toHaveLength(3);
    expect(card?.options?.[1]).toMatchObject({ label: 'bat', correct: true, icon: '🦇' });
    // The others are explicitly not correct, rather than merely missing the flag.
    expect(card?.options?.[0].correct).toBe(false);
  });

  it('leaves an ordinary card alone', () => {
    const card = stored(CARD as never);

    // Absent, not empty: an old deck should not be rewritten with an empty array on first read.
    expect(card?.options).toBeUndefined();
    expect(card?.front).toBe(CARD.front);
  });

  it('drops the tiles rather than the card when two are right', () => {
    const card = stored({
      ...CARD,
      options: [
        { label: 'bat', correct: true },
        { label: 'hat', correct: true },
      ],
    } as never);

    expect(card).not.toBeNull();
    expect(card?.options).toBeUndefined();
  });

  it('drops the tiles when none is right', () => {
    const card = stored({ ...CARD, options: [{ label: 'cap' }, { label: 'bat' }] } as never);

    expect(card?.options).toBeUndefined();
  });

  it('drops the tiles when one of them has no label', () => {
    const card = stored({
      ...CARD,
      options: [{ label: 'bat', correct: true }, { label: '   ' }],
    } as never);

    expect(card?.options).toBeUndefined();
  });

  it('refuses a set that is too small or too large to be a question', () => {
    expect(stored({ ...CARD, options: [{ label: 'bat', correct: true }] } as never)?.options).toBeUndefined();
    expect(
      stored({
        ...CARD,
        options: [
          { label: 'a', correct: true },
          { label: 'b' },
          { label: 'c' },
          { label: 'd' },
          { label: 'e' },
        ],
      } as never)?.options,
    ).toBeUndefined();
  });

  it('cuts an icon down to a picture, not a sentence', () => {
    // A model that misreads the field and writes a description must not put it on the tile.
    const card = stored({
      ...CARD,
      options: [
        { label: 'bat', correct: true, icon: 'a picture of a bat' },
        { label: 'cap', icon: '🧢' },
      ],
    } as never);

    expect(card?.options?.[0].icon.length).toBeLessThanOrEqual(2);
  });

  it('is not fooled by options that are not a list', () => {
    expect(stored({ ...CARD, options: 'bat' } as never)?.options).toBeUndefined();
    expect(stored({ ...CARD, options: {} } as never)?.options).toBeUndefined();
  });
});
