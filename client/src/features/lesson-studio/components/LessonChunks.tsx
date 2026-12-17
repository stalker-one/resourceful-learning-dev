import type { LessonChunk } from '../types';
import c from './LessonChunks.module.css';

function Part({ label, text }: { label: string; text?: string }) {
  if (!text?.trim()) return null;
  return (
    <>
      <dt>{label}</dt>
      <dd>{text}</dd>
    </>
  );
}

/**
 * A stage chunk by chunk (#1302): what the teacher and pupils do, the model, questions with their
 * expected answers, the check, support for named groups and pupils, extension, TA guidance and
 * what to do if pupils struggle or finish early. Lessons written before then have no chunks.
 */
export function LessonChunks({ chunks, teaching = false }: { chunks?: LessonChunk[]; teaching?: boolean }) {
  if (!chunks?.length) return null;
  return (
    <ol className={c.chunks} aria-label="Timed chunks">
      {chunks.map((chunk, index) => {
        const questions = (chunk.questions ?? []).filter((q) => q.question?.trim());
        const support = (chunk.support ?? []).filter((s) => s.who?.trim() && s.how?.trim());
        return (
          <li key={`${chunk.start}-${index}`} className={c.chunk}>
            <p className={c.time}>
              <strong>
                {chunk.start}–{chunk.end} min
              </strong>
              {chunk.title?.trim() ? <span>{chunk.title}</span> : null}
            </p>
            <dl className={c.parts}>
              <Part label={teaching ? 'You' : 'Teacher'} text={chunk.teacherDoes} />
              <Part label="Pupils" text={chunk.pupilsDo} />
              <Part label="Modelling" text={chunk.modelling} />
              {questions.length ? (
                <>
                  <dt>Questions</dt>
                  <dd>
                    <ul className={c.list}>
                      {questions.map((q, at) => (
                        <li key={at}>
                          {q.question}
                          {q.expectedAnswer?.trim() ? <span className={c.answer}>Expected: {q.expectedAnswer}</span> : null}
                        </li>
                      ))}
                    </ul>
                  </dd>
                </>
              ) : null}
              <Part label="Check" text={chunk.checkForUnderstanding} />
              {support.length ? (
                <>
                  <dt>Support</dt>
                  <dd>
                    <ul className={c.list}>
                      {support.map((s, at) => (
                        <li key={at}>
                          <span className={c.who}>{s.who}</span> {s.how}
                        </li>
                      ))}
                    </ul>
                  </dd>
                </>
              ) : null}
              <Part label="Extension" text={chunk.extension} />
              <Part label="TA" text={chunk.taGuidance} />
              <Part label="If pupils struggle or finish early" text={chunk.contingency} />
            </dl>
          </li>
        );
      })}
    </ol>
  );
}
