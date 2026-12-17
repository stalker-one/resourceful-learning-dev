import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Avatar, initialsFor } from '../Avatar/Avatar';
import { ReassuranceCard } from '../ReassuranceCard/ReassuranceCard';
import { Stat } from '../Stat/Stat';
import { EmptyState } from './EmptyState';

describe('EmptyState', () => {
  it('renders title, description and actions; error tone is an alert', () => {
    render(<EmptyState tone="error" title="Could not load worksheets" description="Try again in a moment." action={<button>Retry</button>} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load worksheets');
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});

describe('Avatar', () => {
  it('falls back to initials', () => {
    expect(initialsFor('Amaan Nasir')).toBe('AN');
    expect(initialsFor('')).toBe('?');
    render(<Avatar name="Amaan Nasir" />);
    expect(screen.getByRole('img', { name: 'Amaan Nasir' })).toHaveTextContent('AN');
  });
});

describe('Stat', () => {
  it('renders value, unit and label', () => {
    render(<Stat value="42" unit="days" label="until your first exam" hint="Consistent effort creates real results." />);
    expect(screen.getByText('42')).toBeInTheDocument();
    expect(screen.getByText('days')).toBeInTheDocument();
    expect(screen.getByText('until your first exam')).toBeInTheDocument();
  });
});

describe('ReassuranceCard', () => {
  it('lists the reassurance points', () => {
    render(<ReassuranceCard title="You're in control" points={['Curriculum aligned', 'Automatically checked']} tagline="Small steps lead to big futures." />);
    expect(screen.getByRole('complementary')).toHaveTextContent("You're in control");
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });
});
