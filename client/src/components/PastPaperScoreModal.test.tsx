import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import PastPaperScoreModal from './PastPaperScoreModal.jsx';

const PAPER = {
  id: 'p1',
  yearSeries: 'June 2025',
  paperNumber: 'Paper 1',
  paperType: 'Foundation',
};

describe('PastPaperScoreModal', () => {
  it('lets the learner skip a score or save marks', async () => {
    const user = userEvent.setup();
    const onSkip = vi.fn();
    const onSave = vi.fn();
    render(
      <PastPaperScoreModal
        paper={PAPER}
        onSkip={onSkip}
        onSave={onSave}
        onClose={() => undefined}
      />,
    );

    expect(screen.getByRole('heading', { name: /Paper Completed/i })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Skip' }));
    expect(onSkip).toHaveBeenCalled();

    await user.type(screen.getByLabelText('Marks scored'), '48');
    await user.type(screen.getByLabelText('Total marks'), '80');
    expect(screen.getByText('60% calculated')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Save Result' }));
    expect(onSave).toHaveBeenCalledWith({ score: 48, total: 80 });
  });
});
