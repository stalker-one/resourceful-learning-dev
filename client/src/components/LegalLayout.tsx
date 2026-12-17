import type { ReactNode } from 'react';

type LegalLayoutProps = {
  title: string;
  updated: string;
  /** Shown above “Last updated” when the legal document has a separate effective date. */
  effective?: string;
  children: ReactNode;
};

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-lg font-bold text-slate-900 mb-3">{title}</h2>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function LegalLayoutRoot({ title, updated, effective, children }: LegalLayoutProps) {
  return (
    <section className="relative pt-28 pb-16 min-h-screen bg-gradient-to-b from-slate-50 to-white">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 mb-2">{title}</h1>
        <div className="text-sm text-slate-500 mb-10 space-y-0.5">
          {effective ? <p>Effective date: {effective}</p> : null}
          <p>Last updated: {updated}</p>
        </div>
        <div className="space-y-8 text-slate-600 text-sm sm:text-[15px] leading-relaxed">
          {children}
        </div>
      </div>
    </section>
  );
}

const LegalLayout = LegalLayoutRoot as typeof LegalLayoutRoot & { Section: typeof Section };
LegalLayout.Section = Section;

export default LegalLayout;
