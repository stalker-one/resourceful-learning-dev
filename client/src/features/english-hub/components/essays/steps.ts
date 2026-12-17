export type EssayStep = 'understand' | 'argument' | 'paragraph' | 'plan' | 'practise';

/** The five steps of a guided essay plan, in order, with the hero copy each step shows (#926). */
export const ESSAY_STEPS: {
  key: EssayStep;
  label: string;
  heroTitle: string;
  heroAccent: string;
  heroLead: string;
}[] = [
  {
    key: 'understand',
    label: 'Understand the Question',
    heroTitle: 'Build Your Essay:',
    heroAccent: '',
    heroLead: 'A guided plan to help you answer a GCSE-style question with confidence.',
  },
  {
    key: 'argument',
    label: 'Build Your Argument',
    heroTitle: 'Build Your',
    heroAccent: 'Argument',
    heroLead: 'Turn your main idea into a clear line of argument with three strong points.',
  },
  {
    key: 'paragraph',
    label: 'Build a Paragraph',
    heroTitle: 'Build a Strong',
    heroAccent: 'Paragraph',
    heroLead: 'Learn how to turn an idea into a high-quality, analytical paragraph.',
  },
  {
    key: 'plan',
    label: 'Complete Plan',
    heroTitle: 'Complete Essay',
    heroAccent: 'Plan',
    heroLead: 'A full, ready-to-use plan with a clear argument, key evidence and analysis.',
  },
  {
    key: 'practise',
    label: 'Practise & Improve',
    heroTitle: 'Practise &',
    heroAccent: 'Improve',
    heroLead: 'A short quiz to check and build your essay skills.',
  },
];

export function isEssayStep(value: string | null): value is EssayStep {
  return ESSAY_STEPS.some((s) => s.key === value);
}
