import { IoLockClosedOutline, IoTrophy } from 'react-icons/io5';
import { resolveAssetUrl } from '../../../utils/api.js';
import type { SkillQuestSkill, SkillQuestSubject } from '../types';

function UnitTrophyMark({
  unitTrophySrc,
  finalTestTopic,
  selectedGradeName,
  selectedSubjectKey,
  selectedSubject,
  selectedUnitIndex,
}: {
  unitTrophySrc: string;
  finalTestTopic: SkillQuestSkill | null;
  selectedGradeName: string;
  selectedSubjectKey: string;
  selectedSubject: SkillQuestSubject | null;
  selectedUnitIndex: number;
}) {
  const resolved = (() => {
    if (unitTrophySrc && /^(\/|https?:)/i.test(unitTrophySrc)) {
      return { src: unitTrophySrc, alt: 'Unit trophy' };
    }
    const customTrophy = finalTestTopic?.trophyImageUrl;
    if (customTrophy) return { src: customTrophy, alt: 'Unit trophy' };
    const isYear7 = selectedGradeName?.toLowerCase().includes('year 7');
    const isMaths = selectedSubjectKey === 'maths' || selectedSubject?.name?.toLowerCase().includes('math');
    if (isYear7 && isMaths && selectedUnitIndex >= 0 && selectedUnitIndex < 11) {
      return {
        src: `/images/year7-maths-trophy/${selectedUnitIndex + 1}.png`,
        alt: `Unit ${selectedUnitIndex + 1} Trophy`,
      };
    }
    if (isYear7 && isMaths && selectedUnitIndex >= 11) {
      return { src: '/images/final-trophy-math.png', alt: 'Math Elite Trophy' };
    }
    return null;
  })();

  if (resolved) {
    return (
      <img
        src={resolveAssetUrl(resolved.src)}
        alt={resolved.alt}
        className="w-full h-full object-contain drop-shadow-lg"
      />
    );
  }

  return <IoTrophy className="text-amber-500 text-5xl" />;
}

export function FinalChallenge({
  finalTestTopic,
  selectedGradeName,
  selectedSubjectKey,
  selectedSubject,
  selectedUnitIndex,
  canStartFinal,
  unitTrophySrc,
  usingTrophyAvatar,
  onSetTrophyAsAvatar,
  unitQuizDisabled,
  unitQuizLabel,
  onStart,
}: {
  finalTestTopic: SkillQuestSkill | null;
  selectedGradeName: string;
  selectedSubjectKey: string;
  selectedSubject: SkillQuestSubject | null;
  selectedUnitIndex: number;
  canStartFinal: boolean;
  unitTrophySrc: string;
  usingTrophyAvatar: boolean;
  onSetTrophyAsAvatar: () => void;
  unitQuizDisabled: boolean;
  unitQuizLabel: string;
  onStart: () => void;
}) {
  return (
    <div className="mt-4 p-4 sm:p-5 bg-gradient-to-r from-amber-50 to-orange-50 rounded-2xl border border-amber-200/60" data-testid="final-challenge">
      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="relative shrink-0">
          <div className="w-16 h-16 flex items-center justify-center">
            <UnitTrophyMark
              unitTrophySrc={unitTrophySrc}
              finalTestTopic={finalTestTopic}
              selectedGradeName={selectedGradeName}
              selectedSubjectKey={selectedSubjectKey}
              selectedSubject={selectedSubject}
              selectedUnitIndex={selectedUnitIndex}
            />
          </div>
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-bold text-amber-600 uppercase tracking-wide">Final Challenge</p>
          <h4 className="text-lg font-extrabold text-slate-800 truncate">Unit Test</h4>
          <p className="text-sm text-slate-500">
            {canStartFinal ? 'Trophy unlocked — you can use it as your profile picture' : 'Complete all topics to unlock'}
          </p>
          {canStartFinal && unitTrophySrc && (
            <button
              type="button"
              onClick={onSetTrophyAsAvatar}
              data-testid="use-trophy-as-avatar"
              className="mt-2 text-xs font-bold text-amber-700 hover:text-amber-800 underline underline-offset-2"
            >
              {usingTrophyAvatar ? 'Using as profile picture' : 'Use trophy as profile picture'}
            </button>
          )}
        </div>
        <button
          disabled={unitQuizDisabled}
          onClick={onStart}
          title={unitQuizLabel}
          data-testid="unit-quiz-cta"
          className={`w-full sm:w-auto px-6 py-3 rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2 ${
            unitQuizDisabled
              ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
              : 'bg-slate-800 text-white shadow-lg hover:-translate-y-0.5 active:scale-95'
          }`}
        >
          {unitQuizDisabled ? (
            <>
              <IoLockClosedOutline className="text-lg" />
              Locked
            </>
          ) : (
            'Start Test →'
          )}
        </button>
      </div>
    </div>
  );
}
