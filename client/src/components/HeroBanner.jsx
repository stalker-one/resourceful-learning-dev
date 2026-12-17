import React from 'react';
import { IoCheckmarkCircleOutline } from 'react-icons/io5';

export default function HeroBanner() {
  const points = [
    'Flexible for home learning and tutoring',
    'Clear lessons you can start in minutes',
    'Simple progress tracking and printable resources',
  ];

  return (
    <section className="py-8">
      <div className="max-w-6xl mx-auto px-4">
        <div className="rounded-xl bg-white border border-ink/10 shadow-sm overflow-hidden grid grid-cols-1 md:grid-cols-2">
          {/* Visual */}
          <div className="relative h-48 md:h-auto">
            <div className="absolute top-3 left-3 text-xs px-2 py-1 rounded bg-ink/70 text-white">Ad · 0:20</div>
            <div className="w-full h-full bg-gradient-to-br from-lavender/50 via-mint/40 to-secondary/40" />
          </div>
          {/* Copy */}

          <div className="p-6 md:p-8">
            <p className="text-sm text-ink/70">30 seconds to see how flexible homeschooling & tuition can be.</p>
            <ul className="mt-4 space-y-2">
              {points.map((p) => (
                <li key={p} className="flex items-center gap-2 text-sm text-ink">
                  <IoCheckmarkCircleOutline className="text-mint" />
                  <span>{p}</span>
                </li>
              ))}
            </ul>
            <div className="mt-5 flex flex-wrap gap-3">
              <button className="px-4 py-2 rounded-md bg-primary text-white">Start Free Trial</button>
              <button className="px-4 py-2 rounded-md bg-ink/5 text-ink">Learn about Online Academy</button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}