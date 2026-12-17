import React, { useEffect, useMemo, useState } from 'react';
import { getPromo } from '../utils/api.js';

const toEmbedUrl = (raw) => {
  try {
    const u = new URL(raw);
    const host = u.hostname.toLowerCase();
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    if (host.includes('youtube.com')) {
      const v = u.searchParams.get('v');
      if (v) return `https://www.youtube.com/embed/${v}?rel=0&modestbranding=1&playsinline=1${origin ? `&origin=${encodeURIComponent(origin)}` : ''}`;
      if (u.pathname.startsWith('/shorts/')) {
        const id = u.pathname.split('/').filter(Boolean)[1];
        if (id) return `https://www.youtube.com/embed/${id}?rel=0&modestbranding=1&playsinline=1${origin ? `&origin=${encodeURIComponent(origin)}` : ''}`;
      }
      if (u.pathname.startsWith('/embed/')) return raw;
    }
    if (host === 'youtu.be') {
      const id = u.pathname.replace('/', '');
      if (id) return `https://www.youtube.com/embed/${id}?rel=0&modestbranding=1&playsinline=1${origin ? `&origin=${encodeURIComponent(origin)}` : ''}`;
    }
    return raw;
  } catch {
    return raw;
  }
};

const DEFAULT_ADS = [
  {
    title: 'SmartTuition.online — Learn Your Way',
    description: '10 seconds to see how flexible homeschooling & tuition can be.',
    videoUrl: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
    badge: 'Ad',
  },
  {
    title: 'Meet Your New AI Tutor',
    description: 'Get 24/7 instant help with your homework, personalized explanations, and unlimited practice questions.',
    videoUrl: 'https://www.youtube.com/watch?v=TFmCE6yPIQg',
    badge: 'New Feature',
  },
  {
    title: 'School Services & Partnerships',
    description: 'Equip your entire classroom with Resourceful Learning. Track student progress and unlock premium teacher tools.',
    videoUrl: 'https://www.youtube.com/watch?v=TFmCE6yPIQg',
    badge: 'Partner',
  },
];

const UNAVAILABLE_VIDEO_IDS = new Set(['yYfG7KIf9vI', 'EngW7tCbLHY']);

function extractYouTubeId(url = '') {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase();
    if (host.includes('youtube.com')) {
      const v = u.searchParams.get('v');
      if (v) return v;
      if (u.pathname.startsWith('/embed/')) return u.pathname.split('/').filter(Boolean)[1] || '';
      if (u.pathname.startsWith('/shorts/')) return u.pathname.split('/').filter(Boolean)[1] || '';
    }
    if (host === 'youtu.be') return u.pathname.replace('/', '');
  } catch {
    return '';
  }
  return '';
}

function isUsableVideoUrl(url = '') {
  const trimmed = String(url || '').trim();
  if (!trimmed) return false;
  const id = extractYouTubeId(trimmed);
  if (id && UNAVAILABLE_VIDEO_IDS.has(id)) return false;
  return true;
}

/** Merge admin slots with hardcoded defaults — empty slots use defaults. */
function mergePromoAds(apiSlots, defaults = DEFAULT_ADS) {
  const slots = Array.isArray(apiSlots) ? apiSlots : [];
  return defaults.map((fallback, index) => {
    const fromApi = slots[index];
    if (fromApi?.videoUrl?.trim() && isUsableVideoUrl(fromApi.videoUrl)) {
      return { ...fallback, ...fromApi, videoUrl: fromApi.videoUrl.trim() };
    }
    return fallback;
  }).filter((ad) => ad?.videoUrl?.trim());
}

export default function AdPromo() {
  const [promo, setPromo] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [adIndex, setAdIndex] = useState(0);

  useEffect(() => {
    const run = async () => {
      try {
        setLoading(true); setError('');
        const data = await getPromo('packs-collections');
        setPromo(data || null);
      } catch (err) {
        setError('Failed to load promo');
      } finally {
        setLoading(false);
      }
    };
    run();
  }, []);

  const ads = useMemo(() => mergePromoAds(promo), [promo]);

  useEffect(() => {
    setAdIndex(0);
  }, [ads.length]);

  useEffect(() => {
    if (ads.length === 0) return undefined;
    const timer = setInterval(() => {
      setAdIndex((prev) => (prev + 1) % ads.length);
    }, 8000);
    return () => clearInterval(timer);
  }, [ads.length]);

  if (loading) return null;
  if (error) return null;
  if (ads.length === 0) return null;

  const currentAd = ads[adIndex];
  const embedUrl = toEmbedUrl(currentAd.videoUrl || '');

  return (
    <section className="mt-10">
      <div className="rounded-2xl bg-white border border-ink/10 shadow-sm p-0 overflow-hidden relative">
        <div className="grid grid-cols-1 md:grid-cols-2 transition-opacity duration-500">
          <div className="bg-black">
            <div className="relative w-full" style={{ paddingTop: '56.25%' }}>
              <iframe
                key={embedUrl}
                src={embedUrl}
                title={currentAd.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                referrerPolicy="origin"
                className="absolute inset-0 w-full h-full border-0"
              />
            </div>
          </div>
          <div className="p-6 md:p-8 flex flex-col justify-center relative">
            <div className="flex items-center gap-2 mb-2">
              {currentAd.badge && (
                <span className="text-[10px] px-2 py-1 rounded bg-ink/10 text-ink/70 border">{currentAd.badge}</span>
              )}
              <span className="inline-block w-2 h-2 rounded-full bg-secondary" aria-hidden="true" />
            </div>
            <h3 className="text-xl md:text-2xl font-extrabold text-ink animate-in fade-in duration-500" key={`title-${adIndex}`}>{currentAd.title}</h3>
            <p className="mt-2 text-sm md:text-base text-ink/70 max-w-prose animate-in fade-in duration-500" key={`desc-${adIndex}`}>{currentAd.description}</p>

            <div className="mt-6 md:absolute md:bottom-4 md:right-4 flex justify-center md:justify-end gap-1.5">
              {ads.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setAdIndex(i)}
                  className={`h-2 rounded-full transition-all ${i === adIndex ? 'bg-primary w-4' : 'w-2 bg-ink/20 hover:bg-ink/40'}`}
                  aria-label={`Go to slide ${i + 1}`}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
