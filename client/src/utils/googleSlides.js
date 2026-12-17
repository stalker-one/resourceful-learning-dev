/**
 * Extract a Google Slides reference from common share / edit / preview URLs.
 * Returns { mode: 'file' | 'publish', id } or null.
 */
export function extractGooglePresentationRef(url = '') {
  const raw = String(url || '').trim();
  if (!raw) return null;
  try {
    const parsed = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    const path = parsed.pathname;

    const publishMatch = path.match(/\/presentation\/d\/e\/([^/]+)/i);
    if (publishMatch?.[1]) return { mode: 'publish', id: publishMatch[1] };

    const fileMatch = path.match(/\/presentation\/d\/([^/]+)/i);
    if (fileMatch?.[1] && fileMatch[1] !== 'e') return { mode: 'file', id: fileMatch[1] };

    const driveMatch = path.match(/\/file\/d\/([^/]+)/i);
    if (driveMatch?.[1]) return { mode: 'file', id: driveMatch[1] };

    if (path === '/open' && parsed.searchParams.get('id')) {
      return { mode: 'file', id: parsed.searchParams.get('id') };
    }
  } catch {
    // ignored
  }
  return null;
}

/**
 * Candidate thumbnail URLs for the first slide, best-first.
 * Requires the slide to be shared as "Anyone with the link can view".
 */
export function getGoogleSlidesThumbnailUrls(url = '') {
  const ref = extractGooglePresentationRef(url);
  if (!ref) return [];

  if (ref.mode === 'publish') {
    return [
      `https://docs.google.com/presentation/d/e/${ref.id}/export/png?pageid=p0`,
    ];
  }

  return [
    // Drive / Slides first-frame thumbnail (works for link-shared decks and many uploaded PPTX).
    `https://docs.google.com/thumbnail?id=${encodeURIComponent(ref.id)}&sz=w1280-h720`,
    `https://drive.google.com/thumbnail?id=${encodeURIComponent(ref.id)}&sz=w1280`,
    `https://docs.google.com/presentation/d/${ref.id}/export/png?pageid=p0`,
    `https://docs.google.com/presentation/d/${ref.id}/export/png?id=${encodeURIComponent(ref.id)}&pageid=p1`,
  ];
}

export function getGoogleSlidesThumbnailUrl(url = '') {
  return getGoogleSlidesThumbnailUrls(url)[0] || '';
}

export function isGooglePresentationUrl(url = '') {
  return !!extractGooglePresentationRef(url);
}

/**
 * Embed/view URL for iframe display.
 * - Published decks: /embed (no rm=minimal: that drops the ‹ › bar, the only navigation on touch)
 * - Normal link-shared decks: /preview (reliable)
 * Both keep Google's bottom bar; GoogleSlidesEmbed covers all of it except ‹ page › (#917).
 */
export function buildGoogleSlidesEmbedUrl(url = '') {
  const ref = extractGooglePresentationRef(url);
  if (!ref) return '';

  if (ref.mode === 'publish') {
    const params = new URLSearchParams({
      start: 'false',
      loop: 'false',
      delayms: '3000',
    });
    return `https://docs.google.com/presentation/d/e/${ref.id}/embed?${params.toString()}`;
  }

  return `https://docs.google.com/presentation/d/${ref.id}/preview`;
}
