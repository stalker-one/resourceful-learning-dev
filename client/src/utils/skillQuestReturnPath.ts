/** Anchor for Back to Skill Quest — lands on the board, not the hero/banners (#454). */
export const SKILL_QUEST_BOARD_HASH = 'skill-quest';

export function buildSkillQuestReturnPath({
  returnTo = '',
  gradeId = '',
  keyStageId = '',
  subjectId = '',
  unitId = '',
  yearName = '',
}: {
  returnTo?: string;
  gradeId?: string;
  keyStageId?: string;
  subjectId?: string;
  unitId?: string;
  /** Browsed year label; when omitted with a grade id, a stale `year` query is dropped (#769). */
  yearName?: string;
}) {
  const withoutHash = (returnTo || '').split('#')[0];
  const basePath = withoutHash.split('?')[0] || '/packs';
  const onPacks = basePath === '/packs' || basePath.endsWith('/packs');
  const params = new URLSearchParams(withoutHash.includes('?') ? withoutHash.split('?')[1] : '');
  if (onPacks) params.set('view', 'skillquest');
  if (gradeId) params.set('grade', gradeId);
  if (yearName) params.set('year', yearName);
  else if (gradeId) params.delete('year');
  if (keyStageId) params.set('keyStage', keyStageId);
  else if (gradeId) params.delete('keyStage');
  if (subjectId) params.set('subject', subjectId);
  if (unitId) params.set('unit', unitId);
  const qs = params.toString();
  const path = qs ? `${basePath}?${qs}` : basePath;
  return `${path}#${SKILL_QUEST_BOARD_HASH}`;
}
