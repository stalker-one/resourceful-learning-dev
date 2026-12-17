import { IoCheckmarkCircleOutline, IoClose, IoLockClosedOutline } from 'react-icons/io5';
import { resolveAssetUrl } from '../../../utils/api.js';
import { DEFAULT_AVATARS, GamificationIcon } from '../utils';

export function AvatarPicker({
  avatarIcon,
  unitTrophies,
  game,
  onSelect,
  onClose,
}: {
  avatarIcon: string;
  unitTrophies: any[];
  game: any;
  onSelect: (src: string) => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm" onClick={onClose}>
      <div className="relative w-full max-w-2xl max-h-[80vh] overflow-y-auto bg-white rounded-3xl shadow-2xl p-6" onClick={(e) => e.stopPropagation()}>
        <button onClick={onClose} className="absolute top-4 right-4 w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center hover:bg-slate-200 transition-colors">
          <IoClose className="text-slate-600" />
        </button>

        <h2 className="text-xl font-bold text-slate-800 mb-6">Choose Your Avatar</h2>

        <div className="mb-6">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">Characters</div>
          <div className="grid grid-cols-5 gap-4">
            {DEFAULT_AVATARS.map((avatar) => {
              const isSelected = avatarIcon === avatar.src;
              return (
                <button
                  key={avatar.id}
                  onClick={() => onSelect(avatar.src)}
                  className={`group relative flex flex-col items-center transition-all active:scale-95 ${isSelected ? 'scale-105' : 'hover:scale-105'}`}
                >
                  <div className={`w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden border-2 shadow-lg transition-all ${
                    isSelected ? 'border-blue-500 ring-4 ring-blue-200' : 'border-white hover:border-blue-300'
                  }`}>
                    <img src={avatar.src} alt={avatar.label} className="w-full h-full object-cover" />
                  </div>
                  <span className={`text-[10px] font-bold mt-2 ${isSelected ? 'text-blue-600' : 'text-slate-500'}`}>{avatar.label}</span>
                  {isSelected && (
                    <div className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-blue-500 text-white flex items-center justify-center shadow-md">
                      <IoCheckmarkCircleOutline className="text-sm" />
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {unitTrophies.length > 0 && (
          <div className="mb-6 pt-4 border-t border-slate-100">
            <div className="flex items-center justify-between mb-3">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400">Earned Trophies</div>
              <div className="text-xs font-bold text-amber-500">{unitTrophies.length} unlocked</div>
            </div>
            <p className="text-[11px] text-slate-500 mb-3">Unlocked when you open the end-of-unit test. Tap one to use it as your profile picture.</p>
            <div className="grid grid-cols-4 gap-3">
              {unitTrophies.map((t) => {
                const isImage = t.kind === 'image';
                const isSelected = avatarIcon === t.src;
                return (
                  <button
                    key={t.id}
                    onClick={() => onSelect(t.src)}
                    className={`group relative flex flex-col items-center p-3 rounded-xl border-2 transition-all ${
                      isSelected ? 'border-amber-500 bg-amber-50' : 'border-slate-100 hover:border-amber-300 bg-white'
                    }`}
                  >
                    <div className="w-10 h-10 flex items-center justify-center mb-1">
                      {isImage ? (
                        <img src={resolveAssetUrl(t.src)} alt={t.unitName} className="w-full h-full object-contain" />
                      ) : t.kind === 'icon' ? (
                        <GamificationIcon name={t.src} className="text-2xl text-amber-500" />
                      ) : (
                        <GamificationIcon name="trophy" className="text-2xl text-amber-500" />
                      )}
                    </div>
                    <span className="text-[8px] font-bold uppercase text-center text-slate-500 line-clamp-1">{t.unitName}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="pt-4 border-t border-slate-100">
          <div className="flex items-center justify-between mb-3">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">Milestone Badges</div>
            <div className="text-xs font-bold text-slate-400">{game.trophies.filter((t: any) => t.unlocked).length}/{game.trophies.length}</div>
          </div>
          <div className="grid grid-cols-4 gap-3">
            {game.trophies.map((t: any) => {
              const isSelected = avatarIcon === t.icon;
              const medalTone: Record<string, string> = {
                'medal-bronze': 'text-orange-600',
                'medal-silver': 'text-slate-400',
                'medal-gold': 'text-amber-500',
              };
              return (
                <button
                  key={t.id}
                  disabled={!t.unlocked}
                  onClick={() => t.unlocked && onSelect(t.icon)}
                  className={`group relative flex flex-col items-center p-3 rounded-xl border-2 transition-all ${
                    t.unlocked
                      ? isSelected ? 'border-blue-500 bg-blue-50' : 'border-slate-100 hover:border-blue-300 bg-white'
                      : 'border-slate-50 bg-slate-50 opacity-40 grayscale cursor-not-allowed'
                  }`}
                >
                  <GamificationIcon name={t.icon} className={`text-2xl mb-1 ${medalTone[t.icon] || 'text-amber-500'}`} />
                  <span className="text-[8px] font-bold uppercase text-center text-slate-500">{t.name}</span>
                  {!t.unlocked && <span className="absolute inset-0 flex items-center justify-center"><IoLockClosedOutline className="text-slate-400 text-lg" /></span>}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
