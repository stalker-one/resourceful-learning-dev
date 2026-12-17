export const KEY_STAGE_IDS = {
  eyfs: '691d42e466ef55875eb1e5ba',
  ks1: '691e900f1657731ee66dc91b',
  ks2: '691e90251657731ee66dc91e',
  ks3: '691d415566ef55875eb1e524',
  ks4: '691e902c1657731ee66dc921',
  gcse: '6a718b092dd87bfe2edca1bd',
  alevel: '691e903e1657731ee66dc924',
};

export function getKeyStageId(ks) {
  return String(ks?.id || ks?._id || '');
}

function stageText(ks) {
  const key = String(ks?.key || '').toLowerCase();
  const name = String(ks?.name || '').toLowerCase();
  return { key, name, combined: `${key} ${name}` };
}

export function isGcseKeyStage(ks) {
  if (!ks) return false;
  if (isKs4OnlyKeyStage(ks)) return false;
  const id = getKeyStageId(ks);
  const { combined } = stageText(ks);
  if (id === KEY_STAGE_IDS.gcse) return true;
  return combined.includes('gcse');
}

export function isKs4OnlyKeyStage(ks) {
  if (!ks) return false;
  const id = getKeyStageId(ks);
  if (id === KEY_STAGE_IDS.ks4) return true;
  const { key, name } = stageText(ks);
  const hasKs4 = key.includes('ks4') || key.includes('ks 4') || name.includes('ks4') || name.includes('ks 4');
  const hasGcse = key.includes('gcse') || name.includes('gcse');
  return hasKs4 && !hasGcse;
}

export function isKs4OrGcseKeyStage(ks) {
  return isGcseKeyStage(ks) || isKs4OnlyKeyStage(ks);
}

export function isEyfsKeyStage(ks) {
  const id = getKeyStageId(ks);
  const { key, name, combined } = stageText(ks);
  if (id === KEY_STAGE_IDS.eyfs) return true;
  return key.includes('eyfs') || key.includes('early') || name.includes('eyfs') || name.includes('early years');
}

export function isAlevelKeyStage(ks) {
  const id = getKeyStageId(ks);
  const { key, name, combined } = stageText(ks);
  if (id === KEY_STAGE_IDS.alevel) return true;
  const compact = combined.replace(/[\s_-]+/g, '');
  return compact.includes('alevel')
    || key.includes('a-level')
    || name.includes('a-level')
    || name.includes('a level')
    || name.includes('a levels')
    || /year\s*1[23]/.test(combined);
}

export function isComingSoonKeyStage(ks) {
  if (!ks) return false;
  return isAlevelKeyStage(ks);
}

export function isComingSoonKeyStageId(id) {
  const value = String(id || '');
  if (!value) return false;
  const lower = value.toLowerCase();
  if (value === KEY_STAGE_IDS.alevel) return true;
  if (lower.includes('alevel') || lower.includes('a-level') || lower.includes('a level')) return true;
  if (lower.replace(/[\s_-]+/g, '').includes('alevel')) return true;
  if (/year\s*1[23]/.test(lower)) return true;
  return false;
}

export function findKeyStage(keyStages, hint) {
  const value = String(hint || '').trim();
  if (!value) return null;
  const list = Array.isArray(keyStages) ? keyStages : [];

  let stage = list.find((k) => getKeyStageId(k) === value);
  if (stage) return stage;

  const lower = value.toLowerCase();
  stage = list.find((k) => String(k.key || '').toLowerCase() === lower);
  if (stage) return stage;

  if (
    lower === KEY_STAGE_IDS.alevel
    || lower.includes('alevel')
    || lower.includes('a-level')
    || lower.includes('a level')
    || lower.replace(/[\s_-]+/g, '').includes('alevel')
    || /year\s*1[23]/.test(lower)
  ) {
    stage = list.find((k) => isAlevelKeyStage(k));
    if (stage) return stage;
  }

  if (
    lower === KEY_STAGE_IDS.gcse
    || lower.includes('gcse')
    || /year\s*1[01]/.test(lower)
  ) {
    stage = list.find((k) => isGcseKeyStage(k));
    if (stage) return stage;
  }

  if (
    lower === KEY_STAGE_IDS.ks4
    || lower.includes('ks4')
    || lower.includes('ks 4')
  ) {
    stage = list.find((k) => isKs4OnlyKeyStage(k)) || list.find((k) => isGcseKeyStage(k));
    if (stage) return stage;
  }

  stage = list.find((k) => String(k.name || '').toLowerCase().includes(lower));
  return stage || null;
}

export function resolveKeyStageId(keyStages, hint) {
  const stage = findKeyStage(keyStages, hint);
  return stage ? getKeyStageId(stage) : String(hint || '').trim();
}

export function getGradesForKeyStage(keyStages, hint) {
  const ks = findKeyStage(keyStages, hint);
  if (!ks) return [];
  const grades = Array.isArray(ks.grades) ? ks.grades : [];
  if (grades.length) return grades;

  const { name, key } = stageText(ks);
  const isGcseStage = isKs4OrGcseKeyStage(ks);
  const pool = [];
  (Array.isArray(keyStages) ? keyStages : []).forEach((stage) => {
    (Array.isArray(stage.grades) ? stage.grades : []).forEach((g) => pool.push(g));
  });

  if (isGcseStage) {
    return pool.filter((g) => {
      const n = String(g.name || '').toLowerCase();
      const k = String(g.key || '').toLowerCase();
      return n.includes('gcse') || k.includes('gcse') || /year\s*1[01]/.test(n) || n.includes('ks4');
    });
  }

  const needle = String(name || key || '').toLowerCase();
  if (!needle) return [];
  return pool.filter((g) => {
    const n = String(g.name || '').toLowerCase();
    const k = String(g.key || '').toLowerCase();
    return n.includes(needle) || k.includes(needle);
  });
}

export function rankKeyStage(ks) {
  const { key, name, combined } = stageText(ks);
  if (key.includes('early') || key.includes('eyfs') || name.includes('early') || name.includes('eyfs')) return 0;
  if (key.includes('ks1') || name.includes('ks1') || name.includes('ks 1')) return 1;
  if (key.includes('ks2') || name.includes('ks2') || name.includes('ks 2')) return 2;
  if (key.includes('ks3') || name.includes('ks3') || name.includes('ks 3')) return 3;
  if (key.includes('ks4') || name.includes('ks4') || name.includes('ks 4')) return 4;
  if (key.includes('gcse') || name.includes('gcse')) return 5;
  if (
    key.includes('alevel')
    || key.includes('a-level')
    || name.includes('a level')
    || name.includes('a-level')
    || name.includes('a levels')
    || combined.replace(/[\s_-]+/g, '').includes('alevel')
  ) return 6;
  return 99;
}

export function sortKeyStages(list) {
  return (Array.isArray(list) ? list : []).slice().sort((a, b) => rankKeyStage(a) - rankKeyStage(b));
}

export function getKeyStageLabel(ks) {
  const { name } = stageText(ks);
  const comingSoon = isComingSoonKeyStage(ks);

  if (name.includes('ks1') || name.includes('ks 1')) return { short: 'KS1', desc: 'Years 1-2', comingSoon };
  if (name.includes('ks2') || name.includes('ks 2')) return { short: 'KS2', desc: 'Years 3-6', comingSoon };
  if (name.includes('ks3') || name.includes('ks 3')) return { short: 'KS3', desc: 'Years 7-9', comingSoon };
  if (isKs4OnlyKeyStage(ks)) return { short: 'KS4', desc: 'Years 10-11', comingSoon: false };
  if (isGcseKeyStage(ks)) return { short: 'GCSE', desc: 'Years 10-11', comingSoon: false };
  if (isAlevelKeyStage(ks)) return { short: 'A Level', desc: 'Years 12-13', comingSoon: false };
  if (isEyfsKeyStage(ks)) return { short: 'EYFS', desc: 'Early Years', comingSoon: false };

  return { short: ks?.name || 'Stage', desc: '', comingSoon };
}

export function inferKeyStageIdFromGradeName(gradeName) {
  const n = String(gradeName || '').toLowerCase();
  // Nursery / Reception are EYFS — check before Year 1–2 so early years never land on KS1 (#791).
  if (/\bnursery\b/.test(n) || /\breception\b/.test(n) || /early|eyfs/.test(n)) {
    return KEY_STAGE_IDS.eyfs;
  }
  if (/year\s*(7|8|9)/.test(n) || /ks3/.test(n)) return KEY_STAGE_IDS.ks3;
  if (/year\s*(10|11)/.test(n) || /gcse/.test(n) || /ks4/.test(n)) return KEY_STAGE_IDS.gcse;
  if (/year\s*(12|13)/.test(n) || /a\s*-?level/.test(n)) return KEY_STAGE_IDS.alevel;
  if (/year\s*(1|2)/.test(n) || /ks1/.test(n)) return KEY_STAGE_IDS.ks1;
  if (/year\s*(3|4|5|6)/.test(n) || /ks2/.test(n)) return KEY_STAGE_IDS.ks2;
  return '';
}
