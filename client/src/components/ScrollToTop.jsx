import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { scrollToTop } from '../utils/navigation.js';

const HASH_RETRY_MS = [0, 50, 150, 400, 800];

/** Scroll to a hash target, retrying briefly if the route paints the node late. */
function scrollToHash(hash, signal) {
  const id = hash.replace(/^#/, '');
  if (!id) return Promise.resolve(false);

  return new Promise((resolve) => {
    let attempt = 0;
    let timer;

    const tryOnce = () => {
      if (signal.aborted) {
        resolve(false);
        return;
      }
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        resolve(true);
        return;
      }
      attempt += 1;
      if (attempt >= HASH_RETRY_MS.length) {
        resolve(false);
        return;
      }
      timer = window.setTimeout(tryOnce, HASH_RETRY_MS[attempt]);
    };

    signal.addEventListener('abort', () => {
      window.clearTimeout(timer);
      resolve(false);
    }, { once: true });

    timer = window.setTimeout(tryOnce, HASH_RETRY_MS[0]);
  });
}

/** Scroll to top on route change, or to `#hash` when present (e.g. Back to Skill Quest). */
export default function ScrollToTop() {
  const { pathname, search, hash } = useLocation();
  /** The page and hash already scrolled to. */
  const arrivedAt = useRef('');

  useEffect(() => {
    const place = `${pathname}${hash}`;
    // Same page, same anchor, new query: the page is saving its own filters in the URL. Skill Quest
    // does this on every year, subject and unit, and each one used to yank the page back (#1086).
    if (hash && arrivedAt.current === place) return undefined;

    const ac = new AbortController();

    if (hash) {
      // Do not fall through to top while the target is still mounting (#454).
      scrollToHash(hash, ac.signal).then((found) => {
        if (found) arrivedAt.current = place;
      });
      return () => ac.abort();
    }

    arrivedAt.current = '';
    scrollToTop('auto');
    return () => ac.abort();
  }, [pathname, search, hash]);

  return null;
}
