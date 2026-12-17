import { createElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  availableTools,
  buildToolCards,
  categoryOf,
  filterByCategory,
  groupToolCards,
  searchTools,
  toolFraming,
  TOOL_CATALOGUE,
} from './catalogue';
import type { ToolCardModel } from './catalogue';
import { allowanceNote } from './allowance';
import { listFeatures } from '../registry';
import { ToolCard } from './components/ToolCard';
import { ToolsAndGamesView } from './pages/ToolsAndGamesPage';

function card(overrides: Partial<ToolCardModel> = {}): ToolCardModel {
  return {
    key: 'word-quest',
    title: 'Word Quest',
    tagline: 'Learn vocabulary without feeling like revision.',
    blurb: 'Learn vocabulary without it feeling like revision.',
    tags: ['English', 'All Levels'],
    action: 'Play Now',
    icon: 'play',
    group: 'play',
    category: 'games',
    path: '/word-quest',
    enabled: false,
    comingSoon: true,
    lockedByPlan: false,
    unlockedBy: [],
    ...overrides,
  };
}

describe('tools hub catalogue', () => {
  it('puts every tool in one of the four sections the hub shows', () => {
    const cards = buildToolCards({});
    const groups = groupToolCards(cards);
    expect(groups.map((group) => group.id)).toEqual(['create', 'revise', 'plan', 'games']);
    expect(groups.map((group) => group.label)).toEqual(['Create', 'Revise & Test', 'Plan', 'Play']);
    expect(cards.every((tool) => tool.blurb && tool.tags.length > 0 && tool.action && tool.art)).toBe(true);
    const keys = groups.flatMap((group) => group.cards.map((tool) => tool.key));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('keeps Flashcards in Create beside Worksheet Builder (#932)', () => {
    // Registrations override the catalogue, so check with the real ones merged in.
    const create = groupToolCards(buildToolCards({}, listFeatures())).find((group) => group.id === 'create');
    expect(create?.cards.map((tool) => tool.key)).toEqual(['worksheet-builder', 'flashcards']);
  });

  it('reads the hub tools the way the client wrote them', () => {
    const cards = buildToolCards({});
    const find = (key: string) => cards.find((tool) => tool.key === key);
    expect(find('worksheet-builder')?.blurb).toBe('Create custom worksheets for any topic, any level.');
    // The deck's own words on the card and its button (#236).
    expect(find('worksheet-builder')?.tags).toEqual(['Any Subject', 'Any Level']);
    expect(find('worksheet-builder')?.action).toBe('Build a worksheet');
    expect(find('test-me')?.action).toBe('Start the timer');
    expect(find('revision-roulette')?.action).toBe('Spin the wheel');
    expect(find('revision-roulette')?.blurb).toContain('Let chance decide');
    expect(find('revision-roulette')?.tags).toContain('GCSE');
    // MegaMind and BuzzOff in place of Beat the Monster and Quiz Battle (#1210).
    expect(find('megamind')).toMatchObject({ title: 'MegaMind', action: 'Play Now', art: '/images/tools/megamind.jpeg', comingSoon: true });
    expect(find('megamind')?.tags).toEqual(['Maths', 'Single Player']);
    expect(find('buzz-off')).toMatchObject({ title: 'BuzzOff', action: 'Play Now', art: '/images/tools/buzz-off.jpeg', comingSoon: true });
    expect(find('buzz-off')?.tags).toEqual(['English', 'Multiplayer']);
    // Daily Quiz and What Should I Revise stay off the hub until they ship (#582).
    expect(find('daily-challenge')).toBeUndefined();
    expect(find('revise-now')).toBeUndefined();
    expect(find('lesson-studio')?.title).toBe('LessonStudio');
    expect(find('grade-calculator')?.title).toBe('Grade Target');
    expect(find('grade-calculator')?.art).toBe('/images/tools/grade-target.jpeg');
    // The last two games (#1190).
    expect(find('suspect')).toMatchObject({ title: 'Suspect!', art: '/images/tools/suspect.jpeg', comingSoon: true });
    expect(find('word-shift')).toMatchObject({ title: 'Word Shift', art: '/images/tools/word-shift.jpeg', comingSoon: true });
    expect(find('quiz-creator')).toBeUndefined();
    // Hub cards with photographs stack like Worksheet Builder, not the SVG placeholder tile (#580).
    for (const key of [
      'worksheet-builder',
      'test-me',
      'revision-roulette',
      'exam-plan',
      'flashcards',
      'megamind',
      'buzz-off',
      'lesson-studio',
      'grade-calculator',
      'ai-tutor',
    ]) {
      expect(find(key)?.art).toMatch(/^\/images\/tools\//);
      expect(find(key)?.art).not.toMatch(/\.svg$/);
    }
  });

  it('shows the client’s cards in each section, and none of the tools taken off the page (#1168)', () => {
    const groups = groupToolCards(buildToolCards({}, listFeatures()));
    const keys = (id: string) => groups.find((group) => group.id === id)?.cards.map((tool) => tool.key);
    expect(keys('create')).toEqual(['worksheet-builder', 'flashcards']);
    expect(keys('revise')).toEqual(['test-me', 'revision-roulette', 'grade-calculator', 'ai-tutor']);
    expect(keys('plan')).toEqual(['exam-plan', 'lesson-studio']);
    expect(keys('games')).toEqual(['megamind', 'buzz-off', 'suspect', 'word-shift']);
    const cards = buildToolCards({}, listFeatures());
    for (const gone of ['mistake-bank', 'gcse-past-papers', 'timetable', 'parent-brief', 'riddles', 'word-quest', 'beat-the-monster', 'quiz-battle']) {
      expect(cards.find((tool) => tool.key === gone)).toBeUndefined();
    }
    for (const word of ['mistake', 'riddle', 'word quest', 'past paper', 'tutor session', 'weekly brief', 'monster', 'quiz battle']) {
      expect(searchTools(cards, word)).toEqual([]);
    }
  });

  it('opens a tool with nested pages at its own address, not its route pattern', () => {
    const studio = buildToolCards({ 'lesson-studio': { enabled: true } }, listFeatures()).find((c) => c.key === 'lesson-studio');
    expect(studio?.path).toBe('/lesson-studio');
  });

  it('sorts a group into the filter it belongs to', () => {
    expect(categoryOf('create')).toBe('create');
    expect(categoryOf('test')).toBe('revise');
    expect(categoryOf('discover')).toBe('revise');
    expect(categoryOf('play')).toBe('games');
    expect(categoryOf(undefined)).toBe('revise');
  });

  it('marks disabled tools as coming soon even when the catalogue says ready', () => {
    const cards = buildToolCards({ 'worksheet-builder': { enabled: false }, 'test-me': { enabled: true } });
    expect(cards.find((tool) => tool.key === 'worksheet-builder')?.comingSoon).toBe(true);
    expect(cards.find((tool) => tool.key === 'test-me')?.comingSoon).toBe(false);
  });

  it('locks a live tool the viewer’s plan does not include, and says what unlocks it', () => {
    const flags = {
      'worksheet-builder': { enabled: true },
      'test-me': { enabled: true, plans: ['full-access', 'family-access'] },
    };
    const forFree = buildToolCards(flags, [], { plan: undefined, planKnown: true });
    const free = forFree.find((tool) => tool.key === 'test-me');
    expect(free?.comingSoon).toBe(false);
    expect(free?.lockedByPlan).toBe(true);
    expect(free?.unlockedBy).toEqual(['full-access', 'family-access']);
    // The Worksheet Builder is tiered by its free allowance, not by a plan, so it stays open.
    expect(forFree.find((tool) => tool.key === 'worksheet-builder')?.lockedByPlan).toBe(false);

    const paid = buildToolCards(flags, [], { plan: 'family-access', planKnown: true });
    expect(paid.find((tool) => tool.key === 'test-me')?.lockedByPlan).toBe(false);

    // A plan that is not one of the two listed does not reach it either (#560).
    const teacher = buildToolCards(flags, [], { plan: 'teacher-individual', planKnown: true });
    expect(teacher.find((tool) => tool.key === 'test-me')?.lockedByPlan).toBe(true);
  });

  it('locks nothing until the plan is known', () => {
    const flags = { 'test-me': { enabled: true, plans: ['full-access'] } };
    const waiting = buildToolCards(flags, [], { planKnown: false });
    expect(waiting.find((tool) => tool.key === 'test-me')?.lockedByPlan).toBe(false);
  });

  it('a locked tool is not one of the tools available today', () => {
    const cards = [
      card({ key: 'a', enabled: true, comingSoon: false }),
      card({ key: 'b', enabled: true, comingSoon: false, lockedByPlan: true, unlockedBy: ['full-access'] }),
      card({ key: 'c' }),
    ];
    expect(availableTools(cards).map((tool) => tool.key)).toEqual(['a']);
  });

  it('searches what a learner would type, and filters by kind', () => {
    const cards = buildToolCards({});
    expect(searchTools(cards, 'worksheet').map((tool) => tool.key)).toContain('worksheet-builder');
    expect(searchTools(cards, 'tutor').map((tool) => tool.key)).toEqual(['ai-tutor']);
    expect(searchTools(cards, 'GCSE').map((tool) => tool.key)).toContain('exam-plan');
    expect(searchTools(cards, '   ')).toHaveLength(cards.length);
    expect(searchTools(cards, 'nothing here at all')).toHaveLength(0);

    const games = filterByCategory(cards, 'games');
    expect(games.length).toBeGreaterThan(0);
    expect(games.every((tool) => tool.category === 'games')).toBe(true);
    expect(filterByCategory(cards, 'all')).toHaveLength(cards.length);
  });

  it('uses parent and teacher framing', () => {
    expect(toolFraming('parent').eyebrow).toBe('For your child');
    expect(toolFraming('teacher').assignHint).toBe(true);
    expect(toolFraming().eyebrow).toBe('Your learning toolkit');
    expect(toolFraming().lead).toContain('Create, plan, practise and play');
  });
});

describe('ToolCard', () => {
  it('does not render a link for coming-soon tools', () => {
    const html = renderToStaticMarkup(
      createElement(MemoryRouter, null, createElement(ToolCard, { tool: card() })),
    );
    expect(html).not.toContain('href=');
    expect(html).toContain('Coming soon');
    expect(html).toContain('<h3');
    expect(html).toContain('English');
  });

  it('names enabled links after the tool and shows its action', () => {
    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(ToolCard, {
          tool: card({
            key: 'test-me',
            title: 'Test Me in 5',
            blurb: 'Short, sharp questions to test what you know.',
            action: 'Start Now',
            category: 'revise',
            group: 'test',
            path: '/test-me',
            enabled: true,
            comingSoon: false,
          }),
        }),
      ),
    );
    expect(html).toContain('href="/test-me"');
    expect(html).toContain('aria-label="Open Test Me in 5"');
    expect(html).toContain('Start Now');
    expect(html).not.toContain('Coming soon');
  });
});

describe('ToolsAndGamesView', () => {
  it('keeps heading order h1 then section h2s then card h3s', () => {
    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(ToolsAndGamesView, { flags: {}, role: 'parent' }),
      ),
    );
    expect(html).toContain('For your child');
    const h1 = html.indexOf('<h1');
    const h2 = html.indexOf('<h2');
    const h3 = html.indexOf('<h3');
    expect(h1).toBeGreaterThan(-1);
    expect(h2).toBeGreaterThan(h1);
    expect(h3).toBeGreaterThan(h2);
    expect(html).toContain('id="group-create"');
  });

  it('lists each tool once, in its section, with no Available now row', () => {
    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(ToolsAndGamesView, { flags: { 'worksheet-builder': { enabled: true } } }),
      ),
    );
    expect(html).not.toContain('Available now');
    expect(html).not.toContain('Start using these tools today.');
    expect(html).toContain('href="/worksheets"');
    expect(html.match(/Open Worksheet Builder/g)?.length ?? 0).toBe(1);
  });

  it('offers the plan on a tool the viewer cannot open, and the tool on one they can', () => {
    const flags = {
      'worksheet-builder': { enabled: true },
      'test-me': { enabled: true, plans: ['full-access'] },
    };
    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(ToolsAndGamesView, { flags, viewer: { planKnown: true } }),
      ),
    );
    expect(html).toContain('href="/worksheets"');
    expect(html).not.toContain('href="/test-me"');
    expect(html).toContain('Unlock Test Me in 5 with the Full Access plan');
    expect(html).toContain('Included in Full Access');

    const paid = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(ToolsAndGamesView, { flags, viewer: { plan: 'full-access', planKnown: true } }),
      ),
    );
    expect(paid).toContain('href="/test-me"');
    expect(paid).not.toContain('Unlock this tool');
  });

  it('shows the hero, the filters and the more-to-explore footer', () => {
    const html = renderToStaticMarkup(
      createElement(MemoryRouter, null, createElement(ToolsAndGamesView, { flags: {} })),
    );
    for (const benefit of ['Save time', 'Study smarter', 'Make learning fun', 'Achieve more']) {
      expect(html).toContain(benefit);
    }
    for (const filter of ['All', 'Create', 'Plan', 'Revise', 'Games']) {
      expect(html).toContain(`>${filter}</button>`);
    }
    expect(html).toContain('/images/tools/main-tool-banner.png');
    expect(html).toContain('are on the way!');
    expect(html).toContain('moreAccentTools');
    expect(html).toContain('Suggest a tool or game');
  });
});

describe('the free allowance, not a lock (#563)', () => {
  it('counts down the free worksheets, and says so when they are gone', () => {
    expect(allowanceNote(3)).toBe('3 free worksheets left this month');
    expect(allowanceNote(1)).toBe('1 free worksheet left this month');
    expect(allowanceNote(0)).toBe('No free worksheets left this month');
  });

  it('does not call a paid allowance free (#600)', () => {
    // Family Access gets 50 a month and pays for them; "50 free" told that customer they were
    // paying for nothing.
    expect(allowanceNote(50, true)).toBe('50 worksheets left this month');
    expect(allowanceNote(1, true)).toBe('1 worksheet left this month');
    expect(allowanceNote(0, true)).toBe('No worksheets left this month');
    expect(allowanceNote(null, true)).toBeUndefined();
  });

  it('says nothing on a plan with no cap', () => {
    expect(allowanceNote(null)).toBeUndefined();
  });

  it('puts the count on the Worksheet Builder card and nowhere else', () => {
    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(ToolsAndGamesView, {
          flags: { 'worksheet-builder': { enabled: true }, 'test-me': { enabled: true } },
          viewer: { planKnown: true },
          freeWorksheets: 2,
        }),
      ),
    );
    expect(html.match(/2 free worksheets left this month/g)?.length ?? 0).toBe(1);
  });
});

describe('a card goes where the tool actually is (#277)', () => {
  /**
   * A tool card links to its first catalogue route. The screens themselves are registered
   * separately, in the feature's own `index.ts`. Revision Roulette's catalogue said
   * `/revision-roulette` while its pages were registered at `/roulette`, so the card opened a
   * route whose element is `null` — an empty page, for a tool that worked fine.
   */
  it('every live tool has a registered route for the path its card links to', () => {
    const registered = new Set(listFeatures().flatMap((f) => f.routes.map((r) => r.path.replace(/\/\*$/, ''))));
    const missing = TOOL_CATALOGUE.filter((tool) => tool.status === 'ready')
      .map((tool) => ({ key: tool.key, path: tool.routes[0]?.path }))
      .filter((tool) => tool.path && !registered.has(tool.path));

    expect(missing, `no page is registered at: ${missing.map((t) => `${t.key} → ${t.path}`).join(', ')}`)
      .toEqual([]);
  });

  it('sends Revision Roulette to the wheel', () => {
    const roulette = TOOL_CATALOGUE.find((tool) => tool.key === 'revision-roulette');
    expect(roulette?.routes[0]?.path).toBe('/roulette');
  });
});
