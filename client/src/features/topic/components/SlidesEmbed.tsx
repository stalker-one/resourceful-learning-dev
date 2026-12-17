import { IoExpand, IoReader } from 'react-icons/io5';
import GoogleSlidesEmbed from '../../../components/GoogleSlidesEmbed';
import ReportMistake from '../../../components/ReportMistake.jsx';
import { LessonPartProgress } from './LessonPartProgress';

export function SlidesEmbed({
  topic,
  primarySlide,
  onFullscreen,
  progress,
  onMarkComplete,
  onUndo,
}: {
  topic: any;
  primarySlide: { title?: string; url: string } | null;
  onFullscreen: (slide: { title: string; url: string }) => void;
  progress?: { seconds: number; done: boolean; marked?: boolean };
  onMarkComplete?: () => void;
  onUndo?: () => void;
}) {
  return (
    <div className="p-4 sm:p-8 animate-in fade-in zoom-in-95 duration-500 flex-1 flex flex-col">
      {onMarkComplete && (
        <LessonPartProgress
          part="slides"
          seconds={progress?.seconds}
          done={progress?.done}
          marked={progress?.marked}
          onMarkComplete={onMarkComplete}
          onUndo={onUndo}
        />
      )}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6 sm:mb-8">
        <h2 className="text-2xl sm:text-3xl font-black text-slate-800 flex items-center gap-3 sm:gap-4 tracking-tight">
          <div className="w-10 h-10 sm:w-12 sm:h-12 bg-lavender/20 text-lavender rounded-2xl flex items-center justify-center text-xl sm:text-2xl shrink-0">
            <IoReader />
          </div>
          Lesson Slides
        </h2>
        {primarySlide && (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-3 w-full sm:w-auto">
            <ReportMistake
              contentType="powerpoint"
              contentTitle={primarySlide.title || 'Lesson slides'}
              contentUrl={primarySlide.url}
              topicId={topic.id}
              topicName={topic.name}
              subject={topic.subject}
            />
            <button
              type="button"
              onClick={() => onFullscreen({ title: primarySlide.title || 'Lesson slides', url: primarySlide.url })}
              className="flex items-center justify-center gap-2 px-5 sm:px-6 py-3 bg-primary text-white rounded-2xl text-xs font-black transition-all shadow-lg shadow-primary/20 hover:shadow-primary/30 hover:-translate-y-0.5 active:translate-y-0 active:scale-95"
            >
              <IoExpand className="text-lg" />
              Full Screen
            </button>
          </div>
        )}
      </div>
      <div className="flex-1 rounded-2xl sm:rounded-[2.5rem] overflow-hidden border-4 sm:border-8 border-slate-100 shadow-inner bg-slate-50 relative aspect-[16/13.5] sm:aspect-[16/11] lg:aspect-[16/10]">
        {primarySlide ? (
          <GoogleSlidesEmbed
            url={primarySlide.url}
            title={primarySlide.title || 'Lesson slides'}
            className="absolute inset-0"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-slate-300 gap-4">
            <div className="w-20 h-20 rounded-3xl bg-slate-100 flex items-center justify-center">
              <IoReader className="text-5xl" />
            </div>
            <p className="font-black uppercase tracking-widest text-sm">No slides available</p>
          </div>
        )}
      </div>
    </div>
  );
}
