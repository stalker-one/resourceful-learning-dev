import { buildSkillQuestReturnPath, SKILL_QUEST_BOARD_HASH } from './skillQuestReturnPath';
import { getLastActivity } from './profile.js';

/** Scroll the window to the top — use after route changes or page data loads. */
export function scrollToTop(behavior = 'auto') {
  try {
    window.scrollTo({ top: 0, left: 0, behavior });
  } catch {
    window.scrollTo(0, 0);
  }
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;
}

function pathMissingGrade(path) {
  const base = String(path || '').split('#')[0];
  if (!base.includes('?')) return true;
  try {
    const qs = base.split('?')[1] || '';
    return !new URLSearchParams(qs).get('grade');
  } catch {
    return true;
  }
}

function returnFromLastActivity(fallbackPath) {
  const last = getLastActivity();
  if (!last || (!last.gradeId && !last.subjectId && !last.unitId)) return fallbackPath;
  const withoutHash = String(fallbackPath || '/packs').split('#')[0];
  const basePath = withoutHash.split('?')[0] || '/packs';
  const onHub = basePath === '/packs' || basePath.endsWith('/packs') || basePath === '/skill-quest';
  const returnTo = onHub ? basePath : '/packs';
  return buildSkillQuestReturnPath({
    returnTo,
    gradeId: last.gradeId || '',
    keyStageId: last.keyStageId || '',
    subjectId: last.subjectId || '',
    unitId: last.unitId || '',
  });
}

/** Build a return path from router location state, with a safe fallback. */
export function getReturnPath(location, fallback = `/packs?view=skillquest#${SKILL_QUEST_BOARD_HASH}`) {
  const state = location?.state || {};
  const direct = state.returnTo || state.from;
  if (typeof direct === 'string' && direct.startsWith('/')) {
    // Quiz Back is one page: the topic the learner just left, not the hub.
    if (direct.includes('/skill-quest/topic/')) {
      return direct.split('#')[0];
    }
    if (pathMissingGrade(direct)) {
      return returnFromLastActivity(direct);
    }
    return direct;
  }

  return returnFromLastActivity(fallback);
}

/** Quiz Exit / results Back: the previous page, with the year carried in state. */
export function quizBackLocation(location, fallback = '/skill-quest') {
  const path = getReturnPath(location, fallback);
  const state = location?.state || {};
  if (!String(path).includes('/skill-quest/topic/')) return path;
  const [pathname, search = ''] = String(path).split('?');
  return {
    pathname,
    search: search ? `?${search}` : '',
    state: {
      gradeId: state.gradeId || '',
      keyStageId: state.keyStageId || '',
      subjectId: state.subjectId || '',
      unitId: state.unitId || '',
      returnTo: typeof state.boardReturnTo === 'string' ? state.boardReturnTo : '',
    },
  };
}

/** Current pathname + search for passing as navigation state. */
export function currentPath(location) {
  return `${location?.pathname || ''}${location?.search || ''}` || '/';
}

export function quizNavigationState(returnTo, extras = {}) {
  const path = String(returnTo || '').trim();
  return { from: path, returnTo: path, ...extras };
}

/** Skill Quest board URL with grade/subject/unit for quiz Exit and Back. */
export function skillQuestReturnFromTopic(locationState, topic, topicPath) {
  const st = locationState || {};
  const gradeId = st.gradeId || topic?.grade?.id || topic?.gradeId || '';
  const yearName = st.gradeName || topic?.grade?.name || topic?.gradeName || '';
  return buildSkillQuestReturnPath({
    returnTo: typeof st.returnTo === 'string' && st.returnTo ? st.returnTo : topicPath,
    gradeId,
    keyStageId: st.keyStageId || '',
    subjectId: st.subjectId || topic?.subjectId || '',
    unitId: st.unitId || topic?.unit?.id || topic?.unitId || '',
    yearName,
  });
}

export function buildSkillQuestQuizNavigation(location, ctx = {}) {
  const returnTo = buildSkillQuestReturnPath({
    returnTo: currentPath(location),
    gradeId: ctx.gradeId || '',
    keyStageId: ctx.keyStageId || '',
    subjectId: ctx.subjectId || '',
    unitId: ctx.unitId || '',
    yearName: ctx.gradeName || '',
  });
  return quizNavigationState(returnTo, {
    gradeName: ctx.gradeName || '',
    title: ctx.title || '',
  });
}
