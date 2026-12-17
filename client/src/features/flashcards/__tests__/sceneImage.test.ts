import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SCENE_STAGES, SCENE_SUBJECTS, sceneImage, sceneSubject } from '../sceneImage';

/**
 * Which painted background a study screen loads (#1021, #1029).
 *
 * Two things are worth protecting, and both are checked against the **real folder** rather than
 * against a list copied out of the source — a test that only agrees with the code would have
 * agreed with the bug that put a KS1 science scene behind a KS3 chemistry card.
 *
 *   1. Every path this can produce is a file that is really there.
 *   2. A subject never resolves to a different subject's picture.
 */

const FOLDER = path.resolve(__dirname, '../../../../public/images/scenes');

describe('picking a scene', () => {
  it('matches a subject by what it is about, not by exact name', () => {
    expect(sceneSubject('Mathematics')).toBe('maths');
    expect(sceneSubject('Number & Place Value')).toBe('maths');
    expect(sceneSubject('Phonics')).toBe('english');
    expect(sceneSubject('English Literature')).toBe('english');
  });

  it('keeps the sciences apart', () => {
    expect(sceneSubject('Chemistry')).toBe('chemistry');
    expect(sceneSubject('Biology')).toBe('biology');
    expect(sceneSubject('Physics')).toBe('physics');
    expect(sceneSubject('Combined Science')).toBe('science');
  });

  it('gives a chemistry deck a chemistry picture at every key stage', () => {
    // The bug: a Year 1 account opening a KS3 chemistry deck got KS1's *science* scene, so a
    // child in a lab coat with a ladybird sat behind a chemistry card. Subject fidelity first.
    for (const stage of SCENE_STAGES) {
      expect(sceneImage(stage, 'Chemistry')).toBe(`/images/scenes/${stage}-chemistry.jpg`);
      expect(sceneImage(stage, 'Biology')).toBe(`/images/scenes/${stage}-biology.jpg`);
      expect(sceneImage(stage, 'Physics')).toBe(`/images/scenes/${stage}-physics.jpg`);
    }
  });

  it('falls back to general rather than to another subject', () => {
    expect(sceneSubject('History')).toBe('general');
    expect(sceneSubject('')).toBe('general');
    expect(sceneSubject(undefined)).toBe('general');
    expect(sceneImage('ks1', 'History')).toBe('/images/scenes/ks1-general.jpg');
  });

  it('only ever names a file that is really on disk', () => {
    const subjects = [
      'Maths', 'Mathematics', 'English', 'English Literature', 'Science', 'Combined Science',
      'Biology', 'Chemistry', 'Physics', 'History', 'Latin', 'Art', '',
    ];

    for (const stage of SCENE_STAGES) {
      for (const subject of subjects) {
        const file = path.join(FOLDER, path.basename(sceneImage(stage, subject)));
        expect(existsSync(file), `${stage} / ${subject || '(none)'} -> ${file}`).toBe(true);
      }
    }
  });

  it('has all 28 files, so no combination can be missing', () => {
    for (const stage of SCENE_STAGES) {
      for (const subject of SCENE_SUBJECTS) {
        expect(existsSync(path.join(FOLDER, `${stage}-${subject}.jpg`)), `${stage}-${subject}`).toBe(true);
      }
    }
  });

  it('gives each key stage its own picture of the same subject', () => {
    expect(sceneImage('ks1', 'Maths')).not.toBe(sceneImage('gcse', 'Maths'));
    expect(sceneImage('ks1', 'Maths')).toBe('/images/scenes/ks1-maths.jpg');
  });
});
