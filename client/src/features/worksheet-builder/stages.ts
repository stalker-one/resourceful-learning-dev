/**
 * What the generation screen says, driven by the engine's own progress events.
 *
 * The engine emits five stages — `context`, `draft`, `validate`, `repair:<n>` and `done` — with
 * the percentages in `engine/app/core/pipeline/runner.py`. The design names five steps, which are
 * not the same five: it splits the finishing work into "designing" and a final check, and it does
 * not show the repair loop as a step of its own (a sheet that needed no repair would then skip a
 * step on screen, which reads as something going wrong).
 *
 * So the repair loop belongs to "Checking answers" — it is the checking cycle — and the two
 * finishing steps are driven by how far the engine says it is. Nothing here invents progress: a
 * step only lights up once an event has put us past it.
 */

export type GenerationStep = {
  key: string;
  /** The step's name on the rail. */
  label: string;
  /** What it is doing, in a sentence, under the bar. */
  detail: string;
};

export const GENERATION_STEPS: GenerationStep[] = [
  {
    key: 'curriculum',
    label: 'Understanding curriculum',
    detail: 'Reading the topic and what it expects at this year group.',
  },
  {
    key: 'questions',
    label: 'Creating questions',
    detail: 'Writing questions that match the topic and the difficulty you chose.',
  },
  {
    key: 'answers',
    label: 'Checking answers',
    detail: 'Making sure every answer is correct and at the right level.',
  },
  {
    key: 'layout',
    label: 'Designing worksheet',
    detail: 'Laying the questions out on the page with room to work.',
  },
  {
    key: 'final',
    label: 'Final quality check',
    detail: 'One last look over the whole sheet before you see it.',
  },
];

/** Where each engine stage lands on the rail. `repair:<n>` is still the checking cycle. */
const STEP_OF_STAGE: Record<string, number> = {
  context: 0,
  draft: 1,
  validate: 2,
  repair: 2,
  // A cache hit skips the pipeline: the sheet exists already, so only the finish is left.
  cached: 3,
  done: 4,
  complete: 4,
};

/** Only consulted for a stage this file has never met, so a new one cannot strand the rail. */
const LAYOUT_FROM_PERCENT = 80;
const FINAL_FROM_PERCENT = 95;

export type StageView = {
  /** Index into `GENERATION_STEPS` of the step being worked on now. */
  current: number;
  step: GenerationStep;
  /** Steps already finished, so the rail can tick them. */
  done: number[];
};

export function stageView(stage: string, percent: number): StageView {
  // `repair:1`, `repair:2`, … all mean the same step.
  const key = stage.split(':')[0] ?? '';
  const fromStage = STEP_OF_STAGE[key];
  // The engine's stage is what is happening, so it decides — the percentage never overrules it.
  // The bands are the fallback for a stage this file has not met, so a stage added to the engine
  // later leaves the rail roughly right instead of stuck on step one.
  const current = fromStage
    ?? (percent >= FINAL_FROM_PERCENT ? 4 : percent >= LAYOUT_FROM_PERCENT ? 3 : 0);
  const capped = Math.min(Math.max(current, 0), GENERATION_STEPS.length - 1);
  return {
    current: capped,
    step: GENERATION_STEPS[capped] as GenerationStep,
    done: Array.from({ length: capped }, (_, index) => index),
  };
}
