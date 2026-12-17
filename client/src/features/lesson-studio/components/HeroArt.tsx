/** The Today hero picture (slide 13): a laptop open on LessonStudio, books and a pencil pot. */
export function HeroArt({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 240 150" role="img" aria-label="A laptop open on LessonStudio beside a stack of books">
      <ellipse cx="128" cy="138" rx="104" ry="8" fill="#ddd6fe" opacity="0.7" />
      {/* books */}
      <rect x="18" y="112" width="70" height="14" rx="3" fill="#4c1d95" />
      <rect x="22" y="100" width="64" height="13" rx="3" fill="#7c3aed" />
      <rect x="14" y="88" width="66" height="13" rx="3" fill="#a78bfa" />
      <rect x="20" y="114" width="64" height="3" rx="1.5" fill="#ede9fe" opacity="0.6" />
      {/* laptop */}
      <rect x="78" y="28" width="118" height="80" rx="8" fill="#1e1b4b" />
      <rect x="84" y="34" width="106" height="68" rx="4" fill="#f5f3ff" />
      <rect x="114" y="52" width="20" height="20" rx="5" fill="#6d28d9" />
      <path d="M120 57h6l3 3v8h-9z" fill="#fff" />
      <rect x="138" y="56" width="40" height="5" rx="2.5" fill="#6d28d9" />
      <rect x="138" y="65" width="28" height="3" rx="1.5" fill="#a78bfa" />
      <rect x="96" y="82" width="82" height="4" rx="2" fill="#ddd6fe" />
      <rect x="96" y="90" width="56" height="4" rx="2" fill="#ede9fe" />
      <path d="M66 108h158l-10 14H76z" fill="#c4b5fd" />
      <rect x="128" y="110" width="32" height="3" rx="1.5" fill="#8b5cf6" />
      {/* pencil pot */}
      <rect x="206" y="92" width="22" height="30" rx="4" fill="#ede9fe" stroke="#c4b5fd" />
      <rect x="210" y="70" width="4" height="26" rx="2" fill="#f59e0b" />
      <rect x="216" y="64" width="4" height="32" rx="2" fill="#6d28d9" />
      <rect x="222" y="74" width="4" height="22" rx="2" fill="#10b981" />
      {/* sparkle */}
      <path d="M58 30l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="#a78bfa" />
      <path d="M212 26l2 4 4 2-4 2-2 4-2-4-4-2 4-2z" fill="#c4b5fd" />
    </svg>
  );
}
