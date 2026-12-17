import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { IoCheckmarkCircle, IoChevronDown } from 'react-icons/io5';
import { loginPathFor, useSession } from '../core/session';

/**
 * Signed-in learners mark a past paper done (#574). Guests are sent to login and returned here.
 */
export default function PastPaperCompleteButton({ paper, result, onComplete, onUpdateScore, onIncomplete }) {
  const { status } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const signedIn = status === 'authenticated';
  const done = Boolean(result?.completed);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onPointer = (event) => {
      if (!menuRef.current?.contains(event.target)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    return () => document.removeEventListener('mousedown', onPointer);
  }, [menuOpen]);

  const askLogin = () => {
    navigate(loginPathFor(location.pathname, location.search));
  };

  if (done) {
    const scored = result.percentage != null;
    return (
      <div ref={menuRef} className="relative inline-flex shrink-0 items-center gap-2 whitespace-nowrap">
        {scored ? (
          <span className="inline-flex flex-col items-end rounded-xl bg-[#e8f8ef] px-3 py-1.5 text-[#1f9d57]">
            <span className="text-xs font-extrabold leading-tight">
              {result.score} / {result.total}
            </span>
            <span className="text-[10px] font-semibold">{result.percentage}%</span>
          </span>
        ) : null}
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
          className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-[#e8f8ef] px-2.5 py-1.5 text-xs font-semibold text-[#1f9d57] hover:bg-[#d6f3e3]"
        >
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/80">
            <IoCheckmarkCircle className="text-[18px]" />
          </span>
          <span className="leading-tight text-left">Completed</span>
          <IoChevronDown className="text-sm opacity-70" aria-hidden />
        </button>
        {menuOpen ? (
          <div
            role="menu"
            className="absolute right-0 top-full z-20 mt-1 min-w-[11rem] rounded-xl border border-slate-100 bg-white py-1 shadow-lg"
          >
            <button
              type="button"
              role="menuitem"
              className="block w-full px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
              onClick={() => {
                setMenuOpen(false);
                onUpdateScore();
              }}
            >
              Update score
            </button>
            <button
              type="button"
              role="menuitem"
              className="block w-full px-3 py-2 text-left text-xs font-semibold text-rose-600 hover:bg-rose-50"
              onClick={() => {
                setMenuOpen(false);
                onIncomplete();
              }}
            >
              Mark as incomplete
            </button>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        if (!signedIn) {
          askLogin();
          return;
        }
        onComplete(paper);
      }}
      className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-[#efe8ff] px-2.5 py-1.5 text-xs font-semibold text-[#6d28d9] hover:bg-[#e4d9ff]"
    >
      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/80">
        <IoCheckmarkCircle className="text-[18px]" />
      </span>
      <span className="leading-tight text-left">Mark Complete</span>
    </button>
  );
}
