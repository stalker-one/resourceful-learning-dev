/**
 * One turn of the Learning Assistant (#1254).
 *
 *  1. Search everything on the site (and the tools the client says are on) for the message.
 *  2. The engine words a short, friendly reply and picks from those results only. When none fit,
 *     it may suggest better words ("how plants make food" → "photosynthesis") and the site
 *     searches once more.
 *  3. Cards are built here from the index, never from the model: a link is always real.
 *
 * With no engine, or when it fails, the search results are answered plainly, so the assistant
 * still finds things.
 *
 * A first message ("past papers", "fractions") is asked by many people in the same words, so its
 * model answer is kept for a few minutes and reused. A message with history is never cached: it
 * depends on the conversation.
 */

import { createHash } from 'node:crypto';
import type { Cache } from '../../core/cache/index.js';
import type { EngineGateway, EngineUserContext } from '../../core/engineGateway/index.js';
import { logger } from '../../core/logger/index.js';
import { siteIndex } from './catalogue.js';
import {
  indexEntries,
  normalise,
  queryWords,
  search,
  yearIn,
  type Category,
  type Entry,
  type EntryLink,
  type Hit,
  type Indexed,
} from './search.js';

export const REPLY_PATH = '/tools/learning-assistant/reply';
/** Candidates the model is shown; enough to choose from, small enough to be quick. */
const CANDIDATES = 12;
/** Cards in one answer. */
const MAX_CARDS = 4;
const ENGINE_TIMEOUT_MS = 12_000;
/** How long a first message's model answer is reused. */
export const REPLY_CACHE_TTL_S = 10 * 60;

export type ToolInput = { key: string; title: string; blurb: string; path: string; tags: string[] };
/** How Riley talks: `young` for KS1/KS2 (ages 5–11), `older` for KS3/KS4 (ages 11–16). */
export type Style = 'young' | 'older';
export type Turn = { role: 'user' | 'assistant'; text: string };

export type ChatInput = {
  message: string;
  category: Category;
  history: Turn[];
  yearGroup?: string | null;
  style?: Style | null;
  tools: ToolInput[];
};

export type Card = {
  id: string;
  kind: Entry['kind'];
  title: string;
  subtitle: string;
  href: string;
  imageUrl: string;
  links: EntryLink[];
  state?: Record<string, string>;
  /** Riley's Tip: "This topic is in Year 7, but it's perfect revision for Year 9!" */
  note: string | null;
};

export type ChatOutput = {
  reply: string;
  cards: Card[];
  followUp: string | null;
  offerRequest: boolean;
  suggestions: string[];
  /** "How to find the answer" for a homework question: steps, never the answer. */
  steps: string[];
  /** Riley's Tip, one encouraging sentence. */
  tip: string | null;
  /** An open question ("what should I do?"): the panel shows Riley's menu. */
  showMenu: boolean;
  /** `model` when the engine wrote the reply, `search` when it was answered without it. */
  source: 'model' | 'search';
};

type EngineReply = {
  reply: string;
  picks: string[];
  searchTerms: string[];
  followUp: string | null;
  offerRequest: boolean;
  suggestions: string[];
  steps?: string[];
  tip?: string | null;
  showMenu?: boolean;
};

export const DEFAULT_SUGGESTIONS = ['Find a topic', 'Past papers', 'Revision tool', 'A game'];

function toolEntries(tools: ToolInput[]): Entry[] {
  return tools.map((t) => ({
    id: `tool:${t.key}`,
    kind: 'tool' as const,
    title: t.title,
    subtitle: t.blurb,
    subject: '',
    yearGroup: '',
    keyStage: '',
    href: t.path,
    imageUrl: '',
    links: [],
    keywords: `tool tools ${t.tags.join(' ')} ${/game|play/i.test(`${t.title} ${t.tags.join(' ')}`) ? 'game games play' : ''}`,
  }));
}

/** Reception to Year 6 is KS1/KS2; Year 7 and up is KS3/KS4 (and older); otherwise unknown. */
export function styleOf(year: string | null | undefined): Style | null {
  const text = (year ?? '').toLowerCase();
  if (/reception|nursery|eyfs|early years|ks\s*[12]\b|key stage [12]\b/.test(text)) return 'young';
  const n = /year\s*(\d{1,2})/.exec(text);
  if (n) return Number(n[1]) <= 6 ? 'young' : 'older';
  if (/ks\s*[345]\b|key stage [345]\b|gcse|a[ -]?level/.test(text)) return 'older';
  return null;
}

/** One of a few ways to say something, so Riley never sounds like a recording. */
function oneOf(lines: string[], random: () => number = Math.random): string {
  return lines[Math.floor(random() * lines.length)] ?? lines[0]!;
}

/** A topic in another year, said kindly: schools teach topics in different orders. */
function yearNote(entry: Entry, learnerYear: string | null): string | null {
  if (entry.kind !== 'topic' || !learnerYear || !entry.yearGroup) return null;
  if (entry.yearGroup.toLowerCase() === learnerYear.toLowerCase()) return null;
  return `This topic is in ${entry.yearGroup}, but it's perfect for what you're learning in ${learnerYear}.`;
}

function toCard(entry: Entry, learnerYear: string | null): Card {
  return {
    id: entry.id,
    kind: entry.kind,
    title: entry.title,
    subtitle: entry.subtitle,
    href: entry.href,
    imageUrl: entry.imageUrl,
    links: entry.links,
    ...(entry.state ? { state: entry.state } : {}),
    note: yearNote(entry, learnerYear),
  };
}

function searchAll(index: Indexed[], text: string, input: ChatInput, year: string | null): Hit[] {
  const hits = search(index, text, { category: input.category, yearGroup: year, limit: CANDIDATES });
  // Nothing under the chosen tab: look everywhere rather than say "nothing".
  if (hits.length === 0 && input.category !== 'all') {
    return search(index, text, { category: 'all', yearGroup: year, limit: CANDIDATES });
  }
  return hits;
}

function candidatesOf(hits: Hit[]) {
  return hits.map(({ entry }) => ({
    id: entry.id,
    kind: entry.kind,
    title: entry.title.slice(0, 200),
    subtitle: entry.subtitle.slice(0, 200),
    subject: entry.subject.slice(0, 80),
    yearGroup: entry.yearGroup.slice(0, 40),
  }));
}

/**
 * The model's "Try asking…" chips that would find something new when tapped. A chip that leads
 * to "I couldn't find that" is worse than no chip, and the model does suggest topics the site
 * does not have, so each one is searched here before it is shown. A chip whose best match is a
 * card already in the answer would only show that card again, so it is dropped too.
 */
export function usefulSuggestions(index: Indexed[], suggestions: string[], shown: string[] = []): string[] {
  const onScreen = new Set(shown);
  return suggestions.filter((text) => {
    const best = search(index, text, { limit: 1 })[0];
    return best !== undefined && best.score >= 0.6 && !onScreen.has(best.entry.id);
  });
}

/** Who is signed in. A visitor is answered as a student; their year still picks young or older. */
export type Audience = 'student' | 'parent' | 'teacher' | 'school';
type Voice = Style | Exclude<Audience, 'student'>;

export function audienceOf(role: string | null | undefined): Audience {
  if (role === 'parent') return 'parent';
  if (role === 'teacher') return 'teacher';
  if (role === 'school_admin' || role === 'platform_admin' || role === 'admin') return 'school';
  return 'student';
}

export function voiceOf(style: Style | null, role: string | null | undefined): Voice {
  const audience = audienceOf(role);
  if (audience !== 'student') return audience;
  return style ?? 'older';
}

/** What Riley says without the model, in each voice. */
const PLAIN: Record<'hello' | 'none' | 'one' | 'many', Record<Voice, string[]>> = {
  hello: {
    young: [
      "Hi there! 👋 What shall we learn today? Tell me a topic and I'll find it!",
      "Hello, superstar! ⭐ Ask me about any topic and I'll go and find it for you.",
    ],
    older: [
      "Hey! 👋 What are you after: a topic, some revision or a tool? Just say.",
      "Alright? Tell me what you need and I'll track it down for you 😉",
    ],
    parent: [
      "Hello. Tell me what your child is working on and I'll find it for them.",
      "Hi. I can help you find a topic, past papers or an English text for your child.",
    ],
    teacher: [
      "Hello. Tell me the topic or paper and I'll find it for your class.",
      "Hi. What do you need for your class: a topic, past papers or an English text?",
    ],
    school: [
      "Hello. Tell me what your staff or students need and I'll find it.",
      "Hi. I can find topics, past papers and English texts for your school.",
    ],
  },
  none: {
    young: [
      "Hmm, I looked everywhere but couldn't find that one yet! 🔍",
      "Oh no, that one's hiding from me! 🙈",
    ],
    older: ["Hmm, I couldn't find that on RL yet 🤔", "That one's not on RL yet, sorry!"],
    parent: ["I couldn't find that on RL for your child.", "That isn't on RL yet. I can only show what is here."],
    teacher: ["I couldn't find that on RL for your class.", "That isn't on RL yet. I can only show what is here."],
    school: ["I couldn't find that on RL.", "That isn't on RL yet. I can only show what is here."],
  },
  one: {
    young: ['Yay, I found it! 🎉 Tap the card to start.', 'Found it! 🚀 Tap the card and off you go!'],
    older: ['Got you 👌 Tap the card to jump in.', 'Easy, here it is. Tap the card to open it.'],
    parent: ['Here it is for your child. Open the card.', 'Found it. The card opens it for your child.'],
    teacher: ['Here it is for your class. Open the card.', 'Found it. Open the card to use it with your class.'],
    school: ['Here it is. Open the card.', 'Found it on RL. Open the card.'],
  },
  many: {
    young: ["Ooh, look what I found! 🌟 Tap a card to start.", "Ta-da! 🎉 Pick a card to jump in!"],
    older: ["Here's what I found 👇 Tap a card to jump in.", 'Sorted. Pick whichever fits best 👇'],
    parent: ["Here's what I found for your child. Open a card.", 'These are on RL. Open the one that fits your child.'],
    teacher: ["Here's what I found for your class. Open a card.", 'These are on RL. Open the one that fits the class.'],
    school: ["Here's what I found. Open a card.", 'These are on RL. Open the one you need.'],
  },
};

/** The answer without the model: the best results, plainly but still in Riley's voice. */
export function plainAnswer(
  message: string,
  hits: Hit[],
  year: string | null,
  style: Style | null = null,
  role: string | null = null,
): ChatOutput {
  const voice = voiceOf(style, role);
  const base = { steps: [], tip: null, source: 'search' as const };
  if (queryWords(message).length === 0) {
    return {
      ...base,
      reply: oneOf(PLAIN.hello[voice]),
      cards: [],
      followUp: null,
      offerRequest: false,
      suggestions: DEFAULT_SUGGESTIONS,
      showMenu: true,
    };
  }
  const strong = hits.filter((h) => h.score >= 0.6).slice(0, MAX_CARDS);
  if (strong.length === 0) {
    return {
      ...base,
      reply: oneOf(PLAIN.none[voice]),
      cards: [],
      followUp: 'Which subject is it for?',
      offerRequest: true,
      suggestions: DEFAULT_SUGGESTIONS,
      showMenu: false,
    };
  }
  return {
    ...base,
    reply: oneOf(strong.length === 1 ? PLAIN.one[voice] : PLAIN.many[voice]),
    cards: strong.map((h) => toCard(h.entry, year)),
    followUp: null,
    offerRequest: false,
    suggestions: [],
    showMenu: false,
  };
}

/** The cache key for a first message, or null when the answer depends on history. */
export function replyCacheKey(input: ChatInput, year: string | null, role: string): string | null {
  if (input.history.length > 0) return null;
  const words = queryWords(input.message);
  if (words.length === 0) return null;
  const parts = [
    normalise(input.message),
    input.category,
    normalise(year ?? ''),
    input.style ?? styleOf(year) ?? '',
    role,
    input.tools.map((tool) => tool.key).sort().join(','),
  ];
  return `assistant:reply:v3:${createHash('sha256').update(parts.join('|')).digest('hex').slice(0, 32)}`;
}

/** Subjects Resourceful Learning does not teach. Named only if a card already says so. */
const OFF_PLATFORM = /\b(computing|computer science|ict)\b/i;
/** The model claiming a real match is missing. "isn't on RL yet, but this is close" does not match. */
const DENIES = /\b(do not have|don't have|do not offer|not on here|not on rl|no english literature|currently focusing|we are focusing)\b/i;

/**
 * The message names this entry. "macbeth" and "lady macbeth" name Macbeth. A longer request that
 * only contains the title among other words ("photosynthesis chlorophyll pigments") does not:
 * that title is a close alternative, not the thing they asked for.
 */
function askedFor(message: string, entry: Entry): boolean {
  const phrase = queryWords(message).join(' ');
  const title = normalise(entry.title);
  if (!phrase || title.length < 4) return false;
  if (title === phrase) return true;
  if (!phrase.includes(title)) return false;
  const extras = phrase.replace(title, '').trim().split(' ').filter(Boolean);
  return extras.length <= 1;
}

function mentionsOffPlatform(text: string, cards: Card[]): boolean {
  const hay = cards.map((card) => `${card.title} ${card.subtitle}`).join(' ');
  return OFF_PLATFORM.test(text) && !OFF_PLATFORM.test(hay);
}

/**
 * Cards stay real, and the words may not contradict them. A strong title match the model skipped
 * is still shown. A reply that says it is missing, or names a subject RL does not teach, is
 * replaced with a short line in the right voice.
 */
export function groundReply(
  message: string,
  hits: Hit[],
  drafted: ChatOutput,
  year: string | null,
  style: Style | null,
  role: string | null,
): ChatOutput {
  const asked = hits.filter((hit) => askedFor(message, hit.entry));
  const askedCards = asked.map((hit) => toCard(hit.entry, year));
  const rest = drafted.cards.filter((card) => !asked.some((hit) => hit.entry.id === card.id));
  const cards = [...askedCards, ...rest].slice(0, MAX_CARDS);
  const voice = voiceOf(style, role);
  const off = mentionsOffPlatform(drafted.reply, cards) || (drafted.tip ? mentionsOffPlatform(drafted.tip, cards) : false);
  const denies = DENIES.test(drafted.reply);
  if (askedCards.length > 0 && (off || denies)) {
    return {
      ...drafted,
      reply: oneOf(PLAIN.one[voice]),
      cards,
      followUp: null,
      offerRequest: false,
      suggestions: drafted.suggestions,
      steps: [],
      tip: null,
      showMenu: false,
    };
  }
  if (off) {
    const found = cards.length > 0;
    return {
      ...drafted,
      reply: oneOf(found ? PLAIN.many[voice] : PLAIN.none[voice]),
      cards,
      steps: drafted.steps.filter((step) => !OFF_PLATFORM.test(step)),
      tip: drafted.tip && OFF_PLATFORM.test(drafted.tip) ? null : drafted.tip,
      showMenu: false,
      offerRequest: found ? drafted.offerRequest : true,
    };
  }
  if (askedCards.length > 0) {
    return { ...drafted, cards, offerRequest: false, showMenu: false };
  }
  return cards.length === drafted.cards.length ? drafted : { ...drafted, cards };
}

export async function answer(
  engine: EngineGateway | null,
  user: EngineUserContext,
  input: ChatInput,
  options: {
    cache?: Cache;
    /** Asked only when the model is about to be called; false answers from search instead. */
    mayUseModel?: () => Promise<boolean>;
  } = {},
): Promise<ChatOutput> {
  const year = input.yearGroup?.trim() || yearIn(input.message);
  const key = options.cache ? replyCacheKey(input, year, user.role) : null;
  if (key && options.cache) {
    const kept = await options.cache.get<ChatOutput>(key);
    if (kept) return kept;
  }
  const allowed = engine && options.mayUseModel ? await options.mayUseModel() : true;
  const out = await answerFresh(allowed ? engine : null, user, input, year);
  if (key && options.cache && out.source === 'model') await options.cache.set(key, out, REPLY_CACHE_TTL_S);
  return out;
}

async function answerFresh(
  engine: EngineGateway | null,
  user: EngineUserContext,
  input: ChatInput,
  year: string | null,
): Promise<ChatOutput> {
  const index = [...(await siteIndex()), ...indexEntries(toolEntries(input.tools))];
  const style = input.style ?? styleOf(year);
  let hits = searchAll(index, input.message, input, year);
  if (!engine) return plainAnswer(input.message, hits, year, style, user.role);

  const ask = (candidates: Hit[], round: 1 | 2) =>
    engine.post<EngineReply>(REPLY_PATH, {
      body: {
        message: input.message,
        history: input.history.slice(-6),
        category: input.category,
        yearGroup: year ?? null,
        role: user.role,
        style,
        candidates: candidatesOf(candidates),
        round,
      },
      user,
      timeoutMs: ENGINE_TIMEOUT_MS,
    });

  try {
    let reply = await ask(hits, 1);
    if (reply.picks.length === 0 && reply.searchTerms.length > 0) {
      const again = new Map<string, Hit>();
      for (const term of [reply.searchTerms.join(' '), ...reply.searchTerms]) {
        for (const hit of searchAll(index, term, input, year)) {
          const have = again.get(hit.entry.id);
          if (!have || have.score < hit.score) again.set(hit.entry.id, hit);
        }
      }
      if (again.size > 0) {
        hits = [...again.values()].sort((a, b) => b.score - a.score).slice(0, CANDIDATES);
        reply = await ask(hits, 2);
      }
    }
    const byId = new Map(hits.map((h) => [h.entry.id, h.entry]));
    const cards = reply.picks
      .map((id) => byId.get(id))
      .filter((e): e is Indexed => Boolean(e))
      .slice(0, MAX_CARDS)
      .map((e) => toCard(e, year));
    return groundReply(
      input.message,
      hits,
      {
        reply: reply.reply,
        cards,
        followUp: reply.followUp,
        // With cards, the offer means "the exact topic is not on RL; these are close": both show.
        offerRequest: reply.offerRequest,
        suggestions: usefulSuggestions(
          index,
          reply.suggestions,
          cards.map((card) => card.id),
        ),
        steps: reply.steps ?? [],
        tip: reply.tip ?? null,
        showMenu: cards.length === 0 && Boolean(reply.showMenu),
        source: 'model',
      },
      year,
      style,
      user.role,
    );
  } catch (err) {
    logger.warn({ err }, 'learning assistant: engine reply failed, answering from search');
    return plainAnswer(input.message, hits, year, style, user.role);
  }
}
