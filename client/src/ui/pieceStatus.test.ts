import { describe, expect, it } from 'vitest';
import { PIECE_STATUSES, pieceState } from './pieceStatus';

/**
 * One vocabulary for "the engine made you a thing and here is how it went" (#983).
 */
describe('what a generated piece says about itself', () => {
  it('uses words a teacher would say, not the ones the code uses', () => {
    // "Generating" is what the server is doing; "Being made" is what the teacher is waiting for.
    expect(pieceState('running').label).toBe('Being made');
    // "Failed" reads as something the learner did. The engine did it.
    expect(pieceState('failed').label).toBe("Didn't work");
    expect(pieceState('ready').label).toBe('Ready');
  });

  it('gives every state a colour, and never leaves one without a word', () => {
    for (const status of PIECE_STATUSES) {
      expect(pieceState(status).label.length).toBeGreaterThan(0);
      expect(pieceState(status).tone.length).toBeGreaterThan(0);
    }
    // A state nobody planned for is "queued", not a blank badge: a row with no badge looks
    // finished, which is the one thing it certainly is not.
    expect(pieceState('something-new')).toEqual(pieceState('queued'));
    expect(pieceState(undefined)).toEqual(pieceState('queued'));
  });
});
