import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { BackToUnits, CardGrid, SubjectGrid, TopicCard, UnitCard } from './CurriculumCards';

const subjects = [
  { id: 1, name: 'Mathematics' },
  { id: 2, name: 'Biology' },
  { id: 3, name: 'Latin' },
];

describe('CurriculumCards', () => {
  it('gives every subject its own colour, chosen or not', () => {
    render(<SubjectGrid legend="Subject" subjects={subjects} value={2} onPick={vi.fn()} />);
    const group = screen.getByRole('group', { name: 'Subject' });

    expect(within(group).getByRole('button', { name: 'Mathematics' })).toHaveAttribute('data-tone', 'blue');
    expect(within(group).getByRole('button', { name: 'Biology' })).toHaveAttribute('data-tone', 'green');
    // Nothing in the list says what Latin is, so it falls back rather than being wrong about it.
    expect(within(group).getByRole('button', { name: 'Latin' })).toHaveAttribute('data-tone', 'blue');

    expect(within(group).getByRole('button', { name: 'Biology' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(group).getByRole('button', { name: 'Mathematics' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('hands back the row it was given, not a copy of its id and name', async () => {
    const onPick = vi.fn();
    const withExtras = [{ id: 7, name: 'Chemistry', keyStage: 'KS4' }];
    render(<SubjectGrid subjects={withExtras} onPick={onPick} />);

    await userEvent.click(screen.getByRole('button', { name: 'Chemistry' }));
    expect(onPick).toHaveBeenCalledWith(withExtras[0]);
  });

  it('shows a subject the plan does not cover, and will not let it be chosen', async () => {
    const onPick = vi.fn();
    render(
      <SubjectGrid
        legend="Subject"
        subjects={subjects}
        onPick={onPick}
        locked={(subject) => subject.name === 'Biology'}
        lockedHint="Your plan covers Maths only."
      />,
    );
    const group = screen.getByRole('group', { name: 'Subject' });

    // The lock is in the accessible name, not only in a colour: "Biology" alone no longer finds it.
    const biology = within(group).getByRole('button', { name: 'Biology — Your plan covers Maths only.' });
    expect(biology).toBeDisabled();
    expect(biology).toHaveAttribute('title', 'Your plan covers Maths only.');
    expect(within(biology).getByText('Locked')).toBeInTheDocument();

    await userEvent.click(biology);
    expect(onPick).not.toHaveBeenCalled();

    // Everything else is untouched.
    const maths = within(group).getByRole('button', { name: 'Mathematics' });
    expect(maths).toBeEnabled();
    await userEvent.click(maths);
    expect(onPick).toHaveBeenCalledWith(subjects[0]);
  });

  it('steps into a unit and back out of it', async () => {
    const onOpen = vi.fn();
    const onBack = vi.fn();
    render(
      <>
        <CardGrid label="Unit">
          <UnitCard name="Shape (Geometry)" onClick={onOpen} />
        </CardGrid>
        <BackToUnits label="Back to all of Mathematics" onClick={onBack} />
      </>,
    );

    await userEvent.click(within(screen.getByRole('group', { name: 'Unit' })).getByRole('button'));
    expect(onOpen).toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Back to all of Mathematics' }));
    expect(onBack).toHaveBeenCalled();
  });

  it('shows a topic with the unit it came from, and says when it is the chosen one', () => {
    render(
      <CardGrid label="Topic">
        <TopicCard name="Recognising halves" unit="Unit 3: Fractions" selected onClick={vi.fn()} />
      </CardGrid>,
    );
    const card = within(screen.getByRole('group', { name: 'Topic' })).getByRole('button');
    expect(card).toHaveAttribute('aria-pressed', 'true');
    expect(card).toHaveTextContent('Recognising halves');
    expect(card).toHaveTextContent('Unit 3: Fractions');
  });
});
