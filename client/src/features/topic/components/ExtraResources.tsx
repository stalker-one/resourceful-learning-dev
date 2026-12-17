import { IoChevronForward, IoDocumentText, IoPlayCircle, IoReader, IoVideocam } from 'react-icons/io5';
import { categoryLabel, categoryPillClass } from '../utils';

export function ExtraResources({
  extraResourcesClean,
  onPreview,
}: {
  extraResourcesClean: { title: string; url: string; category: string }[];
  onPreview: (resource: { title: string; url: string; category: string }) => void;
}) {
  return (
    <div className="p-4 sm:p-10 animate-in fade-in duration-500 flex-1">
      <h2 className="text-2xl sm:text-3xl font-black text-slate-800 mb-6 sm:mb-10 flex items-center gap-3 sm:gap-4 tracking-tight">
        <div className="w-10 h-10 sm:w-12 sm:h-12 bg-primary/10 text-primary rounded-2xl flex items-center justify-center text-xl sm:text-2xl shrink-0">
          <IoPlayCircle />
        </div>
        Bonus Resources
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        {extraResourcesClean.map((r, idx) => (
          <button
            key={idx}
            onClick={() => onPreview({ title: r.title, url: r.url, category: r.category })}
            className="group p-6 rounded-[2rem] bg-white border-2 border-slate-100 hover:border-primary/30 hover:shadow-xl hover:-translate-y-1 transition-all text-left flex items-center gap-5"
          >
            <div className={`w-14 h-14 rounded-2xl flex items-center justify-center text-2xl transition-all shadow-sm group-hover:scale-110 ${categoryPillClass(r.category)}`}>
              {r.category === 'video' ? <IoVideocam /> : r.category === 'slides' ? <IoReader /> : <IoDocumentText />}
            </div>
            <div className="flex-1 overflow-hidden">
              <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">{categoryLabel(r.category)}</div>
              <div className="text-base font-black text-slate-700 truncate tracking-tight">{r.title}</div>
            </div>
            <IoChevronForward className="text-slate-200 group-hover:text-primary transition-colors text-xl" />
          </button>
        ))}
      </div>
    </div>
  );
}
