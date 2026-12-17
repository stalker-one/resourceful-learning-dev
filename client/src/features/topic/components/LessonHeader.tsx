import { IoArrowBack, IoCloudOutline, IoExtensionPuzzle, IoSparklesOutline } from 'react-icons/io5';

export function LessonHeader({
  topic,
  hasQuiz,
  quizReady = true,
  onBack,
  onStartQuiz,
}: {
  topic: any;
  hasQuiz: boolean;
  quizReady?: boolean;
  onBack: () => void;
  onStartQuiz: () => void;
}) {
  return (
    <div className="relative min-h-[15rem] sm:min-h-[16rem] pb-14 sm:pb-16 bg-gradient-to-b from-[#87CEEB] to-[#E0F2FE]">
      <IoCloudOutline className="hidden sm:block absolute top-4 left-10 text-white/40 text-6xl" aria-hidden />
      <IoCloudOutline className="absolute top-8 left-1/4 text-white/60 text-4xl sm:text-5xl" aria-hidden />
      <IoCloudOutline className="hidden sm:block absolute top-8 right-1/4 text-white/50 text-7xl" aria-hidden />
      <IoCloudOutline className="absolute top-12 right-6 sm:right-10 text-white/30 text-4xl sm:text-5xl" aria-hidden />
      <IoSparklesOutline className="absolute top-4 left-1/2 -translate-x-1/2 text-white/20 text-4xl" aria-hidden />

      <div className="relative z-10 max-w-7xl mx-auto px-4 pt-6 sm:pt-12">
        <button
          onClick={onBack}
          className="group mb-3 sm:mb-6 inline-flex items-center gap-2 px-3 sm:px-5 py-2 sm:py-2.5 rounded-2xl bg-white/90 backdrop-blur-sm text-xs sm:text-sm font-black text-slate-700 shadow-xl hover:bg-white hover:text-primary transition-all active:scale-95"
        >
          <IoArrowBack className="text-base sm:text-lg group-hover:-translate-x-1 transition-transform" />
          Back to Skill Quest
        </button>

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 sm:gap-6">
          <div className="space-y-2 sm:space-y-3 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="px-3 sm:px-4 py-1 bg-white/50 backdrop-blur-sm rounded-full text-[10px] font-black text-slate-600 uppercase tracking-widest border border-white/50 shrink-0">
                {topic.subject || 'Subject'}
              </span>
              <span className="text-slate-400 font-black hidden sm:inline">/</span>
              <span className="text-[10px] sm:text-xs font-black text-slate-500 uppercase tracking-tighter line-clamp-2 sm:line-clamp-none">{topic.unit?.name || 'Unit'}</span>
            </div>
            <h1 className="text-xl sm:text-3xl md:text-4xl font-black text-slate-900 leading-snug sm:leading-tight drop-shadow-sm pr-2">
              {topic.name}
            </h1>
          </div>

          <div className="hidden sm:flex items-center gap-3 sm:gap-4 w-full sm:w-auto">
            {hasQuiz && (
              <button
                onClick={onStartQuiz}
                disabled={!quizReady}
                className={`w-full sm:w-auto px-6 sm:px-8 py-3.5 sm:py-4 rounded-[1.5rem] font-black text-sm shadow-xl transition-all flex items-center justify-center gap-2 ${
                  quizReady
                    ? 'bg-primary text-white shadow-primary/30 hover:shadow-primary/40 hover:-translate-y-1 active:translate-y-0'
                    : 'bg-white/80 text-slate-400 cursor-not-allowed shadow-none'
                }`}
              >
                <IoExtensionPuzzle className="text-xl" />
                Quick Quiz
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
