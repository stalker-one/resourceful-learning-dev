import {
  IoBook,
  IoCalculator,
  IoDocumentText,
  IoEarth,
  IoFlask,
  IoHome,
  IoLanguage,
  IoRocket,
  IoSparkles,
} from 'react-icons/io5';
import type { IconType } from 'react-icons';

export type SubjectTone = 'blue' | 'green' | 'pink' | 'orange' | 'violet' | 'amber' | 'teal';

/**
 * The bold icon and colour a revision session wears (#1069): Maths a blue calculator, Science a
 * green flask, English a pink book, exam practice an orange paper, homework a violet house.
 */
export function subjectLook(plan: { subject?: string; activity?: string; type?: string; pastPaperId?: string; homework?: boolean }): {
  Icon: IconType;
  tone: SubjectTone;
} {
  if (plan.homework) return { Icon: IoHome, tone: 'violet' };
  if (plan.pastPaperId || /exam/i.test(plan.activity ?? '')) return { Icon: IoDocumentText, tone: 'orange' };
  const s = String(plan.subject ?? '').toLowerCase();
  if (s.includes('math')) return { Icon: IoCalculator, tone: 'blue' };
  if (/science|biology|chem|phys/.test(s)) return { Icon: IoFlask, tone: 'green' };
  if (s.includes('english') || s.includes('literature')) return { Icon: IoBook, tone: 'pink' };
  if (/history|geograph/.test(s)) return { Icon: IoEarth, tone: 'amber' };
  if (/french|spanish|german|language/.test(s)) return { Icon: IoLanguage, tone: 'teal' };
  if (plan.type === 'skillquest') return { Icon: IoRocket, tone: 'blue' };
  return { Icon: IoSparkles, tone: 'violet' };
}
