import type { FeatureFlag } from '../../types/index.js';

/**
 * Which plans include a tool, read off the pricing page.
 *
 * Each plan gets its own tools, not everyone's. The page sells "revision tools & AI quizzes"
 * only under Full Access; Family Access is "everything in Full Access", so the two travel
 * together; and the School licence is sold as every tool, so it joins them.
 *
 * `teacher-individual` is deliberately **not** here. The Teacher card sells the Teacher Hub,
 * lesson resources and assigning worksheets — it does not sell the AI revision tools, and a plan
 * list is where that promise is kept rather than quietly widened.
 *
 * The **Worksheet Builder is deliberately not listed here**, even though One Subject names
 * worksheets. It has a free allowance instead — `worksheets/policies.ts` gives anyone without a
 * subscription 3 a month, rising to 15 on One Subject and 50 on Full Access — so the tiering is
 * the quota's job and a `plans` entry here would delete the free funnel entirely. A tool gets a
 * `plans` entry only when no plan at all means no access.
 */
// `insider` is the £1 team plan (#696): sold as everything, so it travels with Full Access rather
// than needing its own `plans` entry on every tool — and so a tool added later includes it by
// default instead of silently excluding the people testing the product.
const FULL_ACCESS = ['full-access', 'family-access', 'school-pro-teacher', 'insider'];

const LEARNER_ROLES = ['student', 'teacher', 'parent', 'school_admin', 'platform_admin'];

/**
 * Known feature keys and their defaults when FEATURES_ENABLED is empty.
 * A non-empty FEATURES_ENABLED env value is an allowlist (unlisted keys off).
 *
 * `plans` is the paywall: a signed-in user whose active plan is not listed is refused with 402
 * and the list of plans that would let them in. A key with no `plans` is not plan-gated at all —
 * which is deliberate for the hubs and for `tools-hub`, since the hub only lists the tools and
 * each tool answers for itself.
 */
export const FEATURE_DEFAULTS: Record<string, FeatureFlag> = {
  'tools-hub': { enabled: true },
  // No `plans` here: worksheet policies refuse `free` with PLAN_REQUIRED (#887) and tier paid quotas.
  'worksheet-builder': {
    enabled: true,
    roles: LEARNER_ROLES,
  },
  // No `roles`: they decide who sees it in the header, and that is everyone. The module itself
  // refuses anyone who is not a student (#1151).
  'exam-plan': { enabled: false, plans: FULL_ACCESS },
  // LessonStudio (#1234): the teacher planning tool. Any signed-in account on a paid plan, the
  // same gate as My Exam Planner, plus the Teacher plan — a lesson planner is exactly what that
  // card sells, so leaving it out would lock the people the tool is for. No `roles`: anyone with
  // the plan may plan lessons. Off until FEATURES_ENABLED lists it.
  'lesson-studio': { enabled: false, plans: [...FULL_ACCESS, 'teacher-individual'] },
  // Free for every signed-in account (#1223): no `plans`, and the module's own sign-in check is the
  // only door. On by default and in SHIPPED_PAGE_FLAGS, so a production allowlist keeps it live.
  'grade-calculator': { enabled: true },
  'test-me': { enabled: false, plans: FULL_ACCESS },
  'revision-roulette': { enabled: false, plans: FULL_ACCESS },
  'word-quest': { enabled: false, plans: FULL_ACCESS },
  'daily-challenge': { enabled: false, plans: FULL_ACCESS },
  'mistake-bank': { enabled: false, plans: FULL_ACCESS },
  'revise-now': { enabled: false, plans: FULL_ACCESS },
  flashcards: { enabled: false, plans: FULL_ACCESS },
  'quiz-battle': { enabled: false, plans: FULL_ACCESS },
  'parent-brief': { enabled: false, roles: ['parent', 'platform_admin'] },
  'parent-hub': { enabled: true, roles: ['parent', 'platform_admin'] },
  'teacher-hub': { enabled: true, roles: ['teacher', 'platform_admin'] },
  'school-hub': { enabled: true, roles: ['school_admin', 'platform_admin'] },
  // Not plan-gated, and it cannot be from here. The pricing page badges English as included in
  // Full Access, so gating it looks right — but the English Hub's read routes carry no auth at
  // all (`requireFeature` is their only middleware), so `req.user` is always undefined and a
  // `plans` entry would answer 402 to every visitor including signed-in ones. Paywalling it means
  // first putting the learner middleware on those routes, which also turns a public page into a
  // paid one. That is a product change, not a catalogue line.
  'english-hub': { enabled: true },
  'rewards-centre': { enabled: true },
  leaderboard: { enabled: true, roles: ['student', 'parent', 'teacher'] },
  // Off until the generated questions have been watched in production. With it off the legacy
  // route serves the hand-typed questions exactly as before, so the way back is this line (#638).
  'skill-quest-quiz': { enabled: false },
  'ai-tutor': { enabled: false, plans: FULL_ACCESS },
  /**
   * The affiliate programme (#808).
   *
   * No `roles`: every signed-in account may *read* the programme, and who may **apply** is a
   * rule the service enforces per request rather than a door the catalogue closes — a student
   * who never learns the programme exists never mentions it to a parent.
   */
  // On by default and in SHIPPED_PAGE_FLAGS: the programme has shipped, and a production
  // allowlist that names tools would otherwise leave every account on Coming Soon (#843).
  affiliates: { enabled: true },
  /**
   * Subscription & Billing, for every role that can hold a plan (#780).
   *
   * No `plans` entry, and that is the point: the account that most needs this page is the one
   * whose plan has lapsed. Paywalling the billing screen would lock somebody out of the means to
   * start paying us again. No `roles` either — a student on a parent's plan is told so here
   * rather than left guessing.
   */
  'billing-centre': { enabled: true },
  /**
   * A game linked to RL student accounts (#993): sign-in through RL, profile, XP. On, and in
   * SHIPPED_PAGE_FLAGS, because a game in players' hands must not stop working when a production
   * allowlist of tools forgets it. The game's own routes still need a `game` API key.
   */
  'game-integration': { enabled: true },
  /** A student's set homework (#934): open to every learner; the teacher side is `teacher-hub`. */
  homework: { enabled: true },
  /**
   * Worksheets in Google Docs / Drive served as a PDF from our own address (#1045), so a customer
   * never lands on Google's editor ("Request edit access", the owner's email). Must stay on.
   */
  'file-proxy': { enabled: true },
  /**
   * The RL Learning Assistant (#1254): the floating helper that finds topics, resources and tools.
   * Open to everyone, signed in or not, and in SHIPPED_PAGE_FLAGS so a production allowlist of
   * tools does not hide it.
   */
  'learning-assistant': { enabled: true },
};

export const FEATURE_KEYS = Object.keys(FEATURE_DEFAULTS);
