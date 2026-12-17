import { IoRocket } from 'react-icons/io5';
import { LessonOverviewPreview } from './LessonOverviewPreview';

export function LessonOverview({ topic, primarySlide }: { topic: any; primarySlide: any }) {
  return (
    <div className="p-4 sm:p-8 md:p-12 animate-in fade-in slide-in-from-bottom-4 duration-500 flex-1">
      <div className="max-w-3xl mx-auto flex flex-col items-center text-center">
        <h2 className="text-2xl md:text-3xl font-bold text-ink mb-3">Lesson Overview</h2>
        <p className="text-ink/70 text-base md:text-lg mb-8">
          Ready to Learn? We&apos;re Exploring{' '}
          <span className="text-primary font-semibold">{topic.name}</span>
        </p>

        <LessonOverviewPreview
          manualUrl={topic.overviewImageUrl}
          slideUrl={primarySlide?.url}
          topicName={topic.name}
        />

        <div className="w-full flex items-center gap-4 px-6 py-4 rounded-full bg-[#e8f4fc] border border-primary/15 text-left">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-400 to-indigo-500 flex items-center justify-center shrink-0 shadow-lg">
            <IoRocket className="text-white text-lg" />
          </div>
          <p className="text-sm text-ink/80 leading-relaxed">
            Follow the path on the left! Watch the video, read the slides, and practice with worksheets to become a master.
          </p>
        </div>
      </div>
    </div>
  );
}
