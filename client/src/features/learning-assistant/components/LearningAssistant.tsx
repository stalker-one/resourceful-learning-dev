import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  IoBookOutline,
  IoBuildOutline,
  IoBulb,
  IoChevronForward,
  IoContractOutline,
  IoCreateOutline,
  IoDocumentTextOutline,
  IoExpandOutline,
  IoHelpCircleOutline,
  IoLayersOutline,
  IoPerson,
  IoPlay,
  IoReaderOutline,
  IoRemove,
  IoSearch,
  IoSend,
  IoSparkles,
  IoTrophyOutline,
  IoVideocamOutline,
} from 'react-icons/io5';
import { cx } from '../../../ui';
import { resolveAssetUrl } from '../../../utils/api.js';
import { getProfile } from '../../../utils/profile.js';
import {
  requestTopic,
  sendChat,
  type AssistantCard,
  type AssistantCategory,
  type AssistantTool,
  type CardLink,
  type RileyStyle,
} from '../api';
import styles from './LearningAssistant.module.css';
import {
  audienceOf,
  connectionLost,
  greetingsFor,
  leadFor,
  menuFor,
  pick,
  styleOfYear,
  tabIntro,
  type Audience,
  type MenuItem,
} from './riley';

type BotMessage = {
  id: string;
  from: 'bot';
  text: string;
  /** The opening hello: a big bubble with Riley's menu under it. */
  welcome?: { title: string };
  cards?: AssistantCard[];
  steps?: string[];
  tip?: string | null;
  menu?: boolean;
  /** Short things to say next, shown as taps under Riley's latest reply. */
  options?: string[];
  offerRequest?: boolean;
  query?: string;
};
type Message = BotMessage | { id: string; from: 'user'; text: string };

type Tab = Exclude<AssistantCategory, 'all'>;

const LINK_ICON: Record<CardLink['label'], typeof IoSearch> = {
  Video: IoVideocamOutline,
  Slides: IoReaderOutline,
  Practice: IoCreateOutline,
  Quiz: IoTrophyOutline,
};

const KIND_ICON: Record<AssistantCard['kind'], typeof IoSearch> = {
  topic: IoBookOutline,
  pack: IoLayersOutline,
  'past-paper': IoDocumentTextOutline,
  english: IoReaderOutline,
  tool: IoBuildOutline,
  help: IoHelpCircleOutline,
};

const STORE = 'rl-assistant:chat';
const OPEN = 'rl-assistant:open';
const BIG = 'rl-assistant:big';

function remembered(key: string): boolean {
  try {
    return sessionStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function remember(key: string, on: boolean): void {
  try {
    sessionStorage.setItem(key, on ? '1' : '0');
  } catch {
    /* blocked storage: Riley simply starts minimised */
  }
}
const FACE = '/images/assistant/face.webp';
let seq = 0;
const nextId = () => `m${Date.now().toString(36)}${(seq += 1)}`;

function welcome(audience: Audience, style: RileyStyle): BotMessage {
  const hello = pick(greetingsFor(audience, style));
  return { id: 'hello', from: 'bot', text: hello.text, welcome: { title: hello.title }, menu: true };
}

/** Only the opening hello: nothing said yet, so Riley may greet afresh. */
const isFresh = (messages: Message[]) => messages.length === 1 && messages[0]!.id === 'hello';

function savedChat(audience: Audience, style: RileyStyle): Message[] {
  try {
    const raw = sessionStorage.getItem(STORE);
    const parsed = raw ? (JSON.parse(raw) as Message[]) : null;
    if (Array.isArray(parsed) && parsed.length > 0 && !isFresh(parsed)) return parsed.slice(-40);
  } catch {
    /* a fresh chat */
  }
  return [welcome(audience, style)];
}

function learnerYear(): string | null {
  const profile = (getProfile() ?? {}) as Record<string, unknown>;
  const year = String(profile.yearGroupName || profile.gradeName || '').trim();
  return year || null;
}

function toolCards(tools: AssistantTool[]): AssistantCard[] {
  return tools.map((t) => ({
    id: `tool:${t.key}`,
    kind: 'tool',
    title: t.title,
    subtitle: t.blurb,
    href: t.path,
    imageUrl: t.art ?? '',
    links: [],
    note: null,
  }));
}

/** A tool card from the server shows the tool's own art, as the Tools & Games hub does. */
function withArt(cards: AssistantCard[], tools: AssistantTool[]): AssistantCard[] {
  const art = new Map(tools.map((t) => [`tool:${t.key}`, t.art ?? '']));
  return cards.map((c) => (c.imageUrl || c.kind !== 'tool' ? c : { ...c, imageUrl: art.get(c.id) ?? '' }));
}

function RileyAvatar() {
  return (
    <span className={styles.botAvatar} aria-hidden>
      <img src={FACE} alt="" width={128} height={128} />
    </span>
  );
}

function Tip({ text }: { text: string }) {
  return (
    <p className={styles.tip}>
      <span className={styles.tipIcon} aria-hidden>
        <IoBulb />
      </span>
      <span>
        <strong>Riley’s Tip: </strong>
        {text}
      </span>
    </p>
  );
}

function ResultCard({ card, onOpen }: { card: AssistantCard; onOpen: () => void }) {
  const Icon = KIND_ICON[card.kind];
  const hasVideo = card.links.some((l) => l.label === 'Video');
  const [broken, setBroken] = useState(false);
  const poster = card.imageUrl && !broken ? (resolveAssetUrl(card.imageUrl) as string) : '';
  return (
    <div className={styles.cardWrap}>
      <div className={styles.card}>
        <Link to={card.href} state={card.state} className={styles.cardMain} onClick={onOpen}>
          <span className={cx(styles.thumb, !poster && styles[`thumb-${card.kind}`])} aria-hidden>
            {poster ? <img src={poster} alt="" loading="lazy" onError={() => setBroken(true)} /> : <Icon />}
            {hasVideo ? (
              <span className={styles.play}>
                <IoPlay />
              </span>
            ) : null}
          </span>
          <span className={styles.cardText}>
            <span className={styles.cardTitle}>{card.title}</span>
            {card.subtitle ? <span className={styles.cardSub}>{card.subtitle}</span> : null}
          </span>
          <IoChevronForward className={styles.chevron} aria-hidden />
        </Link>
        {card.links.length > 0 ? (
          <span className={styles.cardLinks}>
            {card.links.map((link) => {
              const LinkIcon = LINK_ICON[link.label];
              return (
                <Link
                  key={link.label}
                  to={link.href}
                  state={card.state}
                  className={cx(styles.cardLink, styles[`link${link.label}`])}
                  aria-label={`${link.label}: ${card.title}`}
                  onClick={onOpen}
                >
                  <LinkIcon aria-hidden /> {link.label}
                </Link>
              );
            })}
          </span>
        ) : null}
      </div>
      {card.note ? <Tip text={card.note} /> : null}
    </div>
  );
}

function Steps({ steps }: { steps: string[] }) {
  return (
    <div className={styles.steps}>
      <p className={styles.stepsHead}>
        <IoBulb aria-hidden /> How to find the answer
      </p>
      <ol>
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
    </div>
  );
}

function Menu({ items, onPick, compact, disabled }: { items: MenuItem[]; onPick: (item: MenuItem) => void; compact?: boolean; disabled: boolean }) {
  return (
    <div className={cx(styles.menu, styles[`menu${items.length}`], compact && styles.menuCompact)} role="group" aria-label="What would you like to do?">
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          className={cx(styles.tile, styles[`tone-${item.tone}`])}
          disabled={disabled}
          onClick={() => onPick(item)}
        >
          <span className={styles.tileIcon} aria-hidden>
            <item.icon />
          </span>
          <span className={styles.tileText}>
            <span className={styles.tileLabel}>{item.label}</span>
            <span className={styles.tileHint}>{item.hint}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

function RequestTopic({ query, page }: { query: string; page: string }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(query);
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  if (state === 'sent') return <p className={styles.requestDone}>Thanks! We’ve passed your request to the RL team. 🙌</p>;
  if (!open) {
    return (
      <button type="button" className={styles.requestBtn} onClick={() => setOpen(true)}>
        Request this topic
      </button>
    );
  }
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (text.trim().length < 2) return;
    setState('sending');
    try {
      await requestTopic({ text: text.trim(), query, yearGroup: learnerYear() ?? '', page });
      setState('sent');
    } catch {
      setState('error');
    }
  };
  return (
    <form className={styles.requestForm} onSubmit={submit}>
      <label className={styles.requestLabel} htmlFor="assistant-request">
        What would you like us to add?
      </label>
      <input id="assistant-request" value={text} maxLength={300} onChange={(e) => setText(e.target.value)} />
      {state === 'error' ? <p className={styles.requestError}>That didn’t send. Please try again.</p> : null}
      <button type="submit" className={styles.requestBtn} disabled={state === 'sending' || text.trim().length < 2}>
        {state === 'sending' ? 'Sending…' : 'Send request'}
      </button>
    </form>
  );
}

/**
 * Ask Riley, the RL Learning Assistant (#1254): a floating learning buddy, bottom right, that
 * finds topics, resources, tools and help across every year group. Riley talks one way to
 * KS1/KS2 and another to KS3/KS4. Every card is something the server found on RL; the words are
 * written by the engine from a fixed prompt, or by the server when it is away.
 */
export function LearningAssistant({ tools, role = null }: { tools: AssistantTool[]; role?: string | null }) {
  const location = useLocation();
  const year = learnerYear();
  const stage = styleOfYear(year);
  // A visitor, or a student with no year, uses the older student voice. A parent, teacher or
  // school account is answered as that person, not as a pupil.
  const audience = audienceOf(role);
  const style: RileyStyle = audience === 'student' ? (stage ?? 'older') : 'older';
  // Riley can be minimised but never dismissed; open or minimised, bigger or smaller, is kept
  // for the visit so moving between pages does not change it.
  const [open, setOpen] = useState(() => remembered(OPEN));
  const [expanded, setExpanded] = useState(() => remembered(BIG));
  const [category, setCategory] = useState<AssistantCategory>('all');
  const [messages, setMessages] = useState<Message[]>(() => savedChat(audience, style));
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    try {
      sessionStorage.setItem(STORE, JSON.stringify(messages.slice(-40)));
    } catch {
      /* storage full or blocked: the chat still works */
    }
  }, [messages]);

  useEffect(() => remember(OPEN, open), [open]);
  useEffect(() => remember(BIG, expanded), [expanded]);

  useEffect(() => {
    const list = listRef.current;
    // The hello reads from the top; after that, follow the newest message.
    if (list) list.scrollTop = isFresh(messages) ? 0 : list.scrollHeight;
  }, [messages, busy, open]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const minimise = useCallback(() => {
    setOpen(false);
    requestAnimationFrame(() => launcherRef.current?.focus());
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') minimise();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, minimise]);

  const history = useMemo(
    () =>
      messages
        .filter((m) => m.id !== 'hello')
        .slice(-6)
        .map((m) => ({ role: m.from === 'user' ? ('user' as const) : ('assistant' as const), text: m.text.slice(0, 600) })),
    [messages],
  );

  const openPanel = () => {
    // A new hello every time, until the chat has started.
    setMessages((cur) => (isFresh(cur) ? [welcome(audience, style)] : cur));
    setOpen(true);
  };

  const ask = async (text: string, asked: AssistantCategory = category) => {
    const message = text.trim().slice(0, 500);
    if (!message || busy) return;
    setDraft('');
    setMessages((cur) => [...cur, { id: nextId(), from: 'user', text: message }]);
    setBusy(true);
    try {
      const reply = await sendChat({
        message,
        category: asked,
        history,
        yearGroup: year,
        style: audience === 'student' ? stage : 'older',
        tools,
      });
      const follow = reply.followUp && !reply.reply.includes(reply.followUp) ? reply.followUp : null;
      const cards = withArt(reply.cards, tools);
      const menu = Boolean(reply.showMenu) && cards.length === 0;
      setMessages((cur) => [
        ...cur,
        {
          id: nextId(),
          from: 'bot',
          text: reply.reply,
          cards,
          steps: reply.steps ?? [],
          tip: reply.tip ?? null,
          menu: menu && !follow,
          options: follow ? [] : reply.suggestions.slice(0, 3),
          offerRequest: !follow && reply.offerRequest,
          query: message,
        },
        ...(follow
          ? [{ id: nextId(), from: 'bot' as const, text: follow, menu, options: reply.suggestions.slice(0, 3), offerRequest: reply.offerRequest, query: message }]
          : []),
      ]);
    } catch {
      setMessages((cur) => [...cur, { id: nextId(), from: 'bot', text: connectionLost(audience, style) }]);
    } finally {
      setBusy(false);
    }
  };

  const startWith = (next: Tab) => {
    setCategory(next);
    const intro = pick(tabIntro(next, audience, style));
    setMessages((cur) => [
      ...cur,
      next === 'tools' && tools.length > 0
        ? { id: nextId(), from: 'bot', text: intro, cards: toolCards(tools).slice(0, 4) }
        : { id: nextId(), from: 'bot', text: next === 'tools' ? 'Which kind of tool are you after? A planner, a quiz or a game?' : intro },
    ]);
    inputRef.current?.focus();
  };

  const pickMenu = (item: MenuItem) => {
    if (item.tab) startWith(item.tab);
    else if (item.ask) void ask(item.ask, 'all');
  };

  const onOpenCard = () => {
    // On a phone the panel covers the page, so step aside once something is opened.
    if (window.matchMedia?.('(max-width: 640px)').matches) setOpen(false);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void ask(draft);
  };

  const theme = style === 'young' ? styles.young : styles.older;

  if (!open) {
    return (
      <div className={styles.launcherWrap}>
        <button
          ref={launcherRef}
          type="button"
          className={styles.launcher}
          aria-label="Ask Riley, the RL Learning Assistant"
          aria-expanded={false}
          onClick={openPanel}
        >
          <img src="/images/assistant/badge.webp" alt="" width={320} height={345} />
        </button>
      </div>
    );
  }

  return (
    <section className={cx(styles.panel, theme, expanded && styles.expanded)} role="dialog" aria-label="Ask Riley">
      <header className={styles.header}>
        <span className={styles.glow} aria-hidden />
        <img className={styles.mascot} src="/images/assistant/mascot.webp" alt="" width={360} height={387} />
        <div className={styles.headText}>
          <span className={styles.brand}>
            <img src="/images/assistant/logo.webp" alt="" width={109} height={112} />
            <span>
              Resourceful
              <br />
              Learning
            </span>
          </span>
          <h2 className={styles.title}>
            Ask <span className={styles.titleName}>Riley</span>
            <IoSparkles className={styles.sparkle} aria-hidden />
          </h2>
          <p className={styles.lead}>{leadFor(audience, style)}</p>
        </div>
        <div className={styles.headButtons}>
          <button type="button" className={styles.headBtn} aria-label="Minimise" onClick={minimise}>
            <IoRemove aria-hidden />
          </button>
          <button
            type="button"
            className={cx(styles.headBtn, styles.expandBtn)}
            aria-label={expanded ? 'Make smaller' : 'Make bigger'}
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? <IoContractOutline aria-hidden /> : <IoExpandOutline aria-hidden />}
          </button>
        </div>
      </header>

      <div className={styles.messages} ref={listRef} aria-live="polite">
        {messages.map((m, i) =>
          m.from === 'user' ? (
            <div key={m.id} className={cx(styles.row, styles.rowUser)}>
              <p className={cx(styles.bubble, styles.bubbleUser)}>{m.text}</p>
              <span className={styles.userAvatar} aria-hidden>
                <IoPerson />
              </span>
            </div>
          ) : (
            <div key={m.id} className={styles.botBlock}>
              {m.welcome ? (
                <div className={styles.hello}>
                  <p className={styles.helloTitle}>{m.welcome.title}</p>
                  <p className={styles.helloText}>{m.text}</p>
                </div>
              ) : (
                <div className={styles.row}>
                  <RileyAvatar />
                  <p className={styles.bubble}>{m.text}</p>
                </div>
              )}
              {m.steps && m.steps.length > 0 ? <Steps steps={m.steps} /> : null}
              {m.cards?.map((card) => <ResultCard key={card.id} card={card} onOpen={onOpenCard} />)}
              {m.tip ? <Tip text={m.tip} /> : null}
              {m.menu && (m.welcome ? isFresh(messages) : i === messages.length - 1) ? (
                <>
                  {m.welcome ? <p className={styles.menuHead}>What would you like to do?</p> : null}
                  <Menu items={menuFor(audience, style)} onPick={pickMenu} compact={!m.welcome} disabled={busy} />
                </>
              ) : null}
              {m.options && m.options.length > 0 && i === messages.length - 1 ? (
                <div className={styles.options} role="group" aria-label="Reply with">
                  {m.options.map((option) => (
                    <button key={option} type="button" className={styles.option} disabled={busy} onClick={() => void ask(option, 'all')}>
                      <IoSparkles aria-hidden />
                      <span>{option}</span>
                      <IoChevronForward aria-hidden />
                    </button>
                  ))}
                </div>
              ) : null}
              {m.offerRequest ? <RequestTopic query={m.query ?? ''} page={location.pathname} /> : null}
            </div>
          ),
        )}
        {busy ? (
          <div className={styles.row}>
            <RileyAvatar />
            <p className={cx(styles.bubble, styles.typing)} aria-label="Riley is typing">
              <span />
              <span />
              <span />
            </p>
          </div>
        ) : null}
      </div>

      <form className={styles.inputBar} onSubmit={submit}>
        <IoSparkles className={styles.inputIcon} aria-hidden />
        <input
          ref={inputRef}
          value={draft}
          maxLength={500}
          placeholder="Ask Riley about a topic, resource or tool..."
          aria-label="Ask Riley"
          onChange={(e) => setDraft(e.target.value)}
        />
        <button type="submit" className={styles.send} aria-label="Send" disabled={busy || !draft.trim()}>
          <IoSend aria-hidden />
        </button>
      </form>
    </section>
  );
}
