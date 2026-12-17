import {
  IoChevronForward,
  IoDocumentText,
  IoExtensionPuzzle,
  IoInformationCircle,
  IoPlayCircle,
  IoReader,
  IoTrophy,
  IoVideocam,
} from 'react-icons/io5';
import { ProgressBar } from '../../../ui/ProgressBar/ProgressBar';
import type { TopicEngagementRecord, TopicResourceFlags } from '../../../core/skill-quest/topicEngagement';
import { topicMasteryView } from '../topicMastery';

const ICONS = {
  details: <IoInformationCircle />,
  video: <IoVideocam />,
  slides: <IoReader />,
  worksheet: <IoDocumentText />,
  quizzes: <IoExtensionPuzzle />,
  extra: <IoPlayCircle />,
};

export function LessonNav({
  navItems,
  activeSection,
  onSelect,
  quizStatus,
  engagement,
  resourceFlags,
}: {
  navItems: { id: string; label: string; iconKey: keyof typeof ICONS; enabled: boolean }[];
  activeSection: string;
  onSelect: (id: string) => void;
  quizStatus: any;
  engagement?: TopicEngagementRecord | null;
  resourceFlags?: TopicResourceFlags;
}) {
  const mastery = topicMasteryView(quizStatus, engagement, resourceFlags);

  return (
    <aside className="col-span-12 lg:col-span-3 min-w-0">
      <div className="bg-white border border-ink/10 shadow-lg rounded-2xl p-2 sm:p-3 lg:sticky lg:top-28 z-10 overflow-hidden">
        <div
          className="flex w-full max-w-full gap-1.5 overflow-x-auto overscroll-x-contain pb-1 sm:gap-2 lg:flex-col lg:space-y-1 lg:overflow-visible lg:pb-0 custom-scrollbar-h snap-x snap-mandatory lg:snap-none"
          role="tablist"
          aria-label="Lesson sections"
        >
          {navItems.filter((item) => item.enabled).map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                role="tab"
                aria-selected={active}
                onClick={() => onSelect(item.id)}
                className={`flex shrink-0 snap-start items-center gap-1.5 px-2.5 py-2 sm:gap-3 sm:px-3 sm:py-2.5 lg:w-full lg:max-w-none lg:shrink rounded-md transition-colors group ${
                  active
                    ? 'bg-ink text-white shadow-md'
                    : 'text-ink/80 hover:text-primary hover:bg-ink/5'
                }`}
              >
                <span className={`text-base sm:text-lg shrink-0 ${active ? 'text-secondary' : 'text-ink/30 group-hover:text-primary/70'}`}>
                  {ICONS[item.iconKey]}
                </span>
                <span className="text-xs sm:text-sm flex-1 text-left whitespace-nowrap lg:whitespace-normal">{item.label}</span>
                {!active && <IoChevronForward className="text-ink/20 opacity-0 group-hover:opacity-100 transition-opacity shrink-0 hidden lg:block" />}
                {active && <span className="w-2 h-2 rounded-full bg-secondary shrink-0" aria-hidden />}
              </button>
            );
          })}
        </div>

        <div className="mt-4 sm:mt-6 p-3 sm:p-4 bg-milk rounded-xl border border-ink/10">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-8 h-8 rounded-lg bg-amber-100 flex items-center justify-center">
              <IoTrophy className="text-amber-500 text-lg" />
            </div>
            <h4 className="text-xs font-semibold text-ink/80 uppercase tracking-wide">Mastery</h4>
          </div>
          <ProgressBar
            value={mastery.progress}
            tone="success"
            size="sm"
            label="Mastery"
            labelHidden
          />
          <p className="text-[10px] font-medium text-ink/50 mt-2 uppercase tracking-wide">
            {mastery.label}
          </p>
        </div>
      </div>
    </aside>
  );
}
