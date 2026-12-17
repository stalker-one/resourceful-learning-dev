/**
 * Shared request/response types.
 *
 * New HTTP contracts are defined here (and later inferred from zod on the server). This file is
 * the authority; the shapes the client consumes are declared again in
 * `client/src/contracts/index.ts`, because each image is built from its own package and neither
 * can import the other's source. Change one, change the other.
 */

export type JsonErrorBody = {
  code: string;
  message: string;
  details?: Record<string, unknown>;
  requestId?: string;
};

export type FeatureFlag = {
  enabled: boolean;
  roles?: string[];
  plans?: string[];
};

export type FeaturesResponse = {
  features: Record<string, FeatureFlag>;
};

export type FeatureUser = {
  role?: string;
  plan?: string;
};

/** The product's roles (ADR-0004). Legacy `admin` maps to `platform_admin` on sign-in. */
export type Role = 'platform_admin' | 'school_admin' | 'teacher' | 'parent' | 'student';

export type SessionUser = {
  id: string;
  email: string;
  /** Private real name. Not shown on friend lists or public profiles. */
  name: string;
  role: Role;
  schoolId: string;
  /**
   * Has this address been confirmed (#631)? Present on every session so anything that counts
   * accounts can tell a typed address from an owned one instead of assuming.
   */
  emailVerified: boolean;
  /** Public unique username. Students only. */
  displayName?: string;
  /** Private-by-default friend code. Students only; shown to the owner. */
  friendCode?: string;
};

export type MeResponse = {
  loggedIn: boolean;
  user?: SessionUser;
};

/* ---- English Hub: Read the Full Text (#925; shapes in docs/tools/english-hub.md) ---- */

export type EnglishHubFullTextLine = {
  id: string;
  kind: 'speech' | 'direction' | 'paragraph';
  /** Set on the first line of a speech only. */
  speaker?: string;
  text: string;
  noteId?: string;
};

export type EnglishHubFullTextNote = {
  id: string;
  quote: string;
  meaning: string;
  simpleEnglish: string;
  whyItMatters: string;
  analysis?: string;
  related: { kind: 'theme' | 'context' | 'quotation' | 'character'; label: string; sectionKey: string }[];
};

export type EnglishHubFullTextScene = {
  key: string;
  label: string;
  title: string;
  location: string;
  lines: EnglishHubFullTextLine[];
  notes: EnglishHubFullTextNote[];
  recap: { whatHappened: string; whyItMatters: string; quote: string; checkHref: string | null } | null;
};

export type EnglishHubFullTextContentsResponse = {
  parts: { key: string; label: string; scenes: { key: string; label: string; title: string }[] }[];
  /** `null` when the learner is signed out. */
  progress: { readSceneKeys: string[] } | null;
};

export type EnglishHubFullTextSceneResponse = {
  scene: EnglishHubFullTextScene;
  prevSceneKey: string | null;
  nextSceneKey: string | null;
  /** 1-based position across the whole text. */
  index: number;
  total: number;
};
