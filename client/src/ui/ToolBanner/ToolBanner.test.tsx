import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ToolBanner } from './ToolBanner';
import { stableTone, subjectTone, toneFor, TONES } from '../subjectTone';

function show(ui: React.ReactElement) {
  return render(<MemoryRouter>{ui}</MemoryRouter>);
}

describe('ToolBanner', () => {
  it('names the page, says what it is for, and offers the way back', () => {
    show(
      <ToolBanner
        backTo="/tools"
        title="Worksheet"
        accent="Builder"
        subtitle="Curriculum-aligned practice in three steps."
      />,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Worksheet Builder' })).toBeVisible();
    expect(screen.getByText('Curriculum-aligned practice in three steps.')).toBeVisible();
    expect(screen.getByRole('link', { name: /Back to Tools & Games/ })).toHaveAttribute('href', '/tools');
  });

  it('can sit a kicker above the title', () => {
    show(<ToolBanner eyebrow="Your learning toolkit" title="Tools" accent="Games" />);
    expect(screen.getByText('Your learning toolkit')).toBeVisible();
    expect(screen.getByRole('heading', { level: 1, name: 'Tools Games' })).toBeVisible();
  });

  it('leaves the back row out when a page has nowhere to go back to', () => {
    show(<ToolBanner title="Worksheet" accent="Builder" />);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('puts the picture before the action, and hides the picture from the reader', () => {
    show(
      <ToolBanner
        title="My"
        accent="Worksheets"
        art="/art/tools/rocket.svg"
        action={<button type="button">Create worksheet</button>}
      />,
    );

    // Decoration: the heading beside it already says what the page is.
    const art = document.querySelector('img');
    expect(art).toHaveAttribute('alt', '');
    expect(art).toHaveAttribute('aria-hidden', 'true');
    expect(art!.compareDocumentPosition(screen.getByRole('button', { name: 'Create worksheet' })))
      .toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('puts the subtitle on the artwork and the reasons under it', () => {
    const { container } = show(
      <ToolBanner
        title="Revision"
        accent="Roulette"
        subtitle="Spin the wheel and let us pick a topic for you."
        footer={<p>Turn revision into a game</p>}
        image="/art/banners/revision-roulette.jpg"
      />,
    );
    const banner = container.querySelector('header')!;
    expect(banner).toContainElement(screen.getByText('Spin the wheel and let us pick a topic for you.'));
    expect(banner).not.toContainElement(screen.getByText('Turn revision into a game'));
    expect(document.querySelector('img[src="/art/banners/revision-roulette.jpg"]')).not.toBeNull();
    expect(banner.querySelector('[class*="copy"]')).toContainElement(
      screen.getByRole('heading', { level: 1, name: 'Revision Roulette' }),
    );
  });

  it('can skip the copy wash when the artwork already leaves a clear left panel', () => {
    const { container } = show(
      <ToolBanner
        title="Revision"
        accent="Roulette"
        subtitle="Spin the wheel."
        image="/revision-roullett-new-bnr.png"
        clearCopy
      />,
    );
    const banner = container.querySelector('header')!;
    expect(banner.className).toMatch(/clearCopy/);
    expect(document.querySelector('img[src="/revision-roullett-new-bnr.png"]')).not.toBeNull();
  });

  it('keeps the picture, the words and the action in reading order', () => {
    // On a phone the band stops being an overlay and stacks, so the DOM order *is* the layout:
    // picture, then what the page is, then the thing you came to do (#970). The action used to be
    // positioned over artwork it was taller than and was simply cut off, which on Flashcards meant
    // no way to make a deck from a phone at all.
    const { container } = show(
      <ToolBanner
        title="Flash"
        accent="cards"
        subtitle="Flip a card."
        image="/images/tools/flashcard.jpeg"
        action={<button type="button">Make new cards</button>}
      />,
    );

    const banner = container.querySelector('header')!;
    const picture = banner.querySelector('img')!;
    const heading = screen.getByRole('heading', { level: 1 });
    const action = screen.getByRole('button', { name: 'Make new cards' });

    expect(banner).toContainElement(action);
    expect(picture.compareDocumentPosition(heading)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(heading.compareDocumentPosition(action)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('shows what the page puts in the middle', () => {
    show(<ToolBanner title="Worksheet" accent="Builder" middle={<p>Step 1 of 3</p>} />);
    expect(screen.getByText('Step 1 of 3')).toBeVisible();
  });

  it('gives the middle a panel only when the page asks for one', () => {
    // #326: a step bar is small grey words, and over the tool's artwork it disappeared. A page
    // whose middle is already a picture of its own must not be boxed in.
    const plain = show(<ToolBanner title="Revision" accent="Roulette" middle={<p>Pick your topics</p>} />);
    expect(plain.container.querySelector('[class*="middleCard"]')).toBeNull();
    cleanup();

    const carded = show(
      <ToolBanner title="Worksheet" accent="Builder" middle={<p>Step 1 of 3</p>} middleCard />,
    );
    expect(carded.container.querySelector('[class*="middleCard"]')).not.toBeNull();
  });
});

describe('subject colour', () => {
  it('gives a subject the colour it wears everywhere', () => {
    expect(subjectTone('Biology')).toBe('green');
    expect(subjectTone('Combined Science')).toBe('green');
    expect(subjectTone('Chemistry')).toBe('rose');
    expect(subjectTone('Mathematics')).toBe('blue');
    expect(subjectTone('Physics')).toBe('violet');
  });

  it('has no opinion about a name it does not recognise', () => {
    expect(subjectTone('Underwater basket weaving')).toBeNull();
    expect(subjectTone(undefined)).toBeNull();
  });

  it('gives anything else a colour that does not change between renders', () => {
    // Stable, not random: a card must not change colour when the list reorders or the page
    // reloads. Variety is what a spread of six gives; randomness would only give flicker.
    expect(stableTone('Year 7')).toBe(stableTone('Year 7'));
    expect(TONES).toContain(stableTone('Year 7'));
  });

  it('prefers the subject, and falls back to a stable colour', () => {
    expect(toneFor('Chemistry')).toBe('rose');
    expect(toneFor(null, 'KS3')).toBe(stableTone('KS3'));
  });

  it('spreads unrelated labels across more than one colour', () => {
    const labels = ['Year 1', 'Year 2', 'Year 3', 'Year 4', 'Year 5', 'Year 6', 'GCSE', 'A levels'];
    expect(new Set(labels.map(stableTone)).size).toBeGreaterThan(1);
  });
});
