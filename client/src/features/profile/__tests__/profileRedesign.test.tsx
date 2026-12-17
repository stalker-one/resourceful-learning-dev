/**
 * #1069: the Trophy Gallery (filters, counts, the next trophy) and the add-revision pop-up's three
 * steps.
 */

import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { TrophyArt, TrophyGallery } from '../components/TrophyGallery';
import { buildGallery, nextTrophy, sortGallery, subjectOf, type GalleryTrophy } from '../trophyGallery';

vi.mock('../../../components/SubscriptionGuard.jsx', () => ({ useSubscription: () => ({ hasAccess: true, loading: false }) }));

const completedUnits = vi.hoisted(() => ({ list: [] as Record<string, unknown>[] }));
vi.mock('../../../utils/profile.js', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getCompletedUnits: () => completedUnits.list,
}));

const TROPHIES: GalleryTrophy[] = [
  { id: 'u1', name: 'The Maths Master', label: 'Maths', subject: 'maths', image: '/t/maths.png', unlocked: true, remaining: 0, updatedAt: 2 },
  { id: 'u2', name: 'The Physics Core', label: 'Physics', subject: 'science', image: '/t/physics.png', unlocked: true, remaining: 0, updatedAt: 3 },
  { id: 'u3', name: 'The Literature Legend', label: 'English', subject: 'english', image: '/t/lit.png', unlocked: false, remaining: 2, updatedAt: 0 },
  { id: 'o1', name: 'New Explorer', label: 'General', subject: 'other', image: null, badgeTone: 'gold', unlocked: false, remaining: 0, updatedAt: 0, hint: 'Complete your first Skills Quest topic' },
];

describe('the trophy gallery', () => {
  it('reads a subject from its name', () => {
    expect(subjectOf('Chemistry')).toBe('science');
    expect(subjectOf('English Literature')).toBe('english');
    expect(subjectOf('Mathematics')).toBe('maths');
    expect(subjectOf('History')).toBe('other');
  });

  it('puts the latest unlocked first, and names the next trophy', () => {
    expect(sortGallery(TROPHIES, 'latest').map((t) => t.id)).toEqual(['u2', 'u1', 'u3', 'o1']);
    expect(nextTrophy(TROPHIES)).toEqual({ name: 'The Literature Legend', text: 'Complete 2 more topics to unlock The Literature Legend!' });
  });

  it('shows earned and locked trophies, the count, and filters by subject', async () => {
    const user = userEvent.setup();
    render(<TrophyGallery open onClose={vi.fn()} trophies={TROPHIES} />);
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('2')).toBeInTheDocument();
    expect(within(dialog).getByText(/Complete 2 more topics to unlock The Literature Legend/)).toBeInTheDocument();
    expect(within(dialog).getAllByLabelText('Unlocked')).toHaveLength(2);
    expect(within(dialog).getAllByLabelText('Locked')).toHaveLength(2);

    await user.click(within(dialog).getByRole('button', { name: /Science/ }));
    expect(within(dialog).getByText('The Physics Core')).toBeInTheDocument();
    expect(within(dialog).queryByText('The Maths Master')).toBeNull();
  });
});

describe('trophy pictures', () => {
  it('gives a unit with no trophy picture a badge, never an image address', () => {
    completedUnits.list = [
      { unitId: 'e1', unitName: 'UNIT 1: Spelling & Word Reading', subjectName: 'English', gradeName: 'Year 3', quizStatus: 'passed', topicsCompleted: 4, totalTopics: 4 },
      { unitId: 'm1', unitName: 'UNIT 1: Numbers', subjectName: 'Maths', gradeName: 'Year 7', quizStatus: 'passed', topicsCompleted: 4, totalTopics: 4 },
    ];
    const [english, maths] = buildGallery([]);
    expect(english.image).toBeNull();
    expect(maths.image).toBe('/images/year7-maths-trophy/1.png');
  });

  it('shows the badge when a trophy picture fails to load', () => {
    const { container } = render(<TrophyArt trophy={TROPHIES[0]} size="sm" />);
    const img = container.querySelector('img');
    expect(img).not.toBeNull();
    fireEvent.error(img!);
    expect(container.querySelector('img')).toBeNull();
  });
});

describe('the add-revision pop-up', () => {
  it('walks through Choose, Details and Schedule for other revision', async () => {
    const { AddRevisionDialog } = await import('../components/AddRevisionDialog');
    const onSaved = vi.fn();
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <AddRevisionDialog open initialDate="2026-11-20" onClose={vi.fn()} onSaved={onSaved} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Add a revision plan' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Skill Quest/ })).toHaveAttribute('aria-checked', 'true');
    await user.click(screen.getByRole('radio', { name: /Other Revision/ }));
    await user.click(screen.getByRole('button', { name: /Next/ }));

    expect(screen.getByRole('heading', { name: 'Add other revision' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Next/ })).toBeDisabled();
    await user.type(screen.getByPlaceholderText('e.g. Macbeth essay'), 'Macbeth essay');
    await user.selectOptions(screen.getByLabelText(/Subject/), 'English');
    await user.click(screen.getByRole('button', { name: /Next/ }));

    expect(screen.getByRole('heading', { name: 'When will you revise?' })).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /Quiz/ }));
    expect(screen.getByText(/Revision plan: Fri 20 Nov, 4:00 PM \(30 min\) · Quiz/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Add Plan/ }));
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ topic: 'Macbeth essay', subject: 'English', date: '2026-11-20', duration: 30 }));
  });
});
