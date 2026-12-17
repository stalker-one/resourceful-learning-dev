import {
  IoBulb,
  IoCalendar,
  IoCheckbox,
  IoGameController,
  IoLibrary,
  IoSchool,
  IoSearch,
} from 'react-icons/io5';
import type { AssistantCategory, RileyStyle } from '../api';

/**
 * Riley's two voices (#1254): playful for KS1/KS2 (ages 5–11), relaxed and to the point for
 * KS3/KS4 (ages 11–16). A visitor, parent or teacher gets the older, clearer voice.
 */

export type Icon = typeof IoSearch;
type Tab = Exclude<AssistantCategory, 'all'>;

/** Reception to Year 6 → young; Year 7 and up → older; anything else is unknown. */
export function styleOfYear(year: string | null | undefined): RileyStyle | null {
  const text = (year ?? '').toLowerCase();
  if (/reception|nursery|eyfs|early years|ks\s*[12]\b|key stage [12]\b/.test(text)) return 'young';
  const n = /year\s*(\d{1,2})/.exec(text);
  if (n) return Number(n[1]) <= 6 ? 'young' : 'older';
  if (/ks\s*[345]\b|key stage [345]\b|gcse|a[ -]?level/.test(text)) return 'older';
  return null;
}

export function pick<T>(items: readonly T[], random: () => number = Math.random): T {
  return items[Math.floor(random() * items.length)] ?? items[0]!;
}

export type Greeting = { title: string; text: string };

/** The opening message changes every time Riley says hello. */
export const GREETINGS: Record<RileyStyle, Greeting[]> = {
  young: [
    {
      title: 'Hey there! 👋',
      text: "I'm Riley — your learning buddy! Ask me anything, find topics, get help with your homework, or try a fun challenge!",
    },
    { title: 'Hiya, superstar! ⭐', text: "Ready for a learning adventure? Tell me a topic and I'll find it in a flash!" },
    { title: 'Hello, explorer! 🚀', text: 'What shall we discover today? Pick something below or just ask me anything!' },
    { title: "Yay, you're here! 🎉", text: "I'm Riley! I can find topics, quizzes and games just for you. What shall we do?" },
    { title: 'Ready, steady, learn! 🌈', text: "I'm Riley, your learning buddy. Tell me what you're learning and I'll find something fun!" },
  ],
  older: [
    {
      title: 'Hey! 👋 Riley here.',
      text: "Need help with a topic, revision, exam prep, or just not sure where to start? Ask me anything — I'll give you clear, simple and useful support (no boring answers, promise! 😉)",
    },
    { title: 'Alright? Riley here 👋', text: "Revision, homework or a topic you can't find? Tell me and I'll sort it out, fast." },
    { title: "Hey, good to see you! ✌️", text: 'What are we smashing today? Topics, past papers, exam help — just ask.' },
    { title: "Riley here 😎", text: "Stuck on something or planning your revision? I've got you. Ask away." },
    { title: 'Back for more? Nice 🙌', text: "Tell me the topic or exam you're working on and I'll find the best stuff for it." },
  ],
};

/** What Riley says when a tab is picked. */
export const TAB_INTRO: Record<Tab, Record<RileyStyle, string[]>> = {
  topics: {
    young: ["Ooh, which topic shall we find? Tell me and I'll look in every year! 🔍", 'What are you learning about? Tell me and I’ll find it! 🦕'],
    older: ["Which topic are you after? I'll search every year for you.", "Name the topic and I'll find it, whatever year it's in 👌"],
  },
  resources: {
    young: ['Let’s find some brilliant resources! What subject is it? 📚', 'Packs, quizzes and more! What subject shall we look at? 🌟'],
    older: ['Packs, past papers, English texts… what do you need?', 'Tell me the subject and I’ll pull up the best revision stuff 📚'],
  },
  tools: {
    young: ['Here are some fun tools to try! 🎮', 'Ooh, pick a tool and let’s play and learn! 🚀'],
    older: ['Here are the tools you can open right now 👇', 'Quick tools to level up your revision 👇'],
  },
  help: {
    young: ['Need a hand? Ask me anything about RL! 🙋', 'I’m here to help! What do you want to know? 💡'],
    older: ['What do you need help with? Ask me anything about using RL.', 'Stuck on something on the site? Ask away 💡'],
  },
};

export const CONNECTION_LOST: Record<RileyStyle, string> = {
  young: "Oops! I couldn't connect just now 🙈 Try again in a moment?",
  older: "Hmm, I couldn't connect just now. Try again in a sec?",
};

/** Riley's menu: what you can do, by age. `tab` picks a tab; `ask` sends a question. */
export type MenuItem = { label: string; hint: string; icon: Icon; tone: string; tab?: Tab; ask?: string };

/** Who is signed in. A visitor is answered as a student. */
export type Audience = 'student' | 'parent' | 'teacher' | 'school';

export function audienceOf(role: string | null | undefined): Audience {
  if (role === 'parent') return 'parent';
  if (role === 'teacher') return 'teacher';
  if (role === 'school_admin' || role === 'platform_admin' || role === 'admin') return 'school';
  return 'student';
}

const ADULT_GREETINGS: Record<Exclude<Audience, 'student'>, Greeting[]> = {
  parent: [
    { title: 'Hello.', text: "I'm Riley. Tell me what your child is working on and I'll find it on Resourceful Learning." },
    { title: 'Hi there.', text: 'I can help you find a topic, past papers or an English text for your child.' },
    { title: 'Welcome.', text: "Ask me what your child needs. I'll only point you to pages that are really on RL." },
  ],
  teacher: [
    { title: 'Hello.', text: "I'm Riley. Ask me for a topic, past papers or an English text for your class." },
    { title: 'Hi.', text: "Tell me what the class is on and I'll find it. I only link to pages that are on RL." },
    { title: 'Welcome.', text: 'What do you need for your class? A topic, a paper or an English text.' },
  ],
  school: [
    { title: 'Hello.', text: "I'm Riley. I can find topics, past papers and English texts for your school." },
    { title: 'Hi.', text: 'Tell me what your staff or students need and I’ll look it up on RL.' },
    { title: 'Welcome.', text: 'Ask for a topic, a paper or an English text. I only show what is on RL.' },
  ],
};

const ADULT_MENU: Record<Exclude<Audience, 'student'>, MenuItem[]> = {
  parent: [
    { label: 'Find a topic', hint: 'For your child', icon: IoLibrary, tone: 'teal', tab: 'topics' },
    { label: 'Past papers', hint: 'Papers and mark schemes', icon: IoCheckbox, tone: 'indigo', ask: 'Past papers' },
    { label: 'Get help', hint: 'Using RL with your child', icon: IoBulb, tone: 'violet', tab: 'help' },
  ],
  teacher: [
    { label: 'Find a topic', hint: 'For your class', icon: IoSchool, tone: 'blue', tab: 'topics' },
    { label: 'Past papers', hint: 'Boards, papers and mark schemes', icon: IoCheckbox, tone: 'indigo', ask: 'Past papers' },
    { label: 'Get help', hint: 'Using RL with a class', icon: IoBulb, tone: 'violet', tab: 'help' },
  ],
  school: [
    { label: 'Find a topic', hint: 'For your school', icon: IoSchool, tone: 'blue', tab: 'topics' },
    { label: 'Past papers', hint: 'Papers and mark schemes', icon: IoCheckbox, tone: 'indigo', ask: 'Past papers' },
    { label: 'Get help', hint: 'Using RL at your school', icon: IoBulb, tone: 'violet', tab: 'help' },
  ],
};

const ADULT_TAB: Record<Exclude<Audience, 'student'>, Record<Tab, string[]>> = {
  parent: {
    topics: ['Which topic is your child working on? I’ll look across every year.'],
    resources: ['Packs, past papers or an English text: what does your child need?'],
    tools: ['Here are the tools switched on for this account.'],
    help: ['What do you need a hand with for your child?'],
  },
  teacher: {
    topics: ['Which topic is the class on? I’ll search every year.'],
    resources: ['Packs, past papers or an English text: what does the class need?'],
    tools: ['Here are the tools switched on for this account.'],
    help: ['What do you need for your class?'],
  },
  school: {
    topics: ['Which topic should I look up for your school?'],
    resources: ['Packs, past papers or an English text: what does your school need?'],
    tools: ['Here are the tools switched on for this account.'],
    help: ['What do you need for your school?'],
  },
};

const ADULT_LOST: Record<Exclude<Audience, 'student'>, string> = {
  parent: "I couldn't connect just now. Please try again in a moment.",
  teacher: "I couldn't connect just now. Please try again in a moment.",
  school: "I couldn't connect just now. Please try again in a moment.",
};

const ADULT_LEAD: Record<Exclude<Audience, 'student'>, string> = {
  parent: 'Find topics, papers and English texts for your child.',
  teacher: 'Find topics, papers and English texts for your class.',
  school: 'Find topics, papers and English texts for your school.',
};

export function greetingsFor(audience: Audience, style: RileyStyle): Greeting[] {
  return audience === 'student' ? GREETINGS[style] : ADULT_GREETINGS[audience];
}

export function menuFor(audience: Audience, style: RileyStyle): MenuItem[] {
  return audience === 'student' ? MENU[style] : ADULT_MENU[audience];
}

export function tabIntro(tab: Tab, audience: Audience, style: RileyStyle): string[] {
  return audience === 'student' ? TAB_INTRO[tab][style] : ADULT_TAB[audience][tab];
}

export function connectionLost(audience: Audience, style: RileyStyle): string {
  return audience === 'student' ? CONNECTION_LOST[style] : ADULT_LOST[audience];
}

export function leadFor(audience: Audience, style: RileyStyle): string {
  if (audience !== 'student') return ADULT_LEAD[audience];
  return style === 'young'
    ? 'Your learning buddy for topics, homework and fun challenges!'
    : 'Your learning buddy for topics, revision, questions and more!';
}

/** Three starters before the chat begins; once they type, the conversation takes over. */
export const MENU: Record<RileyStyle, MenuItem[]> = {
  young: [
    { label: 'Find a Topic', hint: 'Learn or revise a topic', icon: IoLibrary, tone: 'teal', tab: 'topics' },
    { label: 'Play a Game', hint: 'Learn while having fun', icon: IoGameController, tone: 'orange', ask: 'A fun learning game' },
    { label: 'Get Help', hint: 'Ask me anything', icon: IoBulb, tone: 'violet', tab: 'help' },
  ],
  older: [
    { label: 'Find a Topic', hint: 'Learn or revise a topic', icon: IoSchool, tone: 'blue', tab: 'topics' },
    { label: 'Exam Help', hint: 'Past papers, tips and more', icon: IoCheckbox, tone: 'indigo', ask: 'Past papers and exam help' },
    { label: 'Study Plan', hint: 'Plan and stay on track', icon: IoCalendar, tone: 'pink', ask: 'Help me plan my revision' },
  ],
};

