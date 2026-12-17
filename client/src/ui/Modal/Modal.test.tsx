import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { Modal } from './Modal';

function Harness({ closeOnBackdrop = true }: { closeOnBackdrop?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>Open</button>
      <Modal open={open} onClose={() => setOpen(false)} title="Delete worksheet?" description="This cannot be undone." closeOnBackdrop={closeOnBackdrop} footer={<button type="button">Delete</button>}>
        <p>Body text</p>
      </Modal>
    </>
  );
}

function PasswordHarness() {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>Open</button>
      <Modal open={open} onClose={() => setOpen(false)} title="Open account">
        <input
          aria-label="Password"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </Modal>
    </>
  );
}

describe('Modal', () => {
  it('opens as a labelled dialog, traps focus, and closes on Escape restoring focus', async () => {
    render(<Harness />);
    const opener = screen.getByRole('button', { name: 'Open' });
    await userEvent.click(opener);
    const dialog = screen.getByRole('dialog', { name: 'Delete worksheet?' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleDescription('This cannot be undone.');
    expect(document.body.style.overflow).toBe('hidden');
    // No field in the body — focus starts on Close; Tab cycles inside the dialog
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Delete' })).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe('');
    expect(opener).toHaveFocus();
  });

  it('closes on the close button', async () => {
    render(<Harness closeOnBackdrop={false} />);
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('focuses a password field and keeps it while typing even when onClose is recreated', async () => {
    render(<PasswordHarness />);
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    const field = screen.getByLabelText('Password');
    expect(field).toHaveFocus();
    await userEvent.type(field, 'secret');
    expect(field).toHaveValue('secret');
    expect(field).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Close' })).not.toHaveFocus();
  });
});
