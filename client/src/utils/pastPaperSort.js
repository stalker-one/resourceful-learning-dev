const SERIES_MONTH = [
  { match: /nov/, month: 11, label: 'November' },
  { match: /oct/, month: 10, label: 'October' },
  { match: /june|jun|summer/, month: 6, label: 'June' },
  { match: /may/, month: 5, label: 'May' },
  { match: /march|mar/, month: 3, label: 'March' },
  { match: /jan/, month: 1, label: 'January' },
  { match: /spec/, month: 0, label: 'Specimen' },
  { match: /practice|resit/, month: 0, label: 'Practice' },
];

export function normalizeSeries(series) {
  const raw = String(series || '').trim();
  if (!raw) return 'June';
  const lower = raw.toLowerCase();
  const known = SERIES_MONTH.find((s) => s.match.test(lower));
  if (known?.label) return known.label;
  return raw.replace(/\b\w/g, (c) => c.toUpperCase());
}

export function seriesMonth(series) {
  const lower = String(series || '').toLowerCase();
  const known = SERIES_MONTH.find((s) => s.match.test(lower));
  return known ? known.month : 6;
}

export function paperNumberRank(paperNumber) {
  const match = String(paperNumber || '').match(/(\d+)/);
  return match ? Number(match[1]) : 99;
}

export function sittingScore(paper) {
  const year = Number(paper?.examYear ?? paper?.year) || 0;
  return year * 100 + seriesMonth(paper?.series);
}

export function comparePapersNewestFirst(a, b) {
  const sitting = sittingScore(b) - sittingScore(a);
  if (sitting) return sitting;
  const paper = paperNumberRank(a?.paperNumber) - paperNumberRank(b?.paperNumber);
  if (paper) return paper;
  return String(a?.tier || '').localeCompare(String(b?.tier || ''));
}

export function comparePapersOldestFirst(a, b) {
  return comparePapersNewestFirst(b, a);
}

export function parseYearSeries(value) {
  const raw = String(value || '').trim();
  if (!raw) return { series: '', examYear: '' };
  const match = raw.match(/^(.+?)\s+(\d{4})$/);
  if (match) return { series: normalizeSeries(match[1]), examYear: match[2] };
  if (/^\d{4}$/.test(raw)) return { series: '', examYear: raw };
  return { series: normalizeSeries(raw), examYear: '' };
}

export function formatYearSeries(series, examYear) {
  const year = examYear || '';
  const label = normalizeSeries(series);
  if (label && year) return `${label} ${year}`;
  return String(year || label || '');
}

export function sortYearSeriesLabels(labels, newestFirst = true) {
  const list = Array.isArray(labels) ? labels : [];
  return [...new Set(list.filter((v) => v != null && v !== '').map((v) => String(v)))].sort((a, b) => {
    const pa = parseYearSeries(a);
    const pb = parseYearSeries(b);
    const diff = sittingScore({ series: pb.series, examYear: pb.examYear })
      - sittingScore({ series: pa.series, examYear: pa.examYear });
    return newestFirst ? diff : -diff;
  });
}
