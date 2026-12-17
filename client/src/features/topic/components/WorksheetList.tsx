import { IoCheckmarkCircle, IoDocumentText, IoDownloadOutline, IoOpenOutline, IoPrintOutline, IoReader } from 'react-icons/io5';
import ReportMistake from '../../../components/ReportMistake.jsx';
import { safeResourceHref } from '../../../utils/googleFiles';
import { buildEmbedUrl } from '../utils';
import { LessonPartProgress } from './LessonPartProgress';

export function WorksheetList({
  topic,
  mainWorksheet,
  mainAnswer,
  progress,
  onMarkComplete,
  onUndo,
}: {
  topic: any;
  mainWorksheet: { title?: string; url: string } | null;
  mainAnswer: { title?: string; url: string } | null;
  progress?: { seconds: number; done: boolean; marked?: boolean };
  onMarkComplete?: () => void;
  onUndo?: () => void;
}) {
  return (
    <div className="p-4 sm:p-8 animate-in fade-in slide-in-from-right-4 duration-500 flex-1">
      {onMarkComplete && (
        <LessonPartProgress
          part="worksheet"
          seconds={progress?.seconds}
          done={progress?.done}
          marked={progress?.marked}
          onMarkComplete={onMarkComplete}
          onUndo={onUndo}
        />
      )}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6 sm:mb-10">
        <h2 className="text-2xl sm:text-3xl font-black text-slate-800 flex items-center gap-3 sm:gap-4 tracking-tight">
          <div className="w-10 h-10 sm:w-12 sm:h-12 bg-mint/20 text-mint rounded-2xl flex items-center justify-center text-xl sm:text-2xl shrink-0">
            <IoDocumentText />
          </div>
          Practice Materials
        </h2>
        {mainWorksheet && (
          <ReportMistake
            contentType="worksheet"
            contentTitle={mainWorksheet.title || 'Practice worksheet'}
            contentUrl={mainWorksheet.url}
            topicId={topic.id}
            topicName={topic.name}
            subject={topic.subject}
          />
        )}
      </div>

      <div className="space-y-8">
        {mainWorksheet && (
          <div className="p-4 sm:p-8 rounded-2xl sm:rounded-[3rem] bg-gradient-to-br from-primary/5 to-mint/5 border-2 sm:border-4 border-white shadow-xl">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 sm:gap-6 mb-6 sm:mb-8">
              <div className="flex items-center gap-5">
                <div className="w-16 h-16 bg-white rounded-2xl shadow-md flex items-center justify-center text-3xl text-primary transform -rotate-3">
                  <IoReader />
                </div>
                <div>
                  <h4 className="text-xl font-black text-slate-800 tracking-tight">{mainWorksheet.title}</h4>
                  <p className="text-[10px] font-black text-primary/70 uppercase tracking-widest mt-1">Main Practice Worksheet</p>
                </div>
              </div>
              {/* Open, print and download only: never the document itself (#1045). Open is the
                  same safe link as Print, for reading it full size in a new tab. */}
              <div className="flex flex-wrap gap-3">
                <a
                  href={safeResourceHref(mainWorksheet.url, { name: mainWorksheet.title })}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-3 bg-white hover:bg-slate-50 text-slate-700 rounded-2xl shadow-md border-2 border-slate-100 font-black text-sm transition-all hover:-translate-y-1 active:translate-y-0"
                >
                  <IoOpenOutline className="text-xl" aria-hidden />
                  Open
                </a>
                <a
                  href={safeResourceHref(mainWorksheet.url, { name: mainWorksheet.title })}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-3 bg-white hover:bg-slate-50 text-slate-700 rounded-2xl shadow-md border-2 border-slate-100 font-black text-sm transition-all hover:-translate-y-1 active:translate-y-0"
                >
                  <IoPrintOutline className="text-xl" aria-hidden />
                  Print
                </a>
                <a
                  href={safeResourceHref(mainWorksheet.url, { download: true, name: mainWorksheet.title })}
                  className="inline-flex items-center gap-2 px-5 py-3 bg-primary hover:bg-primary/90 text-white rounded-2xl shadow-md font-black text-sm transition-all hover:-translate-y-1 active:translate-y-0"
                >
                  <IoDownloadOutline className="text-xl" aria-hidden />
                  Download
                </a>
              </div>
            </div>
            <div className="aspect-[16/10] bg-white rounded-[2rem] overflow-hidden border-4 border-white shadow-inner">
              <iframe src={buildEmbedUrl(mainWorksheet.url)} className="w-full h-full border-0" />
            </div>
          </div>
        )}

        {mainAnswer && (
          <div className="p-4 sm:p-8 rounded-2xl sm:rounded-[2.5rem] bg-slate-900 text-white border-2 sm:border-4 border-white shadow-xl flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6">
            <div className="flex items-center gap-5">
              <div className="w-14 h-14 bg-white/10 backdrop-blur-md rounded-2xl flex items-center justify-center text-2xl text-mint">
                <IoCheckmarkCircle />
              </div>
              <div>
                <h4 className="text-lg font-black tracking-tight">Check Your Work!</h4>
                <p className="text-xs font-bold text-white/50">Open the answer sheet to see how you did.</p>
              </div>
            </div>
            <a
              href={safeResourceHref(mainAnswer.url, { name: mainAnswer.title || 'Answers' })}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 w-full sm:w-auto px-6 sm:px-8 py-3.5 sm:py-4 bg-mint text-white rounded-2xl font-black text-sm shadow-xl shadow-mint/20 hover:scale-[1.02] sm:hover:scale-[1.05] active:scale-95 transition-all shrink-0"
            >
              View Answers
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
