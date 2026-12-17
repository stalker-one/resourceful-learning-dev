import { http, HttpResponse } from 'msw';
import { api } from '../../../mock/apiPath';
import type { AssistantCard, ChatInput, ChatReply } from '../api';

/** A few real-looking results for mock mode (#1254); the live server searches the whole site. */
const CARDS: AssistantCard[] = [
  {
    id: 'topic:photosynthesis',
    kind: 'topic',
    title: 'Photosynthesis',
    subtitle: 'Science · Year 7 (KS3)',
    href: '/skill-quest/topic/photosynthesis',
    imageUrl: '/art/banners/skill-quest-exam.jpg',
    links: [
      { label: 'Video', href: '/skill-quest/topic/photosynthesis?section=video' },
      { label: 'Slides', href: '/skill-quest/topic/photosynthesis?section=slides' },
      { label: 'Practice', href: '/skill-quest/topic/photosynthesis?section=worksheet' },
      { label: 'Quiz', href: '/skill-quest/topic/photosynthesis?section=quizzes' },
    ],
    note: null,
  },
  {
    id: 'papers:maths',
    kind: 'past-paper',
    title: 'AQA GCSE Maths past papers',
    subtitle: '24 papers with mark schemes',
    href: '/past-papers?subject=maths&board=AQA',
    imageUrl: '',
    links: [],
    note: null,
  },
];

export function mockReply(input: ChatInput): ChatReply {
  const text = input.message.toLowerCase();
  const year = input.yearGroup ?? (/year\s*(\d+)/.exec(text)?.[1] ? `Year ${/year\s*(\d+)/.exec(text)![1]}` : null);
  const young = input.style === 'young';
  if (/photo|fotos|plants/.test(text)) {
    const card = { ...CARDS[0]!, note: year && year !== 'Year 7' ? `This topic is in Year 7, but it's perfect for what you're learning in ${year}.` : null };
    return {
      reply: young ? 'Yay, I found it! 🎉 Tap the card to start.' : 'Got you 👌 This one covers it nicely.',
      cards: [card],
      followUp: null,
      offerRequest: false,
      suggestions: ['Animal and plant cells', 'A quiz on this', 'Flashcards'],
      source: 'model',
    };
  }
  if (/what should|bored|not sure|what can/.test(text)) {
    return {
      reply: young ? 'Ooh, so many fun things to do! 😃' : 'Good question! 😄 What are you in the mood for?',
      cards: [],
      followUp: null,
      offerRequest: false,
      suggestions: [],
      showMenu: true,
      source: 'model',
    };
  }
  if (/answer|what did|what does|witches/.test(text)) {
    return {
      reply: "Great question! 👏 I won't give you the exact answer, but here's how to find it and remember it easily:",
      cards: [],
      followUp: null,
      offerRequest: false,
      suggestions: ['Key quotes', 'Character focus'],
      steps: ['Go to Act 1, Scene 3 in the play text', 'Look for the witches’ short chant at the start', 'Notice what they say about meeting Macbeth'],
      tip: 'It’s a short, repeated chant, so it’s easy to spot!',
      source: 'model',
    };
  }
  if (/paper|exam/.test(text)) {
    return { reply: 'Found them! Tap the card to see the papers.', cards: [CARDS[1]!], followUp: null, offerRequest: false, suggestions: [], source: 'model' };
  }
  const tool = input.tools.find((t) => text.includes(t.title.toLowerCase().split(' ')[0]!));
  if (tool) {
    return {
      reply: `Here you go! ${tool.title} is ready when you are.`,
      cards: [{ id: `tool:${tool.key}`, kind: 'tool', title: tool.title, subtitle: tool.blurb, href: tool.path, imageUrl: '', links: [], note: null }],
      followUp: null,
      offerRequest: false,
      suggestions: [],
      source: 'model',
    };
  }
  return {
    reply: "I couldn't find that on RL yet.",
    cards: [],
    followUp: 'Which subject is it for?',
    offerRequest: true,
    suggestions: ['Find a topic', 'Past papers'],
    source: 'model',
  };
}

export const learningAssistantHandlers = [
  http.post(api('/api/assistant/chat'), async ({ request }) => HttpResponse.json(mockReply((await request.json()) as ChatInput))),
  http.post(api('/api/assistant/requests'), () => HttpResponse.json({ ok: true }, { status: 201 })),
  http.get(api('/api/admin/assistant/requests'), () =>
    HttpResponse.json({
      requests: [
        { id: 'r1', text: 'Quantum physics', query: 'quantum', role: 'student', yearGroup: 'Year 9', page: '/skill-quest', status: 'new', createdAt: new Date().toISOString() },
      ],
    }),
  ),
  http.patch(api('/api/admin/assistant/requests/:id'), async ({ params, request }) =>
    HttpResponse.json({ id: params.id, ...((await request.json()) as object) }),
  ),
];
