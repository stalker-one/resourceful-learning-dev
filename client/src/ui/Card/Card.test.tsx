import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Card, CardFooter, CardHeader } from './Card';

describe('Card', () => {
  it('renders header, body and footer', () => {
    render(
      <Card as="article" variant="glass" padding="lg" data-testid="card">
        <CardHeader title="Quadratic Equations" subtitle="Year 10 Maths" action={<button>Edit</button>} />
        <p>Body</p>
        <CardFooter><button>Download</button></CardFooter>
      </Card>,
    );
    expect(screen.getByRole('article')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Quadratic Equations' })).toBeInTheDocument();
    expect(screen.getByText('Year 10 Maths')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
    expect(screen.getByTestId('card').className).toContain('glass');
    expect(screen.getByTestId('card').className).toContain('lg');
  });
});
