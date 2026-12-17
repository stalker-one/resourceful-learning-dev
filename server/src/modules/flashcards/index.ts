/**
 * `/api/flashcards` — Smart Flashcards (spec: `docs/tools/smart-flashcards.md`, #129).
 *
 *   POST /api/flashcards/decks/generate   write a deck for a Resource Hub topic
 *   GET  /api/flashcards/decks            the decks this learner can study, with their progress
 *   GET  /api/flashcards/decks/:id        one deck's cards, due ones first
 *   POST /api/flashcards/decks/:id/review what they knew and did not, one sitting
 *   GET  /api/flashcards/progress         the summary the hub card shows
 *
 * **Cards are generated, not typed.** The first cut of this tool served only the decks an admin
 * had entered by hand, and then grew a screen for typing your own — which is a worse version of
 * the thing every other tool here already does well. A learner picks their place in the
 * curriculum, exactly as they do for a worksheet or a test, and the engine writes the deck.
 * Admin-authored `FlashcardDeck` rows are still served alongside, because a school that has
 * published its own cards should not lose them.
 *
 * **The curriculum is the Resource Hub mirror's**, like every other new tool (#937). The picker is
 * the shared one over `/api/curriculum/*`, so there is no tree to serve here. See `curriculum.ts`.
 *
 * Nothing here marks anything. Grading is the learner's own "I knew that" — self-marking is the
 * point of a flashcard, and a wrong self-grade costs them a repeat rather than a mark.
 */

import { Router } from 'express';
import { isValidObjectId, type Types } from 'mongoose';
import { z } from 'zod';
import { assertSubjectAllowed } from '../../core/entitlements/subjects.js';
import { type EngineUserContext } from '../../core/engineGateway/index.js';
import { engineUserFor } from '../../core/engineGateway/requestUser.js';
import { AppError } from '../../core/errors/index.js';
import { requireFeature } from '../../core/features/middleware.js';
import type { NextFunction, Request, RequestHandler, Response } from '../../core/http.js';
import { recordActivity } from '../../core/learningProfile/index.js';
import { logger } from '../../core/logger/index.js';
import { validate } from '../../core/validation/index.js';
import Flashcard from '../../legacy/models/Flashcard.js';
import FlashcardDeck from '../../legacy/models/FlashcardDeck.js';
import { studentAuth } from '../../legacy/middleware/studentAuth.js';
import type { ServerModule } from '../types.js';
import { FlashcardProgress, GeneratedDeck, nextDue, type GeneratedCardAttrs } from './model.js';
import { placeTopic, placeUnit } from './curriculum.js';
import { ensureDeck, shelf, type Band, type Style } from './service.js';

export const FEATURE = 'flashcards';

/**
 * A point a card, for cards they got right.
 *
 * Deliberately small against the quiz. A flashcard is self-marked, so XP here is a nudge to keep
 * going rather than a score — making it competitive with a marked quiz would make lying to
 * yourself the fastest way up the leaderboard.
 */
export const XP_PER_KNOWN_CARD = 1;

const deckParams = z.object({ id: z.string().regex(/^[a-f0-9]{24}$/i, 'not a deck id') });

const reviewSchema = z.object({
  results: z
    .array(
      z.object({
        // Admin cards are Mongo ids; generated cards carry the engine's own id. Both are opaque
        // strings here, and the deck itself is what says which ones are real.
        cardId: z.string().trim().min(1).max(64),
        known: z.boolean(),
      }),
    )
    .min(1)
    .max(200),
  /** Minutes spent, for the learning profile. The client knows; the server will not guess. */
  minutes: z.coerce.number().int().min(0).max(240).default(0),
});

const generateSchema = z
  .object({
    /** A Resource Hub topic. Its names are looked up in the mirror, not taken from the browser. */
    topicId: z.coerce.number().int().positive().optional(),
    /** The unit it sits in. On its own, the deck covers the whole unit (#1020). */
    unitId: z.coerce.number().int().positive().optional(),
    /** The key stage and year it was picked under, as the picker's codes. */
    keyStage: z.string().trim().min(1).max(16),
    yearGroup: z.string().trim().min(1).max(32).optional(),
    count: z.coerce.number().int().min(4).max(30).default(12),
    difficulty: z.enum(['foundation', 'mixed', 'higher']).default('mixed'),
    style: z.enum(['mixed', 'definitions', 'recall', 'formulae', 'vocabulary']).default('mixed'),
  })
  // One or the other. Neither is a request with no curriculum position at all, which would be
  // the engine writing about nothing.
  .refine((body) => body.topicId !== undefined || body.unitId !== undefined, {
    message: 'Choose a unit or a topic',
    path: ['unitId'],
  });

const handle =
  (fn: (req: Request, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };

/**
 * Sign-in, then the *effective* plan.
 *
 * `studentAuth` proves who they are; `engineUserFor` answers what they may have, which is not the
 * same question — an admin, a complimentary tester and a child on a parent's family plan all
 * resolve to a plan they never bought. `requireFeature` reads `req.user.plan`, so without this
 * second step every one of them is refused 402 for a tool they are entitled to.
 */
const learnerChain: RequestHandler[] = [
  studentAuth as unknown as RequestHandler,
  (req: Request, res: Response, next: NextFunction) => {
    engineUserFor(req)
      .then((user) => {
        if (!user) throw AppError.unauthorized();
        req.user = { role: user.role, plan: user.plan };
        res.locals.engineUser = user;
        next();
      })
      .catch(next);
  },
];

function userOf(res: Response): { userId: string } {
  const user = res.locals.engineUser as EngineUserContext | undefined;
  const id = String(user?.userId ?? '');
  if (!id) throw AppError.unauthorized();
  return { userId: id };
}

type DeckRow = { _id: Types.ObjectId; title?: string; subject?: string; unit?: string; tags?: string[] };

/** The subjects a published deck can be filed under (`FlashcardDeck.subject`'s enum). */
const DECK_SUBJECTS = ['maths', 'english', 'science'] as const;
type DeckSubject = (typeof DECK_SUBJECTS)[number];
const isDeckSubject = (value: string): value is DeckSubject =>
  (DECK_SUBJECTS as readonly string[]).includes(value);
type CardRow = { _id: unknown; deckId: unknown; question?: string; answer?: string };
type GeneratedRow = {
  _id: unknown;
  title?: string;
  subject?: string;
  unit?: string;
  topic?: string;
  keyStage?: string;
  yearGroup?: string;
  band?: string;
  style?: string;
  titleImage?: string;
  cards?: GeneratedCardAttrs[];
};

type Counts = { cards: number; known: number; due: number };

function deckView(
  deck: { _id: unknown; title?: string; subject?: string; unit?: string; tags?: string[] },
  counts: Counts,
  extra: { generated?: boolean; keyStage?: string; yearGroup?: string; titleImage?: string } = {},
) {
  return {
    id: String(deck._id),
    title: deck.title ?? '',
    subject: deck.subject ?? '',
    unit: deck.unit ?? '',
    tags: Array.isArray(deck.tags) ? deck.tags : [],
    cards: counts.cards,
    known: counts.known,
    due: counts.due,
    /** Written by the engine for a curriculum topic, rather than published by a school. */
    generated: Boolean(extra.generated),
    keyStage: extra.keyStage ?? '',
    yearGroup: extra.yearGroup ?? '',
    /** The cover the pipeline drew for this topic (#994); null until there is one. */
    titleImage: extra.titleImage ?? null,
  };
}

/** Count what is waiting in a set of cards, given this learner's progress rows. */
function tally(
  cardIds: string[],
  byCard: Map<string, { dueAt: Date | string; lastKnown?: boolean }>,
  now: Date,
): Counts {
  let known = 0;
  let due = 0;
  for (const cardId of cardIds) {
    const row = byCard.get(cardId);
    // Never seen counts as due: it is the first thing they should be shown.
    if (!row || new Date(row.dueAt) <= now) due += 1;
    if (row?.lastKnown) known += 1;
  }
  return { cards: cardIds.length, known, due };
}

export const flashcardsModule: ServerModule = {
  key: FEATURE,
  mount(app, ctx) {
    const router = Router();
    const learner = learnerChain;
    const featureOn = requireFeature(FEATURE);

    /**
     * Write me a deck for this topic.
     *
     * The browser sends the hub topic and the year it was picked under; the names are looked up
     * in the mirror here, because they are what the engine writes against and a renamed unit
     * should change the cards rather than be remembered wrong. The deck is shared: the next
     * learner on this topic, in this year, waits for nothing.
     */
    router.post(
      '/flashcards/decks/generate',
      ...learner,
      featureOn,
      validate({ body: generateSchema }),
      handle(async (req, res) => {
        const { userId } = userOf(res);
        const body = req.body as z.infer<typeof generateSchema>;
        const user = res.locals.engineUser as EngineUserContext;

        /*
         * A topic if there is one, otherwise the whole unit (#1020). The topic wins when both
         * arrive, because a learner who picked one meant to narrow it.
         */
        const deps = { engine: ctx.engine, cache: ctx.cache, user };
        const placed = body.topicId
          ? await placeTopic({ ...body, topicId: body.topicId }, deps)
          : await placeUnit({ ...body, unitId: body.unitId! }, deps);
        if (!placed) throw AppError.notFound('That topic is not in the curriculum');
        // The subject comes from the mirror, not the browser, so a One Subject plan cannot be
        // talked into another subject's cards (#562).
        await assertSubjectAllowed(user, placed.subjectId || undefined, {
          engine: ctx.engine,
          cache: ctx.cache,
        });

        const deck = await ensureDeck(
          placed.deckTopicId,
          placed.labels,
          body.difficulty as Band,
          body.style as Style,
          body.count,
          { engine: ctx.engine, user },
        );

        const progress = await FlashcardProgress.find({ userId, deckId: deck.id }).lean();
        const byCard = new Map(progress.map((row) => [row.cardId, row]));
        const row = (await GeneratedDeck.findById(deck.id).lean()) as GeneratedRow | null;
        if (!row) throw AppError.notFound('Deck not found');

        res.status(201).json({
          deck: deckView(
            { _id: row._id, title: row.title, subject: row.subject, unit: row.unit },
            tally(deck.cards.map((card) => card.cardId), byCard, new Date()),
            { generated: true, keyStage: row.keyStage, yearGroup: row.yearGroup, titleImage: row.titleImage },
          ),
          generated: deck.generated,
        });
      }),
    );

    /**
     * The Explore shelf: decks already written and waiting in the engine's pool (#1009).
     *
     * **Who sees what.** A student is shown their own key stage — a Year 4 learner should not be
     * scrolling past GCSE Physics to find fractions. Everybody else (teacher, parent, school
     * admin, platform admin) gets the whole library, because they are browsing on behalf of
     * somebody else and have no single year of their own.
     *
     * The key stage arrives from the client, because that is still where a learner's profile
     * lives until the session rewrite moves it here. That is a **convenience, not a control**:
     * every topic name on this shelf is already browsable through the curriculum picker, so
     * there is nothing here for a widened filter to leak. What the role decides is the default
     * shape of the page, not who may see what.
     */
    router.get(
      '/flashcards/explore',
      ...learner,
      featureOn,
      validate({
        query: z.object({
          keyStage: z.string().trim().max(32).optional(),
          yearGroup: z.string().trim().max(48).optional(),
          subject: z.string().trim().max(40).optional(),
          limit: z.coerce.number().int().min(1).max(48).optional(),
        }),
      }),
      handle(async (req, res) => {
        const user = res.locals.engineUser as EngineUserContext;
        const asked = req.query as unknown as {
          keyStage?: string;
          yearGroup?: string;
          subject?: string;
          limit?: number;
        };

        // A teacher or parent browsing for somebody else gets everything, whatever year their
        // own account happens to carry; a learner gets their own key stage.
        const browsesForOthers = user.role !== 'student';
        const decks = await shelf(ctx.engine, user, {
          keyStage: asked.keyStage,
          yearGroup: asked.yearGroup,
          subject: asked.subject,
          limit: asked.limit ?? 24,
        });

        res.json({ decks, scope: browsesForOthers ? 'all' : 'learner' });
      }),
    );

    /**
     * The decks on offer, each with how far this learner has got.
     *
     * Two sources, one list. The published decks are whatever an admin marked ready; the
     * generated ones are the decks this learner has actually opened — found through their own
     * progress rows, because a shared deck nobody here has touched is not *their* deck yet.
     */
    router.get(
      '/flashcards/decks',
      ...learner,
      featureOn,
      validate({
        query: z.object({
          subject: z.string().trim().max(40).optional(),
          unit: z.string().trim().max(80).optional(),
        }),
      }),
      handle(async (req, res) => {
        const { userId } = userOf(res);
        const { subject, unit } = req.query as unknown as { subject?: string; unit?: string };

        // A subject outside the deck enum can match no published deck, so it is not queried.
        const deckSubject = subject && isDeckSubject(subject) ? subject : undefined;
        const published =
          subject && !deckSubject
            ? []
            : ((await FlashcardDeck.find({
                isPublic: true,
                ...(deckSubject ? { subject: deckSubject } : {}),
                ...(unit ? { unit } : {}),
              })
                .sort({ subject: 1, unit: 1, title: 1 })
                .lean()) as DeckRow[]);

        const progress = await FlashcardProgress.find({ userId }).lean();
        const byCard = new Map(progress.map((row) => [row.cardId, row]));
        const touched = [...new Set(progress.map((row) => String(row.deckId)))].filter((id) =>
          isValidObjectId(id),
        );
        const mine = (await GeneratedDeck.find({ _id: { $in: touched } })
          .sort({ updatedAt: -1 })
          .lean()) as GeneratedRow[];

        const cards = published.length
          ? ((await Flashcard.find({ deckId: { $in: published.map((d) => d._id) } })
              .select('_id deckId')
              .lean()) as CardRow[])
          : [];
        const byDeck = new Map<string, string[]>();
        for (const card of cards) {
          const key = String(card.deckId);
          byDeck.set(key, [...(byDeck.get(key) ?? []), String(card._id)]);
        }

        const now = new Date();
        res.json({
          decks: [
            ...mine.map((deck) =>
              deckView(
                { _id: deck._id, title: deck.title, subject: deck.subject, unit: deck.unit },
                tally((deck.cards ?? []).map((card) => card.cardId), byCard, now),
                { generated: true, keyStage: deck.keyStage, yearGroup: deck.yearGroup, titleImage: deck.titleImage },
              ),
            ),
            ...published.map((deck) =>
              deckView(deck, tally(byDeck.get(String(deck._id)) ?? [], byCard, now)),
            ),
          ]
            // A deck with no cards is an unfinished draft, not a study option.
            .filter((deck) => deck.cards > 0),
        });
      }),
    );

    /**
     * One deck to study: due cards first, then the rest.
     *
     * The answer travels with the card. There is nothing to protect — the learner is about to
     * turn it over, and holding it back would mean a request per card for no gain but latency.
     */
    router.get(
      '/flashcards/decks/:id',
      ...learner,
      featureOn,
      validate({ params: deckParams }),
      handle(async (req, res) => {
        const { userId } = userOf(res);
        const { id } = req.params as unknown as { id: string };
        if (!isValidObjectId(id)) throw AppError.notFound('Deck not found');

        // Generated first: an id is only ever one of the two, and generated is the common case.
        const made = (await GeneratedDeck.findById(id).lean()) as GeneratedRow | null;
        const deck =
          made ?? ((await FlashcardDeck.findOne({ _id: id, isPublic: true }).lean()) as DeckRow | null);
        if (!deck) throw AppError.notFound('Deck not found');

        const source = made
          ? (made.cards ?? []).map((card) => ({
              id: card.cardId,
              question: card.front,
              answer: card.back,
              hint: card.hint ?? '',
              detail: card.detail ?? [],
              icon: card.icon ?? '',
              visual: card.visual ?? null,
              // Only when there are any (#1022): an admin-published deck has none, and a card
              // without them keeps the flip it always had.
              ...(card.options?.length ? { options: card.options } : {}),
            }))
          : ((await Flashcard.find({ deckId: id }).lean()) as CardRow[]).map((card) => ({
              id: String(card._id),
              question: card.question ?? '',
              answer: card.answer ?? '',
              hint: '',
              // An admin-published deck has no explanation to carry: the field exists only on
              // cards the engine wrote.
              detail: [],
              icon: '',
              visual: null,
            }));

        const progress = await FlashcardProgress.find({ userId, deckId: id }).lean();
        const byCard = new Map(progress.map((row) => [row.cardId, row]));
        const now = new Date();

        const withState = source.map((card) => {
          const row = byCard.get(card.id);
          const due = !row || new Date(row.dueAt) <= now;
          return { ...card, due, streak: row?.streak ?? 0, seen: Boolean(row) };
        });

        // Due first, and within that the ones they have missed most — the cards that need the
        // work rather than the ones that feel good to get right.
        withState.sort((a, b) => {
          if (a.due !== b.due) return a.due ? -1 : 1;
          return a.streak - b.streak;
        });

        res.json({
          deck: deckView(
            { _id: deck._id, title: deck.title, subject: deck.subject, unit: deck.unit },
            {
              cards: withState.length,
              known: withState.filter((c) => c.streak > 0).length,
              due: withState.filter((c) => c.due).length,
            },
            made
              ? { generated: true, keyStage: made.keyStage, yearGroup: made.yearGroup, titleImage: made.titleImage }
              : {},
          ),
          cards: withState,
        });
      }),
    );

    /**
     * What they knew, at the end of a sitting.
     *
     * Sent as one batch rather than a request per card: a learner flipping twenty cards on a
     * phone should not need twenty round trips, and a sitting that loses its connection halfway
     * is better recorded whole or not at all than half-written.
     */
    router.post(
      '/flashcards/decks/:id/review',
      ...learner,
      featureOn,
      validate({ params: deckParams, body: reviewSchema }),
      handle(async (req, res) => {
        const { userId } = userOf(res);
        const { id } = req.params as unknown as { id: string };
        const { results, minutes } = req.body as z.infer<typeof reviewSchema>;

        const made = (await GeneratedDeck.findById(id).lean()) as GeneratedRow | null;
        const deck =
          made ?? ((await FlashcardDeck.findOne({ _id: id, isPublic: true }).lean()) as DeckRow | null);
        if (!deck) throw AppError.notFound('Deck not found');

        // Only cards that are actually in this deck. Without this, a crafted body could write
        // progress rows against any id at all.
        const owned = new Set(
          made
            ? (made.cards ?? []).map((card) => card.cardId)
            : ((await Flashcard.find({ deckId: id }).select('_id').lean()) as CardRow[]).map((c) =>
                String(c._id),
              ),
        );
        const accepted = results.filter((row) => owned.has(row.cardId));
        if (!accepted.length) {
          throw AppError.badRequest('NO_CARDS', 'None of those cards are in this deck');
        }

        const existing = await FlashcardProgress.find({
          userId,
          cardId: { $in: accepted.map((row) => row.cardId) },
        }).lean();
        const byCard = new Map(existing.map((row) => [row.cardId, row]));
        const now = new Date();

        const writes = accepted.map((row) => {
          const prev = byCard.get(row.cardId);
          const streak = row.known ? (prev?.streak ?? 0) + 1 : 0;
          return {
            updateOne: {
              filter: { userId, cardId: row.cardId },
              update: {
                $set: {
                  deckId: id,
                  streak,
                  lastKnown: row.known,
                  lastSeenAt: now,
                  dueAt: nextDue(streak, now),
                },
                $inc: row.known ? { knownCount: 1 } : { unknownCount: 1 },
                $setOnInsert: { userId, cardId: row.cardId },
              },
              upsert: true,
            },
          };
        });
        await FlashcardProgress.bulkWrite(writes);

        const known = accepted.filter((row) => row.known).length;
        const xp = known * XP_PER_KNOWN_CARD;

        // Never allowed to fail the review: they did the work, and the activity feed is a record
        // of it, not a condition of it.
        recordActivity({
          userId,
          feature: FEATURE,
          kind: 'flashcards.reviewed',
          ref: id,
          minutes,
          meta: { deck: deck.title ?? '', cards: accepted.length, known, xp },
        }).catch((error: unknown) => {
          logger.warn({ deckId: id, reason: String(error) }, 'flashcard activity not recorded');
        });

        res.json({ reviewed: accepted.length, known, xp });
      }),
    );

    /** The one line the tools hub shows: how much is waiting for them. */
    router.get(
      '/flashcards/progress',
      ...learner,
      featureOn,
      handle(async (_req, res) => {
        const { userId } = userOf(res);
        const rows = await FlashcardProgress.find({ userId }).lean();
        const now = new Date();
        res.json({
          seen: rows.length,
          known: rows.filter((row) => row.lastKnown).length,
          due: rows.filter((row) => new Date(row.dueAt) <= now).length,
        });
      }),
    );

    app.use('/api', router);
  },
};
