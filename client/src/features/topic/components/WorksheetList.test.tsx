// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { WorksheetList } from './WorksheetList';

afterEach(() => cleanup());

describe('Practice worksheet buttons (#1188)', () => {
  it('has Open, Print and Download, and Open goes where Print does, in a new tab', () => {
    render(
      <MemoryRouter>
        <WorksheetList
          topic={{ id: 't1', name: 'Phonemes' }}
          mainWorksheet={{ title: 'Phonics worksheet', url: 'https://docs.google.com/document/d/abc123/edit' }}
          mainAnswer={null}
        />
      </MemoryRouter>,
    );
    const open = screen.getByRole('link', { name: /Open/ });
    const print = screen.getByRole('link', { name: /Print/ });
    expect(open).toHaveAttribute('href', print.getAttribute('href'));
    expect(open).toHaveAttribute('target', '_blank');
    expect(open).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByRole('link', { name: /Download/ })).toBeInTheDocument();
  });
});
