import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Select } from './Select';

describe('Select', () => {
  it('renders options and reports changes', async () => {
    const onChange = vi.fn();
    render(
      <Select
        label="Question mix"
        placeholder="Choose…"
        defaultValue=""
        onChange={onChange}
        options={[
          { value: 'rl_recommended', label: 'RL Recommended' },
          { value: 'mcq', label: 'Multiple choice' },
        ]}
      />,
    );
    const select = screen.getByRole('combobox', { name: 'Question mix' });
    await userEvent.selectOptions(select, 'mcq');
    expect(onChange).toHaveBeenCalled();
    expect((select as HTMLSelectElement).value).toBe('mcq');
  });
});
