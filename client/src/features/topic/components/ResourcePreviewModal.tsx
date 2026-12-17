import { IoExpand, IoInformationCircle, IoOpenOutline } from 'react-icons/io5';
import GoogleSlidesEmbed from '../../../components/GoogleSlidesEmbed';
import ReportMistake from '../../../components/ReportMistake.jsx';
import { safeResourceHref } from '../../../utils/googleFiles';
import { buildEmbedUrl } from '../utils';

export function ResourcePreviewModal({
  preview,
  topic,
  onClose,
  onFullscreen,
}: {
  preview: { title: string; url: string; category: string };
  topic: any;
  onClose: () => void;
  onFullscreen: (slide: { title: string; url: string }) => void;
}) {
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 backdrop-blur-md p-3 sm:p-6 animate-in fade-in duration-300">
      <div className="bg-white rounded-2xl sm:rounded-[3rem] shadow-[0_0_50px_rgba(0,0,0,0.3)] w-full max-w-6xl h-[92vh] sm:h-[90vh] flex flex-col overflow-hidden border-2 sm:border-8 border-white/50">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 px-4 sm:px-10 py-4 sm:py-8 border-b border-slate-100 bg-slate-50/50">
          <div className="flex items-center gap-3 sm:gap-5 min-w-0">
            <div className="w-10 h-10 sm:w-14 sm:h-14 bg-primary/10 text-primary rounded-2xl flex items-center justify-center text-xl sm:text-2xl shrink-0">
              <IoInformationCircle />
            </div>
            <div className="min-w-0">
              <h3 className="text-base sm:text-xl font-black text-slate-800 truncate tracking-tight">{preview.title}</h3>
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-0.5">Previewing Resource</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-4">
            <ReportMistake
              contentType="other"
              contentTitle={preview.title}
              contentUrl={preview.url}
              topicId={topic?.id}
              topicName={topic?.name}
              subject={topic?.subject}
            />
            {preview.category !== 'slides' && (
              <a
                href={safeResourceHref(preview.url, { name: preview.title })}
                target="_blank"
                rel="noopener noreferrer"
                className="p-4 bg-white text-slate-400 rounded-2xl shadow-md border-2 border-slate-100 hover:text-primary transition-all active:scale-95"
              >
                <IoOpenOutline className="text-2xl" />
              </a>
            )}
            {preview.category === 'slides' && (
              <button
                type="button"
                onClick={() => onFullscreen({ title: preview.title, url: preview.url })}
                className="flex items-center gap-2 px-6 py-3 bg-primary text-white rounded-2xl text-xs font-black transition-all shadow-lg shadow-primary/20 hover:shadow-primary/30 active:scale-95"
              >
                <IoExpand className="text-lg" />
                Full Screen
              </button>
            )}
            <button
              onClick={onClose}
              className="px-5 sm:px-8 py-3 sm:py-4 bg-slate-800 text-white rounded-2xl font-black text-sm shadow-xl hover:bg-slate-900 transition-all active:scale-95"
            >
              Close Preview
            </button>
          </div>
        </div>
        <div className="flex-1 bg-slate-50 relative min-h-0">
          {preview.category === 'slides' ? (
            <GoogleSlidesEmbed url={preview.url} title={preview.title} className="absolute inset-0" />
          ) : (
            <iframe src={buildEmbedUrl(preview.url)} className="w-full h-full border-0" title={preview.title} />
          )}
        </div>
      </div>
    </div>
  );
}

export function SlideFullscreen({
  slide,
  onClose,
}: {
  slide: { title?: string; url: string };
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[120] bg-slate-950 flex flex-col">
      <div className="flex items-center justify-between gap-4 px-4 sm:px-6 py-4 bg-slate-900 text-white shrink-0">
        <div className="min-w-0">
          <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Lesson Slides</p>
          <h3 className="text-lg font-black truncate">{slide.title || 'Lesson slides'}</h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="px-5 py-2.5 rounded-xl bg-white text-slate-900 text-sm font-black hover:bg-slate-100 transition-colors shrink-0"
        >
          Exit Full Screen
        </button>
      </div>
      <div className="flex-1 min-h-0 bg-white relative">
        <GoogleSlidesEmbed
          url={slide.url}
          title={slide.title || 'Lesson slides'}
          className="absolute inset-0"
        />
      </div>
    </div>
  );
}
