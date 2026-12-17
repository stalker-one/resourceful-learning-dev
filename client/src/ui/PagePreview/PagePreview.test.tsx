import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { PAGE_WIDTH, PagePreview } from './PagePreview';

const SHEET = '<html><body><h1>Adding Within 20</h1></body></html>';

describe('PagePreview', () => {
  it('renders the page at its real size and scales it to the panel', () => {
    render(<PagePreview html={SHEET} title="Worksheet preview" />);

    const frame = screen.getByTitle('Worksheet preview');
    // Rendered at A4 and shrunk to fit, so the whole sheet is visible rather than a column of it.
    expect(frame).toHaveAttribute('width', String(PAGE_WIDTH));
    expect(frame).toHaveAttribute('srcdoc', expect.stringContaining('Adding Within 20'));
    expect(frame.getAttribute('style')).toContain('scale(');

    // The box takes its height from the measured scale rather than a guess.
    const box = frame.parentElement as HTMLElement;
    expect(box.getAttribute('style')).toMatch(/height: \d+px/);
  });

  it('says so while the page is on its way, and offers nothing to expand', () => {
    render(<PagePreview html="" title="Worksheet preview" loading />);

    expect(screen.getByText('Preview loading…')).toBeInTheDocument();
    expect(screen.queryByTitle('Worksheet preview')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Full screen/ })).toBeDisabled();
  });

  it('opens the sheet full screen and closes again', async () => {
    const user = userEvent.setup();
    render(<PagePreview html={SHEET} title="Worksheet preview" />);

    await user.click(screen.getByRole('button', { name: /Full screen/ }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(screen.getByTitle('Worksheet preview, full screen')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Close/ }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('can be asked not to offer a full screen view', () => {
    render(<PagePreview html={SHEET} title="Worksheet preview" expandable={false} />);
    expect(screen.queryByRole('button', { name: /Full screen/ })).not.toBeInTheDocument();
  });

  it('says how many pages the sheet prints as, when it has been told', () => {
    render(<PagePreview html={SHEET} pages={2} title="Worksheet preview" />);
    expect(screen.getByText('Prints as 2 pages')).toBeInTheDocument();
  });

  it('counts one page as a page', () => {
    render(<PagePreview html={SHEET} pages={1} title="Worksheet preview" />);
    expect(screen.getByText('Prints as 1 page')).toBeInTheDocument();
  });

  it('says nothing about pages when nothing has counted them', () => {
    // The strip on screen is not paginated, so a number made up here would be a guess (#298).
    render(<PagePreview html={SHEET} title="Worksheet preview" />);
    expect(screen.queryByText(/Prints as/)).not.toBeInTheDocument();

    render(<PagePreview html="" pages={3} title="Loading preview" loading />);
    expect(screen.queryByText(/Prints as/)).not.toBeInTheDocument();
  });

  it('shows the toolbar it is given', () => {
    render(
      <PagePreview html={SHEET} title="Worksheet preview" toolbar={<span>KS1 · Year 2</span>} />,
    );
    expect(screen.getByText('KS1 · Year 2')).toBeInTheDocument();
  });
});
