import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Container, Grid, PageHeader, SplitLayout } from './index';

describe('layout', () => {
  it('PageHeader renders eyebrow, title with accent, subtitle and actions', () => {
    render(<PageHeader eyebrow="Worksheet Builder" title="Create a" accent="Worksheet" subtitle="Choose what you want to practise." actions={<button>Help</button>} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Create a Worksheet');
    expect(screen.getByText('Worksheet Builder')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Help' })).toBeInTheDocument();
  });

  it('Container, SplitLayout and Grid render their children', () => {
    render(
      <Container size="wide" as="main">
        <SplitLayout rail={<aside>Rail</aside>} railWidth="18rem" stickyRail>
          <Grid min="12rem"><p>A</p><p>B</p></Grid>
        </SplitLayout>
      </Container>,
    );
    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(screen.getByText('Rail')).toBeInTheDocument();
    expect(screen.getByText('B')).toBeInTheDocument();
  });
});
