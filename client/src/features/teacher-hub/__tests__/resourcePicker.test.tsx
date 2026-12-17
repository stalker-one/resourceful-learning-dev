import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ResourcePicker, type ResourceFilter } from '../components/ResourcePicker';

type Pack = { id: string; title: string; year: string; subject: string };

const PACKS: Pack[] = [
  { id: '1', title: 'Plants', year: 'Year 4', subject: 'Science' },
  { id: '2', title: 'Fractions', year: 'Year 4', subject: 'Maths' },
  { id: '3', title: 'Cells', year: 'Year 9', subject: 'Biology' },
  { id: '4', title: 'Atoms', year: 'Year 9', subject: 'Chemistry' },
];

const FILTERS: ResourceFilter<Pack>[] = [
  { key: 'year', label: 'Year', all: 'All Years', value: (p) => p.year },
  { key: 'subject', label: 'Subject', all: 'All Subjects', value: (p) => p.subject },
];

describe('ResourcePicker filters (#1192)', () => {
  it('offers only the subjects of the chosen year', async () => {
    render(
      <ResourcePicker
        label="flashcard packs"
        items={PACKS}
        loading={false}
        error={false}
        empty="None"
        filters={FILTERS}
        value=""
        row={(p) => ({ title: p.title, meta: p.subject })}
        searchText={(p) => p.title}
        onPick={() => {}}
      />,
    );
    const subject = screen.getByRole('combobox', { name: 'Subject' });
    expect(within(subject).getAllByRole('option')).toHaveLength(5);

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Year' }), 'Year 4');
    expect(within(subject).getAllByRole('option').map((o) => o.textContent)).toEqual(['All Subjects', 'Maths', 'Science']);
  });
});
