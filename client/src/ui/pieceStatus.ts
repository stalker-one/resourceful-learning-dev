import type { BadgeTone } from './Badge/Badge';

/**
 * What a generated piece's state is called, and what colour it wears (#983).
 *
 * Worksheets and flashcard decks are the same kind of thing — something the engine made for you,
 * sitting in a list — and they were describing their states in two vocabularies. A learner
 * shouldn't have to learn "Generating" in one tool and "Writing your cards" in the next.
 *
 * One table, used by both, so the word and the colour always agree.
 */

export type PieceStatus = 'queued' | 'running' | 'ready' | 'failed';

export type PieceState = { tone: BadgeTone; label: string };

const STATES: Record<PieceStatus, PieceState> = {
  queued: { tone: 'neutral', label: 'Queued' },
  running: { tone: 'info', label: 'Being made' },
  ready: { tone: 'success', label: 'Ready' },
  failed: { tone: 'danger', label: "Didn't work" },
};

/**
 * "Being made", not "Generating" — the word a teacher would use, and the one a child can read.
 * "Didn't work" rather than "Failed", because failed sounds like the learner did something.
 */
export function pieceState(status: string | undefined | null): PieceState {
  return STATES[(status ?? '') as PieceStatus] ?? STATES.queued;
}

export const PIECE_STATUSES: readonly PieceStatus[] = ['queued', 'running', 'ready', 'failed'];
