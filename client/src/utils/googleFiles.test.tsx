/**
 * #1045: customers never get a link to docs.google.com / drive.google.com — a worksheet is our own
 * PDF, to print or download.
 */

import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { WorksheetList } from '../features/topic/components/WorksheetList';
import { buildEmbedUrl } from '../features/topic/utils';
import { googleFileRef, safeResourceHref } from './googleFiles';

const ID = '1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789';
const DOC = `https://docs.google.com/document/d/${ID}/edit?usp=sharing`;

describe('Google links', () => {
  it('recognises Docs, Sheets, Slides and Drive files, and nothing else', () => {
    expect(googleFileRef(DOC)).toEqual({ kind: 'document', id: ID });
    expect(googleFileRef(`docs.google.com/spreadsheets/d/${ID}/edit`)).toEqual({ kind: 'spreadsheets', id: ID });
    expect(googleFileRef(`https://drive.google.com/file/d/${ID}/view`)).toEqual({ kind: 'file', id: ID });
    expect(googleFileRef(`https://drive.google.com/open?id=${ID}`)).toEqual({ kind: 'file', id: ID });
    expect(googleFileRef('https://example.com/worksheet.pdf')).toBeNull();
  });

  it('turns them into our PDF, inline or as a download, and leaves other links alone', () => {
    expect(safeResourceHref(DOC)).toBe(`/api/files/google?kind=document&id=${ID}`);
    expect(safeResourceHref(DOC, { download: true, name: 'EYFS 1.1' })).toBe(
      `/api/files/google?kind=document&id=${ID}&download=1&name=EYFS+1.1`,
    );
    expect(safeResourceHref('https://example.com/a.pdf')).toBe('https://example.com/a.pdf');
    // The preview is our PDF too, not Google's viewer.
    expect(buildEmbedUrl(DOC)).toBe(`/api/files/google?kind=document&id=${ID}`);
  });
});

describe('a topic worksheet', () => {
  it('offers Print and Download, and no link to Google', () => {
    const { container } = render(
      <MemoryRouter>
        <WorksheetList
          topic={{ id: 't1', name: 'Colours', subject: 'EYFS' }}
          mainWorksheet={{ title: 'EYFS 1.1 Exploring Colours', url: DOC }}
          mainAnswer={{ title: 'Answers', url: DOC }}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: /Print/ })).toHaveAttribute('href', expect.stringContaining('/api/files/google?kind=document'));
    expect(screen.getByRole('link', { name: /Download/ })).toHaveAttribute('href', expect.stringContaining('download=1'));
    expect(screen.getByRole('link', { name: 'View Answers' })).toHaveAttribute('href', expect.stringContaining('/api/files/google'));
    const html = container.innerHTML;
    expect(html).not.toContain('docs.google.com');
    expect(html).not.toContain('drive.google.com');
  });
});
