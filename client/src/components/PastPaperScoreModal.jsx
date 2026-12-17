import { useEffect, useState } from 'react';
import { IoClose, IoDocumentTextOutline, IoRibbonOutline } from 'react-icons/io5';
import { paperPercentage } from '../utils/profile.js';

function headingOf(paper) {
  if (!paper) return 'Past paper';
  return paper.yearSeries || [paper.series, paper.examYear].filter(Boolean).join(' ') || 'Past paper';
}

function detailOf(paper) {
  if (!paper) return '';
  return [paper.paperNumber, paper.paperType, paper.tier].filter(Boolean).join(' • ');
}

/**
 * Optional score after a learner marks a past paper complete (#574).
 *
 * Skip records the paper as done with no mark. Save Result stores marks / total / percentage.
 */
export default function PastPaperScoreModal({
  paper,
  mode = 'complete',
  initialScore = '',
  initialTotal = '',
  onSkip,
  onSave,
  onClose,
}) {
  const [score, setScore] = useState(initialScore);
  const [total, setTotal] = useState(initialTotal);
  const percent = paperPercentage(score, total);
  const canSave = percent != null;
  const saved = mode === 'saved';

  useEffect(() => {
    setScore(initialScore ?? '');
    setTotal(initialTotal ?? '');
  }, [paper?.id, initialScore, initialTotal, mode]);

  if (!paper) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-labelledby="paper-score-title"
        className="relative w-full max-w-md rounded-3xl bg-white p-6 sm:p-7 shadow-2xl text-center"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center hover:bg-slate-200 transition-colors"
          aria-label="Close"
        >
          <IoClose className="text-slate-600" />
        </button>

        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-violet-50 text-violet-500">
          {saved ? <IoRibbonOutline className="text-3xl" aria-hidden /> : <IoDocumentTextOutline className="text-3xl" aria-hidden />}
        </div>

        <h2 id="paper-score-title" className="text-xl font-extrabold text-[#163a73]">
          {saved ? 'Score Saved!' : 'Paper Completed!'}
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          {saved
            ? 'Your result has been recorded for this paper.'
            : 'Well done! Would you like to record your score?'}
        </p>

        {saved ? (
          <div className="mt-5 grid grid-cols-3 gap-2">
            <div className="rounded-2xl bg-slate-50 px-3 py-3">
              <p className="text-lg font-extrabold text-[#163a73]">{Number(score)}</p>
              <p className="text-[11px] font-semibold text-slate-400">Marks</p>
            </div>
            <div className="rounded-2xl bg-slate-50 px-3 py-3">
              <p className="text-lg font-extrabold text-[#163a73]">{Number(total)}</p>
              <p className="text-[11px] font-semibold text-slate-400">Total</p>
            </div>
            <div className="rounded-2xl bg-violet-50 px-3 py-3">
              <p className="text-lg font-extrabold text-violet-600">{percent}%</p>
              <p className="text-[11px] font-semibold text-slate-400">Percentage</p>
            </div>
          </div>
        ) : (
          <div className="mt-5 text-left">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Your Score (Optional)</p>
            <div className="mt-2 flex items-center justify-center gap-2">
              <input
                type="number"
                min="0"
                inputMode="numeric"
                aria-label="Marks scored"
                value={score}
                onChange={(event) => setScore(event.target.value)}
                className="w-24 rounded-xl border border-slate-200 px-3 py-3 text-center text-lg font-extrabold text-[#163a73] focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-400/20"
              />
              <span className="text-slate-400 font-bold">/</span>
              <input
                type="number"
                min="1"
                inputMode="numeric"
                aria-label="Total marks"
                value={total}
                onChange={(event) => setTotal(event.target.value)}
                className="w-24 rounded-xl border border-slate-200 px-3 py-3 text-center text-lg font-extrabold text-[#163a73] focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-400/20"
              />
              <span className="text-sm font-semibold text-slate-400">marks</span>
            </div>
            {percent != null ? (
              <p className="mt-2 text-center text-sm font-bold text-violet-600">{percent}% calculated</p>
            ) : null}
            <p className="mt-3 text-xs text-slate-400 truncate">{headingOf(paper)} · {detailOf(paper)}</p>
          </div>
        )}

        <div className="mt-6 flex gap-3">
          {saved ? (
            <>
              <button
                type="button"
                onClick={onClose}
                className="flex-1 rounded-xl border border-slate-200 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
              <button
                type="button"
                onClick={onClose}
                className="flex-1 rounded-xl bg-violet-600 py-2.5 text-sm font-bold text-white shadow-lg shadow-violet-200 hover:bg-violet-700"
              >
                Done
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onSkip}
                className="flex-1 rounded-xl border border-slate-200 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50"
              >
                Skip
              </button>
              <button
                type="button"
                disabled={!canSave}
                onClick={() => onSave({ score: Number(score), total: Number(total) })}
                className="flex-1 rounded-xl bg-violet-600 py-2.5 text-sm font-bold text-white shadow-lg shadow-violet-200 hover:bg-violet-700 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Save Result
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
