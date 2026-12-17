import { apiRequest } from '../../core/api';

/** The RL Learning Assistant's API (#1254, docs/tools/learning-assistant.md). */

export type AssistantCategory = 'all' | 'topics' | 'resources' | 'tools' | 'help';
export type CardKind = 'topic' | 'pack' | 'past-paper' | 'english' | 'tool' | 'help';
/** How Riley talks and looks: `young` for KS1/KS2 (ages 5–11), `older` for KS3/KS4 (ages 11–16). */
export type RileyStyle = 'young' | 'older';
export type CardLink = { label: 'Video' | 'Slides' | 'Practice' | 'Quiz'; href: string };

/** Something that exists on RL, found by the server's search; never invented. */
export type AssistantCard = {
  id: string;
  kind: CardKind;
  title: string;
  subtitle: string;
  href: string;
  imageUrl: string;
  links: CardLink[];
  /** Router state for a Skill Quest topic. */
  state?: Record<string, string>;
  /** Riley's Tip: "This topic is in Year 7, but it's perfect for what you're learning in Year 8." */
  note: string | null;
};

export type ChatReply = {
  reply: string;
  cards: AssistantCard[];
  followUp: string | null;
  offerRequest: boolean;
  suggestions: string[];
  /** "How to find the answer" for a homework question: steps, never the answer. */
  steps?: string[];
  /** Riley's Tip: one encouraging sentence. */
  tip?: string | null;
  /** An open question ("what should I do?"): show Riley's menu. */
  showMenu?: boolean;
  source: 'model' | 'search';
};

/** A tool switched on for this visitor, as the Tools & Games hub shows it. */
export type AssistantTool = { key: string; title: string; blurb: string; path: string; tags: string[]; art?: string };

export type ChatInput = {
  message: string;
  category: AssistantCategory;
  history: { role: 'user' | 'assistant'; text: string }[];
  yearGroup?: string | null;
  style?: RileyStyle | null;
  tools: AssistantTool[];
};

export const sendChat = (input: ChatInput) =>
  apiRequest<ChatReply>('/api/assistant/chat', {
    method: 'POST',
    // `art` is for the panel's own cards; the server does not need it.
    body: JSON.stringify({ ...input, tools: input.tools.map(({ art: _art, ...tool }) => tool) }),
  });

export const requestTopic = (input: { text: string; query: string; yearGroup: string; page: string }) =>
  apiRequest<{ ok: true }>('/api/assistant/requests', { method: 'POST', body: JSON.stringify(input) });

export type TopicRequest = {
  id: string;
  text: string;
  query: string;
  role: string;
  yearGroup: string;
  page: string;
  status: 'new' | 'done';
  createdAt: string | null;
};

export async function listTopicRequests(): Promise<TopicRequest[]> {
  const body = await apiRequest<{ requests?: TopicRequest[] }>('/api/admin/assistant/requests');
  return Array.isArray(body?.requests) ? body.requests : [];
}

export const setTopicRequestStatus = (id: string, status: 'new' | 'done') =>
  apiRequest<{ id: string; status: string }>(`/api/admin/assistant/requests/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
