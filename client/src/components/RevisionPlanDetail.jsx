import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  IoClose,
  IoCheckmarkCircle,
  IoCalendarOutline,
  IoTimeOutline,
  IoHourglassOutline,
  IoPencil,
  IoTrash,
  IoPlayCircle,
  IoRocket,
  IoDocumentText,
} from 'react-icons/io5';
import { updateRevisionPlan, removeRevisionPlan } from '../utils/profile.js';

function fmtDateLong(dateStr) {
  if (!dateStr) return '';
  const d = new Date(`${dateStr}T12:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  const day = d.toLocaleString('en-GB', { weekday: 'short' });
  const date = d.getDate();
  const month = d.toLocaleString('en-GB', { month: 'short' });
  const year = d.getFullYear();
  return `${day} ${date} ${month} ${year}`;
}

function fmtTime(t) {
  if (!t) return '';
  const [h, m] = String(t).split(':').map(Number);
  if (Number.isNaN(h)) return '';
  const ampm = h >= 12 ? 'PM' : 'AM';
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh}:${String(m || 0).padStart(2, '0')} ${ampm}`;
}

function subjectTagStyle(subject) {
  const s = String(subject || '').toLowerCase();
  if (s.includes('math')) return 'bg-blue-100 text-blue-700';
  if (s.includes('bio') || s.includes('science')) return 'bg-emerald-100 text-emerald-700';
  if (s.includes('english')) return 'bg-amber-100 text-amber-700';
  return 'bg-purple-100 text-purple-700';
}

export default function RevisionPlanDetail({ plan, onClose, onUpdated, onEdit }) {
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(null);

  if (!plan) return null;

  const isComplete = Boolean(plan.completed);
  const isSkillQuest = plan.type !== 'other';

  const startEdit = () => {
    setDraft({
      date: plan.date,
      time: plan.time,
      duration: plan.duration || 30,
      activity: plan.activity || 'Practice',
    });
    setEditing(true);
  };

  const saveEdit = () => {
    if (!draft) return;
    updateRevisionPlan(plan.id, draft);
    onUpdated?.();
    setEditing(false);
    setDraft(null);
  };

  const markComplete = () => {
    updateRevisionPlan(plan.id, { completed: true });
    onUpdated?.();
    onClose?.();
  };

  const handleDelete = () => {
    removeRevisionPlan(plan.id);
    onUpdated?.();
    onClose?.();
  };

  const startNow = () => {
    if (plan.unitId) {
      navigate(`/skill-quest?unit=${plan.unitId}`);
      onClose?.();
      return;
    }
    if (plan.topicId) {
      navigate(`/skill-quest/topic/${plan.topicId}`);
      onClose?.();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm" onClick={onClose}>
      <div className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl p-6" onClick={(e) => e.stopPropagation()}>
        <button
          onClick={onClose}
          className="absolute top-4 right-4 w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center hover:bg-slate-200 transition-colors"
        >
          <IoClose className="text-slate-600" />
        </button>

        <div className="flex items-center justify-between mb-4 pr-8">
          <div className="flex items-center gap-2">
            <span className={`w-8 h-8 rounded-xl flex items-center justify-center ${isSkillQuest ? 'bg-blue-500' : 'bg-amber-500'}`}>
              {isSkillQuest ? <IoRocket className="text-white text-sm" /> : <IoDocumentText className="text-white text-sm" />}
            </span>
            <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${subjectTagStyle(plan.subject)}`}>
              {plan.subject}
            </span>
          </div>
          <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold ${
            isComplete ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'
          }`}>
            {isComplete ? (
              <><IoCheckmarkCircle /> Completed</>
            ) : (
              'Upcoming'
            )}
          </span>
        </div>

        <h2 className="text-2xl font-bold text-slate-800 mb-4">{plan.topic}</h2>

        {editing ? (
          <div className="space-y-3 mb-5">
            <input
              type="date"
              value={draft.date}
              onChange={(e) => setDraft((d) => ({ ...d, date: e.target.value }))}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="time"
                value={draft.time}
                onChange={(e) => setDraft((d) => ({ ...d, time: e.target.value }))}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
              <select
                value={draft.duration}
                onChange={(e) => setDraft((d) => ({ ...d, duration: Number(e.target.value) }))}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
              >
                {[15, 25, 30, 45, 60, 75, 90, 120].map((m) => (
                  <option key={m} value={m}>{m} min</option>
                ))}
              </select>
            </div>
            <div className="flex gap-2">
              <button onClick={() => setEditing(false)} className="flex-1 py-2 rounded-xl bg-slate-100 text-sm font-bold text-slate-600">Cancel</button>
              <button onClick={saveEdit} className="flex-1 py-2 rounded-xl bg-blue-500 text-sm font-bold text-white">Save</button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap gap-4 text-sm text-slate-600 mb-4">
              <span className="inline-flex items-center gap-1.5">
                <IoCalendarOutline className="text-slate-400" />
                {fmtDateLong(plan.date)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <IoTimeOutline className="text-slate-400" />
                {fmtTime(plan.time)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <IoHourglassOutline className="text-slate-400" />
                {plan.duration || 30} min
              </span>
            </div>
            <p className="text-sm text-slate-500 mb-1">
              Activity: <span className="font-semibold text-slate-700">{plan.activity || 'Practice'}</span>
            </p>
            {plan.unitName && (
              <p className="text-xs text-slate-400 mb-4">{plan.unitName}</p>
            )}
            {plan.notes && (
              <p className="text-sm text-slate-500 mb-4 bg-slate-50 rounded-xl p-3">{plan.notes}</p>
            )}
          </>
        )}

        {!editing && (
          <div className="space-y-3 mt-5">
            {!isComplete && (plan.unitId || plan.topicId) && (
              <button
                onClick={startNow}
                className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-blue-500 text-white font-bold text-sm shadow-lg shadow-blue-200 hover:bg-blue-600 transition-colors"
              >
                Start Now
                <IoPlayCircle className="text-lg" />
              </button>
            )}

            <div className={`grid gap-2 ${!isComplete ? 'grid-cols-3' : 'grid-cols-1'}`}>
              {!isComplete && (
                <button
                  onClick={markComplete}
                  className="py-2.5 rounded-xl border-2 border-emerald-200 text-emerald-600 text-xs font-bold hover:bg-emerald-50 transition-colors"
                >
                  Mark Complete
                </button>
              )}
              <button
                onClick={startEdit}
                className={`py-2.5 rounded-xl border border-slate-200 text-slate-600 text-xs font-bold hover:bg-slate-50 transition-colors inline-flex items-center justify-center gap-1 ${!isComplete ? 'col-span-2' : ''}`}
              >
                <IoPencil className="text-sm" /> Reschedule
              </button>
            </div>

            <button
              onClick={handleDelete}
              className="w-full py-2 text-sm font-bold text-rose-500 hover:text-rose-600 inline-flex items-center justify-center gap-1 transition-colors"
            >
              <IoTrash className="text-sm" /> Delete
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
