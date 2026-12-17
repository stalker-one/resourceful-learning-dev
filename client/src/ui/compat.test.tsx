import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Chip, Drawer, Radio, ToastProvider, useToast } from './index';

function PushProbe() {
  const { push } = useToast();
  return <button type="button" onClick={() => push({ message: 'Saved', tone: 'success' })}>Notify</button>;
}

describe('compatibility exports', () => {
  it('Chip is Badge', () => {
    render(<Chip tone="info">Year 10</Chip>);
    expect(screen.getByText('Year 10').className).toContain('info');
  });

  it('Drawer is a Modal in drawer mode', () => {
    const onClose = vi.fn();
    render(<Drawer open onClose={onClose} title="Filters">Body</Drawer>);
    expect(screen.getByRole('dialog', { name: 'Filters' }).className).toContain('drawer');
  });

  it('Radio renders a labelled single input', async () => {
    const onChange = vi.fn();
    render(<Radio label="Foundation" name="tier" value="foundation" onChange={onChange} />);
    await userEvent.click(screen.getByRole('radio', { name: 'Foundation' }));
    expect(onChange).toHaveBeenCalled();
  });

  it('toast.push maps message/tone onto the toast API', async () => {
    render(<ToastProvider><PushProbe /></ToastProvider>);
    await userEvent.click(screen.getByRole('button', { name: 'Notify' }));
    expect(screen.getByRole('status')).toHaveTextContent('Saved');
  });
});
