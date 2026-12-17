import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { templateDocx, templateOutline } from './docTemplate';

// Word templates for each page (#1194).
describe('page templates', () => {
  it('asks for every part of the page, without the fields the site fills itself', () => {
    const lines = templateOutline('characters', 'Romeo and Juliet');
    const headings = lines.filter((l) => l.kind === 'heading').map((l) => l.text);
    expect(lines[0]).toEqual({ kind: 'title', text: 'Romeo and Juliet — Characters' });
    expect(headings[0]).toBe('Characters');
    expect(headings).toContain('Character 1 — name or title');
    expect(headings.some((h) => /image|url|^key$/i.test(h))).toBe(false);
    expect(templateOutline('full-text', 'Romeo and Juliet').some((l) => l.text.startsWith('ACT 1 · SCENE 1'))).toBe(true);
  });

  it('is a real Word document', () => {
    const bytes = templateDocx(templateOutline('themes', 'Macbeth'));
    expect(String.fromCharCode(bytes[0]!, bytes[1]!)).toBe('PK');
    const text = new TextDecoder().decode(bytes);
    expect(text).toContain('word/document.xml');
    expect(text).toContain('w:styleId="Heading1"');
    if (process.env.WRITE_TEMPLATE) writeFileSync(process.env.WRITE_TEMPLATE, bytes);
  });
});
