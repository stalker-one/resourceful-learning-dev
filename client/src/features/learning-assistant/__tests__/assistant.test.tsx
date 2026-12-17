/** @vitest-environment jsdom */
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../../mock/apiPath';
import { server } from '../../../test/msw/server';
import { LearningAssistant } from '../components/LearningAssistant';
import type { AssistantTool, ChatInput } from '../api';

// The learner's year decides how Riley talks: KS1/KS2 or KS3/KS4.
const profile = vi.hoisted(() => ({ year: '' }));
vi.mock('../../../utils/profile.js', () => ({ getProfile: () => ({ yearGroupName: profile.year }) }));

const TOOLS: AssistantTool[] = [
  { key: 'flashcards', title: 'Smart Flashcards', blurb: 'Revise with cards', path: '/flashcards', tags: [] },
  { key: 'test-me', title: 'Test Me in 5', blurb: '5 minutes? See what you know.', path: '/test-me', tags: [] },
];

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  profile.year = '';
});

afterEach(() => cleanup());

function renderAssistant() {
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <LearningAssistant tools={TOOLS} />
    </MemoryRouter>,
  );
  return user;
}

async function open(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Ask Riley, the RL Learning Assistant' }));
  return screen.getByRole('dialog', { name: 'Ask Riley' });
}

describe('Ask Riley, the RL Learning Assistant (#1254)', () => {
  it('opens from the badge, greets, and minimises back to it', async () => {
    const user = renderAssistant();
    const panel = await open(user);
    expect(within(panel).getByRole('heading', { name: /Ask Riley/ })).toBeInTheDocument();
    expect(within(panel).getByText('What would you like to do?')).toBeInTheDocument();
    // No tabs and no chip row: just three starters before the chat begins.
    expect(within(panel).queryByRole('navigation')).toBeNull();
    expect(within(within(panel).getByRole('group', { name: 'What would you like to do?' })).getAllByRole('button')).toHaveLength(3);
    expect(within(panel).getByRole('textbox', { name: 'Ask Riley' })).toHaveFocus();
    await user.click(within(panel).getByRole('button', { name: 'Minimise' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'Ask Riley, the RL Learning Assistant' })).toBeInTheDocument();
  });

  it('can never be dismissed, and keeps its open state and chat across pages', async () => {
    let user = renderAssistant();
    expect(screen.queryByRole('button', { name: /Tuck|Hide|Close/ })).toBeNull();
    const panel = await open(user);
    await user.click(within(panel).getByRole('button', { name: 'Make bigger' }));
    await user.type(within(panel).getByRole('textbox', { name: 'Ask Riley' }), 'past papers{Enter}');
    expect(await within(panel).findByText(/Found them!/)).toBeInTheDocument();

    // A new page: Riley is still open, still bigger, and the chat is all there.
    cleanup();
    user = renderAssistant();
    const again = screen.getByRole('dialog', { name: 'Ask Riley' });
    expect(within(again).getByRole('button', { name: 'Make smaller' })).toBeInTheDocument();
    expect(within(again).getByText(/Found them!/)).toBeInTheDocument();
    expect(within(again).queryByRole('group', { name: 'What would you like to do?' })).toBeNull();

    // Minimised stays minimised, and minimising keeps the chat.
    await user.click(within(again).getByRole('button', { name: 'Minimise' }));
    cleanup();
    user = renderAssistant();
    expect(screen.queryByRole('dialog')).toBeNull();
    const back = await open(user);
    expect(within(back).getByText(/Found them!/)).toBeInTheDocument();
  });

  it('talks to KS1/KS2 and KS3/KS4 differently', async () => {
    profile.year = 'Year 3';
    const young = await open(renderAssistant());
    const menu = within(young).getByRole('group', { name: 'What would you like to do?' });
    for (const tile of [/Find a Topic/, /Play a Game/, /Get Help/]) {
      expect(within(menu).getByRole('button', { name: tile })).toBeInTheDocument();
    }
    cleanup();
    sessionStorage.clear();

    profile.year = 'Year 10';
    let sent: ChatInput | null = null;
    server.use(
      http.post(api('/api/assistant/chat'), async ({ request }) => {
        sent = (await request.json()) as ChatInput;
        return HttpResponse.json({ reply: 'Got you 👌', cards: [], followUp: null, offerRequest: false, suggestions: [], source: 'model' });
      }),
    );
    const user = renderAssistant();
    const older = await open(user);
    await user.click(within(older).getByRole('button', { name: /Study Plan/ }));
    expect(await within(older).findByText('Got you 👌')).toBeInTheDocument();
    expect(sent).toMatchObject({ style: 'older', yearGroup: 'Year 10', message: 'Help me plan my revision' });
  });

  it('shows how to find an answer, a tip and the menu, never the answer itself', async () => {
    server.use(
      http.post(api('/api/assistant/chat'), () =>
        HttpResponse.json({
          reply: "Great question! I won't give you the answer, but here's how to find it.",
          cards: [],
          followUp: null,
          offerRequest: false,
          suggestions: [],
          steps: ['Go to Act 1, Scene 3', 'Find the witches’ chant'],
          tip: 'It’s short and repeated.',
          showMenu: true,
          source: 'model',
        }),
      ),
    );
    const user = renderAssistant();
    const panel = await open(user);
    await user.type(within(panel).getByRole('textbox', { name: 'Ask Riley' }), 'what do the witches say{Enter}');
    expect(await within(panel).findByText('How to find the answer')).toBeInTheDocument();
    expect(within(panel).getByText('Go to Act 1, Scene 3')).toBeInTheDocument();
    expect(within(panel).getByText('It’s short and repeated.')).toBeInTheDocument();
    // Once the chat has begun only the reply's own menu shows, not the opening one too.
    expect(within(panel).getAllByRole('group', { name: 'What would you like to do?' })).toHaveLength(1);
  });

  it('answers with real cards that link to the topic and its parts, and a word about the year', async () => {
    let sent: ChatInput | null = null;
    server.use(
      http.post(api('/api/assistant/chat'), async ({ request }) => {
        sent = (await request.json()) as ChatInput;
        return HttpResponse.json({
          reply: "Great! I've found the best match for you.",
          cards: [
            {
              id: 'topic:t1',
              kind: 'topic',
              title: 'Photosynthesis',
              subtitle: 'Science · Year 7 (KS3)',
              href: '/skill-quest/topic/t1',
              imageUrl: '',
              links: [{ label: 'Quiz', href: '/skill-quest/topic/t1?section=quizzes' }],
              state: { gradeId: 'g7' },
              note: "This topic is in Year 7, but it's perfect for what you're learning in Year 8.",
            },
          ],
          followUp: null,
          offerRequest: false,
          suggestions: [],
          source: 'model',
        });
      }),
    );
    const user = renderAssistant();
    const panel = await open(user);
    await user.type(within(panel).getByRole('textbox', { name: 'Ask Riley' }), "I'm in Year 8 and learning about photosynthesis{Enter}");

    expect(await within(panel).findByText("Great! I've found the best match for you.")).toBeInTheDocument();
    expect(within(panel).getByRole('link', { name: /^Photosynthesis/ })).toHaveAttribute('href', '/skill-quest/topic/t1');
    expect(within(panel).getByRole('link', { name: 'Quiz: Photosynthesis' })).toHaveAttribute('href', '/skill-quest/topic/t1?section=quizzes');
    expect(within(panel).getByText(/perfect for what you're learning in Year 8/)).toBeInTheDocument();
    expect(sent).toMatchObject({ category: 'all', message: "I'm in Year 8 and learning about photosynthesis" });
    expect(sent!.tools.map((t) => t.key)).toEqual(['flashcards', 'test-me']);
  });

  it('offers taps to reply with under its latest message only', async () => {
    server.use(
      http.post(api('/api/assistant/chat'), () =>
        HttpResponse.json({ reply: 'No worries, we all get stuck!', cards: [], followUp: null, offerRequest: false, suggestions: ['Past papers', 'Study packs'], source: 'model' }),
      ),
    );
    const user = renderAssistant();
    const panel = await open(user);
    await user.type(within(panel).getByRole('textbox', { name: 'Ask Riley' }), 'im stuck{Enter}');
    const options = await within(panel).findByRole('group', { name: 'Reply with' });
    expect(within(options).getAllByRole('button').map((b) => b.textContent)).toEqual(['Past papers', 'Study packs']);
    await user.click(within(options).getByRole('button', { name: 'Past papers' }));
    expect(await within(panel).findAllByText('No worries, we all get stuck!')).toHaveLength(2);
    expect(within(panel).getAllByRole('group', { name: 'Reply with' })).toHaveLength(1);
  });

  it('offers to request a topic it cannot find', async () => {
    let requested: Record<string, unknown> | null = null;
    server.use(
      http.post(api('/api/assistant/requests'), async ({ request }) => {
        requested = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json({ ok: true }, { status: 201 });
      }),
    );
    const user = renderAssistant();
    const panel = await open(user);
    await user.type(within(panel).getByRole('textbox', { name: 'Ask Riley' }), 'quantum chromodynamics{Enter}');
    expect(await within(panel).findByText('Which subject is it for?')).toBeInTheDocument();
    await user.click(within(panel).getByRole('button', { name: 'Request this topic' }));
    await user.click(within(panel).getByRole('button', { name: 'Send request' }));
    expect(await within(panel).findByText(/passed your request to the RL team/)).toBeInTheDocument();
    expect(requested).toMatchObject({ text: 'quantum chromodynamics', query: 'quantum chromodynamics', page: '/' });
  });

  it('speaks to a parent or a teacher as that person', async () => {
    const parentUser = userEvent.setup();
    render(
      <MemoryRouter>
        <LearningAssistant tools={TOOLS} role="parent" />
      </MemoryRouter>,
    );
    const parent = await open(parentUser);
    expect(within(parent).getByText('Find topics, papers and English texts for your child.')).toBeInTheDocument();
    const parentMenu = within(parent).getByRole('group', { name: 'What would you like to do?' });
    expect(within(parentMenu).getByRole('button', { name: /Find a topic/ })).toBeInTheDocument();
    expect(within(parentMenu).queryByRole('button', { name: /Study Plan|Play a Game/ })).toBeNull();
    cleanup();
    sessionStorage.clear();

    const teacherUser = userEvent.setup();
    render(
      <MemoryRouter>
        <LearningAssistant tools={TOOLS} role="teacher" />
      </MemoryRouter>,
    );
    const teacher = await open(teacherUser);
    expect(within(teacher).getByText('Find topics, papers and English texts for your class.')).toBeInTheDocument();
    expect(within(teacher).queryByRole('button', { name: /Study Plan/ })).toBeNull();
  });

  it('says so kindly when it cannot connect', async () => {
    server.use(http.post(api('/api/assistant/chat'), () => HttpResponse.json({ code: 'X', message: 'down' }, { status: 500 })));
    const user = renderAssistant();
    const panel = await open(user);
    await user.click(within(panel).getByRole('button', { name: /Exam Help/ }));
    expect(await within(panel).findByText(/couldn't connect just now/)).toBeInTheDocument();
  });

});
