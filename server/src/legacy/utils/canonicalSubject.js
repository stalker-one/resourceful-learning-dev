export const QUIZ_SUBJECTS = ['maths', 'english', 'science'];

export function canonicalQuizSubject(keyOrName = '') {
  const raw = String(keyOrName || '').trim().toLowerCase();
  if (!raw) return '';
  if (raw === 'maths' || raw === 'english' || raw === 'science') return raw;
  if (raw.includes('math')) return 'maths';
  if (raw.includes('eng')) return 'english';
  if (raw.includes('sci') || raw.includes('chem') || raw.includes('bio') || raw.includes('phys')) return 'science';
  return raw;
}

export function normalizeQuizSubjectInput(subject) {
  const canonical = canonicalQuizSubject(subject);
  if (!QUIZ_SUBJECTS.includes(canonical)) {
    throw new Error(`Invalid subject "${subject}". Use maths, english, or science.`);
  }
  return canonical;
}
