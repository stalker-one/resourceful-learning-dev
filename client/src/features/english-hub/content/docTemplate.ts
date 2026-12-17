/**
 * A Word template for each English Hub page (#1194).
 *
 * The AI upload fills a page from a teacher's document; it does best when the document has a
 * heading for every part the page shows. The template is made from the page's own structure
 * (`TEMPLATES`, the same shape the upload fills), so it always asks for exactly what the page
 * needs: one Heading per part, an example under each, and "copy this block" for lists. Headings are
 * real Word heading styles, which is what the upload reads to split a document.
 */

import { TEMPLATES, targetLabel, type ContentKey, type UploadTarget } from './templates';

export type TemplateLine = { kind: 'title' | 'heading' | 'hint' | 'example' | 'blank'; level?: number; text: string };

/** Fields the website fills itself, or that hold pictures uploaded in the admin. */
const SKIP = /^(key|id|keys|answerId|quizKey|sceneKey|actKey|characterKey|themeKey|themeKeys|progress|icon|tone|imageBrief|imageUrl|.*Url|.*Key|.*Keys|.*Id|.*Ids|published|status)$/;

function words(field: string): string {
  const spaced = field.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[-_]+/g, ' ').trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1).toLowerCase();
}

function singular(label: string): string {
  if (/ies$/i.test(label)) return label.replace(/ies$/i, 'y');
  if (/(ss|us)$/i.test(label)) return label;
  return label.replace(/s$/i, '');
}

function example(value: unknown): string {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  return text.length > 140 ? `${text.slice(0, 137)}…` : text;
}

function walk(value: unknown, label: string, level: number, out: TemplateLine[]): void {
  const heading = (text: string) => out.push({ kind: 'heading', level: Math.min(level, 4), text });
  if (Array.isArray(value)) {
    const first = value[0];
    if (first && typeof first === 'object' && !Array.isArray(first)) {
      heading(label);
      out.push({ kind: 'hint', text: `One block per ${singular(label).toLowerCase()}. Copy the block below for each one, and keep its headings.` });
      walk(first, `${singular(label)} 1 — name or title`, level + 1, out);
      return;
    }
    heading(label);
    out.push({ kind: 'hint', text: 'A list: one line each.' });
    value.slice(0, 2).forEach((item) => out.push({ kind: 'example', text: `• ${example(item)}` }));
    return;
  }
  if (value && typeof value === 'object') {
    if (label) heading(label);
    for (const [field, child] of Object.entries(value as Record<string, unknown>)) {
      if (SKIP.test(field)) continue;
      walk(child, words(field), label ? level + 1 : level, out);
    }
    return;
  }
  if (typeof value === 'boolean') return;
  heading(label);
  out.push({ kind: 'hint', text: typeof value === 'number' ? 'Write a number.' : 'Write it here.' });
  if (value !== '' && value != null) out.push({ kind: 'example', text: `Example (from Macbeth): ${example(value)}` });
}

const FULL_TEXT: TemplateLine[] = [
  { kind: 'hint', text: 'Every act starts with a heading like "ACT 1". Every scene starts with "ACT 1 · SCENE 2 — The scene’s title" (or "SCENE 2" under its act). A play with no scenes (An Inspector Calls) uses "ACT 1 — Part title" for each part.' },
  { kind: 'hint', text: 'A prologue is a heading "PROLOGUE" before the act it opens. A novel uses "CHAPTER 1" (and "PART 1" / "BOOK 1" if it has them).' },
  { kind: 'hint', text: 'Under each heading: the speaker’s name in capitals on its own line, then their words. Stage directions in brackets. Then, if you have them, notes on key lines (quote, meaning, why it matters, analysis) and a short recap.' },
  { kind: 'heading', level: 1, text: 'ACT 1' },
  { kind: 'heading', level: 2, text: 'ACT 1 · SCENE 1 — Title of the scene' },
  { kind: 'example', text: 'FIRST WITCH' },
  { kind: 'example', text: 'When shall we three meet again' },
  { kind: 'example', text: '[Thunder and lightning. Enter three Witches.]' },
  { kind: 'heading', level: 3, text: 'Notes' },
  { kind: 'hint', text: 'Quote — Meaning — In simple English — Why it matters — Analysis (method and effect).' },
  { kind: 'heading', level: 3, text: 'Recap' },
  { kind: 'hint', text: 'What happened — Why it matters — The key quotation.' },
];

/** The template's lines for one page. */
export function templateOutline(target: UploadTarget, articleTitle: string): TemplateLine[] {
  const page = targetLabel(target);
  const out: TemplateLine[] = [
    { kind: 'title', text: `${articleTitle} — ${page}` },
    {
      kind: 'hint',
      text: `Content template for the ${page} page. Keep every heading (Word’s Heading styles), write under each one, then upload this document in English Hub admin → Upload Content with AI → ${page}. Leave a part empty rather than deleting its heading.`,
    },
    {
      kind: 'hint',
      text: 'Pictures are not added here: upload them in the admin. A character’s or theme’s picture is used on every page that names them, so upload each one once, on Characters or Themes.',
    },
    { kind: 'blank', text: '' },
  ];
  if (target === 'full-text') return [...out, ...FULL_TEXT];
  walk(TEMPLATES[target as ContentKey], '', 1, out);
  return out;
}

// —— a minimal Word document ——

const xml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function paragraph(line: TemplateLine): string {
  const style =
    line.kind === 'title' ? 'Title' : line.kind === 'heading' ? `Heading${line.level ?? 1}` : line.kind === 'hint' ? 'Hint' : '';
  const props = style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : '';
  return `<w:p>${props}<w:r><w:t xml:space="preserve">${xml(line.text)}</w:t></w:r></w:p>`;
}

function headingStyle(n: number, size: number): string {
  return `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="80"/><w:outlineLvl w:val="${n - 1}"/></w:pPr><w:rPr><w:b/><w:color w:val="3B2A68"/><w:sz w:val="${size}"/></w:rPr></w:style>`;
}

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:qFormat/><w:rPr><w:b/><w:sz w:val="40"/></w:rPr></w:style>${headingStyle(1, 32)}${headingStyle(2, 28)}${headingStyle(3, 24)}${headingStyle(4, 22)}<w:style w:type="paragraph" w:styleId="Hint"><w:name w:val="Hint"/><w:basedOn w:val="Normal"/><w:rPr><w:i/><w:color w:val="6B6790"/></w:rPr></w:style></w:styles>`;

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`;

const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;

const DOC_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** An uncompressed zip: all a .docx needs to be. */
export function zip(files: { name: string; text: string }[]): Uint8Array {
  const encoder = new TextEncoder();
  const local: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const file of files) {
    const name = encoder.encode(file.name);
    const data = encoder.encode(file.text);
    const crc = crc32(data);
    const head = new DataView(new ArrayBuffer(30));
    head.setUint32(0, 0x04034b50, true);
    head.setUint16(4, 20, true);
    head.setUint32(14, crc, true);
    head.setUint32(18, data.length, true);
    head.setUint32(22, data.length, true);
    head.setUint16(26, name.length, true);
    local.push(new Uint8Array(head.buffer), name, data);
    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 20, true);
    entry.setUint16(6, 20, true);
    entry.setUint32(16, crc, true);
    entry.setUint32(20, data.length, true);
    entry.setUint32(24, data.length, true);
    entry.setUint16(28, name.length, true);
    entry.setUint32(42, offset, true);
    central.push(new Uint8Array(entry.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const size = central.reduce((n, part) => n + part.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  const parts = [...local, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(parts.reduce((n, part) => n + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

export function templateDocx(lines: TemplateLine[]): Uint8Array {
  const body = lines.map(paragraph).join('');
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  return zip([
    { name: '[Content_Types].xml', text: CONTENT_TYPES },
    { name: '_rels/.rels', text: ROOT_RELS },
    { name: 'word/document.xml', text: document },
    { name: 'word/_rels/document.xml.rels', text: DOC_RELS },
    { name: 'word/styles.xml', text: STYLES },
  ]);
}

/** Save the page's template as `<Title> – <Page> template.docx`. */
export function downloadTemplate(target: UploadTarget, articleTitle: string): void {
  const bytes = templateDocx(templateOutline(target, articleTitle));
  // The bytes' own ArrayBuffer (always a plain one here): newer TypeScript refuses a Uint8Array
  // as a BlobPart because its buffer could in theory be a SharedArrayBuffer.
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${articleTitle} – ${targetLabel(target)} template.docx`.replace(/[\\/:*?"<>|]+/g, '-');
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
