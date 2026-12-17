import React from 'react';

const lists = {
  English: [
    'KS3 English - Full Collection',
    'KS3 Reading',
    'KS3 Writing',
    'KS3 Assessment',
    'GCSE English Language',
  ],
  Maths: [
    'KS3 Maths - Full Collection',
    'KS3 Numbers',
    'KS3 Algebra',
    'KS3 Ratio & Proportion',
    'GCSE Foundation',
  ],
  Science: [
    'KS3 Science - Full Collection',
    'KS3 Biology',
    'KS3 Chemistry',
    'KS3 Physics',
    'GCSE Science - Full Collection',
  ],
};

export default function Collections() {
  return (
    <section className="py-10 bg-milk">
      <div className="max-w-6xl mx-auto px-4">
        <h2 className="text-2xl font-semibold text-ink text-center">Explore Full Collections</h2>
        <p className="text-ink/70 text-center mt-2">Find complete KS3, GCSE, and A-Level packs by subject — ready for study or classroom use.</p>
        <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-6">
          {Object.entries(lists).map(([subject, items]) => (
            <div key={subject} className="rounded-xl bg-white border border-ink/10 p-5 shadow-sm">
              <div className="flex items-center gap-2 mb-3">
                <span className={`inline-block w-2 h-2 rounded-full ${subject === 'English' ? 'bg-lavender' : subject === 'Maths' ? 'bg-primary' : 'bg-mint'}`}></span>
                <h3 className="font-semibold text-ink">{subject}</h3>
              </div>
              <ul className="text-sm text-ink/80">
                {items.map((it) => (
                  <li key={it} className="py-1">{it}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}