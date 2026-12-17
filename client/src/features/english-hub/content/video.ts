import { youtubeVideoId } from '../types';

/** A video link the page can embed: YouTube (privacy-enhanced) or Vimeo (#1001). */
export function videoEmbedUrl(link: string): string | null {
  const youtube = youtubeVideoId(link);
  if (youtube) return `https://www.youtube-nocookie.com/embed/${youtube}`;
  try {
    const url = new URL(link.trim());
    const host = url.hostname.replace(/^www\./, '');
    if (host === 'vimeo.com' || host === 'player.vimeo.com') {
      const id = url.pathname.split('/').filter((p) => /^\d+$/.test(p)).pop();
      return id ? `https://player.vimeo.com/video/${id}` : null;
    }
  } catch {
    /* not a link */
  }
  return null;
}
