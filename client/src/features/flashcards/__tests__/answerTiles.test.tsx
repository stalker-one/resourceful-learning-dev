/** @vitest-environment jsdom */
/**
 * Answer tiles (#1022).
 *
 * The reference shows a KS1 card answered by pointing at a picture — *cap*, *cat*, *bat* — not by
 * turning it over. What matters here is that it stays a **self-marked flashcard** rather than
 * becoming a test: picking a tile is how this card turns over, and a child who gets it wrong is
 * shown the right answer, because that is the moment the learning happens.
 */

import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AnswerTiles, type AnswerOption } from '../components/AnswerTiles';

const RHYMES: AnswerOption[] = [
  { label: 'cap', icon: '🧢' },
  { label: 'bat', icon: '🦇', correct: true },
  { label: 'dog', icon: '🐶' },
];

function tiles(picked: number | null = null) {
  const onPick = vi.fn();
  render(<AnswerTiles options={RHYMES} picked={picked} onPick={onPick} />);
  return { onPick, group: screen.getByRole('group', { name: 'Choose your answer' }) };
}

describe('choosing a picture instead of turning the card', () => {
  it('shows every option as a picture and a word', () => {
    const { group } = tiles();

    const buttons = within(group).getAllByRole('button');
    expect(buttons).toHaveLength(3);
    expect(within(group).getByText('cap')).toBeInTheDocument();
    // The picture is what a child who cannot read the word answers from.
    expect(within(group).getByText('🧢')).toBeInTheDocument();
    expect(buttons.every((button) => !button.hasAttribute('disabled'))).toBe(true);
  });

  it('reports which one was picked and whether it was right', async () => {
    const { onPick, group } = tiles();

    await userEvent.click(within(group).getByRole('button', { name: /bat/ }));

    expect(onPick).toHaveBeenCalledWith(1, true);
  });

  it('reports a wrong answer as wrong, rather than not reporting it', async () => {
    const { onPick, group } = tiles();

    await userEvent.click(within(group).getByRole('button', { name: /cap/ }));

    expect(onPick).toHaveBeenCalledWith(0, false);
  });

  it('shows the right answer even when they missed it', () => {
    // They picked `cap`; `bat` is still marked. A child shown only that they were wrong has
    // learned nothing.
    const { group } = tiles(0);

    expect(within(group).getByRole('button', { name: /bat/ })).toHaveAttribute('data-state', 'right');
    expect(within(group).getByRole('button', { name: /cap/ })).toHaveAttribute('data-state', 'wrong');
    expect(within(group).getByRole('button', { name: /dog/ })).toHaveAttribute('data-state', 'dimmed');
  });

  it('marks the right one as right when they got it', () => {
    const { group } = tiles(1);

    expect(within(group).getByRole('button', { name: /bat/ })).toHaveAttribute('data-state', 'right');
  });

  it('will not let them answer twice', async () => {
    const { onPick, group } = tiles(1);

    for (const button of within(group).getAllByRole('button')) {
      expect(button).toBeDisabled();
    }
    await userEvent.click(within(group).getByRole('button', { name: /cap/ }));
    expect(onPick).not.toHaveBeenCalled();
  });

  it('still shows a tile that has no picture', () => {
    // A number has no emoji worth drawing, and the card must not become a blank square.
    render(
      <AnswerTiles
        options={[{ label: '7', correct: true }, { label: '9' }]}
        picked={null}
        onPick={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: /7/ })).toBeInTheDocument();
  });
});
