/**
 * The one layout every email we send uses (#871).
 *
 * A caller describes the message — a heading, some paragraphs, at most one button — and gets back
 * the HTML and the plain text for it. Nobody writes mail markup by hand, so every message looks
 * like it came from the same product, and a change to the brand happens here once.
 *
 * **Inline styles everywhere, deliberately**, which is the opposite of the rule in the client.
 * Gmail strips `<style>` blocks from the `<head>`, Outlook renders through Word, and neither
 * supports flexbox, grid or custom properties. Tables and inline attributes are what actually
 * arrives. The colours are copied from `client/src/ui/tokens.css` rather than imported, because a
 * mail client cannot resolve a CSS variable — when the brand changes, both move together.
 *
 * Plain text is not an afterthought: it is what a screen reader, a text-only client and most spam
 * filters read, so it is built from the same input rather than left to the caller to keep in sync.
 */

/** Straight from `client/src/ui/tokens.css`. Keep in step with it. */
const BRAND = {
  primary: '#2f6bb3',
  primaryStrong: '#255a9c',
  violet: '#6d5efc',
  ink: '#0b1220',
  inkMuted: '#475569',
  surface: '#ffffff',
  page: '#f8fbff',
  border: '#d7e3f4',
} as const;

const FONT =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

export type EmailAction = { label: string; url: string };

/** A plain line, or one with a bold lead-in and/or a closing link. */
export type EmailParagraph =
  | string
  | { lead?: string; text: string; link?: EmailAction };

export type EmailContent = {
  /** The absolute origin the logo and any footer link are built from, e.g. `https://…co.uk`. */
  baseUrl: string;
  /** The `<h1>`. Usually the same thing the subject says. */
  heading: string;
  /** "Hello Sam" — omitted when we do not know who we are writing to. */
  greeting?: string;
  /** One `<p>` each, in order. */
  paragraphs: EmailParagraph[];
  /** At most one. More than one button in an email is a message that has not decided what it wants. */
  action?: EmailAction;
  /** Paragraphs that belong after the button. */
  afterAction?: EmailParagraph[];
  /** Closing lines, kept together: "Happy learning," / "The Team". */
  signoff?: string[];
  /** The small grey line under the button: expiry, "ignore this if it was not you", and so on. */
  footnote?: string;
  /** The grey line a client shows next to the subject in the inbox list. */
  preheader?: string;
};

/**
 * Escape for HTML text and attribute values.
 *
 * Names and company names reach these emails from a form, so this is not decoration: an
 * apostrophe in "O'Brien" breaks an attribute, and a `<` breaks the layout for everybody.
 */
export function escapeHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Where the logo is fetched from when the links are not.
 *
 * An email is read somewhere else, on somebody else's machine, often days later: an image at
 * `http://localhost:5173` is a broken-image icon in their inbox, which is exactly what the first
 * test send produced. Links still use whatever origin the caller passed, so a development link
 * keeps working — only the image falls back to the one host that is reachable from anywhere.
 */
const PUBLIC_SITE = 'https://learning.resourcefullearning.co.uk';

/** Trailing slashes off, so a link never arrives with `//` in the middle of it. */
function origin(baseUrl: string): string {
  return String(baseUrl ?? '').replace(/\/+$/, '');
}

/** A host only this machine can reach is no use to somebody reading their email. */
function isLocal(site: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)(:|\/|$)/i.test(site);
}

function button(action: EmailAction): string {
  const url = escapeHtml(action.url);
  const label = escapeHtml(action.label);
  // Table-wrapped rather than a styled anchor: Outlook ignores padding on an `<a>`, so the button
  // collapses to bare underlined text without this.
  return `
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin: 28px 0;">
              <tr>
                <td align="center" bgcolor="${BRAND.primary}" style="border-radius: 10px;">
                  <a href="${url}" style="display: inline-block; padding: 14px 28px; font-family: ${FONT}; font-size: 16px; font-weight: 600; line-height: 1; color: #ffffff; text-decoration: none; border-radius: 10px;">${label}</a>
                </td>
              </tr>
            </table>`;
}

function paragraphHtml(line: EmailParagraph): string {
  if (typeof line === 'string') return escapeHtml(line);
  const lead = line.lead
    ? `<strong style="font-weight: 700; color: ${BRAND.ink};">${escapeHtml(line.lead)}</strong> `
    : '';
  const link = line.link
    ? ` <a href="${escapeHtml(line.link.url)}" style="color: ${BRAND.primaryStrong}; font-weight: 600;">${escapeHtml(line.link.label)}</a>.`
    : '';
  return `${lead}${escapeHtml(line.text)}${link}`;
}

function paragraphText(line: EmailParagraph): string {
  if (typeof line === 'string') return line;
  const link = line.link ? `${line.link.label}: ${line.link.url.replace(/^mailto:/, '')}` : '';
  return [line.lead, line.text, link].filter(Boolean).join(' ');
}

const hasWords = (line: EmailParagraph) => paragraphText(line).trim().length > 0;

/**
 * The same message as HTML and as plain text.
 *
 * Returns both so a caller cannot send one without the other — a mail with only HTML is a mail
 * some people receive as nothing at all.
 */
export function renderEmail(content: EmailContent): { html: string; text: string } {
  const site = origin(content.baseUrl);
  const logo = `${isLocal(site) ? PUBLIC_SITE : site}/logos/logo-new.png`;
  const paragraphs = content.paragraphs.filter(hasWords);
  const afterAction = (content.afterAction ?? []).filter(hasWords);
  const signoff = (content.signoff ?? []).filter((line) => line.trim().length > 0);

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="light" />
    <title>${escapeHtml(content.heading)}</title>
  </head>
  <body style="margin: 0; padding: 0; background-color: ${BRAND.page}; font-family: ${FONT}; color: ${BRAND.ink};">
    ${
      content.preheader
        ? `<div style="display: none; max-height: 0; overflow: hidden; opacity: 0; color: transparent; height: 0; width: 0;">${escapeHtml(content.preheader)}</div>`
        : ''
    }
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: ${BRAND.page}; padding: 24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width: 100%; max-width: 600px; background-color: ${BRAND.surface}; border: 1px solid ${BRAND.border}; border-radius: 16px; overflow: hidden;">
            <tr>
              <td style="height: 6px; line-height: 6px; font-size: 0; background-color: ${BRAND.violet};">&nbsp;</td>
            </tr>
            <tr>
              <td align="left" style="padding: 28px 32px 0 32px;">
                <!--
                  Logo *and* wordmark, side by side. Most clients block remote images until the
                  reader asks for them, so an image on its own leaves a broken box where the brand
                  should be — which is what the first test send looked like. The text carries it
                  either way, and the alt is empty so a blocked image adds nothing to read.
                -->
                <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td style="padding-right: 10px; vertical-align: middle;">
                      <img src="${logo}" width="36" height="36" alt="" style="display: block; border: 0; width: 36px; height: auto; border-radius: 8px;" />
                    </td>
                    <td style="vertical-align: middle; font-family: ${FONT}; font-size: 17px; font-weight: 700; color: ${BRAND.primaryStrong}; white-space: nowrap;">
                      Resourceful Learning
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td align="left" style="padding: 20px 32px 0 32px;">
                <h1 style="margin: 0; font-family: ${FONT}; font-size: 24px; line-height: 1.3; font-weight: 700; color: ${BRAND.ink};">${escapeHtml(content.heading)}</h1>
              </td>
            </tr>
            <tr>
              <td align="left" style="padding: 0 32px 8px 32px; font-family: ${FONT}; font-size: 16px; line-height: 1.6; color: ${BRAND.inkMuted};">
                ${content.greeting ? `<p style="margin: 20px 0 0 0;">${escapeHtml(content.greeting)}</p>` : ''}
                ${paragraphs.map((line) => `<p style="margin: 16px 0 0 0;">${paragraphHtml(line)}</p>`).join('\n                ')}
                ${content.action ? button(content.action) : ''}
                ${
                  content.action
                    ? `<p style="margin: 0; font-size: 14px; line-height: 1.6; color: ${BRAND.inkMuted};">If the button does not work, copy this into your browser:<br /><a href="${escapeHtml(content.action.url)}" style="color: ${BRAND.primaryStrong}; word-break: break-all;">${escapeHtml(content.action.url)}</a></p>`
                    : ''
                }
                ${afterAction.map((line) => `<p style="margin: 20px 0 0 0;">${paragraphHtml(line)}</p>`).join('\n                ')}
                ${signoff.length ? `<p style="margin: 20px 0 0 0; color: ${BRAND.ink};">${signoff.map(escapeHtml).join('<br />')}</p>` : ''}
                ${content.footnote ? `<p style="margin: 20px 0 0 0; font-size: 14px; line-height: 1.6; color: ${BRAND.inkMuted};">${escapeHtml(content.footnote)}</p>` : ''}
              </td>
            </tr>
            <tr>
              <td style="padding: 28px 32px 32px 32px;">
                <div style="border-top: 1px solid ${BRAND.border}; padding-top: 16px; font-family: ${FONT}; font-size: 13px; line-height: 1.6; color: ${BRAND.inkMuted};">
                  <a href="${site}" style="color: ${BRAND.primaryStrong}; text-decoration: none; font-weight: 600;">Resourceful Learning</a><br />
                  This message was sent to you because somebody asked for it on our site. If that
                  was not you, you can ignore it safely.
                </div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const text = [
    content.greeting ?? '',
    content.greeting ? '' : null,
    content.heading,
    '',
    ...paragraphs.flatMap((line) => [paragraphText(line), '']),
    ...(content.action ? [content.action.label + ':', content.action.url, ''] : []),
    ...afterAction.flatMap((line) => [paragraphText(line), '']),
    ...(signoff.length ? [...signoff, ''] : []),
    ...(content.footnote ? [content.footnote, ''] : []),
    '— Resourceful Learning',
    site,
  ]
    .filter((line) => line !== null)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { html, text };
}
