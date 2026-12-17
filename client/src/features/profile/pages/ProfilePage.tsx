import { useMemo, useState } from 'react';
import LeaderboardWidget from '../../../components/LeaderboardWidget.jsx';
import RevisionPlanDetail from '../../../components/RevisionPlanDetail.jsx';
import { AddRevisionDialog } from '../components/AddRevisionDialog';
import { HomeworkDeadlinesCard, StudyTargetCard, TrophyGalleryCard } from '../components/SideCards';
import { TrophyGallery } from '../components/TrophyGallery';
import { buildGallery } from '../trophyGallery';
import { Header } from '../components/Header';
import { JoinClassroomCard } from '../components/JoinClassroomCard';
import { StreakCard } from '../components/StreakCard';
import { RevisionPlanner } from '../components/RevisionPlanner';
import { PlanWeekDialog } from '../components/PlanWeekDialog';
import { FriendsPanel } from '../components/FriendsPanel';
import { AvatarPicker } from '../components/AvatarPicker';
import { startOfWeek } from '../utils';
import { useProfile } from '../hooks/useProfile';

export default function ProfilePage() {
  const vm = useProfile();
  const [friendsTick, setFriendsTick] = useState(0);
  const [galleryOpen, setGalleryOpen] = useState(false);
  // Unit trophies (with their pictures) and the official ones (#1069).
  const trophies = useMemo(() => buildGallery(vm.showroom, vm.unitTrophies), [vm.showroom, vm.unitTrophies]);
  const [planningWeek, setPlanningWeek] = useState(false);

  return (
    <section className="relative pt-24 sm:pt-28 pb-16 min-h-screen overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-br from-blue-50 via-indigo-50/80 to-purple-50/60" />
      <div className="absolute top-0 right-0 w-[600px] h-[600px] bg-gradient-to-bl from-blue-100/50 via-transparent to-transparent rounded-full blur-3xl" />
      <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-gradient-to-tr from-purple-100/40 via-transparent to-transparent rounded-full blur-3xl" />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
          <Header
            user={vm.user}
            avatarIcon={vm.avatarIcon}
            level={vm.level}
            progress={vm.progress}
            summary={vm.summary}
            streakCount={vm.streak.count || 0}
            rank={vm.rank}
            yearLabel={vm.yearLabel}
            trophiesEarned={vm.earnedAchievements}
            reward={vm.reward}
            weekly={vm.weekly}
            editingName={vm.editingName}
            nameDraft={vm.nameDraft}
            nameSaving={vm.nameSaving}
            nameNotice={vm.nameNotice}
            onOpenAvatar={() => vm.setShowAvatarPicker(true)}
            onStartEdit={vm.startEditingName}
            onCancelEdit={vm.cancelEditingName}
            onSaveName={vm.saveName}
            onNameDraft={vm.setNameDraft}
          />
          <div className="rounded-3xl bg-white border border-slate-100 shadow-xl shadow-indigo-100/40 overflow-hidden">
            <StreakCard
              streak={vm.streak}
              weekDays={vm.weekDays}
              todayKey={vm.todayKey}
              streakClaimedToday={vm.streakClaimedToday}
              streakNotice={vm.streakNotice}
              onClaim={vm.claimStreak}
              bare
            />
            <JoinClassroomCard />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <RevisionPlanner
              weekStats={vm.weekStats}
              streakCount={vm.streak.count}
              weekLabel={vm.weekLabel}
              weekDays={vm.weekDays}
              todayKey={vm.todayKey}
              plansByDate={vm.plansByDate}
              plansCount={vm.plans.length}
              homework={vm.homework}
              homeworkByDate={vm.homeworkByDate}
              entriesByDate={vm.entriesByDate}
              examByDate={vm.examByDate}
              studyGoal={vm.studyGoal}
              onPrevWeek={() => vm.setWeekStart((w) => { const d = new Date(w); d.setDate(d.getDate() - 7); return d; })}
              onNextWeek={() => vm.setWeekStart((w) => { const d = new Date(w); d.setDate(d.getDate() + 7); return d; })}
              onToday={() => vm.setWeekStart(startOfWeek(new Date()))}
              onAdd={vm.openPlanModal}
              onSelectPlan={vm.setSelectedPlan}
              onSelectHomework={vm.openHomework}
              onSetGoal={vm.setStudyGoal}
              onPlanWeek={() => setPlanningWeek(true)}
              onTogglePlan={vm.togglePlanDone}
              onToggleHomework={vm.toggleHomeworkDone}
              onToggleEntry={vm.toggleEntry}
              onOpenEntry={vm.openEntry}
            />
            {planningWeek ? (
              <PlanWeekDialog
                open
                onClose={() => setPlanningWeek(false)}
                weekDays={vm.weekDays}
                todayKey={vm.todayKey}
                plansByDate={vm.plansByDate}
                knownSubjects={vm.knownSubjects}
                onPlan={(sessions) => {
                  vm.addWeekPlan(sessions);
                  setPlanningWeek(false);
                }}
              />
            ) : null}
          </div>

          <div className="space-y-6">
            <HomeworkDeadlinesCard homework={vm.homework} onOpen={vm.openHomework} onToggleDone={vm.toggleHomeworkDone} />
            <StudyTargetCard studyGoal={vm.studyGoal} doneMinutes={vm.weekStats.doneMinutes} onSetGoal={vm.setStudyGoal} />
            <TrophyGalleryCard trophies={trophies} onOpen={() => setGalleryOpen(true)} />
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
          <div className="lg:col-span-3">
            <FriendsPanel onChange={() => setFriendsTick((n) => n + 1)} />
          </div>
          <div className="lg:col-span-2">
            <LeaderboardWidget
              key={`board-${friendsTick}`}
              realRows={vm.board.students}
              meUser={vm.board.me}
              summary={vm.summary}
              avatar={vm.avatarIcon}
              userName={vm.user?.displayName || vm.user?.name || ''}
            />
          </div>
        </div>
      </div>

      <AddRevisionDialog
        open={vm.planModalOpen}
        initialDate={vm.planModalDate}
        initialGradeId={vm.gradeId}
        homework={vm.homework}
        onClose={() => vm.setPlanModalOpen(false)}
        onSaved={vm.refreshPlans}
      />

      <TrophyGallery open={galleryOpen} onClose={() => setGalleryOpen(false)} trophies={trophies} />

      <RevisionPlanDetail
        plan={vm.selectedPlan}
        onClose={() => vm.setSelectedPlan(null)}
        onUpdated={vm.refreshPlans}
        onEdit={(p: any) => {
          vm.setSelectedPlan(null);
          vm.setPlanModalDate(p.date);
          vm.setPlanModalOpen(true);
        }}
      />

      {vm.showAvatarPicker && (
        <AvatarPicker
          avatarIcon={vm.avatarIcon}
          unitTrophies={vm.unitTrophies}
          game={vm.game}
          onSelect={vm.selectAvatar}
          onClose={() => vm.setShowAvatarPicker(false)}
        />
      )}
    </section>
  );
}
