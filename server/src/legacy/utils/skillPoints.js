/**
 * The XP a skill is worth at each status — the only table that actually awards points today.
 *
 * It lived twice, identically, in `routes/skillquest.js` and `routes/quizzes.js`. Two copies of
 * the numbers that decide a learner's score is one copy too many: change one and the quiz and
 * the topic disagree about what the same piece of work was worth (#356).
 *
 * This is not the award table in `docs/tools/xp-system.md`. That one describes a per-activity
 * model — video, slides, worksheet, quiz — which nothing implements yet. This is per skill
 * status, and it is what runs.
 */
export const STATUS_POINTS = {
  not_started: 0,
  learning: 10,
  stronger: 20,
  champion: 40,
};

export default STATUS_POINTS;
