import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { IoSparklesOutline, IoStarOutline } from 'react-icons/io5';
import { getStudyPacks } from '../utils/api.js';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Navigation } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/navigation';

export default function RecommendedPacks() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const run = async () => {
      try {
        setLoading(true); setError('');
        const rows = await getStudyPacks('', '', true);
        setItems(Array.isArray(rows) ? rows : []);
      } catch (err) {
        setError('Failed to load recommended packs');
      } finally {
        setLoading(false);
      }
    };
    run();
  }, []);

  const toPackHref = (p) => `/packs/${p.id}`;

  return (
    <section className="py-10 bg-milk">
      <div className="max-w-6xl mx-auto px-4">
        <div className="flex items-center justify-center gap-2">
          <IoSparklesOutline className="text-xl text-amber-500" aria-hidden />
          <h2 className="text-2xl font-semibold text-ink">Recommended Packs</h2>
        </div>
        <p className="text-ink/70 text-center mt-2">Top resources curated for KS3 — swipe on mobile or use arrows to explore.</p>

        {error && <div className="text-center text-sm text-red-600 mt-2">{error}</div>}

        <div className="mt-6">
          <Swiper modules={[Navigation]} navigation spaceBetween={16} slidesPerView={1} breakpoints={{ 640: { slidesPerView: 2 }, 1024: { slidesPerView: 4 } }}>
            {(Array.isArray(items) ? items : []).map((p) => (
              <SwiperSlide key={p.id}>
                <div className="rounded-xl bg-white border border-ink/10 p-5 shadow-sm hover:shadow-md transition h-full">
                  <div className="text-xs px-2 py-1 rounded bg-ink/5 text-ink/70 inline-flex">{p.grade?.name || ''} {p.subject?.name || ''} Pack</div>
                  <h3 className="mt-3 text-sm font-semibold text-ink">{p.title}</h3>
                  <p className="text-xs text-ink/60 line-clamp-3 min-h-[48px]">{p.description}</p>
                  <div className="mt-3 flex items-center justify-between text-xs">
                    <span className="text-ink/70 inline-flex items-center gap-1"><IoStarOutline className="text-amber-500" aria-hidden /> 4.8</span>
                    <div className="flex gap-2">
                      <Link to={toPackHref(p)} className="px-3 py-1 rounded bg-mint text-white">Quick Download</Link>
                      <Link to={toPackHref(p)} className="px-3 py-1 rounded bg-ink/5 text-ink">Preview</Link>
                    </div>
                  </div>
                </div>
              </SwiperSlide>
            ))}
          </Swiper>
        </div>
      </div>
    </section>
  );
}
