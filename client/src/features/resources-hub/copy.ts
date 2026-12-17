import {
  KEY_STAGE_IDS,
  getKeyStageId,
  getKeyStageLabel,
  isAlevelKeyStage,
  isComingSoonKeyStage,
  isEyfsKeyStage,
  isGcseKeyStage,
  isKs4OnlyKeyStage,
} from '../../utils/keyStages.js';

export type HubKeyStage = {
  id?: string;
  _id?: string;
  name?: string;
  key?: string;
};

export type HubKind = 'eyfs' | 'ks1' | 'ks2' | 'ks3' | 'gcse' | 'ks4' | 'alevel' | 'other';

export type HubChipId = 'popular' | 'practice' | 'homework' | 'revision' | 'subject' | 'year';

export type HubCardCopy = {
  id: string;
  title: string;
  meta: string;
  blurb: string;
  kind: HubKind;
  comingSoon: boolean;
};

/** Shown when the public key-stage list is empty so the hub still matches the landing. */
export const FALLBACK_STAGES: HubKeyStage[] = [
  { id: KEY_STAGE_IDS.eyfs, name: 'Early Years' },
  { id: KEY_STAGE_IDS.ks1, name: 'KS1' },
  { id: KEY_STAGE_IDS.ks2, name: 'KS2' },
  { id: KEY_STAGE_IDS.ks3, name: 'KS3' },
  { id: KEY_STAGE_IDS.gcse, name: 'GCSE' },
  { id: KEY_STAGE_IDS.alevel, name: 'A Level' },
];

export const HUB_CHIPS: { id: HubChipId; label: string }[] = [
  { id: 'popular', label: 'Popular' },
  { id: 'practice', label: 'Practice' },
  { id: 'homework', label: 'Homework' },
  { id: 'revision', label: 'Revision' },
  { id: 'subject', label: 'Subject' },
  { id: 'year', label: 'Year group' },
];

export function isHubComingSoon(ks: HubKeyStage | null | undefined): boolean {
  return Boolean(ks && (isComingSoonKeyStage(ks) || isAlevelKeyStage(ks)));
}

export function hubKind(ks: HubKeyStage): HubKind {
  if (isEyfsKeyStage(ks)) return 'eyfs';
  if (isAlevelKeyStage(ks)) return 'alevel';
  if (isGcseKeyStage(ks)) return 'gcse';
  if (isKs4OnlyKeyStage(ks)) return 'ks4';
  const short = String(getKeyStageLabel(ks)?.short || '').toLowerCase();
  if (short === 'ks1') return 'ks1';
  if (short === 'ks2') return 'ks2';
  if (short === 'ks3') return 'ks3';
  return 'other';
}

const COPY: Record<Exclude<HubKind, 'other'>, Omit<HubCardCopy, 'id' | 'comingSoon' | 'kind'>> = {
  eyfs: {
    title: 'Early Years',
    meta: 'Reception (Ages 3–5)',
    blurb: 'First steps in letters, numbers and play — gentle, colourful resources.',
  },
  ks1: {
    title: 'KS1 (Ages 5–7)',
    meta: 'Years 1–2',
    blurb: 'Build confidence in reading, writing and number with friendly practise.',
  },
  ks2: {
    title: 'KS2 (Ages 7–11)',
    meta: 'Years 3–6',
    blurb: 'Deepen knowledge across subjects with engaging, ready-to-use resources.',
  },
  ks3: {
    title: 'KS3 (Ages 11–14)',
    meta: 'Years 7–9',
    blurb: 'Ready for secondary — build independence and prepare for GCSEs.',
  },
  gcse: {
    title: 'GCSE (KS4)',
    meta: 'Years 10–11',
    blurb: 'Exam-ready resources for English, Maths, Science and more.',
  },
  ks4: {
    title: 'KS4',
    meta: 'Years 10–11',
    blurb: 'Exam-ready resources for English, Maths, Science and more.',
  },
  alevel: {
    title: 'A Level',
    meta: 'Years 12–13 (Ages 16–18)',
    blurb: 'Stretch further with advanced study resources for sixth form.',
  },
};

export function hubCardCopy(ks: HubKeyStage): HubCardCopy {
  const kind = hubKind(ks);
  const id = getKeyStageId(ks);
  const comingSoon = isHubComingSoon(ks);
  if (kind !== 'other') {
    return { id, kind, comingSoon, ...COPY[kind] };
  }
  const label = getKeyStageLabel(ks);
  return {
    id,
    kind,
    comingSoon,
    title: label.short || ks.name || 'Stage',
    meta: label.desc || '',
    blurb: comingSoon
      ? 'We are building this stage next.'
      : `Select to explore resources for ${label.short || ks.name || 'this stage'}.`,
  };
}
