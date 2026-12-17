import { describe, expect, it } from 'vitest';
import { GENERATION_STEPS, stageView } from '../stages';

/**
 * The screen used to show "Working…" for most of a run: its labels were `drafting`, `checking`,
 * `fixing` and `rendering`, and the engine emits `draft`, `validate`, `repair:<n>` and `done`
 * (`engine/app/core/pipeline/runner.py`). Only `context` ever matched (#190).
 */
describe('stageView', () => {
  const labelFor = (stage: string, percent: number) => stageView(stage, percent).step.label;

  it('names every stage the engine actually emits', () => {
    expect(labelFor('context', 0)).toBe('Understanding curriculum');
    expect(labelFor('context', 10)).toBe('Understanding curriculum');
    expect(labelFor('draft', 10)).toBe('Creating questions');
    expect(labelFor('draft', 45)).toBe('Creating questions');
    expect(labelFor('validate', 65)).toBe('Checking answers');
    expect(labelFor('done', 100)).toBe('Final quality check');
  });

  it('keeps every repair pass on the checking step', () => {
    // A sheet that needs no repair would otherwise skip a step on screen, which reads as a fault.
    expect(labelFor('repair:1', 80)).toBe('Checking answers');
    expect(labelFor('repair:2', 80)).toBe('Checking answers');
    expect(stageView('repair:3', 80).current).toBe(stageView('validate', 65).current);
  });

  it('ticks the steps that are behind it', () => {
    expect(stageView('context', 0).done).toEqual([]);
    expect(stageView('draft', 45).done).toEqual([0]);
    expect(stageView('validate', 65).done).toEqual([0, 1]);
    expect(stageView('done', 100).done).toEqual([0, 1, 2, 3]);
  });

  it('falls back to the percentage when the stage is one it has not met', () => {
    // A new engine stage must not strand the screen on step one.
    expect(labelFor('something-new', 90)).toBe('Designing worksheet');
    expect(labelFor('something-new', 99)).toBe('Final quality check');
    expect(labelFor('something-new', 5)).toBe('Understanding curriculum');
  });

  it('lets the stage decide, not the percentage', () => {
    // The percentage is the engine's too, but the stage is what is actually happening: a late
    // event with a low percentage is still late, and a high percentage does not skip a step.
    expect(stageView('done', 0).current).toBe(GENERATION_STEPS.length - 1);
    expect(labelFor('validate', 99)).toBe('Checking answers');
    expect(labelFor('draft', 79)).toBe('Creating questions');
  });

  it('accounts for every step by the time it finishes', () => {
    // "Designing worksheet" gets no event of its own — the engine composes the document inside
    // the run and only announces `done` — so it must be ticked, not left looking skipped.
    const end = stageView('done', 100);
    expect(end.done).toContain(3);
    expect(end.done).toHaveLength(GENERATION_STEPS.length - 1);
  });

  it('treats a cache hit as work already past the questions', () => {
    // `cached` means the engine reused a result it had already validated, so the writing and the
    // checking are behind us and only the finish is left; `done` follows straight after.
    expect(labelFor('cached', 100)).toBe('Designing worksheet');
    expect(stageView('cached', 100).done).toEqual([0, 1, 2]);
  });

  it('gives every step a label and a sentence', () => {
    expect(GENERATION_STEPS).toHaveLength(5);
    GENERATION_STEPS.forEach((step) => {
      expect(step.label.length).toBeGreaterThan(0);
      expect(step.detail.endsWith('.')).toBe(true);
    });
  });
});
