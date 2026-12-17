import SubscriptionGuard from '../../../components/SubscriptionGuard.jsx';
import {
  isAlevelKeyStage,
  isGcseKeyStage,
  isKs4OnlyKeyStage,
} from '../../../utils/keyStages.js';
import {
  GcseEnglishHubBannerAfterSkillQuest,
  GcseResourceHubBannerAboveSkillQuest,
} from '../components/GcseHubBanners';
import { LowerYearsBanner } from '../components/LowerYearsBanner';
import { SkillQuestHero } from '../components/SkillQuestHero';
import { SubjectGrid } from '../components/SubjectGrid';
import { UnitList } from '../components/UnitList';
import { TopicProgress } from '../components/TopicProgress';
import { ResumeCard } from '../components/ResumeCard';
import { isGcseHub, isLowerYearsHub } from '../heroCopy';
import { useSkillQuest, type SkillQuestPageProps } from '../hooks/useSkillQuest';
import '../skillQuest.module.css';

export function SkillQuestContent(props: SkillQuestPageProps) {
  const vm = useSkillQuest(props);
  // Prefer the grade's stage name when present; props.keyStageId (Packs) is the stable fallback
  // during a KS switch so banners do not briefly swap on an empty scoped label (#909).
  const keyStage = vm.gradeOptions.find((grade) => grade.id === vm.selectedGradeId)?.keyStage
    || props.keyStageId
    || '';
  const gcseHub = isGcseKeyStage({ id: props.keyStageId, name: keyStage })
    || isGcseHub(vm.selectedGradeName, keyStage);
  const examById = isGcseKeyStage({ id: props.keyStageId, name: keyStage })
    || isAlevelKeyStage({ id: props.keyStageId, name: keyStage })
    || isKs4OnlyKeyStage({ id: props.keyStageId, name: keyStage });
  const lowerYears = !gcseHub && !examById && isLowerYearsHub(vm.selectedGradeName, keyStage);

  return (
    <div className="relative bg-white min-h-screen font-sans selection:bg-primary/30 overflow-x-hidden">
      {gcseHub && <GcseResourceHubBannerAboveSkillQuest />}
      {lowerYears && (
        <LowerYearsBanner gradeName={vm.selectedGradeName} keyStage={keyStage} />
      )}
      {/* #skill-quest: Back from a topic lands here (past hub banners), selection intact (#454). */}
      <section
        id="skill-quest"
        className="scroll-mt-[calc(var(--site-nav-height,4rem)+0.5rem)]"
        aria-label="Skill Quest"
      >
        <SkillQuestHero
          visible={vm.showHero && !gcseHub && !lowerYears}
          headingLevel={lowerYears ? 2 : 1}
          gradeName={vm.selectedGradeName}
          keyStage={keyStage}
        />

        <div className="relative z-20 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pb-10">
          <SubjectGrid
            subjects={vm.subjects}
            selectedSubjectId={vm.selectedSubjectId}
            gradeName={vm.selectedGradeName}
            keyStage={keyStage}
            onSelect={vm.onSelectSubject}
          />

          <div className="grid grid-cols-12 gap-3 xl:gap-4 items-stretch lg:min-h-[620px]">
            <UnitList
              cardClass={vm.cardClass}
              gradeOptions={vm.gradeOptions}
              selectedGradeId={vm.selectedGradeId}
              selectedGradeName={vm.selectedGradeName}
              openGradePicker={vm.openGradePicker}
              onToggleGradePicker={() => vm.setOpenGradePicker(!vm.openGradePicker)}
              onSelectGrade={(id) => {
                vm.onSelectGrade(id);
                vm.setOpenGradePicker(false);
              }}
              units={vm.unitsForSubject}
              selectedUnitId={vm.selectedUnitId}
              onSelectUnit={vm.onSelectUnit}
            />

            <TopicProgress
              cardClass={vm.cardClass}
              selectedUnitId={vm.selectedUnitId}
              selectedUnitIndex={vm.selectedUnitIndex}
              selectedUnitName={vm.selectedUnitName}
              completedTopics={vm.completedTopics}
              totalTopics={vm.totalTopics}
              loadingSkills={vm.loadingSkills}
              error={vm.error}
              skills={vm.skills}
              topicsToRender={vm.topicsToRender}
              learningTopics={vm.learningTopics}
              showAllTopics={vm.showAllTopics}
              onToggleShowAll={() => vm.setShowAllTopics(!vm.showAllTopics)}
              onTopicClick={vm.handleBlockClick}
              finalTestTopic={vm.finalTestTopic}
              selectedGradeName={vm.selectedGradeName}
              selectedSubjectKey={vm.selectedSubjectKey}
              selectedSubject={vm.selectedSubject}
              canStartFinal={vm.canStartFinal}
              unitTrophySrc={vm.unitTrophySrc}
              usingTrophyAvatar={vm.usingTrophyAvatar}
              onSetTrophyAsAvatar={vm.setTrophyAsAvatar}
              unitQuizDisabled={vm.unitQuizDisabled}
              unitQuizLabel={vm.unitQuizLabel}
              onStartFinal={vm.onStartFinal}
            />

            <ResumeCard
              resumeTopic={vm.resumeTopic}
              onResume={() => { if (vm.resumeTopic) vm.handleBlockClick(vm.resumeTopic); }}
              ActiveSubjectIcon={vm.ActiveSubjectIcon}
              selectedSubject={vm.selectedSubject}
              displayTopicName={vm.displayTopicName}
              lastActivityRelative={vm.lastActivityRelative}
              unitProgressPct={vm.unitProgressPct}
              completedTopics={vm.completedTopics}
              totalTopics={vm.totalTopics}
              totalPoints={vm.summary.totalPoints}
              levelNumber={vm.levelNumber}
              trophyCount={vm.earnedUnitTrophies.length}
              nextTopic={vm.nextTopic}
              onNextTopic={vm.handleBlockClick}
            />
          </div>
        </div>
      </section>
      {gcseHub && <GcseEnglishHubBannerAfterSkillQuest />}
    </div>
  );
}

export default function SkillQuestPage(props: SkillQuestPageProps) {
  return (
    <SubscriptionGuard>
      <SkillQuestContent {...props} />
    </SubscriptionGuard>
  );
}
