import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  IoCalendarOutline,
  IoChatbubbleEllipsesOutline,
  IoDownloadOutline,
  IoEyeOutline,
  IoHelpCircleOutline,
  IoLayersOutline,
  IoPeopleOutline,
  IoPlayOutline,
  IoSparklesOutline,
} from 'react-icons/io5';
import { Card, LinkButton, PageHeader } from '../kit';
import { studioPath } from '../shell/nav';
import g from './Guide.module.css';

type GuideStep = { icon: ReactNode; title: string; where: { label: string; path: string }; points: ReactNode[] };

/** The order a new teacher meets LessonStudio in (#1304), each step with where to find it. */
const STEPS: GuideStep[] = [
  {
    icon: <IoPeopleOutline />,
    title: 'Add your class',
    where: { label: 'Class Profiles', path: 'classes/new' },
    points: [
      'Give the class a name, subject, year group, number of pupils and lesson length.',
      'Add what helps them learn: learning needs, support groups and what they already know. Use pupil codes such as P1, never names.',
      'Every lesson you plan for this class is written for these pupils.',
    ],
  },
  {
    icon: <IoSparklesOutline />,
    title: 'Plan a lesson: Class & Goal',
    where: { label: 'Lesson Planner', path: 'plan' },
    points: [
      'Choose the class, the topic and what pupils should understand by the end. *Get a suggestion* helps with the goal.',
      <>
        Under <strong>What you’ll get</strong>, choose <strong>Word document</strong>, <strong>PowerPoint slides</strong> or{' '}
        <strong>PDF</strong>. You can change it later.
      </>,
    ],
  },
  {
    icon: <IoLayersOutline />,
    title: 'Shape the lesson',
    where: { label: 'Lesson Planner', path: 'plan' },
    points: [
      'Set out the starter, main activities and plenary, with minutes for each. Write as much or as little as you like; the AI fills the gaps.',
      'Add resources, support and anything else the AI should know, such as “a practical lesson”.',
    ],
  },
  {
    icon: <IoEyeOutline />,
    title: 'Review & Teach',
    where: { label: 'My Lessons', path: 'lessons' },
    points: [
      '*Create my lesson* writes the full plan, then checks it for accuracy, timings and fit for your class.',
      'Edit any part. *Template view* shows the lesson exactly as the Word file will look.',
      'More actions (⋮) has Duplicate, Adapt for another class, Archive and Delete.',
    ],
  },
  {
    icon: <IoDownloadOutline />,
    title: 'Download',
    where: { label: 'My Lessons', path: 'lessons' },
    points: [
      'Step 1: choose Word, PowerPoint or PDF (it opens on the one you picked), then the template.',
      'Step 2: check the file on the page, then press Download. Word files and PDFs show here first; slides go straight to your Downloads folder.',
    ],
  },
  {
    icon: <IoPlayOutline />,
    title: 'Teach it',
    where: { label: 'My Timetable', path: 'timetable' },
    points: ['*Teach view* shows one part of the lesson at a time, with its timer, on your screen or the board.'],
  },
  {
    icon: <IoChatbubbleEllipsesOutline />,
    title: 'Reflect',
    where: { label: 'Lesson Evaluations', path: 'evaluations' },
    points: ['After the lesson, say how it went. Feedback you allow is used when you plan the next lesson for that class.'],
  },
];

/** Turns `*Create my lesson*` into the button's name in bold, as the teacher will see it. */
function Point({ text }: { text: ReactNode }) {
  if (typeof text !== 'string') return <>{text}</>;
  return (
    <>
      {text.split(/(\*[^*]+\*)/).map((part, index) =>
        part.startsWith('*') && part.endsWith('*') ? <strong key={index}>{part.slice(1, -1)}</strong> : <span key={index}>{part}</span>,
      )}
    </>
  );
}

/** `/lesson-studio/guide`: how LessonStudio works, step by step, for a teacher new to it (#1304). */
export function GuidePage() {
  return (
    <>
      <PageHeader
        icon={<IoHelpCircleOutline />}
        eyebrow="Resources"
        title="LessonStudio guide"
        subtitle="From your class to a lesson you can teach, in seven steps. Each takes a few minutes."
        actions={
          <LinkButton to={studioPath('plan')} icon={<IoSparklesOutline aria-hidden="true" />}>
            Plan a lesson
          </LinkButton>
        }
      />
      <ol className={g.steps}>
        {STEPS.map((step, index) => (
          <li key={step.title}>
            <Card>
              <div className={g.step}>
                <span className={g.number} aria-hidden="true">
                  {index + 1}
                </span>
                <div className={g.body}>
                  <h2 className={g.title}>
                    <span className={g.icon} aria-hidden="true">
                      {step.icon}
                    </span>
                    {step.title}
                  </h2>
                  <ul className={g.points}>
                    {step.points.map((point, at) => (
                      <li key={at}>
                        <Point text={point} />
                      </li>
                    ))}
                  </ul>
                  <Link className={g.where} to={studioPath(step.where.path)}>
                    {step.where.label === 'My Timetable' ? <IoCalendarOutline aria-hidden="true" /> : null}
                    Go to {step.where.label}
                  </Link>
                </div>
              </div>
            </Card>
          </li>
        ))}
      </ol>
    </>
  );
}

export default GuidePage;
