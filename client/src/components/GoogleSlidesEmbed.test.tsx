// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import GoogleSlidesEmbed from './GoogleSlidesEmbed';

afterEach(() => cleanup());

describe('GoogleSlidesEmbed', () => {
  it('embeds the deck and covers only the right of Google\'s bar, never the slide', () => {
    render(
      <GoogleSlidesEmbed
        url="https://docs.google.com/presentation/d/abc123/edit"
        title="Powers of 10"
        className="absolute inset-0"
      />,
    );
    const frame = screen.getByTitle('Powers of 10');
    expect(frame.getAttribute('src')).toBe('https://docs.google.com/presentation/d/abc123/preview');
    // No inline height hack: the frame fills its box so Google's ‹ › stay inside it.
    expect(frame.getAttribute('style')).toBeNull();
    expect(screen.getAllByTestId('slides-chrome-mask')).toHaveLength(1);
  });

  it('steps through slides with the Previous / Next buttons (#936)', async () => {
    const user = userEvent.setup();
    render(<GoogleSlidesEmbed url="https://docs.google.com/presentation/d/abc123/edit" title="Powers of 10" />);
    const frame = screen.getByTitle('Powers of 10');
    const previous = screen.getByRole('button', { name: 'Previous slide' });
    expect(previous).toBeDisabled();
    expect(screen.getByText('Slide 1')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Next slide' }));
    await user.click(screen.getByRole('button', { name: 'Next slide' }));
    expect(frame.getAttribute('src')).toBe('https://docs.google.com/presentation/d/abc123/preview#slide=3');
    expect(screen.getByText('Slide 3')).toBeInTheDocument();

    await user.click(previous);
    expect(frame.getAttribute('src')).toBe('https://docs.google.com/presentation/d/abc123/preview#slide=2');
  });

  it('renders nothing for a link that is not a Google deck', () => {
    const { container } = render(<GoogleSlidesEmbed url="https://example.com/deck.pptx" />);
    expect(container).toBeEmptyDOMElement();
  });
});
