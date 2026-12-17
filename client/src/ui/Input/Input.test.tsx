import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { Input, Textarea } from './Input';

describe('Input', () => {
  it('links label, hint and error to the control', () => {
    const { rerender } = render(<Input label="Email" hint="We never share it" />);
    const input = screen.getByRole('textbox', { name: 'Email' });
    expect(input).toHaveAccessibleDescription('We never share it');
    rerender(<Input label="Email" hint="We never share it" error="Enter a valid email" />);
    expect(screen.getByRole('textbox')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid email');
  });

  it('renders an end adornment beside the control', () => {
    render(<Input label="Password" type="password" endAdornment={<button type="button">Show password</button>} />);
    expect(screen.getByRole('button', { name: 'Show password' })).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password');
  });
});

describe('Textarea', () => {
  function Harness() {
    const [value, setValue] = useState('');
    return <Textarea label="Anything specific?" maxLength={20} value={value} onChange={(event) => setValue(event.target.value)} />;
  }

  it('shows a live character counter', async () => {
    render(<Harness />);
    expect(screen.getByText('0/20')).toBeInTheDocument();
    await userEvent.type(screen.getByRole('textbox'), 'focus on factorising');
    expect(screen.getByText('20/20')).toBeInTheDocument();
    expect(screen.getByRole('textbox')).toHaveAttribute('maxlength', '20');
  });
});
