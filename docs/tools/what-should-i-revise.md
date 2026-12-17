# What Should I Revise?

*One button. A mission.* Feature key: `revise-now`. Phase 3 (Sprint 6).

## Behaviour
One button (home + tools hub) → choose 15 / 30 / 45 minutes → the engine assembles a **mission** from existing RL content: ordered blocks (`recall | practice | mistakes | test | watch | flashcards`) with minutes, each linked to a concrete activity (Skill Quest topic/quiz, Test Me, Mistake Bank session, flashcards, hub video). Selection uses the learning profile: completed Skill Quest units, quiz scores, Mistake Bank due items, mastery/knowledge health (Mastered / Fading / Needs revision), and the exam plan if one exists (aligns with today's plan rather than competing with it).

## Contracts
`POST /api/revise-now/missions { minutes }` → server builds `learnerContext` (weak topics, due mistakes, fading topics, active plan) → engine `POST /tools/revise-now/plan` → `{ blocks: [ { kind, minutes, activity, why } ] }` (deterministic composer; LLM only for the one-line "why" per block, cached). `POST /api/revise-now/missions/:id/blocks/:bid/complete` records activity; finishing the mission awards XP.

## Knowledge Health (shared, Sprint 6)
`learningProfile.getKnowledgeHealth(userId)` → per topic `mastered | fading | needs_revision | not_started` from mastery score and recency (forgetting-curve decay). Powers this tool, Revision Roulette weighting, Weakness Radar UI, and the parent brief.

## Acceptance
Mission generated in < 2 s; blocks always link to real activities; mission respects the exam plan when present; measurable: completion rate and XP recorded.
