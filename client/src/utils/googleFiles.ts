/**
 * Google Docs / Drive files as customers may see them: a PDF from our own address (#1045).
 *
 * Never link a customer to docs.google.com or drive.google.com. Google's own page lets anyone
 * press "Request edit access" and shows the owner's Drive email. Instead every link and preview
 * goes through `/api/files/google`, which fetches the PDF export and serves it from here: the
 * browser's PDF viewer can print and save it, and that is all.
 *
 * A Slides *link* becomes the deck's PDF too; the embedded slide player stays as it is, because it
 * is how a lesson is shown in the page.
 */

export type GoogleFileKind = 'document' | 'spreadsheets' | 'presentation' | 'file';
export type GoogleFileRef = { kind: GoogleFileKind; id: string };

const ID = /^[A-Za-z0-9_-]{20,128}$/;

function parse(url: string): URL | null {
  const raw = String(url || '').trim();
  if (!raw) return null;
  try {
    return new URL(/^(drive|docs)\.google\.com/i.test(raw) ? `https://${raw}` : raw);
  } catch {
    return null;
  }
}

/** The Google document a link points at, or `null` for anything else. */
export function googleFileRef(url: string): GoogleFileRef | null {
  const parsed = parse(url);
  if (!parsed) return null;
  const host = parsed.hostname.toLowerCase();
  if (host === 'docs.google.com') {
    const match = parsed.pathname.match(/^\/(document|spreadsheets|presentation)\/d\/([^/]+)/);
    if (match && ID.test(match[2]!)) return { kind: match[1] as GoogleFileKind, id: match[2]! };
    return null;
  }
  if (host === 'drive.google.com') {
    const byPath = parsed.pathname.match(/^\/file\/d\/([^/]+)/)?.[1];
    const id = byPath || parsed.searchParams.get('id') || '';
    return ID.test(id) ? { kind: 'file', id } : null;
  }
  return null;
}

/** Our address for a Google file: inline to view and print, or as a download. */
export function googleFileUrl(ref: GoogleFileRef, options: { download?: boolean; name?: string } = {}): string {
  const params = new URLSearchParams({ kind: ref.kind, id: ref.id });
  if (options.download) params.set('download', '1');
  if (options.name) params.set('name', options.name.slice(0, 100));
  return `/api/files/google?${params.toString()}`;
}

/**
 * The link to give a customer for any resource URL: a Google Doc or Drive file becomes our PDF
 * (inline, so it opens in the browser's viewer with Print and Download); anything else is unchanged.
 */
export function safeResourceHref(url: string, options: { download?: boolean; name?: string } = {}): string {
  const ref = googleFileRef(url);
  return ref ? googleFileUrl(ref, options) : String(url || '').trim();
}

/** Is this a Google file we serve ourselves (so the page can offer Print and Download)? */
export function isServedGoogleFile(url: string): boolean {
  return googleFileRef(url) !== null;
}
