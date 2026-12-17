import type { LessonFormat } from './types';

/** The three files a lesson can become (#1304), in the order the pickers show them. */
export const LESSON_FORMATS: Array<{ value: LessonFormat; label: string; extension: string; description: string }> = [
  { value: 'docx', label: 'Word document', extension: 'docx', description: 'A lesson plan you can edit, in your template or one of ours.' },
  { value: 'pptx', label: 'PowerPoint slides', extension: 'pptx', description: 'Slides to teach from, one for each part of the lesson.' },
  { value: 'pdf', label: 'PDF', extension: 'pdf', description: 'A plan that prints and shares exactly as it looks.' },
];

export const formatLabel = (format: LessonFormat): string => LESSON_FORMATS.find((item) => item.value === format)?.label ?? 'Word document';

/** `ratio-2026-12-09.docx` → `ratio-2026-12-09.pdf`. */
export const withExtension = (filename: string, format: LessonFormat): string => filename.replace(/\.docx$/, `.${format}`);
