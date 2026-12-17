import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { RadioGroup } from '../Radio/RadioGroup';
import { Checkbox } from './Checkbox';

describe('Checkbox', () => {
  it('toggles and is described by its hint', async () => {
    const onChange = vi.fn();
    render(<Checkbox label="Include hints" hint="Adds a nudge under hard questions" onChange={onChange} />);
    const box = screen.getByRole('checkbox', { name: 'Include hints' });
    expect(box).toHaveAccessibleDescription('Adds a nudge under hard questions');
    await userEvent.click(box);
    expect(onChange).toHaveBeenCalled();
    expect(box).toBeChecked();
  });
});

describe('RadioGroup', () => {
  function Harness() {
    const [value, setValue] = useState<'colourful' | 'printer' | null>(null);
    return (
      <RadioGroup
        label="Style"
        value={value}
        onChange={setValue}
        options={[
          { value: 'colourful', label: 'Colourful' },
          { value: 'printer', label: 'Printer-friendly', hint: 'Black and white' },
        ]}
      />
    );
  }

  it('selects one option at a time', async () => {
    render(<Harness />);
    expect(screen.getByRole('group', { name: 'Style' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'Printer-friendly' }));
    expect(screen.getByRole('radio', { name: 'Printer-friendly' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Colourful' })).not.toBeChecked();
  });
});
