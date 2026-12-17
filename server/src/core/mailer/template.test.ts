/**
 * The one layout every email uses (#871).
 *
 * The things worth protecting here are the ones a mail client will not forgive: a name with an
 * apostrophe in it must not break the markup, the plain text must say everything the HTML says,
 * and a link must survive whether or not the reader's client renders the button.
 */

import { describe, expect, it } from 'vitest';
import { escapeHtml, renderEmail } from './template.js';

const base = {
  baseUrl: 'https://learning.resourcefullearning.co.uk',
  heading: 'Confirm your email address',
  paragraphs: ['Confirming your address lets us reach you about your account.'],
};

describe('the email template', () => {
  it('gives back both halves, and the plain text carries everything the HTML does', () => {
    const { html, text } = renderEmail({
      ...base,
      greeting: 'Hello Sam,',
      action: { label: 'Confirm my email address', url: 'https://example.test/verify?token=abc' },
      footnote: 'The link works for 48 hours.',
    });

    for (const body of [html, text]) {
      expect(body).toContain('Confirm your email address');
      expect(body).toContain('Hello Sam,');
      expect(body).toContain('Confirming your address lets us reach you');
      expect(body).toContain('https://example.test/verify?token=abc');
      expect(body).toContain('The link works for 48 hours.');
    }

    // Plain text is plain: a client showing it raw must not show markup.
    expect(text).not.toMatch(/<[a-z!/]/i);
  });

  it('carries the link as text as well as a button, for a client that strips either', () => {
    const { html } = renderEmail({
      ...base,
      action: { label: 'Open it', url: 'https://example.test/verify?token=abc' },
    });

    // Three times: the button's href, and the fallback line's href and its visible text — the
    // last one is the point, since it is what somebody copies when nothing is clickable.
    expect(html.match(/https:\/\/example\.test\/verify\?token=abc/g)).toHaveLength(3);
    expect(html).toContain('If the button does not work');
  });

  it('leaves the button and its fallback out when there is nothing to click', () => {
    const { html, text } = renderEmail(base);

    expect(html).not.toContain('If the button does not work');
    expect(html).not.toContain('border-radius: 10px');
    expect(text).toContain('Confirming your address');
  });

  it('escapes what people typed, so a name cannot break the layout', () => {
    const { html } = renderEmail({
      ...base,
      greeting: `Hello Sam O'Brien <script>alert(1)</script>,`,
    });

    expect(html).toContain('Sam O&#39;Brien &lt;script&gt;');
    expect(html).not.toContain('<script>');
  });

  it('builds an absolute logo URL and does not double the slash', () => {
    const withSlash = renderEmail({ ...base, baseUrl: 'https://example.test/' }).html;
    const without = renderEmail({ ...base, baseUrl: 'https://example.test' }).html;

    expect(withSlash).toContain('src="https://example.test/logos/logo-new.png"');
    expect(withSlash).toBe(without);
  });

  it('hides the preheader from the body while leaving it for the inbox list', () => {
    const { html, text } = renderEmail({ ...base, preheader: 'One tap confirms your address.' });

    expect(html).toContain('One tap confirms your address.');
    expect(html).toContain('display: none');
    // It belongs to the inbox preview, not to the message somebody reads.
    expect(text).not.toContain('One tap confirms your address.');
  });

  it('escapes the five characters that matter and leaves everything else alone', () => {
    expect(escapeHtml(`<a href="x">&'`)).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&#39;');
    expect(escapeHtml('Plain — text')).toBe('Plain — text');
  });
});

describe('the logo', () => {
  it('falls back to the public site when the links are local', () => {
    const { html } = renderEmail({ ...base, baseUrl: 'http://localhost:5173' });

    // The image has to be reachable from somebody else's inbox; the links do not.
    expect(html).toContain('src="https://learning.resourcefullearning.co.uk/logos/logo-new.png"');
    expect(html).toContain('href="http://localhost:5173"');
  });

  it('uses the caller\'s own origin for the image when it is a real host', () => {
    const { html } = renderEmail({ ...base, baseUrl: 'https://staging.example.test' });

    expect(html).toContain('src="https://staging.example.test/logos/logo-new.png"');
  });

  it('shows the name as text, so a blocked image never leaves an empty box', () => {
    const { html } = renderEmail(base);

    expect(html).toContain('Resourceful Learning');
    // Empty alt: with the wordmark beside it, alt text would only read the name twice.
    expect(html).toContain('alt=""');
  });
});
