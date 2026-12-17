/** @vitest-environment jsdom */
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { LearnerYearPickers } from './LearnerYearPickers';

vi.mock('../../core/curriculum/api', () => ({
  createFetchLoader: () => ({
    listKeyStages: async () => [
      { id: 'KS1', name: 'KS1' },
      { id: 'KS2', name: 'KS2' },
      { id: 'KS3', name: 'KS3' },
      { id: 'KS4', name: 'KS4' },
      { id: 'KS5', name: 'KS5' },
    ],
    listYears: async (keyStage: string) => {
      if (keyStage === 'EYFS') return [];
      if (keyStage === 'KS1') return [{ id: 'Year 1', name: 'Year 1' }];
      return [];
    },
    listSubjects: async () => [],
    listUnits: async () => [],
    listTopics: async () => [],
  }),
}));

describe('LearnerYearPickers', () => {
  it('offers EYFS even when the curriculum API omits it', async () => {
    render(
      <LearnerYearPickers
        keyStage=""
        yearGroup=""
        onKeyStage={() => {}}
        onYearGroup={() => {}}
      />,
    );
    const stage = await screen.findByLabelText('Key stage');
    await waitFor(() => expect(stage).not.toBeDisabled());
    expect(screen.getByRole('option', { name: 'EYFS' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'KS1' })).toBeInTheDocument();
  });

  it('loads Nursery and Reception after choosing EYFS when the hub has no years', async () => {
    const onKeyStage = vi.fn();
    const onYearGroup = vi.fn();
    const { rerender } = render(
      <LearnerYearPickers
        keyStage=""
        yearGroup=""
        onKeyStage={onKeyStage}
        onYearGroup={onYearGroup}
      />,
    );
    const stage = await screen.findByLabelText('Key stage');
    await waitFor(() => expect(stage).not.toBeDisabled());
    await userEvent.selectOptions(stage, 'EYFS');
    expect(onKeyStage).toHaveBeenCalledWith('EYFS');

    rerender(
      <LearnerYearPickers
        keyStage="EYFS"
        yearGroup=""
        onKeyStage={onKeyStage}
        onYearGroup={onYearGroup}
      />,
    );
    expect(await screen.findByRole('option', { name: 'Nursery' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Reception' })).toBeInTheDocument();
    expect(screen.queryByText('Could not load year groups for this key stage.')).not.toBeInTheDocument();
  });
});
