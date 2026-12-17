import { IoRibbon } from 'react-icons/io5';
import { resolveAssetUrl } from '../../../utils/api.js';

export function RankBadge({ rank }: { rank: number }) {
  if (rank === 1) return <IoRibbon className="text-2xl text-amber-400" />;
  if (rank === 2) return <IoRibbon className="text-2xl text-slate-400" />;
  if (rank === 3) return <IoRibbon className="text-2xl text-orange-400" />;
  return <span className="text-sm font-bold text-slate-400 w-6 text-center">{rank}</span>;
}

export function Avatar({ entry }: { entry: { avatar?: string } }) {
  const src = resolveAssetUrl(entry.avatar || '/images/profile-1.jpeg');
  const contain = /trophy/i.test(src) || /uploads/i.test(src);
  return (
    <div className="w-10 h-10 rounded-full overflow-hidden bg-amber-50 shrink-0">
      <img src={src} alt="" className={`w-full h-full ${contain ? 'object-contain p-0.5' : 'object-cover'}`} />
    </div>
  );
}
