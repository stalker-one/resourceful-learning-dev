import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { WorksheetCover } from '../components/WorksheetCover';

/** The little picture that stands in for a worksheet in a list (#236). */
describe('WorksheetCover', () => {
  const coverOf = (ui: React.ReactElement) =>
    render(ui).container.firstElementChild as HTMLElement;

  it('is decoration, so it is hidden from screen readers', () => {
    // The row's own link and text already say what the worksheet is; the cover must not repeat it.
    expect(coverOf(<WorksheetCover title="Adding Within 20" keyStage="KS1" />)).toHaveAttribute(
      'aria-hidden',
      'true',
    );
  });

  it('takes its colour from the key stage the sheet prints at', () => {
    const ks1 = coverOf(<WorksheetCover title="Counting" keyStage="KS1" />);
    const ks4 = coverOf(<WorksheetCover title="Quadratics" keyStage="KS4" />);
    expect(ks1.className).toContain('tone-ks1');
    expect(ks4.className).toContain('tone-ks4');
    expect(ks1.className).not.toBe(ks4.className);
  });

  it('falls back rather than rendering a blank when the key stage is missing or odd', () => {
    expect(coverOf(<WorksheetCover title="x" />).className).toContain('tone-ks3');
    expect(coverOf(<WorksheetCover title="x" keyStage="nonsense" />).className).toContain('tone-ks3');
  });

  it('reads the key stage in any case', () => {
    expect(coverOf(<WorksheetCover title="x" keyStage="ks2" />).className).toContain('tone-ks2');
  });

  it('shows what the sheet is about, not the first letter of its name (#973)', () => {
    // "Vectors and Translations" and "Volume of prisms" were both a purple V, which says nothing
    // the title beside it is not already saying.
    const vectors = coverOf(<WorksheetCover title="Vectors and Translations" keyStage="KS4" />);
    const volume = coverOf(<WorksheetCover title="Volume of prisms" keyStage="KS4" />);

    expect(vectors).toHaveAttribute('data-motif', 'vectors');
    expect(volume).toHaveAttribute('data-motif', 'shapes');
    expect(vectors).toHaveTextContent('KS4');
    expect(vectors.querySelector('svg')).not.toBeNull();
  });

  it('uses the topic when the title is vague, then the subject, then something generic', () => {
    expect(
      coverOf(<WorksheetCover title="Worksheet 3" topic="Ordering fractions" keyStage="KS2" />),
    ).toHaveAttribute('data-motif', 'fractions');
    expect(coverOf(<WorksheetCover title="Worksheet 3" subject="Biology" />)).toHaveAttribute(
      'data-motif',
      'cells',
    );
    // Never a blank: an untitled sheet still gets a picture.
    expect(coverOf(<WorksheetCover title={null} keyStage="KS2" />)).toHaveAttribute(
      'data-motif',
      'cards',
    );
  });

  it('looks unfinished while the worksheet is', () => {
    // A queued or failed sheet should not sit in the list looking like a finished one.
    expect(coverOf(<WorksheetCover title="x" keyStage="KS2" muted />).className).toContain('muted');
    expect(coverOf(<WorksheetCover title="x" keyStage="KS2" />).className).not.toContain('muted');
  });

  it('shows the generated cover when the pipeline made one (#984)', () => {
    const made = coverOf(
      <WorksheetCover title="Vectors and Translations" keyStage="KS4" image="/uploads/covers/abc.png" />,
    );
    const picture = made.querySelector('img')!;
    expect(picture).toHaveAttribute('src', expect.stringContaining('/uploads/covers/abc.png'));
    // Decoration still: the row's own title says what the sheet is.
    expect(picture).toHaveAttribute('alt', '');
    expect(made).toHaveAttribute('aria-hidden', 'true');
    // The key stage survives, because it is the one thing the row does not already say.
    expect(made).toHaveTextContent('KS4');
    // And the drawn page is gone — the picture is the thumbnail, not a decoration on one.
    expect(made.querySelector('svg')).toBeNull();
  });

  it('keeps the drawn motif for everything made before there were covers (#984)', () => {
    const drawn = coverOf(<WorksheetCover title="Ordering fractions" keyStage="KS2" />);
    expect(drawn.querySelector('img')).toBeNull();
    expect(drawn).toHaveAttribute('data-motif', 'fractions');
  });
});
