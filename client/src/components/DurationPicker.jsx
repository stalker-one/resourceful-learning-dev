import { useEffect, useId, useRef, useState } from 'react';
import { IoCheckmark, IoCreateOutline, IoTimeOutline } from 'react-icons/io5';

const DURATION_PRESETS = [
  { minutes: 15, hint: 'Quick recap, flashcards' },
  { minutes: 25, hint: 'Focused revision session' },
  { minutes: 30, hint: 'Short topic practise' },
  { minutes: 45, hint: 'Standard GCSE revision' },
  { minutes: 60, hint: 'Extended revision or exam practice', suggested: true },
  { minutes: 75, hint: 'Longer exam practice' },
  { minutes: 90, hint: 'Timed exam paper' },
  { minutes: 120, hint: 'Full paper + marking' },
];

const PRESET_MINUTES = new Set(DURATION_PRESETS.map((row) => row.minutes));

function formatMinutes(minutes) {
  const value = Number(minutes) || 0;
  return `${value} min`;
}

/**
 * Labelled duration list for the revision planner (#574).
 *
 * Native `<select>` only showed 15–60 minutes with no context. This panel lists exam-length
 * options, marks 60 minutes as suggested, and lets the learner type a custom length.
 */
export default function DurationPicker({ value, onChange, suggested = 60 }) {
  const listId = useId();
  const rootRef = useRef(null);
  const [open, setOpen] = useState(false);
  const minutes = Number(value) || suggested;
  const isCustom = !PRESET_MINUTES.has(minutes);
  const current = DURATION_PRESETS.find((row) => row.minutes === minutes);

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const pick = (next) => {
    onChange(next);
    if (PRESET_MINUTES.has(next)) setOpen(false);
  };

  return (
    <div ref={rootRef} className="relative">
      <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
        Duration
      </label>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((next) => !next)}
        className={`flex w-full items-center justify-between gap-2 rounded-xl border bg-white px-4 py-3 text-left text-sm font-semibold text-slate-700 transition ${
          open ? 'border-blue-400 ring-2 ring-blue-400/20' : 'border-slate-200 hover:border-blue-200'
        }`}
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          <IoTimeOutline className="shrink-0 text-blue-500 text-lg" aria-hidden />
          <span className="truncate">{formatMinutes(minutes)}</span>
          {current?.suggested ? (
            <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-blue-600">
              Suggested
            </span>
          ) : null}
        </span>
        <span className="text-slate-400" aria-hidden>▾</span>
      </button>

      {open ? (
        <ul
          id={listId}
          role="listbox"
          aria-label="Revision duration"
          className="absolute z-20 mt-2 max-h-72 w-full overflow-auto rounded-2xl border border-slate-100 bg-white p-2 shadow-xl"
        >
          {DURATION_PRESETS.map((row) => {
            const selected = !isCustom && row.minutes === minutes;
            return (
              <li key={row.minutes}>
                <button
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => pick(row.minutes)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                    selected ? 'bg-blue-50 ring-1 ring-blue-200' : 'hover:bg-slate-50'
                  }`}
                >
                  <IoTimeOutline className="shrink-0 text-slate-400 text-lg" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-800">{formatMinutes(row.minutes)}</span>
                      {row.suggested ? (
                        <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-blue-700">
                          Suggested
                        </span>
                      ) : null}
                    </span>
                    <span className="block text-xs text-slate-500">{row.hint}</span>
                  </span>
                  {selected ? <IoCheckmark className="shrink-0 text-blue-600 text-lg" aria-hidden /> : null}
                </button>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              role="option"
              aria-selected={isCustom}
              onClick={() => pick(isCustom ? minutes : 50)}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                isCustom ? 'bg-blue-50 ring-1 ring-blue-200' : 'hover:bg-slate-50'
              }`}
            >
              <IoCreateOutline className="shrink-0 text-slate-400 text-lg" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-slate-800">Custom</span>
                <span className="block text-xs text-slate-500">Choose your own duration</span>
              </span>
            </button>
            {isCustom ? (
              <label className="mt-1 flex items-center gap-2 px-3 pb-2 text-xs font-semibold text-slate-500">
                Minutes
                <input
                  type="number"
                  min={5}
                  max={240}
                  step={5}
                  value={minutes}
                  onChange={(event) => onChange(Math.max(5, Number(event.target.value) || 5))}
                  className="w-24 rounded-lg border border-slate-200 px-2 py-1.5 text-sm font-semibold text-slate-700 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-400/20"
                />
              </label>
            ) : null}
          </li>
        </ul>
      ) : null}
    </div>
  );
}
