import { useSubjectLock } from '../../../core/features';
import type { SkillQuestSubject } from '../types';
import { isEnglishComingSoon } from '../utils';
import { SubjectPickCard } from './SubjectPickCard';
import { SubjectQuoteFill } from './SubjectQuoteFill';

export function SubjectGrid({
  subjects,
  selectedSubjectId,
  gradeName,
  keyStage,
  onSelect,
}: {
  subjects: SkillQuestSubject[];
  selectedSubjectId: string;
  gradeName?: string;
  keyStage?: string;
  onSelect: (subject: SkillQuestSubject) => void;
}) {
  // A One Subject plan covers one of these, and the server refuses the rest (#562); saying so
  // here is the difference between a locked card and a lesson that will not open.
  const subjectLock = useSubjectLock();

  return (
    <div className="mb-4 sm:mb-5">
      <p className="text-sm font-semibold mb-3 px-1 text-slate-600">Choose your subject</p>
      {subjects.length === 0 ? (
        <p className="text-sm text-slate-500 px-1" data-testid="empty-subjects">No subjects found for this year.</p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3">
          {subjects.map((s) => (
            <SubjectPickCard
              key={s.id}
              subject={s}
              selected={selectedSubjectId === s.id}
              gradeName={gradeName}
              locked={Boolean(subjectLock.locked?.({ name: s.name ?? s.key ?? '' }))}
              lockedHint={subjectLock.lockedHint}
              comingSoon={isEnglishComingSoon(s, keyStage, gradeName)}
              onSelect={onSelect}
            />
          ))}
          <SubjectQuoteFill subjectCount={subjects.length} />
        </div>
      )}
    </div>
  );
}
