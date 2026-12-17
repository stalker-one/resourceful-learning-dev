/** @vitest-environment jsdom */
import '@testing-library/jest-dom/vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { createMemoryLoader } from '../../core/curriculum/api';
import type { CurriculumLabels, CurriculumValue } from '../../core/curriculum/types';
import { TopicPicker } from './TopicPicker';

const loader = createMemoryLoader({
  keyStages: [
    { id: 'KS3', name: 'KS3' },
    { id: 'KS4', name: 'GCSE' },
  ],
  years: [
    { id: 'Year 7', name: 'Year 7' },
    { id: 'Year 8', name: 'Year 8' },
    { id: 'Year 9', name: 'Year 9' },
    { id: 'Year 10', name: 'Year 10' },
    { id: 'Year 11', name: 'Year 11' },
  ],
  subjects: [{ id: 13, name: 'Biology' }],
  units: [
    { id: 1, name: 'UNIT 1: Cells', subjectId: 13, keyStageIds: ['KS3'], yearIds: ['Year 7'] },
    { id: 2, name: 'UNIT 2: Ecosystems', subjectId: 13, keyStageIds: ['KS3'], yearIds: ['Year 7'] },
    { id: 3, name: 'UNIT 1: Digestion', subjectId: 13, keyStageIds: ['KS3'], yearIds: ['Year 8'] },
    { id: 4, name: 'UNIT 1: Breathing', subjectId: 13, keyStageIds: ['KS3'], yearIds: ['Year 9'] },
    { id: 5, name: 'Cell biology', subjectId: 13, keyStageIds: ['KS4'], yearIds: ['Year 10'] },
  ],
  topics: [
    { id: 31, name: 'Enzymes', unitId: 3 },
    { id: 32, name: 'The gut', unitId: 3 },
  ],
});

let last: { value: CurriculumValue; labels: CurriculumLabels } = { value: {}, labels: {} };

function Harness({ start = {} }: { start?: CurriculumValue }) {
  const [state, setState] = useState<{ value: CurriculumValue; labels: CurriculumLabels }>({ value: start, labels: {} });
  last = state;
  return (
    <TopicPicker
      loader={loader}
      value={state.value}
      labels={state.labels}
      onChange={(value, labels) => setState({ value, labels })}
      topicRequired
    />
  );
}

describe('TopicPicker for KS3, chosen without a year (#1196)', () => {
  it('asks for no year, lists every KS3 unit under its year, and takes the year from the unit', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.selectOptions(await screen.findByLabelText('Key stage'), 'KS3');
    expect(screen.queryByLabelText('Year')).toBeNull();
    expect(screen.getByText('Key stage', { selector: 'p' })).toBeInTheDocument();

    await user.click(await screen.findByRole('button', { name: 'Biology' }));
    const unit = screen.getByLabelText('Unit');
    await waitFor(() => expect(within(unit).getAllByRole('option')).toHaveLength(5));
    const groups = unit.querySelectorAll('optgroup');
    expect([...groups].map((group) => group.label)).toEqual(['Year 7', 'Year 8', 'Year 9']);
    expect(within(groups[0] as HTMLElement).getAllByRole('option').map((option) => option.textContent)).toEqual([
      'UNIT 1: Cells',
      'UNIT 2: Ecosystems',
    ]);

    await user.selectOptions(unit, 'UNIT 1: Digestion');
    expect(last.value).toMatchObject({ keyStage: 'KS3', subjectId: 13, unitId: 3, yearGroup: 'Year 8' });
    expect(last.labels).toMatchObject({ yearGroup: 'Year 8', unit: 'UNIT 1: Digestion' });

    await user.selectOptions(await screen.findByLabelText(/Topic/), 'Enzymes');
    expect(last.value).toMatchObject({ unitId: 3, topicId: 31, yearGroup: 'Year 8' });

    // Another subject, or the same one again, forgets the year the old unit brought.
    await user.click(screen.getByRole('button', { name: 'Biology' }));
    expect(last.value.yearGroup).toBeUndefined();
  });

  it('keeps the year for every other key stage', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.selectOptions(await screen.findByLabelText('Key stage'), 'KS4');
    const year = await screen.findByLabelText('Year');
    expect(screen.getByText('Key stage & year')).toBeInTheDocument();
    await user.selectOptions(year, 'Year 10');
    await user.click(await screen.findByRole('button', { name: 'Biology' }));
    const unit = screen.getByLabelText('Unit');
    await waitFor(() => expect(within(unit).getAllByRole('option').map((option) => option.textContent)).toEqual(['Choose a unit', 'Cell biology']));
    expect(unit.querySelector('optgroup')).toBeNull();
  });
});
