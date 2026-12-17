export function SubjectDoodles({ kind }: { kind?: string }) {
  if (kind === 'english') {
    return (
      <>
        <span className="absolute top-2 left-3 text-white/30 text-3xl font-black leading-none select-none">“</span>
        <span className="absolute top-3 right-8 text-white/20 text-xs font-black tracking-widest select-none">ABC</span>
        <span className="absolute bottom-14 left-8 text-white/15 text-lg font-serif italic select-none">Aa</span>
        <div className="absolute -top-5 -right-4 w-20 h-20 rounded-full border-[3px] border-white/15" />
        <div className="absolute bottom-10 right-3 w-8 h-8 rounded-lg rotate-12 bg-white/10" />
      </>
    );
  }
  if (kind === 'science') {
    return (
      <>
        <div className="absolute top-3 left-4 w-10 h-10 rounded-full border-2 border-white/20" />
        <div className="absolute top-5 left-6 w-6 h-6 rounded-full border-2 border-white/15" />
        <div className="absolute top-2 right-6 w-3 h-3 rounded-full bg-white/25" />
        <div className="absolute bottom-16 left-10 w-2 h-2 rounded-full bg-white/30" />
        <div className="absolute bottom-12 right-8 w-4 h-4 rounded-full bg-white/15" />
        <div className="absolute -bottom-4 -left-4 w-16 h-16 rounded-full bg-white/10" />
      </>
    );
  }
  if (kind === 'biology') {
    return (
      <>
        <div className="absolute top-3 left-4 w-8 h-8 rounded-full bg-white/10" />
        <div className="absolute top-6 left-7 w-4 h-8 rounded-full bg-white/15 -rotate-12" />
        <div className="absolute top-2 right-5 w-3 h-3 rounded-full bg-white/25" />
        <div className="absolute bottom-14 right-6 w-10 h-6 rounded-full bg-white/10 rotate-12" />
        <div className="absolute -bottom-3 -left-3 w-14 h-14 rounded-full border-2 border-white/15" />
      </>
    );
  }
  if (kind === 'chemistry') {
    return (
      <>
        <div className="absolute top-3 left-4 w-7 h-7 rotate-45 border-2 border-white/25 rounded-sm" />
        <div className="absolute top-8 right-6 w-5 h-5 rotate-12 border-2 border-white/20 rounded-sm" />
        <div className="absolute bottom-14 left-10 w-3 h-3 rounded-full bg-white/30" />
        <div className="absolute -top-4 -right-3 w-16 h-16 rounded-full bg-white/10" />
      </>
    );
  }
  if (kind === 'physics') {
    return (
      <>
        <div className="absolute top-3 left-5 w-0 h-0 border-l-[6px] border-r-[6px] border-b-[10px] border-l-transparent border-r-transparent border-b-white/25" />
        <div className="absolute top-4 right-8 w-8 h-[2px] rotate-45 bg-white/25" />
        <div className="absolute bottom-16 left-8 w-6 h-[2px] -rotate-12 bg-white/20" />
        <div className="absolute -bottom-4 -right-4 w-16 h-16 rounded-full border-2 border-white/15" />
      </>
    );
  }
  return (
    <>
      <span className="absolute top-2.5 left-3 text-white/35 text-lg font-black select-none">+</span>
      <span className="absolute top-2 right-9 text-white/25 text-xl font-black select-none">×</span>
      <span className="absolute top-10 right-4 text-white/20 text-sm font-black select-none">π</span>
      <span className="absolute bottom-14 left-8 text-white/20 text-base font-black select-none">÷</span>
      <div className="absolute -top-5 -right-4 w-16 h-16 rounded-full border-[3px] border-white/15" />
      <div className="absolute -bottom-3 -left-3 w-12 h-12 rounded-full bg-white/10" />
    </>
  );
}
