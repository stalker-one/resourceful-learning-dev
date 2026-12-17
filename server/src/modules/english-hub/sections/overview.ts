/**
 * Publishing an AI Overview draft (#989): its parts written into the places the Overview's own
 * editors use — the article's "at a glance" fields, the hero (the overview section's page copy),
 * the sidebar quote, and the plot / characters / themes band blocks — so each part can then be
 * edited from its own sidebar link like anything typed in by hand.
 *
 * Only what the draft actually has is written: an empty field never wipes one an admin filled.
 * Band blocks are updated in order and keep their pictures; new ones are added, and ones the
 * document no longer has are hidden rather than deleted, so a picture is never lost.
 */

import type { Types } from 'mongoose';
import { EnglishHubArticle, EnglishHubBlock, EnglishHubSection, toOverviewGlanceClient } from '../model.js';

type Draft = Record<string, unknown>;
type Band = 'plot' | 'characters' | 'themes';

const BAND_HREF = (band: Band) => `hub-band:${band}`;

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function obj(value: unknown): Draft {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Draft) : {};
}

function items(value: unknown): Draft[] {
  return Array.isArray(value) ? value.filter((v) => v && typeof v === 'object').map((v) => v as Draft) : [];
}

/** `next[key] = value` when the draft has something for it. */
function put<T extends Record<string, unknown>>(next: T, key: keyof T, value: string) {
  if (value) (next as Record<string, unknown>)[key as string] = value;
}

type BandItem = { marker: string; eyebrow: string; title: string; description: string };

function bandItems(band: Band, draft: Draft): BandItem[] {
  if (band === 'plot') {
    return items(obj(draft.plot).beats).map((b, i) => ({
      marker: String(i + 1),
      eyebrow: text(b.label, 40),
      title: text(b.title, 120),
      description: text(b.description, 800),
    }));
  }
  if (band === 'characters') {
    return items(obj(draft.characters).people).map((p) => ({
      marker: '',
      eyebrow: text(p.role, 40),
      title: text(p.name, 120),
      description: text(p.description, 800),
    }));
  }
  return items(obj(draft.themeCards).cards).map((c) => ({
    marker: '',
    eyebrow: '',
    title: text(c.title, 120),
    description: text(c.description, 800),
  }));
}

async function writeBand(articleId: Types.ObjectId, sectionId: Types.ObjectId, band: Band, wanted: BandItem[]) {
  const rows = wanted.filter((w) => w.title);
  if (rows.length === 0) return 0;
  const existing = await EnglishHubBlock.find({ sectionId, secondaryHref: BAND_HREF(band) }).sort({ sortOrder: 1 }).exec();
  for (const [index, item] of rows.entries()) {
    const block = existing[index];
    if (block) {
      block.marker = item.marker || block.marker;
      block.eyebrow = item.eyebrow;
      block.title = item.title;
      block.description = item.description;
      block.sortOrder = index;
      block.published = true;
      await block.save();
    } else {
      await EnglishHubBlock.create({
        articleId,
        sectionId,
        marker: item.marker,
        eyebrow: item.eyebrow,
        title: item.title,
        description: item.description,
        primaryLabel: '',
        secondaryLabel: 'Read more →',
        secondaryHref: BAND_HREF(band),
        sortOrder: index,
        published: true,
      });
    }
  }
  for (const extra of existing.slice(rows.length)) {
    extra.published = false;
    await extra.save();
  }
  return rows.length;
}

/** Writes the draft into the Overview. Returns which parts it filled, for the admin. */
export async function applyOverview(articleId: Types.ObjectId | string, draft: Draft): Promise<string[]> {
  const article = await EnglishHubArticle.findById(articleId).exec();
  if (!article) return [];
  const filled: string[] = [];

  const glance = { ...toOverviewGlanceClient(article.overviewGlance), ...(article.overviewGlance ?? {}) } as Record<string, unknown>;
  const facts = obj(draft.keyFacts);
  const about = obj(draft.about);
  const plot = obj(draft.plot);
  const people = obj(draft.characters);
  const cards = obj(draft.themeCards);
  const context = obj(draft.context);
  const before = JSON.stringify(glance);

  put(glance, 'genre', text(facts.genre, 80));
  put(glance, 'year', text(facts.year, 40));
  put(glance, 'characters', text(facts.characters, 300));
  put(glance, 'signatureQuote', text(facts.signatureQuote, 280));
  if (text(facts.genre, 80) || text(facts.year, 40)) filled.push('Key facts');
  put(glance, 'heading', text(about.heading, 120));
  put(glance, 'intro', text(about.intro, 1000));
  put(glance, 'about', text(about.text, 2000));
  if (text(about.text, 2000)) filled.push('About card');
  const themes = (Array.isArray(draft.themes) ? draft.themes : []).map((t) => text(t, 60)).filter(Boolean).slice(0, 20);
  if (themes.length) {
    glance.themes = themes;
    filled.push('Theme chips');
  }
  put(glance, 'examWhy', text(draft.examImportance, 2000));
  if (text(draft.examImportance, 2000)) filled.push('Exam importance');
  put(glance, 'revisionTip', text(draft.revisionTip, 800));
  if (text(draft.revisionTip, 800)) filled.push('Revision tip');
  put(glance, 'plotBandTitle', text(plot.title, 120));
  put(glance, 'plotBandDescription', text(plot.description, 600));
  put(glance, 'charactersBandTitle', text(people.title, 120));
  put(glance, 'charactersBandDescription', text(people.description, 600));
  put(glance, 'themesBandTitle', text(cards.title, 120));
  put(glance, 'themesBandDescription', text(cards.description, 600));
  put(glance, 'contextHeading', text(context.heading, 120));
  put(glance, 'contextBody', text(context.body, 8000));
  if (text(context.body, 8000)) filled.push('Historical context');
  const faqs = items(draft.faqs)
    .map((f) => ({ q: text(f.q, 200), a: text(f.a, 1200) }))
    .filter((f) => f.q)
    .slice(0, 12);
  if (faqs.length) {
    glance.faqs = faqs;
    filled.push('FAQ');
  }
  if (JSON.stringify(glance) !== before) {
    article.overviewGlance = glance as unknown as typeof article.overviewGlance;
    article.markModified('overviewGlance');
  }

  const quote = obj(draft.sidebarQuote);
  if (text(quote.text, 280)) {
    article.quoteText = text(quote.text, 280);
    article.quoteAttribution = text(quote.attribution, 120) || article.quoteAttribution;
    filled.push('Sidebar quote');
  }
  await article.save();

  const section = await EnglishHubSection.findOne({ articleId: article._id, key: 'overview' }).exec();
  if (section) {
    const hero = obj(draft.hero);
    const title = text(hero.title, 120);
    if (title || text(hero.description, 600)) {
      if (text(hero.eyebrow, 64)) section.pageEyebrow = text(hero.eyebrow, 64);
      if (title) section.pageTitle = title;
      if (text(hero.description, 600)) section.pageDescription = text(hero.description, 600);
      await section.save();
      filled.push('Hero banner');
    }
    if (await writeBand(article._id, section._id, 'plot', bandItems('plot', draft))) filled.push('Plot section');
    if (await writeBand(article._id, section._id, 'characters', bandItems('characters', draft))) filled.push('Characters');
    if (await writeBand(article._id, section._id, 'themes', bandItems('themes', draft))) filled.push('Theme cards');
  }
  return filled;
}
