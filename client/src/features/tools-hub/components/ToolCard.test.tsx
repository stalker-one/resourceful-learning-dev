// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { ToolCard } from './ToolCard';
import type { ToolCardModel } from '../catalogue';

afterEach(() => cleanup());

const TOOL: ToolCardModel = {
  key: 'worksheet-builder',
  title: 'Worksheet Builder',
  tagline: 'Create',
  group: 'create',
  enabled: true,
  blurb: 'Create custom worksheets for any topic, any level.',
  action: 'Build a worksheet',
  path: '/worksheets',
  icon: 'create',
  category: 'create',
  tags: ['Any Subject'],
  comingSoon: false,
  lockedByPlan: false,
  unlockedBy: [],
  art: '/images/tools/worksheet-builder.jpg',
  tone: 'blue',
};

const cardOf = (tool: ToolCardModel) => {
  render(
    <MemoryRouter>
      <ToolCard tool={tool} />
    </MemoryRouter>,
  );
  return screen.getByRole('article');
};

describe('ToolCard', () => {
  it('puts the artwork above everything else, not beside it', () => {
    const card = cardOf(TOOL);
    expect(card.className).toContain('illustrated');
    // The banner is the card's first child; the tile, title and blurb follow it.
    expect(card.firstElementChild?.className).toContain('scene');
    expect(card.firstElementChild).toContainElement(screen.getByText('Live').parentElement);
  });

  it('keeps the row for a card with no artwork of its own', () => {
    const card = cardOf({ ...TOOL, art: undefined });
    expect(card.className).not.toContain('illustrated');
    expect(card.firstElementChild?.className).toContain('head');
  });

  it('offers the plan instead of the tool when the viewer’s plan does not include it', () => {
    const card = cardOf({
      ...TOOL,
      key: 'test-me',
      title: 'Test Me in 5',
      path: '/test-me',
      lockedByPlan: true,
      unlockedBy: ['full-access', 'family-access'],
    });
    // Locked is not Coming soon: the card still goes somewhere, and that somewhere is pricing.
    expect(card.className).toContain('locked');
    expect(screen.getByRole('link', { name: /Unlock Test Me in 5 with the Full Access or Family Access plan/ }))
      .toHaveAttribute('href', '/pricing?plan=full-access');
    expect(screen.getByText('Included in Full Access or Family Access')).toBeInTheDocument();
    expect(screen.getByText('Unlock this tool')).toBeInTheDocument();
    expect(screen.queryByText('Live')).not.toBeInTheDocument();
    expect(screen.queryByText('Coming soon')).not.toBeInTheDocument();
    expect(screen.getByText('Locked')).toBeInTheDocument();
  });

  it('keeps the banner on a coming-soon tool, without a Live badge or a way in', () => {
    const card = cardOf({ ...TOOL, comingSoon: true });
    expect(card.className).toContain('illustrated');
    expect(card.firstElementChild?.className).toContain('scene');
    expect(screen.queryByText('Live')).not.toBeInTheDocument();
    expect(screen.getByText('Coming soon')).toBeInTheDocument();
  });

  it('treats a jpeg as a photograph, not a cropped SVG placeholder', () => {
    const card = cardOf({
      ...TOOL,
      key: 'flashcards',
      title: 'Flashcard Maker',
      art: '/images/tools/flashcard.jpeg',
      comingSoon: true,
    });
    expect(card.className).toContain('illustrated');
    expect(card.firstElementChild?.className).toContain('scene');
    expect(card.firstElementChild?.className).not.toContain('sceneMark');
  });
});
