import { buildGoogleSlidesEmbedUrl } from '../../utils/googleSlides.js';
import { googleFileRef, googleFileUrl } from '../../utils/googleFiles';

export function normalizeUrl(url = '') {
  const trimmed = String(url || '').trim();
  if (!trimmed) return '';
  let candidate = trimmed;
  if (/^(drive|docs)\.google\.com/i.test(trimmed)) {
    candidate = `https://${trimmed}`;
  } else if (/^(www\.)?(youtube\.com|youtu\.be)\//i.test(trimmed)) {
    candidate = `https://${trimmed}`;
  }
  try {
    return new URL(candidate, window.location.origin).toString();
  } catch {
    return trimmed;
  }
}

export function classifyResourceUrl(url = '') {
  const normalized = normalizeUrl(url);
  const lower = normalized.toLowerCase();
  const base = lower.split('?')[0];
  const officeExts = ['.doc', '.docx', '.ppt', '.pptx', '.xls', '.xlsx'];
  if (base.endsWith('.pdf')) return { normalized, kind: 'pdf' };
  if (officeExts.some((ext) => base.endsWith(ext))) return { normalized, kind: 'office' };
  return { normalized, kind: 'other' };
}

export function buildEmbedUrl(url = '') {
  const normalized = normalizeUrl(url);
  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    return normalized;
  }
  const host = parsed.hostname.toLowerCase();
  // A worksheet in Google Docs / Drive is previewed as our own PDF (#1045): Google's viewer links
  // to the editor, where anyone can ask for edit access and see the owner's email.
  const google = googleFileRef(normalized);
  if (google && google.kind !== 'presentation') return googleFileUrl(google);
  if (host.includes('drive.google.com')) {
    const path = parsed.pathname;
    if (path.startsWith('/file/d/')) {
      const parts = path.split('/');
      const idx = parts.indexOf('d');
      if (idx !== -1 && parts[idx + 1]) {
        const id = parts[idx + 1];
        return `https://drive.google.com/file/d/${id}/preview`;
      }
    }
    if (path === '/open' && parsed.searchParams.get('id')) {
      const id = parsed.searchParams.get('id');
      return `https://drive.google.com/file/d/${id}/preview`;
    }
  }
  if (host.includes('docs.google.com')) {
    const path = parsed.pathname;
    const match = path.match(/^\/([a-zA-Z]+)\/d\/([^/]+)/);
    if (match) {
      const kind = match[1];
      const id = match[2];
      if (kind === 'presentation') {
        const embed = buildGoogleSlidesEmbedUrl(normalized);
        if (embed) return embed;
        return `https://docs.google.com/presentation/d/${id}/preview`;
      }
      return `https://docs.google.com/${kind}/d/${id}/preview`;
    }
  }
  if (host.includes('youtube.com') || host.includes('youtu.be')) {
    let videoId = '';
    if (host.includes('youtu.be')) {
      const parts = parsed.pathname.split('/').filter(Boolean);
      videoId = parts[0] || '';
    } else {
      const path = parsed.pathname;
      if (path.startsWith('/embed/')) {
        return normalized;
      }
      const v = parsed.searchParams.get('v');
      if (v) videoId = v;
    }
    if (!videoId) return normalized;
    const params = new URLSearchParams();
    const start = parsed.searchParams.get('start') || parsed.searchParams.get('t');
    if (start) params.set('start', start.replace(/[^\d]/g, ''));
    const query = params.toString();
    return `https://www.youtube.com/embed/${videoId}${query ? `?${query}` : ''}`;
  }
  return normalized;
}

export function inferTopicResourceKind(resource: any) {
  const tags = Array.isArray(resource?.tags) ? resource.tags : [];
  const subtype = tags.find((t: string) => t.startsWith('subtype:'))?.replace('subtype:', '') || '';
  const t = String(resource?.type || '').toLowerCase();
  const url = String(resource?.url || '').toLowerCase();
  const title = String(resource?.title || '').toLowerCase();

  if (subtype === 'youtube_video' || subtype === 'video' || t === 'video') return 'video';
  if (url.includes('youtube.com') || url.includes('youtu.be')) return 'video';

  if (
    subtype === 'google_slide'
    || t === 'google_slide'
    || t === 'slides'
    || t === 'powerpoint'
    || t === 'ppt'
    || t === 'pptx'
    || url.includes('docs.google.com/presentation')
    || url.includes('/presentation/')
    || /\.pptx?(?:$|\?)/i.test(url)
  ) {
    return 'slides';
  }

  if (subtype === 'worksheet' || t === 'worksheet') return 'worksheet';
  if (url.includes('docs.google.com/document') || url.includes('/document/')) return 'worksheet';

  if (subtype === 'worksheet_answers' || title.includes('answer') || title.includes('solution')) return 'answers';
  if (t === 'past_paper' || subtype === 'past_paper') return 'past_paper';

  return 'other';
}

export function dedupeByUrl(items: any[]) {
  const seen = new Set<string>();
  const out: any[] = [];
  for (const item of items) {
    if (!item?.url) continue;
    const key = classifyResourceUrl(item.url).normalized || item.url;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

export function categoryLabel(c: string) {
  return c === 'slides' ? 'Slides'
    : c === 'video' ? 'Videos'
    : c === 'worksheet' ? 'Worksheets'
    : c === 'answers' ? 'Worksheet answers'
    : c === 'past_paper' ? 'Past papers' : 'Other';
}

export function categoryPillClass(c: string) {
  return c === 'slides' ? 'bg-lavender/40'
    : c === 'video' ? 'bg-mint/40'
    : c === 'worksheet' ? 'bg-secondary/30'
    : c === 'answers' ? 'bg-amber-100'
    : c === 'past_paper' ? 'bg-primary/20' : 'bg-ink/10';
}

export { buildSkillQuestReturnPath, SKILL_QUEST_BOARD_HASH } from '../../utils/skillQuestReturnPath';
