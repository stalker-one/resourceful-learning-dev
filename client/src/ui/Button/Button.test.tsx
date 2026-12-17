import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { Button, ButtonLink } from './Button';

describe('Button', () => {
  it('renders children and forwards clicks', async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Generate</Button>);
    await userEvent.click(screen.getByRole('button', { name: 'Generate' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('defaults to type="button" so it never submits a form by accident', () => {
    render(<Button>Go</Button>);
    expect(screen.getByRole('button')).toHaveAttribute('type', 'button');
  });

  it('is disabled and busy while loading', () => {
    render(<Button loading>Saving</Button>);
    const button = screen.getByRole('button', { name: 'Saving' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
  });

  it('applies variant, size and block classes', () => {
    render(<Button variant="danger" size="lg" block>Delete</Button>);
    const button = screen.getByRole('button');
    expect(button.className).toContain('danger');
    expect(button.className).toContain('lg');
    expect(button.className).toContain('block');
  });

  it('renders icons around the label', () => {
    render(<Button leadingIcon={<span data-testid="lead" />} trailingIcon={<span data-testid="trail" />}>Next</Button>);
    expect(screen.getByTestId('lead')).toBeInTheDocument();
    expect(screen.getByTestId('trail')).toBeInTheDocument();
  });
});

describe('ButtonLink', () => {
  it('renders a link that looks like a button', () => {
    render(
      <MemoryRouter>
        <ButtonLink to="/worksheets" variant="secondary">My Worksheets</ButtonLink>
      </MemoryRouter>,
    );
    const link = screen.getByRole('link', { name: 'My Worksheets' });
    expect(link).toHaveAttribute('href', '/worksheets');
    expect(link.className).toContain('secondary');
  });
});
