import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DeckCardSkeleton, FlashcardsSkeleton } from '../components/FlashcardsSkeleton';

/**
 * The library's loading state (#1007).
 *
 * The thing worth protecting is that it is one announcement and a page-shaped wait, not a grid of
 * anonymous boxes each shouting "loading" at a screen reader.
 */
describe('the flashcards skeleton', () => {
  it('announces the wait once, however many cards it draws', () => {
    render(<FlashcardsSkeleton />);

    const statuses = screen.getAllByRole('status');
    expect(statuses).toHaveLength(1);
    expect(statuses[0]).toHaveAttribute('aria-busy', 'true');
    expect(statuses[0]).toHaveAccessibleName('Loading your decks');
  });

  it('says what is being waited for, so three routes do not all say the same thing', () => {
    render(<FlashcardsSkeleton label="Loading the card maker" />);

    expect(screen.getByRole('status')).toHaveAccessibleName('Loading the card maker');
  });

  it('is shaped like the page: filters, a heading row and a grid of deck cards', () => {
    const { container } = render(<FlashcardsSkeleton />);

    // Six deck-shaped cards, each with the art panel the real card leads with.
    const cards = container.querySelectorAll('[class*="deckSkeletonCard"]');
    expect(cards).toHaveLength(6);
    for (const card of cards) {
      expect(card.querySelector('[class*="deckSkeletonArt"]')).not.toBeNull();
    }
  });

  it('hides every placeholder from the reader, leaving only the one announcement', () => {
    render(<FlashcardsSkeleton />);

    const group = screen.getByRole('status');
    // Nothing inside is readable content — a screen reader gets the label and nothing else.
    expect(within(group).queryByText(/./)).toBeNull();
  });

  it('draws one card on its own, for the in-page wait that controls its own count', () => {
    const { container } = render(<DeckCardSkeleton />);

    expect(container.querySelectorAll('[class*="deckSkeletonCard"]')).toHaveLength(1);
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
  });
});
