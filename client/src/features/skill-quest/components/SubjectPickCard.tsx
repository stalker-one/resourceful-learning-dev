import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { IoArrowForward, IoCheckmarkOutline, IoLockClosed, IoTimeOutline } from 'react-icons/io5';
import { getSubjectTheme, subjectBannerPath } from '../utils';
import type { SkillQuestSubject } from '../types';
import { SubjectDoodles } from './SubjectDoodles';

export function SubjectPickCard({
  subject,
  selected,
  gradeName,
  locked = false,
  lockedHint,
  comingSoon = false,
  onSelect,
}: {
  subject: SkillQuestSubject;
  selected: boolean;
  gradeName?: string;
  /** The plan does not cover this subject (#562): shown, named, and not openable. */
  locked?: boolean;
  lockedHint?: string;
  /** Content not shipped yet (e.g. English outside EYFS, #782). */
  comingSoon?: boolean;
  onSelect: (subject: SkillQuestSubject) => void;
}) {
  const theme = getSubjectTheme(subject);
  const Icon = theme.Icon;
  const banner = subjectBannerPath(subject, gradeName);
  const [bannerOk, setBannerOk] = useState(!!banner);
  const showBanner = !!(banner && bannerOk);
  const unitCount = Array.isArray(subject?.unitObjs) ? subject.unitObjs.length : 0;
  const subjectLabel = gradeName ? `${gradeName} ${subject.name}` : subject.name;
  const blocked = locked || comingSoon;
  const blockHint = comingSoon ? 'Coming soon' : lockedHint;

  useEffect(() => {
    setBannerOk(!!banner);
  }, [banner]);

  return (
    <motion.button
      type="button"
      aria-pressed={selected}
      aria-label={blocked && blockHint ? `${subjectLabel} — ${blockHint}` : subjectLabel}
      disabled={blocked}
      title={blocked ? blockHint : undefined}
      onClick={() => onSelect(subject)}
      whileHover={{ y: showBanner || blocked ? 0 : -4 }}
      whileTap={{ scale: blocked ? 1 : 0.98 }}
      className={`relative rounded-2xl overflow-hidden border-2 text-left transition-shadow group w-full min-w-0 ${
        showBanner ? '' : 'h-[9.25rem] sm:h-40'
      } ${blocked ? 'cursor-not-allowed' : ''} ${
        selected
          ? `${theme.border} ring-2 ${theme.ring} shadow-lg ${theme.shadow}`
          : `border-white/90 shadow-sm hover:shadow-lg ${theme.hoverBorder}`
      }`}
    >
      {comingSoon && (
        <>
          <span className="absolute inset-0 z-10 bg-white/60" aria-hidden />
          <span className="absolute top-2 right-2 z-20 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-white/95 text-[9px] font-bold uppercase tracking-wide text-slate-600 shadow-sm">
            <IoTimeOutline className="text-[10px] text-primary" /> Coming soon
          </span>
        </>
      )}
      {locked && !comingSoon && (
        <>
          {/* A wash rather than an opacity on the card: the subject stays recognisable, and the
              lock is the thing that reads first. */}
          <span className="absolute inset-0 z-10 bg-white/55" aria-hidden />
          <span className="absolute top-2 right-2 z-20 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-white/95 text-[9px] font-bold uppercase tracking-wide text-slate-600 shadow-sm">
            <IoLockClosed className="text-[10px] text-amber-500" /> Locked
          </span>
        </>
      )}
      {showBanner ? (
        <img
          src={banner}
          alt={subjectLabel}
          onError={() => setBannerOk(false)}
          className="block w-full h-auto transition-transform duration-500 group-hover:scale-[1.02]"
        />
      ) : (
        <div className={`absolute inset-0 bg-gradient-to-br ${theme.gradient}`}>
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_80%_20%,rgba(255,255,255,0.28),transparent_45%)]" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_10%_90%,rgba(0,0,0,0.12),transparent_50%)]" />
          <SubjectDoodles kind={theme.doodle} />
          <div className="absolute inset-x-0 top-0 bottom-[3.35rem] flex items-center justify-center">
            <div className="relative">
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-white/20 backdrop-blur-[2px] border border-white/35 shadow-lg flex items-center justify-center transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6">
                <Icon className="text-white text-2xl sm:text-[1.7rem] drop-shadow-md" />
              </div>
              {selected && (
                <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-white text-emerald-500 flex items-center justify-center shadow-md">
                  <IoCheckmarkOutline className="text-sm" />
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {selected && (
        <div className="absolute top-2 left-2 z-10 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-white/95 text-[9px] font-bold uppercase tracking-wide text-slate-700 shadow-sm">
          <IoCheckmarkOutline className="text-[10px] text-emerald-500" /> Selected
        </div>
      )}

      {!showBanner && (
        <div className={`absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 px-2.5 py-2 ${selected ? `bg-gradient-to-r ${theme.footer}` : 'bg-white'}`}>
          <div className="min-w-0">
            <span className="block text-xs sm:text-[13px] font-bold text-slate-800 truncate">{subjectLabel}</span>
            {unitCount > 0 && (
              <span className="block text-[10px] font-semibold text-slate-400">{unitCount} unit{unitCount === 1 ? '' : 's'}</span>
            )}
          </div>
          <span className={`shrink-0 w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-white shadow-sm transition-transform duration-300 group-hover:translate-x-0.5 ${theme.btn}`}>
            <IoArrowForward className="text-xs sm:text-sm" />
          </span>
        </div>
      )}
    </motion.button>
  );
}
