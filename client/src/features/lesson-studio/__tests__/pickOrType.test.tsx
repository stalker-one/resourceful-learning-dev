/** @vitest-environment jsdom */
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PickOrType, type PickOption } from '../components/PickOrType';

const OPTIONS: PickOption[] = [
  { value: '1', label: 'English' },
  { value: '2', label: 'Maths' },
  { value: '3', label: 'Science' },
];

function Harness({ onPick, onType, start = '' }: { onPick: (option: PickOption) => void; onType: (text: string) => void; start?: string }) {
  const [value, setValue] = useState(start);
  return (
    <>
      <label htmlFor="pick">Subject</label>
      <PickOrType
        id="pick"
        value={value}
        options={OPTIONS}
        onPick={(option) => {
          setValue(option.label);
          onPick(option);
        }}
        onType={(text) => {
          setValue(text);
          onType(text);
        }}
      />
      <button type="button">Elsewhere</button>
    </>
  );
}

function setup(start = '') {
  const onPick = vi.fn();
  const onType = vi.fn();
  const user = userEvent.setup();
  render(<Harness onPick={onPick} onType={onType} start={start} />);
  return { user, onPick, onType, field: screen.getByRole('combobox', { name: 'Subject' }) };
}

afterEach(() => cleanup());

describe('PickOrType', () => {
  it('lists every option when opened and picks one by click', async () => {
    const { user, onPick, field } = setup();
    await user.click(field);
    expect(screen.getAllByRole('option').map((row) => row.textContent)).toEqual(['English', 'Maths', 'Science']);
    await user.click(screen.getByRole('option', { name: 'Maths' }));
    expect(onPick).toHaveBeenCalledWith({ value: '2', label: 'Maths' });
    expect(field).toHaveValue('Maths');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('uses what the teacher typed when they press Enter', async () => {
    const { user, onType, onPick, field } = setup();
    await user.type(field, 'Art');
    expect(screen.getByRole('option', { name: 'Use “Art”' })).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{Enter}');
    expect(onType).toHaveBeenCalledWith('Art');
    expect(onPick).not.toHaveBeenCalled();
    expect(field).toHaveValue('Art');
  });

  it('filters as they type, and Enter on a listed name picks that option', async () => {
    const { user, onPick, onType, field } = setup();
    await user.type(field, 'sci');
    expect(screen.getAllByRole('option').map((row) => row.textContent)).toEqual(['Use “sci”', 'Science']);
    await user.keyboard('{ArrowDown}{Enter}');
    expect(onPick).toHaveBeenCalledWith({ value: '3', label: 'Science' });
    await user.clear(field);
    await user.type(field, 'maths{Enter}');
    expect(onPick).toHaveBeenLastCalledWith({ value: '2', label: 'Maths' });
    expect(onType).not.toHaveBeenCalled();
  });

  it('keeps typed words when the teacher leaves the field, and Escape puts the old value back', async () => {
    const { user, onType, field } = setup('Maths');
    await user.clear(field);
    await user.type(field, 'Drama');
    await user.click(screen.getByRole('button', { name: 'Elsewhere' }));
    expect(onType).toHaveBeenCalledWith('Drama');
    await user.clear(field);
    await user.type(field, 'Music{Escape}');
    expect(field).toHaveValue('Drama');
    expect(onType).toHaveBeenCalledTimes(1);
  });
});
