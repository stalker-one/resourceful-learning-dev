import { IoExtensionPuzzle, IoStatsChart } from 'react-icons/io5';
import ReportMistake from '../../../components/ReportMistake.jsx';

export function QuizCta({
  topic,
  quizStatus,
  canStart = true,
  gateMessage = '',
  onStart,
}: {
  topic: any;
  quizStatus: any;
  canStart?: boolean;
  gateMessage?: string;
  onStart: () => void;
}) {
  return (
    <div className="p-4 sm:p-10 animate-in fade-in slide-in-from-bottom-4 duration-500 flex-1 flex flex-col items-center justify-center text-center">
      <div className="w-24 h-24 sm:w-32 sm:h-32 bg-yellow-400/10 text-yellow-500 rounded-[2rem] sm:rounded-[3rem] flex items-center justify-center text-5xl sm:text-6xl mb-6 sm:mb-8 shadow-inner transform rotate-3">
        <IoExtensionPuzzle />
      </div>
      <h2 className="text-2xl sm:text-4xl font-black text-slate-800 mb-4 tracking-tight">Ready for a challenge?</h2>
      <p className="text-slate-500 max-w-sm mb-6 font-bold text-base sm:text-lg leading-relaxed px-2">
        Test your knowledge and earn points! Level up your <span className="text-primary">SkillsQuest</span>.
      </p>
      {topic.quiz?.id && (
        <ReportMistake
          contentType="quiz"
          contentTitle={topic.quiz.title || `${topic.name} quiz`}
          quizId={topic.quiz.id}
          topicId={topic.id}
          topicName={topic.name}
          subject={topic.subject}
          className="mb-6"
        />
      )}

      <div className="space-y-6 w-full max-w-sm">
        {!canStart && gateMessage && (
          <p className="text-sm font-bold text-slate-600 bg-amber-50 border-2 border-amber-100 rounded-2xl px-4 py-3">
            {gateMessage}
          </p>
        )}
        <button
          onClick={onStart}
          disabled={!canStart}
          className={`w-full py-6 rounded-[2rem] font-black text-xl shadow-2xl transition-all ${
            canStart
              ? 'bg-slate-800 text-white shadow-slate-200 hover:scale-[1.02] active:scale-[0.98] hover:bg-slate-900'
              : 'bg-slate-200 text-slate-500 cursor-not-allowed shadow-none'
          }`}
        >
          {quizStatus?.status === 'champion' || quizStatus?.status === 'stronger' ? 'Retake Quiz' : 'Start Quest Quiz'}
        </button>

        {quizStatus?.attempt && (
          <div className="p-6 bg-slate-50 rounded-[2rem] border-2 border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-purple-100 flex items-center justify-center">
                <IoStatsChart className="text-purple-500 text-xl" />
              </div>
              <span className="text-xs font-black text-slate-400 uppercase tracking-widest">Last Performance</span>
            </div>
            <span className={`text-xl font-black ${quizStatus.attempt.passed ? 'text-mint' : 'text-primary'}`}>
              {quizStatus.attempt.scorePct}%
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
