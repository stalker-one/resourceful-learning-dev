/** @vitest-environment jsdom */
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MathKeypad } from './MathKeypad';
import { keysFor } from './keys';

afterEach(cleanup);

const symbols = (subject: string, keyStage: string) =>
  keysFor(subject, keyStage).flatMap((group) => group.keys.map((key) => key.insert));

describe('keysFor', () => {
  it('keeps a Year 2 strip to numbers, money and simple comparisons', () => {
    const groups = keysFor('Science', 'KS1');
    expect(groups.map((group) => group.id)).toEqual(['number', 'compare', 'money']);
    expect(symbols('Science', 'KS1')).not.toContain('⇌');
  });

  it('gives secondary maths powers, shape and algebra', () => {
    const maths = symbols('Maths', 'KS3');
    expect(maths).toEqual(expect.arrayContaining(['√', '²', 'π', '°', '±']));
    expect(maths).not.toContain('Ω');
  });

  it('gives chemistry its subscripts and reaction arrows', () => {
    const chemistry = symbols('Chemistry', 'KS4');
    expect(chemistry).toEqual(expect.arrayContaining(['₂', '→', '⇌', '⁺']));
  });

  it('gives physics its units and powers of ten', () => {
    const physics = symbols('Physics', 'KS4');
    expect(physics).toEqual(expect.arrayContaining(['Ω', 'Δ', '×10^', '√']));
  });

  it('never repeats a group when a subject asks for one twice', () => {
    const ids = keysFor('Science', 'KS3').map((group) => group.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('<MathKeypad />', () => {
  it('inserts the symbol behind the key, not its label', async () => {
    const onInsert = vi.fn();
    render(<MathKeypad subject="Maths" keyStage="KS3" onInsert={onInsert} />);
    await userEvent.click(screen.getByRole('tab', { name: 'Powers' }));
    await userEvent.click(screen.getByRole('button', { name: 'squared' }));
    expect(onInsert).toHaveBeenCalledWith('²');
  });

  it('shows the minus sign but types the one a keyboard would', async () => {
    const onInsert = vi.fn();
    render(<MathKeypad subject="Maths" keyStage="KS3" onInsert={onInsert} />);
    await userEvent.click(screen.getByRole('button', { name: 'minus' }));
    expect(onInsert).toHaveBeenCalledWith('-');
  });
});
