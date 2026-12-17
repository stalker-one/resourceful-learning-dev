/** Learner Overview copy for texts we are shipping first. CMS glance fields override when set. */

import { encodeOverviewBand, type OverviewBand } from './overviewBands';
import type { EnglishHubArticle, EnglishHubBlock, OverviewGlanceData, OverviewTopQuoteData } from './types';
import { emptyOverviewGlance } from './types';

export type OverviewQuote = {
  text: string;
  who: string;
  act?: string;
  scene?: string;
  theme?: string;
  meaning?: string;
  analysis?: string;
  why?: string;
  image?: string;
};

export type OverviewCard = { title: string; blurb: string; meta?: string };

export type OverviewGlance = {
  heading: string;
  intro: string;
  about: string;
  themes: string[];
  ask: string[];
  genre: string;
  year: string;
  characters: string;
  signatureQuote: string;
  examWhy: string;
  revisionTip: string;
  plotBannerImageUrl: string;
  charactersBannerImageUrl: string;
  themesBannerImageUrl: string;
  plotBandTitle: string;
  plotBandDescription: string;
  charactersBandTitle: string;
  charactersBandDescription: string;
  themesBandTitle: string;
  themesBandDescription: string;
  contextHeading: string;
  contextBody: string;
  contextImageUrl: string;
};

export function defaultBandCopy(band: OverviewBand, articleTitle: string): { title: string; description: string } {
  if (band === 'characters') {
    return {
      title: 'Main characters',
      description: `Meet the key characters in ${articleTitle}. Explore their roles, relationships and how Shakespeare presents them throughout the play.`,
    };
  }
  if (band === 'themes') {
    return {
      title: 'Key themes',
      description: `Explore the central themes in ${articleTitle}. These ideas run through the play and are key to understanding the writer’s message and scoring highly in your exams.`,
    };
  }
  return {
    title: 'Plot summary',
    description: `Follow the story of ${articleTitle} beat by beat — the choices that raise the stakes and the moments examiners expect you to know.`,
  };
}

export function isSeedBlockId(id: string): boolean {
  return id.startsWith('seed:');
}

/** Admin list rows when CMS has no hub-band blocks yet — same cards learners already see. */
export function seedBlocksFromOverview(
  slug: string,
  band: OverviewBand,
  sectionId: string,
): EnglishHubBlock[] {
  const content = overviewContentFor(slug);
  if (!content) return [];
  const cards = band === 'characters' ? content.characters : band === 'themes' ? content.themes : content.plot;
  return cards.map((card, index) => ({
    id: `seed:${band}:${card.title}`,
    sectionId,
    marker: band === 'plot' ? String(index + 1) : '',
    markerTone: 'violet' as const,
    eyebrow: card.meta || '',
    title: card.title,
    description: card.blurb,
    imageUrl: '',
    primaryLabel: band === 'plot' ? 'Coming soon' : '',
    primaryHref: '',
    secondaryLabel: 'Coming soon',
    secondaryHref: encodeOverviewBand(band),
    sortOrder: index + 1,
    published: true,
  }));
}

export type OverviewContent = {
  glance: OverviewGlance;
  topQuotes: OverviewQuote[];
  plot: OverviewCard[];
  characters: OverviewCard[];
  themes: OverviewCard[];
  context: { heading: string; body: string; imageUrl?: string };
  faqs: { q: string; a: string }[];
};

function hasGlanceCopy(g: OverviewGlanceData | undefined | null): boolean {
  if (!g) return false;
  return Boolean(
    g.heading ||
      g.intro ||
      g.about ||
      g.genre ||
      g.year ||
      g.characters ||
      g.signatureQuote ||
      g.examWhy ||
      g.revisionTip ||
      g.plotBannerImageUrl ||
      g.charactersBannerImageUrl ||
      g.themesBannerImageUrl ||
      g.plotBandTitle ||
      g.plotBandDescription ||
      g.charactersBandTitle ||
      g.charactersBandDescription ||
      g.themesBandTitle ||
      g.themesBandDescription ||
      g.contextHeading ||
      g.contextBody ||
      g.contextImageUrl ||
      (g.faqs && g.faqs.length > 0) ||
      (g.themes && g.themes.length > 0),
  );
}

function pick(cms: string | undefined, baked: string | undefined, fallback = ''): string {
  const c = (cms || '').trim();
  if (c) return c;
  return (baked || '').trim() || fallback;
}

const MACBETH: OverviewContent = {
  glance: {
    heading: 'Macbeth at a glance',
    intro:
      'A brave Scottish soldier hears a prophecy, chooses ambition over loyalty, and watches his world collapse. GCSE English Literature asks you to track how power, guilt and the supernatural drive every choice he makes.',
    about:
      'Macbeth is a short, brutal tragedy about a decorated soldier who hears he will be king, murders to make the prophecy true, and is destroyed by the same ambition that raised him. Shakespeare keeps the play tight so every scene earns its place: witches plant an idea, Lady Macbeth sharpens it, and Macbeth chooses the rest.',
    themes: ['Ambition', 'Guilt', 'The supernatural', 'Appearance vs reality', 'Kingship'],
    ask: [
      'What is Macbeth about?',
      'How do the witches shape the plot?',
      'Why does Lady Macbeth lose control?',
    ],
    genre: 'Tragedy',
    year: 'c. 1606',
    characters: 'Macbeth, Lady Macbeth, Banquo, Macduff, the Witches',
    signatureQuote: 'Fair is foul, and foul is fair.',
    examWhy:
      'AQA, Edexcel, OCR and Eduqas all treat Macbeth as a closed-book text. Examiners reward precise quotations, AO2 analysis of language, and a clear argument about theme or character — not a plot retell.',
    revisionTip:
      'Learn five flexible quotes, not fifty. Each one below can serve ambition, guilt, appearance or power if you name the method and the effect.',
    plotBannerImageUrl: '',
    charactersBannerImageUrl: '',
    themesBannerImageUrl: '',
    plotBandTitle: '',
    plotBandDescription: '',
    charactersBandTitle: '',
    charactersBandDescription: '',
    themesBandTitle: '',
    themesBandDescription: '',
    contextHeading: '',
    contextBody: '',
    contextImageUrl: '',
  },
  topQuotes: [
    {
      text: 'Vaulting ambition, which o’erleaps itself / And falls on the other.',
      who: 'Macbeth',
      act: 'Act 1',
      scene: 'Scene 7',
      theme: 'Ambition and downfall',
      meaning: 'Macbeth already knows his ambition will overshoot and bring him down — and he still jumps.',
      analysis:
        'The verb “vaulting” turns ambition into a physical leap. The line predicts the whole tragedy: he overreaches, loses balance, and the fall is his own.',
      why: 'Use it whenever an essay asks how Macbeth’s ambition causes his downfall. It is his own diagnosis, not a critic’s.',
      image: '/images/english-gcse-banner.png',
    },
    {
      text: 'Look like the innocent flower, / But be the serpent under ’t.',
      who: 'Lady Macbeth',
      act: 'Act 1',
      scene: 'Scene 5',
      theme: 'Appearance vs reality',
      meaning: 'Smile in public. Hide the murder. Lady Macbeth teaches Macbeth to perform goodness while planning evil.',
      analysis:
        'The flower / serpent pairing is a complete AO2 image: beauty on the surface, danger underneath. It also echoes the witches’ “fair is foul”.',
      why: 'A first-choice quote for appearance vs reality, deception, and Lady Macbeth’s influence.',
      image: '/images/ks2-banner.png',
    },
    {
      text: 'Will all great Neptune’s ocean wash this blood / Clean from my hand?',
      who: 'Macbeth',
      act: 'Act 2',
      scene: 'Scene 2',
      theme: 'Guilt and mental breakdown',
      meaning: 'No amount of water can wash Duncan’s blood away. The guilt is already bigger than the crime.',
      analysis:
        'Hyperbole (a god’s ocean) makes the stain spiritual, not practical. Blood becomes the play’s lasting image of conscience.',
      why: 'Pair with Lady Macbeth’s “Out, damned spot!” to show how guilt moves from Macbeth to her.',
      image: '/images/footer-bg.jpg',
    },
    {
      text: 'Out, damned spot! Out, I say!',
      who: 'Lady Macbeth',
      act: 'Act 5',
      scene: 'Scene 1',
      theme: 'Lady Macbeth’s guilt',
      meaning: 'She sleepwalks, trying to scrub a stain nobody else can see. The iron will of Act 1 has broken.',
      analysis:
        'Short, frantic imperatives show a mind that can no longer command anything — not Macbeth, not her own memory.',
      why: 'The neat contrast with her earlier “a little water clears us of this deed” is an examiner favourite.',
      image: '/images/ks3-banner.jpeg',
    },
    {
      text: 'Life’s but a walking shadow, a poor player / That struts and frets his hour upon the stage.',
      who: 'Macbeth',
      act: 'Act 5',
      scene: 'Scene 5',
      theme: 'Life’s meaning and futility',
      meaning: 'After Lady Macbeth’s death, Macbeth sees life as a short, noisy performance that means nothing.',
      analysis:
        'The theatre metaphor (“poor player”) collapses kingship into costume. The rhythm is weary — ambition has emptied the world.',
      why: 'Best quote for the ending: nihilism, isolation, and how power failed to give Macbeth peace.',
      image: '/images/gcse-english-banner.png',
    },
  ],
  plot: [
    { title: 'The prophecy', meta: 'Act 1', blurb: 'The witches hail Macbeth as king. Ambition takes root.' },
    { title: 'Duncan’s murder', meta: 'Act 2', blurb: 'Macbeth kills the king. Guilt arrives immediately.' },
    { title: 'Banquo and the banquet', meta: 'Act 3', blurb: 'Macbeth has Banquo murdered; the ghost unravels him in public.' },
    { title: 'Macduff’s family', meta: 'Act 4', blurb: 'Tyranny spreads. Macduff’s household is slaughtered.' },
    { title: 'Downfall', meta: 'Act 5', blurb: 'Lady Macbeth breaks. Birnam Wood moves. Macbeth falls.' },
  ],
  characters: [
    { title: 'Macbeth', meta: 'Tragic hero', blurb: 'Valiant soldier turned tyrant, destroyed by ambition and fear.' },
    { title: 'Lady Macbeth', meta: 'Catalyst', blurb: 'Pushes the murder, then collapses under the same guilt.' },
    { title: 'Banquo', meta: 'Foil', blurb: 'Hears the same prophecy but refuses to murder for it.' },
    { title: 'Macduff', meta: 'Avenger', blurb: 'Loyal to Scotland; the man who finally ends Macbeth’s rule.' },
    { title: 'The Witches', meta: 'Supernatural', blurb: 'Plant the idea; they never force Macbeth’s hand.' },
    { title: 'Duncan', meta: 'King', blurb: 'A generous, trusting king — the standard Macbeth fails to meet.' },
  ],
  themes: [
    { title: 'Ambition', blurb: 'Macbeth’s “vaulting ambition” is the engine of the tragedy.' },
    { title: 'Guilt', blurb: 'Blood that will not wash off; sleep that will not come.' },
    { title: 'The supernatural', blurb: 'Witches, visions and prophecies blur fate and free will.' },
    { title: 'Appearance vs reality', blurb: 'Fair looks hide foul deeds — from smiles to the moving wood.' },
    { title: 'Kingship', blurb: 'Duncan’s rightful rule versus Macbeth’s stolen, fearful crown.' },
    { title: 'Masculinity', blurb: 'Lady Macbeth attacks Macbeth’s manhood to push him to kill.' },
  ],
  context: {
    heading: 'Historical context',
    body:
      'Written around 1606 for King James I, who had a keen interest in witchcraft and traced his line to Banquo. The play warns against killing a king (the Gunpowder Plot was fresh in memory) and flatters James by making Banquo noble. Equivocation — double-speaking — was a live political fear; the witches’ riddles use it throughout.',
    imageUrl: '',
  },
  faqs: [
    {
      q: 'What is Macbeth about in one sentence?',
      a: 'A soldier believes a prophecy, murders his way to the throne, and is destroyed by guilt and revenge.',
    },
    {
      q: 'Is Lady Macbeth the villain?',
      a: 'She drives the first crime, but Macbeth chooses every later murder. Both are tragic, not cartoon villains.',
    },
    {
      q: 'Do the witches control Macbeth?',
      a: 'They suggest. He acts. Examiners reward answers that keep his free will in view.',
    },
    {
      q: 'Why did Shakespeare write it?',
      a: 'To explore ambition and kingship for a new Scottish king, in a country still shaken by plots against the crown.',
    },
  ],
};

const BY_SLUG: Record<string, OverviewContent> = {
  macbeth: MACBETH,
};

export function overviewContentFor(slug: string): OverviewContent | null {
  return BY_SLUG[slug] ?? null;
}

/** Merge CMS glance fields over baked slug copy (CMS wins when non-empty). */
export function resolveOverviewContent(
  slug: string,
  article?: EnglishHubArticle | null,
): OverviewContent | null {
  const baked = overviewContentFor(slug);
  const cms = article?.overviewGlance;
  if (!baked && !hasGlanceCopy(cms)) return null;

  const glanceBase = baked?.glance;
  const themes =
    cms?.themes && cms.themes.length > 0
      ? cms.themes
      : glanceBase?.themes ?? [];
  const articleTitle = article?.title || 'this text';
  const plotDefaults = defaultBandCopy('plot', articleTitle);
  const charactersDefaults = defaultBandCopy('characters', articleTitle);
  const themesDefaults = defaultBandCopy('themes', articleTitle);

  return {
    glance: {
      heading: pick(cms?.heading, glanceBase?.heading, article?.title ? `${article.title} at a glance` : ''),
      intro: pick(cms?.intro, glanceBase?.intro),
      about: pick(cms?.about, glanceBase?.about),
      themes,
      ask: glanceBase?.ask ?? [],
      genre: pick(cms?.genre, glanceBase?.genre),
      year: pick(cms?.year, glanceBase?.year),
      characters: pick(cms?.characters, glanceBase?.characters),
      signatureQuote: pick(cms?.signatureQuote, glanceBase?.signatureQuote),
      examWhy: pick(cms?.examWhy, glanceBase?.examWhy),
      revisionTip: pick(cms?.revisionTip, glanceBase?.revisionTip),
      plotBannerImageUrl: pick(cms?.plotBannerImageUrl, glanceBase?.plotBannerImageUrl),
      charactersBannerImageUrl: pick(cms?.charactersBannerImageUrl, glanceBase?.charactersBannerImageUrl),
      themesBannerImageUrl: pick(cms?.themesBannerImageUrl, glanceBase?.themesBannerImageUrl),
      plotBandTitle: pick(cms?.plotBandTitle, glanceBase?.plotBandTitle, plotDefaults.title),
      plotBandDescription: pick(cms?.plotBandDescription, glanceBase?.plotBandDescription, plotDefaults.description),
      charactersBandTitle: pick(cms?.charactersBandTitle, glanceBase?.charactersBandTitle, charactersDefaults.title),
      charactersBandDescription: pick(
        cms?.charactersBandDescription,
        glanceBase?.charactersBandDescription,
        charactersDefaults.description,
      ),
      themesBandTitle: pick(cms?.themesBandTitle, glanceBase?.themesBandTitle, themesDefaults.title),
      themesBandDescription: pick(cms?.themesBandDescription, glanceBase?.themesBandDescription, themesDefaults.description),
      contextHeading: pick(cms?.contextHeading, glanceBase?.contextHeading, baked?.context.heading),
      contextBody: pick(cms?.contextBody, glanceBase?.contextBody, baked?.context.body),
      contextImageUrl: pick(cms?.contextImageUrl, glanceBase?.contextImageUrl, baked?.context.imageUrl),
    },
    // Saved in the English Hub admin (#1132); the built-in quotes until something is saved.
    topQuotes:
      cms?.topQuotes && cms.topQuotes.length > 0 ? cms.topQuotes.map(quoteFromData) : baked?.topQuotes ?? [],
    plot: baked?.plot ?? [],
    characters: baked?.characters ?? [],
    themes: baked?.themes ?? [],
    context: {
      heading: pick(cms?.contextHeading, glanceBase?.contextHeading, baked?.context.heading),
      body: pick(cms?.contextBody, glanceBase?.contextBody, baked?.context.body),
      imageUrl: pick(cms?.contextImageUrl, glanceBase?.contextImageUrl, baked?.context.imageUrl),
    },
    faqs:
      cms?.faqs && cms.faqs.length > 0
        ? cms.faqs.map((item) => ({ q: String(item.q || ''), a: String(item.a || '') })).filter((item) => item.q || item.a)
        : baked?.faqs ?? [],
  };
}

/** Admin editor seed: CMS values when set, otherwise the same baked fallbacks learners already see. */
export function glanceFromArticle(article: EnglishHubArticle | null | undefined): OverviewGlanceData {
  if (!article) return emptyOverviewGlance();
  const content = resolveOverviewContent(article.slug, article);
  if (!content) {
    return { ...emptyOverviewGlance(), ...(article.overviewGlance || {}) };
  }
  const resolved = content.glance;
  return {
    heading: resolved.heading,
    intro: resolved.intro,
    about: resolved.about,
    themes: resolved.themes,
    genre: resolved.genre,
    year: resolved.year,
    characters: resolved.characters,
    signatureQuote: resolved.signatureQuote,
    examWhy: resolved.examWhy,
    revisionTip: resolved.revisionTip,
    plotBannerImageUrl: resolved.plotBannerImageUrl,
    charactersBannerImageUrl: resolved.charactersBannerImageUrl,
    themesBannerImageUrl: resolved.themesBannerImageUrl,
    plotBandTitle: resolved.plotBandTitle,
    plotBandDescription: resolved.plotBandDescription,
    charactersBandTitle: resolved.charactersBandTitle,
    charactersBandDescription: resolved.charactersBandDescription,
    themesBandTitle: resolved.themesBandTitle,
    themesBandDescription: resolved.themesBandDescription,
    contextHeading: content.context.heading,
    contextBody: content.context.body,
    contextImageUrl: content.context.imageUrl || content.glance.contextImageUrl,
    faqs: content.faqs.map((item) => ({ q: item.q, a: item.a })),
    // What learners see now, so the editor starts from it rather than from nothing (#1132).
    topQuotes:
      article.overviewGlance?.topQuotes && article.overviewGlance.topQuotes.length > 0
        ? article.overviewGlance.topQuotes
        : content.topQuotes.map(dataFromQuote),
  };
}

export function quoteFromData(item: OverviewTopQuoteData): OverviewQuote {
  return {
    text: item.text,
    who: item.who,
    act: item.act || undefined,
    scene: item.scene || undefined,
    theme: item.theme || undefined,
    meaning: item.meaning || undefined,
    analysis: item.analysis || undefined,
    why: item.why || undefined,
    image: item.imageUrl || undefined,
  };
}

function dataFromQuote(quote: OverviewQuote): OverviewTopQuoteData {
  return {
    theme: quote.theme ?? '',
    text: quote.text,
    who: quote.who,
    act: quote.act ?? '',
    scene: quote.scene ?? '',
    meaning: quote.meaning ?? '',
    analysis: quote.analysis ?? '',
    why: quote.why ?? '',
    imageUrl: quote.image ?? '',
    imagePath: '',
  };
}

export function quoteCitation(quote: OverviewQuote): string {
  return [quote.who, [quote.act, quote.scene].filter(Boolean).join(', ')].filter(Boolean).join(' — ');
}
