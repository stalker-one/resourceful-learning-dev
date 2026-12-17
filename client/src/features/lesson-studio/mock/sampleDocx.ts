/**
 * A small but real Word file for mock mode (#1303), so Template view and the download's check
 * step draw an actual .docx in the browser: a coloured title, headed parts and a shaded table.
 * The real files come from the engine; this only stands in for them when the API is mocked.
 */
const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const run = (text: string, props = '') => `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ''}<w:t xml:space="preserve">${escape(text)}</w:t></w:r>`;
const para = (text: string, props = '', spacing = '<w:spacing w:after="120"/>') => `<w:p><w:pPr>${spacing}</w:pPr>${run(text, props)}</w:p>`;
const cell = (text: string, fill: string, bold = false) =>
  `<w:tc><w:tcPr><w:tcW w:w="4500" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="${fill}"/></w:tcPr>${para(text, bold ? '<w:b/>' : '', '<w:spacing w:after="0"/>')}</w:tc>`;

export type SampleDocxPart = { heading: string; lines: string[] };

export async function sampleDocx(title: string, subtitle: string, parts: SampleDocxPart[], table: Array<[string, string]>): Promise<ArrayBuffer> {
  const { default: JSZip } = await import('jszip');
  const border = '<w:top w:val="single" w:sz="4" w:color="C4B5FD"/><w:left w:val="single" w:sz="4" w:color="C4B5FD"/><w:bottom w:val="single" w:sz="4" w:color="C4B5FD"/><w:right w:val="single" w:sz="4" w:color="C4B5FD"/><w:insideH w:val="single" w:sz="4" w:color="C4B5FD"/><w:insideV w:val="single" w:sz="4" w:color="C4B5FD"/>';
  const body = [
    para(title, '<w:b/><w:color w:val="5B21B6"/><w:sz w:val="40"/>', '<w:spacing w:after="80"/>'),
    para(subtitle, '<w:color w:val="64748B"/><w:sz w:val="22"/>', '<w:spacing w:after="240"/>'),
    `<w:tbl><w:tblPr><w:tblW w:w="9000" w:type="dxa"/><w:tblBorders>${border}</w:tblBorders></w:tblPr><w:tblGrid><w:gridCol w:w="4500"/><w:gridCol w:w="4500"/></w:tblGrid>${table
      .map(([label, value]) => `<w:tr>${cell(label, 'EDE9FE', true)}${cell(value, 'FFFFFF')}</w:tr>`)
      .join('')}</w:tbl>`,
    ...parts.flatMap((part) => [
      para(part.heading, '<w:b/><w:color w:val="5B21B6"/><w:sz w:val="28"/>', '<w:spacing w:before="240" w:after="80"/>'),
      ...part.lines.map((line) => para(line, '<w:sz w:val="22"/>')),
    ]),
  ].join('');
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  );
  zip.file(
    '_rels/.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  );
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`,
  );
  return zip.generateAsync({ type: 'arraybuffer' });
}

/** A one-page PDF with the lesson's title, for the PDF step of the mock download (#1304). */
export function samplePdf(title: string): Uint8Array {
  const safe = title.replace(/[^\x20-\x7E]/g, '').replace(/[()\\]/g, '');
  const stream = `BT /F1 24 Tf 72 760 Td (${safe}) Tj ET BT /F1 12 Tf 72 730 Td (PDF made by LessonStudio mock mode) Tj ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let body = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((object, index) => {
    offsets.push(body.length);
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}`;
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(body);
}
