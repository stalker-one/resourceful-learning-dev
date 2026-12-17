export function extractYouTubeVideoId(url = '') {
  const raw = String(url || '').trim();
  if (!raw) return '';
  try {
    const parsed = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    const host = parsed.hostname.toLowerCase();
    if (host === 'youtu.be' || host.endsWith('.youtu.be')) {
      return parsed.pathname.replace(/^\//, '').split('/')[0] || '';
    }
    if (host.includes('youtube.com')) {
      if (parsed.pathname.startsWith('/embed/')) {
        return parsed.pathname.split('/').filter(Boolean)[1] || '';
      }
      if (parsed.pathname.startsWith('/shorts/')) {
        return parsed.pathname.split('/').filter(Boolean)[1] || '';
      }
      return parsed.searchParams.get('v') || '';
    }
  } catch {
    // ignored
  }
  return '';
}

export async function fetchYouTubeTitle(url = '') {
  const trimmed = String(url || '').trim();
  if (!trimmed) return '';
  if (!extractYouTubeVideoId(trimmed)) {
    throw new Error('Invalid YouTube URL');
  }

  const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(trimmed)}&format=json`;
  const res = await fetch(oembedUrl, {
    headers: { 'User-Agent': 'ResourcefulLearning/1.0' },
  });
  if (!res.ok) {
    throw new Error('Could not fetch YouTube video title');
  }
  const data = await res.json();
  return String(data.title || '').trim();
}
