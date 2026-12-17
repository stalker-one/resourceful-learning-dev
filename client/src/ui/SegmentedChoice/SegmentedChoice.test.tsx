import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { SegmentedChoice } from './SegmentedChoice';

type Purpose = 'practice' | 'homework' | 'revision';

function Harness() {
  const [value, setValue] = useState<Purpose | null>('practice');
  return (
    <SegmentedChoice<Purpose>
      label="Purpose"
      hint="What is this worksheet for?"
      value={value}
      onChange={setValue}
      columns={3}
      options={[
        { value: 'practice', label: 'Practice', description: 'Build your skills' },
        { value: 'homework', label: 'Homework' },
        { value: 'revision', label: 'Revision', disabled: true },
      ]}
    />
  );
}

describe('SegmentedChoice', () => {
  it('renders a radiogroup with the selected option checked', () => {
    render(<Harness />);
    expect(screen.getByRole('radiogroup')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Practice/ })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: /Revision/ })).toBeDisabled();
  });

  it('paints a chosen tile in the colour of its icon', () => {
    // Same border and wash as a chosen subject card (#375): Chemistry's red, not house blue.
    render(
      <SegmentedChoice
        label="What shall we test?"
        value="weaknesses"
        onChange={() => undefined}
        options={[
          { value: 'topic', label: 'A topic', tone: 'blue' },
          { value: 'weaknesses', label: 'My weak spots', tone: 'rose' },
        ]}
      />,
    );
    expect(screen.getByRole('radio', { name: 'A topic' })).toHaveAttribute('data-tone', 'blue');
    expect(screen.getByRole('radio', { name: 'My weak spots' })).toHaveAttribute('data-tone', 'rose');
  });

  it('says what is wrong on the group, and wires it up for a screen reader (#981)', () => {
    render(
      <SegmentedChoice
        label="Difficulty"
        hint="Where to pitch the questions."
        required
        error="This one still needs an answer."
        value={null}
        onChange={() => undefined}
        options={[{ value: 'foundation', label: 'Foundation' }, { value: 'higher', label: 'Higher' }]}
      />,
    );

    // Announced the moment it appears — the learner is looking at the button they just pressed.
    const message = screen.getByRole('alert');
    expect(message).toHaveTextContent('This one still needs an answer.');

    const group = screen.getByRole('radiogroup');
    expect(group).toHaveAttribute('aria-invalid', 'true');
    expect(group).toHaveAttribute('aria-required', 'true');
    // Both the hint and the error, in that order: the hint still says what the choice is for.
    expect(group.getAttribute('aria-describedby')?.split(' ')).toHaveLength(2);
    expect(group.getAttribute('aria-describedby')).toContain(message.id);
  });

  it('is named by its legend even when the label is not a string (#981)', () => {
    // The name used to come from a hidden span filled in only for string labels, so a group
    // labelled with an icon beside a word was announced as an unnamed radio group.
    render(
      <SegmentedChoice
        label={<span>How <em>hard</em>?</span>}
        value={null}
        onChange={() => undefined}
        options={[{ value: 'a', label: 'Easy' }]}
      />,
    );
    expect(screen.getByRole('radiogroup', { name: /How hard\?/ })).toBeInTheDocument();
  });

  it('changes selection on click and with arrow keys, skipping disabled options', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole('radio', { name: /Homework/ }));
    expect(screen.getByRole('radio', { name: /Homework/ })).toHaveAttribute('aria-checked', 'true');
    await userEvent.keyboard('{ArrowRight}');
    // Revision is disabled, so the selection wraps back to Practice
    expect(screen.getByRole('radio', { name: /Practice/ })).toHaveAttribute('aria-checked', 'true');
  });
});

/*
 * Compact: a row of groups rather than a page of them (#1114), and the pills that fit (#1116).
 *
 * Whether a label fits its box is a layout question, and jsdom has no layout — it reports every
 * width as zero, so a test asserting "Standard" is not clipped would pass whatever the CSS said.
 * What is testable is the structure that caused the clipping: the tick used to be a flex sibling
 * of the label and took width from it. These hold the parts that decide that.
 */
describe('SegmentedChoice, compact', () => {
  function CompactHarness() {
    const [value, setValue] = useState<Purpose | null>('practice');
    return (
      <SegmentedChoice<Purpose>
        label="Question style"
        compact
        value={value}
        onChange={setValue}
        columns={3}
        options={[
          { value: 'practice', label: 'Standard', description: 'Build your skills', tone: 'blue' },
          { value: 'homework', label: 'Smart mix', description: 'A blend', tone: 'violet' },
          { value: 'revision', label: 'Exam-style', description: 'Like assessments', tone: 'rose' },
        ]}
      />
    );
  }

  it('drops the descriptions, which do not fit a third of a panel', () => {
    render(<CompactHarness />);

    expect(screen.getByRole('radio', { name: 'Standard' })).toBeInTheDocument();
    expect(screen.queryByText('Build your skills')).toBeNull();
    expect(screen.queryByText('A blend')).toBeNull();
  });

  it('marks only the chosen box, and names it by its label alone', async () => {
    render(<CompactHarness />);

    /*
     * One tick in the group, on the selected option. The accessible name stays the label — a
     * decorative mark inside the button must not end up read out as part of it.
     */
    const chosen = screen.getByRole('radio', { name: 'Standard' });
    expect(chosen).toHaveAttribute('aria-checked', 'true');
    expect(chosen.querySelectorAll('svg')).toHaveLength(1);
    expect(screen.getByRole('radio', { name: 'Smart mix' }).querySelectorAll('svg')).toHaveLength(0);

    await userEvent.click(screen.getByRole('radio', { name: 'Exam-style' }));

    expect(screen.getByRole('radio', { name: 'Exam-style' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: 'Standard' }).querySelectorAll('svg')).toHaveLength(0);
    // Still named by the label, with the mark now inside it.
    expect(screen.getByRole('radio', { name: 'Exam-style' }).querySelectorAll('svg')).toHaveLength(1);
  });
});
