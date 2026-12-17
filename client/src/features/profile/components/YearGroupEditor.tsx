import { useEffect, useState } from 'react';
import { IoPencil, IoSchool } from 'react-icons/io5';
import {
  learnerYearLabel,
  readLearnerCurriculum,
  saveLearnerCurriculum,
} from '../../../utils/learnerCurriculum';
import { LearnerYearPickers } from '../../../ui/LearnerYearPickers/LearnerYearPickers';
import pickerStyles from '../../../ui/LearnerYearPickers/LearnerYearPickers.module.css';

export function YearGroupEditor() {
  const [editing, setEditing] = useState(false);
  const [keyStage, setKeyStage] = useState('');
  const [yearGroup, setYearGroup] = useState('');
  const [notice, setNotice] = useState('');
  const [displayYear, setDisplayYear] = useState(() => learnerYearLabel() || 'Not set');

  useEffect(() => {
    const refresh = () => setDisplayYear(learnerYearLabel() || 'Not set');
    refresh();
    window.addEventListener('profile:curriculum', refresh);
    return () => window.removeEventListener('profile:curriculum', refresh);
  }, []);

  const open = () => {
    const cur = readLearnerCurriculum();
    setKeyStage(cur.keyStage || '');
    setYearGroup(cur.yearGroupName || '');
    setNotice('');
    setEditing(true);
  };

  const cancel = () => {
    setEditing(false);
    setNotice('');
  };

  const save = () => {
    if (!keyStage || !yearGroup) {
      setNotice('Choose both key stage and year group.');
      return;
    }
    saveLearnerCurriculum({ keyStage, yearGroupName: yearGroup, markOnboardingComplete: true });
    setDisplayYear(yearGroup);
    setEditing(false);
    setNotice('');
  };

  if (editing) {
    return (
      <div className="mt-4 rounded-2xl border border-white/80 bg-white/70 p-4 text-left max-w-md mx-auto sm:mx-0">
        <p className="text-sm font-semibold text-slate-700 mb-2">Your year group</p>
        <LearnerYearPickers
          keyStage={keyStage}
          yearGroup={yearGroup}
          onKeyStage={setKeyStage}
          onYearGroup={setYearGroup}
          yearError={notice && !yearGroup ? notice : undefined}
          keyStageError={notice && !keyStage ? notice : undefined}
        />
        <div className="flex flex-wrap gap-2 mt-3">
          <button
            type="button"
            onClick={save}
            className="px-4 py-2 rounded-full bg-blue-600 text-white text-sm font-bold hover:bg-blue-700"
          >
            Save year
          </button>
          <button
            type="button"
            onClick={cancel}
            className="px-4 py-2 rounded-full border border-slate-200 bg-white text-slate-600 text-sm font-bold hover:bg-slate-50"
          >
            Cancel
          </button>
        </div>
        {notice && yearGroup && keyStage ? <p className={pickerStyles.hint}>{notice}</p> : null}
      </div>
    );
  }

  return (
    <div className="mt-4 flex flex-wrap items-center justify-center sm:justify-start gap-2">
      <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white shadow-sm border border-slate-100">
        <IoSchool className="text-indigo-500" aria-hidden />
        <span className="text-sm font-semibold text-slate-600">Year group</span>
        <span className="text-sm font-extrabold text-slate-800">{displayYear}</span>
      </div>
      <button
        type="button"
        onClick={open}
        aria-label="Change year group"
        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full border border-slate-200 bg-white text-slate-600 text-sm font-semibold hover:border-blue-200 hover:text-blue-600 transition-colors"
      >
        <IoPencil className="text-xs" aria-hidden />
        Change
      </button>
    </div>
  );
}
