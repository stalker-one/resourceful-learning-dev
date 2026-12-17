import { IoInformationCircle } from 'react-icons/io5';
import { AppLoadingScreen } from '../../../components/AppLoadingScreen';
import SubscriptionGuard from '../../../components/SubscriptionGuard.jsx';
import { LessonHeader } from '../components/LessonHeader';
import { LessonNav } from '../components/LessonNav';
import { LessonOverview } from '../components/LessonOverview';
import { VideoBlock } from '../components/VideoBlock';
import { SlidesEmbed } from '../components/SlidesEmbed';
import { WorksheetList } from '../components/WorksheetList';
import { QuizCta } from '../components/QuizCta';
import { ExtraResources } from '../components/ExtraResources';
import { ResourcePreviewModal, SlideFullscreen } from '../components/ResourcePreviewModal';
import { useTopicSkillQuest } from '../hooks/useTopicSkillQuest';
import '../topic.module.css';

function TopicSkillQuestContent() {
  const vm = useTopicSkillQuest();

  if (vm.loading && !vm.topic) {
    return <AppLoadingScreen variant="section" />;
  }

  if (vm.error) {
    return (
      <div className="min-h-screen bg-milk flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-3xl shadow-xl border border-ink/10 text-center max-w-sm">
          <div className="w-16 h-16 bg-primary/5 text-primary rounded-2xl flex items-center justify-center mx-auto mb-4 text-2xl">
            <IoInformationCircle />
          </div>
          <h2 className="text-xl font-bold text-ink mb-2">Oops!</h2>
          <p className="text-sm text-ink/60 mb-6">{vm.error}</p>
          <button onClick={vm.goBackToSkillQuest} className="w-full py-3 bg-primary text-white rounded-2xl font-bold shadow-lg shadow-primary/20">Go Back</button>
        </div>
      </div>
    );
  }

  if (!vm.topic) {
    return (
      <div className="min-h-screen bg-milk flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-3xl shadow-md border border-ink/10 text-center max-w-sm">
          <h2 className="text-lg font-bold text-ink mb-2">Lesson not found</h2>
          <p className="text-sm text-ink/60 mb-4">This lesson could not be loaded. Please go back and choose another one.</p>
          <button
            onClick={vm.goBackToSkillQuest}
            className="px-4 py-2 rounded-full bg-primary text-white text-sm font-semibold"
          >
            Back to Skill Quest
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen max-w-full overflow-x-hidden bg-[#f0f7ff] pb-16 sm:pb-20 pt-20 sm:pt-24">
      <LessonHeader
        topic={vm.topic}
        hasQuiz={vm.hasQuiz}
        quizReady={vm.canStartQuiz}
        onBack={vm.goBackToSkillQuest}
        onStartQuiz={() => {
          if (!vm.canStartQuiz) {
            vm.setActiveSection('details');
            return;
          }
          vm.setActiveSection('quizzes');
        }}
      />

      <div className="relative z-20 mx-auto max-w-7xl min-w-0 px-4 -mt-10 sm:-mt-12">
        <div className="grid min-w-0 grid-cols-12 gap-4 sm:gap-8">
          <LessonNav
            navItems={vm.navItems}
            activeSection={vm.activeSection}
            onSelect={vm.setActiveSection}
            quizStatus={vm.quizStatus}
            engagement={vm.engagementRecord}
            resourceFlags={vm.resourceFlags}
          />

          <div className="col-span-12 min-w-0 lg:col-span-9">
            <div className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl border-2 border-white bg-white shadow-2xl sm:rounded-[3rem] sm:border-4 lg:min-h-[500px]">
              {vm.activeSection === 'details' && <LessonOverview topic={vm.topic} primarySlide={vm.primarySlide} />}
              {vm.activeSection === 'video' && (
                <VideoBlock
                  mainVideo={vm.mainVideo}
                  extraVideos={vm.extraVideos}
                  progress={vm.partProgress.video}
                  onMarkComplete={() => vm.markPartComplete('video')}
                  onUndo={() => vm.unmarkPartComplete('video')}
                />
              )}
              {vm.activeSection === 'slides' && (
                <SlidesEmbed
                  topic={vm.topic}
                  primarySlide={vm.primarySlide}
                  onFullscreen={vm.setSlideFullscreen}
                  progress={vm.partProgress.slides}
                  onMarkComplete={() => vm.markPartComplete('slides')}
                  onUndo={() => vm.unmarkPartComplete('slides')}
                />
              )}
              {vm.activeSection === 'worksheet' && (
                <WorksheetList
                  topic={vm.topic}
                  mainWorksheet={vm.mainWorksheet}
                  mainAnswer={vm.mainAnswer}
                  progress={vm.partProgress.worksheet}
                  onMarkComplete={() => vm.markPartComplete('worksheet')}
                  onUndo={() => vm.unmarkPartComplete('worksheet')}
                />
              )}
              {vm.activeSection === 'quizzes' && (
                <QuizCta
                  topic={vm.topic}
                  quizStatus={vm.quizStatus}
                  canStart={vm.canStartQuiz}
                  gateMessage={vm.quizGateMessage}
                  onStart={() => {
                    if (!vm.canStartQuiz) return;
                    vm.goToTopicQuiz();
                  }}
                />
              )}
              {vm.activeSection === 'extra' && (
                <ExtraResources extraResourcesClean={vm.extraResourcesClean} onPreview={vm.setPreview} />
              )}
            </div>
          </div>
        </div>
      </div>

      {vm.preview && (
        <ResourcePreviewModal
          preview={vm.preview}
          topic={vm.topic}
          onClose={() => vm.setPreview(null)}
          onFullscreen={(slide) => {
            vm.setSlideFullscreen(slide);
            vm.setPreview(null);
          }}
        />
      )}

      {vm.slideFullscreen && (
        <SlideFullscreen slide={vm.slideFullscreen} onClose={() => vm.setSlideFullscreen(null)} />
      )}
    </div>
  );
}

export default function TopicSkillQuestPage() {
  return (
    <SubscriptionGuard>
      <TopicSkillQuestContent />
    </SubscriptionGuard>
  );
}
