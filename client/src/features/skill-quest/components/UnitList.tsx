import { AnimatePresence, motion } from 'framer-motion';
import { IoChevronDown } from 'react-icons/io5';
import type { GradeOption, SkillQuestUnit } from '../types';

export function UnitList({
  cardClass,
  gradeOptions,
  selectedGradeId,
  selectedGradeName,
  openGradePicker,
  onToggleGradePicker,
  onSelectGrade,
  units,
  selectedUnitId,
  onSelectUnit,
}: {
  cardClass: string;
  gradeOptions: GradeOption[];
  selectedGradeId: string;
  selectedGradeName: string;
  openGradePicker: boolean;
  onToggleGradePicker: () => void;
  onSelectGrade: (id: string) => void;
  units: SkillQuestUnit[];
  selectedUnitId: string;
  onSelectUnit: (unit: SkillQuestUnit) => void;
}) {
  return (
    <div className="col-span-12 lg:col-span-3 flex flex-col gap-3 min-h-0">
      <div className={`${cardClass} p-3.5 shrink-0`}>
        <p className="text-[11px] font-bold uppercase tracking-wider mb-2 text-slate-500">Select Year</p>
        <div className="relative">
          <button
            onClick={onToggleGradePicker}
            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors bg-slate-50 border border-slate-200 text-slate-700 hover:bg-slate-100"
          >
            <span>{selectedGradeName || 'Select Year'}</span>
            <IoChevronDown className={`text-slate-400 transition-transform ${openGradePicker ? 'rotate-180' : ''}`} />
          </button>

          <AnimatePresence>
            {openGradePicker && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                className="absolute top-full left-0 right-0 mt-2 bg-white border border-slate-200 rounded-xl shadow-xl z-50 overflow-hidden"
              >
                <div className="p-2 space-y-1 max-h-80 overflow-y-auto">
                  {gradeOptions.map((g, index) => {
                    const stage = String(g.keyStage || '').trim();
                    const newGroup = stage && stage !== String(gradeOptions[index - 1]?.keyStage || '').trim();
                    return (
                      <div key={g.id}>
                        {newGroup && (
                          <p className="px-4 pt-2 pb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            {stage}
                          </p>
                        )}
                        <button
                          onClick={() => onSelectGrade(g.id)}
                          className={`w-full px-4 py-2.5 rounded-lg text-left text-sm font-medium transition-colors ${
                            selectedGradeId === g.id
                              ? 'bg-primary text-white'
                              : 'text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {g.name}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <div className={`${cardClass} p-3.5 flex-1 flex flex-col min-h-0 max-h-72 sm:max-h-80 lg:max-h-none lg:min-h-[480px]`}>
        <p className="text-[11px] font-bold uppercase tracking-wider mb-2 text-slate-500 shrink-0">Units</p>
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar space-y-0.5">
          {units.map((u, idx) => (
            <button
              key={u.id}
              onClick={() => onSelectUnit(u)}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg transition-all ${
                selectedUnitId === u.id
                  ? 'bg-primary text-white'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <div className={`w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-bold shrink-0 ${
                selectedUnitId === u.id ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
              }`}>
                {idx + 1}
              </div>
              <span className="text-xs font-medium text-left leading-snug line-clamp-2 flex-1">{u.name}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
