import { IoFilm, IoPlayCircle, IoVideocam } from 'react-icons/io5';
import { buildEmbedUrl } from '../utils';
import { LessonPartProgress } from './LessonPartProgress';

export function VideoBlock({
  mainVideo,
  extraVideos,
  progress,
  onMarkComplete,
  onUndo,
}: {
  mainVideo: { title?: string; url: string } | null;
  extraVideos: { title?: string; url: string }[];
  progress?: { seconds: number; done: boolean; marked?: boolean };
  onMarkComplete?: () => void;
  onUndo?: () => void;
}) {
  return (
    <div className="p-4 sm:p-8 animate-in fade-in zoom-in-95 duration-500 flex-1 flex flex-col">
      {onMarkComplete && (
        <LessonPartProgress
          part="video"
          seconds={progress?.seconds}
          done={progress?.done}
          marked={progress?.marked}
          onMarkComplete={onMarkComplete}
          onUndo={onUndo}
        />
      )}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6 sm:mb-8">
        <h2 className="text-2xl sm:text-3xl font-black text-slate-800 flex items-center gap-3 sm:gap-4 tracking-tight">
          <div className="w-10 h-10 sm:w-12 sm:h-12 bg-primary/10 text-primary rounded-2xl flex items-center justify-center text-xl sm:text-2xl shrink-0">
            <IoVideocam />
          </div>
          Watch Lesson
        </h2>
      </div>
      {mainVideo ? (
        <div className="space-y-8 flex-1">
          <div className="rounded-[2.5rem] border-[12px] border-slate-100 bg-slate-900 overflow-hidden shadow-2xl relative aspect-video group">
            <iframe
              title={mainVideo.title}
              src={buildEmbedUrl(mainVideo.url)}
              className="w-full h-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
          {extraVideos.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {extraVideos.map((v, idx) => (
                <div key={idx} className="p-5 rounded-2xl bg-slate-50 border-2 border-slate-100 flex items-center gap-4 hover:bg-white hover:border-primary/20 transition-all cursor-pointer group">
                  <div className="w-10 h-10 bg-white rounded-xl shadow-sm flex items-center justify-center text-primary group-hover:scale-110 transition-transform">
                    <IoPlayCircle className="text-2xl" />
                  </div>
                  <span className="text-sm font-black text-slate-700 truncate">{v.title}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center text-slate-300 gap-4">
          <div className="w-20 h-20 rounded-3xl bg-slate-100 flex items-center justify-center">
            <IoFilm className="text-5xl" />
          </div>
          <p className="font-black uppercase tracking-widest text-sm">No videos found</p>
        </div>
      )}
    </div>
  );
}
