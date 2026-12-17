/**
 * LessonStudio's plain helpers and constants: no components here, so the component files keep
 * React fast refresh and the helpers stay easy to unit-test.
 */

import { ApiRequestError } from '../../core/api';
import type { Attainment, ClassInput, ClassSuggestion, ClassView, SuggestionField, TeachingProfile } from './types';

export const HUB_CURRICULUM = 'National Curriculum (England)';

/** Curricula teachers name most often; any other can be typed. */
export const OTHER_CURRICULA = [
  'US Common Core State Standards',
  'Massachusetts Curriculum Frameworks',
  'UAE Ministry of Education',
  'Cambridge International',
  'International Baccalaureate (IB)',
  'Scottish Curriculum for Excellence',
  'Welsh Curriculum for Wales',
  'Northern Ireland Curriculum',
  'Indian CBSE',
  'Australian Curriculum',
];

export const COUNTRIES = [
  'United Kingdom',
  'United Arab Emirates',
  'Saudi Arabia',
  'Qatar',
  'Kuwait',
  'Bahrain',
  'Oman',
  'Pakistan',
  'India',
  'United States',
  'Ireland',
  'Australia',
  'Other',
];

export function errorText(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const invalid = validationText(error);
  if (invalid) return invalid;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

/** Words for the fields the server names in a validation error (#1301). */
const FIELD_WORDS: Record<string, string> = {
  pupilCount: 'number of pupils',
  duration: 'lesson length',
  supportGroups: 'support group',
  pupils: 'pupil',
  needs: 'learning need',
  priorLearning: 'what the class has already learned',
  yearGroup: 'year group',
  keyStage: 'key stage',
  curriculumName: 'curriculum',
  strategy: 'how you support them',
  teacherNotes: 'activity ideas',
  sections: 'lesson part',
};

/** "body.supportGroups.1.name" → "Support group 2 name": where the problem is, in the teacher's words. */
export function fieldLabel(path: string): string {
  const parts = path.split('.').filter((part, index) => !(index === 0 && ['body', 'query', 'params'].includes(part)));
  const words = parts.map((part) =>
    /^\d+$/.test(part) ? String(Number(part) + 1) : FIELD_WORDS[part] ?? part.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase(),
  );
  const text = words.join(' ').trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : 'This form';
}

/** A schema message, said the way a teacher would want to hear it. Custom messages pass through. */
export function plainIssue(message: string): string {
  const longest = /expected (?:string|array) to have <=?\s*(\d+) (characters|items)/.exec(message);
  if (longest) return `keep it to ${longest[1]} ${longest[2] === 'items' ? 'or fewer' : 'characters or fewer'}`;
  const shortest = /expected (?:string|array) to have >=?\s*(\d+)/.exec(message);
  if (shortest) return shortest[1] === '1' ? 'fill this in' : `use at least ${shortest[1]} characters`;
  const most = /expected number to be <=?\s*(-?\d+)/.exec(message);
  if (most) return `use ${most[1]} or less`;
  const least = /expected number to be >=?\s*(-?\d+)/.exec(message);
  if (least) return `use ${least[1]} or more`;
  if (/expected int/.test(message)) return 'use a whole number';
  if (/^Invalid option/.test(message)) return 'choose one of the options';
  if (/expected number, received NaN/.test(message)) return 'enter a number';
  return message.replace(/\.$/, '');
}

/**
 * A validation failure as sentences that name each field and what to change, instead of
 * "Request validation failed" (#1301). Empty when the error is not a validation failure.
 */
export function validationText(error: unknown): string {
  if (!(error instanceof ApiRequestError) || error.code !== 'VALIDATION_ERROR') return '';
  const issues = (error.details?.issues ?? []) as Array<{ path?: unknown; message?: unknown }>;
  const lines = issues
    .filter((issue) => typeof issue.message === 'string')
    .map((issue) => `${fieldLabel(String(issue.path ?? ''))}: ${plainIssue(String(issue.message))}.`);
  const unique = [...new Set(lines)];
  if (unique.length === 0) return error.message && error.message !== 'Request validation failed' ? error.message : 'Some details need changing before this can be saved.';
  return unique.length > 3 ? `${unique.slice(0, 3).join(' ')} And ${unique.length - 3} more.` : unique.join(' ');
}

export function greetingFor(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

/** A whole number as a share of another, for progress bars; 0 of 0 is 0%. */
export function percent(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return Math.round((Math.min(part, whole) / whole) * 100);
}

export function initialsOf(name: string | undefined): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'LS';
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1]?.[0] ?? '' : '')).toUpperCase();
}

/** Adds a dictated phrase to what is already typed, with a full stop between sentences. */
export function appendSpoken(current: string, spoken: string): string {
  const phrase = spoken.trim();
  if (!phrase) return current;
  const capital = phrase.charAt(0).toUpperCase() + phrase.slice(1);
  const base = current.trimEnd();
  if (!base) return capital;
  return `${base}${/[.!?]$/.test(base) ? ' ' : '. '}${capital}`;
}

// --- Class Profiles (#1235) -----------------------------------------------------------------

/** In the order teachers asked for (#1285). `greater-depth` keeps its key and reads "Top set". */
export const ATTAINMENTS: Attainment[] = ['working-towards', 'mixed', 'greater-depth', 'expected'];

export const ATTAINMENT_LABELS: Record<Attainment, string> = {
  'working-towards': 'Working towards target',
  mixed: 'Mixed ability group',
  'greater-depth': 'Top set',
  expected: 'At expected',
};

/** The learning-need chips (slide 30). The teacher picks them; the AI only matches to them. */
export const NEED_OPTIONS = [
  'EAL',
  'SEND',
  'Dyslexia',
  'Autism',
  'ADHD',
  'Speech and language',
  'Reading support',
  'Writing support',
  'Numeracy support',
  'Social and emotional',
  'Pupil premium',
  'High prior attainment',
];

export type ClassSort = 'a-z' | 'z-a' | 'recent';

export function sortClasses(classes: ClassView[], sort: ClassSort): ClassView[] {
  const byName = (a: ClassView, b: ClassView) => a.name.localeCompare(b.name, 'en', { numeric: true, sensitivity: 'base' });
  const copy = [...classes];
  if (sort === 'recent') return copy.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  copy.sort(byName);
  return sort === 'z-a' ? copy.reverse() : copy;
}

/** A new class, prefilled from the teaching profile (slide 29). */
export function emptyClass(profile: Pick<TeachingProfile, 'curriculumName' | 'defaultDuration'>): ClassInput {
  return {
    name: '',
    subject: '',
    yearGroup: '',
    keyStage: '',
    curriculumName: profile.curriculumName,
    pupilCount: 0,
    duration: profile.defaultDuration,
    attainment: '',
    needs: [],
    priorLearning: '',
    supportGroups: [],
    pupils: [],
    notes: '',
  };
}

export const PUPIL_CODE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,11}$/;

/** Which wizard step holds each part of a class: details, learning profile, individual support. */
export type ClassProblem = { step: 0 | 1 | 2; message: string };

/**
 * Everything the server would refuse in a class, found before saving, each on the step where the
 * teacher can fix it (#1301). Mirrors `classBodySchema` in the server's `classes.ts`.
 */
export function classProblems(form: ClassInput): ClassProblem[] {
  const problems: ClassProblem[] = [];
  const add = (step: ClassProblem['step'], message: string) => problems.push({ step, message });
  if (!form.name.trim()) add(0, 'Give the class a name.');
  else if (form.name.trim().length > 60) add(0, 'Keep the class name to 60 characters.');
  if (!form.subject.trim()) add(0, 'Choose a subject.');
  if (!Number.isInteger(form.pupilCount) || form.pupilCount < 0 || form.pupilCount > 60)
    add(0, 'Number of pupils: use a whole number from 0 to 60, or leave it blank.');
  if (!Number.isInteger(form.duration) || form.duration < 20 || form.duration > 180)
    add(0, 'Lesson length: use a whole number of minutes from 20 to 180.');
  if (form.needs.length > 30) add(1, 'Learning needs: choose 30 or fewer.');
  const longNeed = form.needs.find((need) => need.trim().length > 40);
  if (longNeed) add(1, `Learning need "${longNeed.slice(0, 40)}…": keep each need to 40 characters.`);
  if (form.priorLearning.trim().length > 1000) add(1, 'Already learned: keep it to 1,000 characters.');
  if (form.supportGroups.length > 12) add(2, 'Support groups: use 12 or fewer.');
  form.supportGroups.forEach((group, index) => {
    if (!group.name.trim()) add(2, `Support group ${index + 1}: give it a name, or remove it.`);
    else if (group.name.trim().length > 40) add(2, `Support group ${index + 1}: keep the name to 40 characters.`);
    if (group.strategy.trim().length > 300) add(2, `Support group ${index + 1}: keep how you support them to 300 characters.`);
  });
  if (form.pupils.length > 60) add(2, 'Pupils: list 60 or fewer.');
  const seen = new Set<string>();
  form.pupils.forEach((pupil, index) => {
    const code = pupil.code.trim();
    if (!PUPIL_CODE.test(code)) add(2, `Pupil ${index + 1}: "${code}" is not a pupil code. Use initials or a code of up to 12 letters or digits, with no spaces.`);
    if (seen.has(code.toUpperCase())) add(2, `Pupil ${code} is listed twice. Remove one.`);
    seen.add(code.toUpperCase());
    if (pupil.note.trim().length > 200) add(2, `Pupil ${code}: keep the note to 200 characters.`);
  });
  if (form.notes.trim().length > 2000) add(2, 'Notes: keep them to 2,000 characters.');
  return problems;
}

/**
 * Codes from a pasted list or a CSV column: one per line, or separated by commas, tabs or
 * semicolons. Anything with a space inside (a name) or too long is rejected, never stored.
 */
export function parsePupilList(text: string): { codes: string[]; rejected: string[] } {
  const codes: string[] = [];
  const rejected: string[] = [];
  const seen = new Set<string>();
  for (const raw of text.split(/[\n\r,;\t]+/)) {
    const entry = raw.trim();
    if (!entry) continue;
    if (!PUPIL_CODE.test(entry)) {
      rejected.push(entry);
      continue;
    }
    const key = entry.toUpperCase();
    if (seen.has(key)) continue;
    seen.add(key);
    codes.push(entry);
  }
  return { codes, rejected };
}

const SUGGESTION_LABELS: Record<SuggestionField, string> = {
  attainment: 'Attainment',
  need: 'Learning need',
  'prior-learning': 'Already learned',
  'support-group': 'Support group',
  pupil: 'Pupil',
};

export const suggestionLabel = (field: SuggestionField) => SUGGESTION_LABELS[field];

/** Puts the suggestions the teacher ticked into the form; nothing unticked is used. */
export function applySuggestions(form: ClassInput, picked: ClassSuggestion[]): ClassInput {
  const next: ClassInput = {
    ...form,
    needs: [...form.needs],
    supportGroups: form.supportGroups.map((group) => ({ ...group })),
    pupils: form.pupils.map((pupil) => ({ ...pupil, groups: [...pupil.groups] })),
  };
  const pupil = (code: string) => {
    let found = next.pupils.find((p) => p.code.toUpperCase() === code.toUpperCase());
    if (!found) {
      found = { code, groups: [], note: '' };
      next.pupils.push(found);
    }
    return found;
  };
  for (const item of picked) {
    if (item.field === 'attainment' && (ATTAINMENTS as string[]).includes(item.value)) {
      next.attainment = item.value as Attainment;
    } else if (item.field === 'need' && !next.needs.includes(item.value)) {
      next.needs.push(item.value);
    } else if (item.field === 'prior-learning') {
      next.priorLearning = appendSpoken(next.priorLearning, item.value);
    } else if (item.field === 'support-group') {
      let group = next.supportGroups.find((g) => g.name.toLowerCase() === item.value.toLowerCase());
      if (!group && next.supportGroups.length < 12) {
        group = { name: item.value.slice(0, 40), strategy: item.detail };
        next.supportGroups.push(group);
      } else if (group && item.detail && !group.strategy) {
        group.strategy = item.detail;
      }
      if (group) {
        const name = group.name;
        item.pupilCodes.filter((code) => PUPIL_CODE.test(code)).forEach((code) => {
          const p = pupil(code);
          if (!p.groups.includes(name)) p.groups.push(name);
        });
      }
    } else if (item.field === 'pupil' && PUPIL_CODE.test(item.value)) {
      const p = pupil(item.value);
      if (item.detail && !p.note) p.note = item.detail.slice(0, 200);
    }
  }
  next.pupilCount = Math.max(next.pupilCount, next.pupils.length);
  return next;
}
