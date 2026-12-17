import express from 'express';
import PastPaper from '../models/PastPaper.js';
import Grade from '../models/Grade.js';
import KeyStage from '../models/KeyStage.js';
import { formatYearSeries, normalizeSeries, sortPapers, sortYearSeriesLabels } from '../utils/pastPaperSort.js';

const router = express.Router();

function mapPaper(p) {
  const rawYear = p.examYear ?? p.year ?? '';
  const examYear = rawYear === '' || rawYear == null ? '' : Number(rawYear);
  const series = normalizeSeries(p.series || 'June');
  const safeYear = Number.isFinite(examYear) ? examYear : String(rawYear || '');
  return {
    id: p._id?.toString?.() || '',
    keyStageId: p.keyStageId?.toString?.() || '',
    gradeId: p.gradeId?._id?.toString?.() || p.gradeId?.toString?.() || '',
    gradeName: p.gradeId?.name || '',
    title: p.title || '',
    subject: String(p.subject || '').toLowerCase(),
    subjectId: p.subjectId?._id?.toString?.() || p.subjectId?.toString?.() || '',
    subjectName: p.subjectId?.name || '',
    examYear: safeYear,
    series,
    yearSeries: formatYearSeries(series, safeYear),
    board: p.board || '',
    tier: p.tier || '',
    paperNumber: p.paperNumber || '',
    paperType: p.paperType || '',
    examPaperUrl: p.examPaperUrl || p.url || '',
    markSchemeUrl: p.markSchemeUrl || '',
    walkthroughUrl: p.walkthroughUrl || '',
    tags: Array.isArray(p.tags) ? p.tags : [],
    createdAt: p.createdAt,
  };
}

function matchGradeToKeyStage(grade, keyStage) {
  const gn = String(grade?.name || '').toLowerCase();
  const gk = String(grade?.key || '').toLowerCase();
  const kn = String(keyStage?.name || '').toLowerCase();
  const kk = String(keyStage?.key || '').toLowerCase();
  const compact = (s) => String(s || '').toLowerCase().replace(/[\s_-]+/g, '');
  const gCompact = compact(`${gk} ${gn}`);
  const kCompact = compact(`${kk} ${kn}`);

  const stageIs = (...patterns) => patterns.some((p) => kn.includes(p) || kk.includes(p) || kCompact.includes(compact(p)));
  const gradeIs = (...patterns) => patterns.some((p) => {
    if (new RegExp(p, 'i').test(gn) || new RegExp(p, 'i').test(gk)) return true;
    return gCompact.includes(compact(p));
  });

  if (stageIs('eyfs', 'early')) return gradeIs('eyfs', 'early', 'nursery', 'reception');
  if (stageIs('ks1', 'ks 1')) return gradeIs('ks1', 'ks 1', 'year\\s*1', 'year\\s*2');
  if (stageIs('ks2', 'ks 2')) return gradeIs('ks2', 'ks 2', 'year\\s*3', 'year\\s*4', 'year\\s*5', 'year\\s*6');
  if (stageIs('ks3', 'ks 3')) return gradeIs('ks3', 'ks 3', 'year\\s*7', 'year\\s*8', 'year\\s*9');
  if (stageIs('ks4', 'ks 4', 'gcse')) return gradeIs('gcse', 'ks4', 'ks 4', 'year\\s*10', 'year\\s*11');
  if (stageIs('alevel', 'a level', 'a-level', 'a levels', 'a-levels')) {
    return gradeIs('alevel', 'a-level', 'a level', 'a levels', 'a-levels', 'year\\s*12', 'year\\s*13');
  }
  if (kn && (gn.includes(kn.trim()) || gk.includes(kk))) return true;
  if (kCompact && gCompact.includes(kCompact)) return true;
  return false;
}

async function gradesForKeyStage(keyStageId) {
  if (!keyStageId) return [];
  const byRef = await Grade.find({ keyStageId }).select('_id').lean();
  const ids = new Set(byRef.map((g) => g._id.toString()));

  // Also include grades linked only by name (common for A Level / legacy data).
  const keyStage = await KeyStage.findById(keyStageId).lean();
  if (keyStage) {
    const allGrades = await Grade.find({}).select('_id name key keyStageId').lean();
    for (const g of allGrades) {
      if (ids.has(g._id.toString())) continue;
      if (matchGradeToKeyStage(g, keyStage)) ids.add(g._id.toString());
    }
  }

  return [...ids];
}

function yearMatchClause(yr) {
  if (yr === '' || yr == null) return null;
  const num = Number(yr);
  if (!Number.isFinite(num) || num <= 0) return null;
  return {
    $or: [
      { examYear: num },
      { year: num },
      { examYear: String(num) },
      { year: String(num) },
    ],
  };
}

function escapeRegex(value) {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function buildQuery(query) {
  const {
    subject = '',
    examYear = '',
    year = '',
    board = '',
    tier = '',
    paperNumber = '',
    paper = '',
    series = '',
    keyStageId = '',
    gradeId = '',
  } = query;

  const and = [
    // Missing isPublic still counts as public (legacy rows).
    { $or: [{ isPublic: true }, { isPublic: { $exists: false } }, { isPublic: null }] },
  ];

  if (gradeId) {
    and.push({ gradeId });
  } else if (keyStageId) {
    const gradeIds = await gradesForKeyStage(keyStageId);
    const stageMatch = [{ keyStageId }];
    if (gradeIds.length) {
      stageMatch.push({ gradeId: { $in: gradeIds } });
    }
    and.push({ $or: stageMatch });
  }

  if (subject) {
    const sub = String(subject).toLowerCase().trim();
    const spaced = sub.replace(/-/g, ' ');
    // Prefix match so "english" also hits "english-language" / "english-literature"
    and.push({
      $or: [
        { subject: sub },
        { subject: spaced },
        { subject: { $regex: `^${escapeRegex(sub)}([\\s-]|$)`, $options: 'i' } },
      ],
    });
  }
  if (board) and.push({ board });
  if (tier) and.push({ tier });
  if (paperNumber || paper) and.push({ paperNumber: paperNumber || paper });
  if (series) and.push({ series: { $regex: `^${normalizeSeries(series)}$`, $options: 'i' } });

  const yearClause = yearMatchClause(examYear || year);
  if (yearClause) and.push(yearClause);

  return and.length === 1 ? and[0] : { $and: and };
}

async function findPapers(q) {
  // Avoid populate — bad/legacy subjectId refs have broken the public list in production.
  return PastPaper.find(q).lean();
}

// GET /api/past-papers — public list (no login / plan; free funnel #885)
router.get('/past-papers', async (req, res) => {
  try {
    const q = await buildQuery(req.query);
    const rows = await findPapers(q);
    res.json(sortPapers(rows).map(mapPaper));
  } catch (err) {
    res.status(500).json({ message: 'past papers list error', error: err.message });
  }
});

// GET /api/past-papers/filters — distinct filter options (public; free funnel #885)
router.get('/past-papers/filters', async (req, res) => {
  try {
    const q = await buildQuery({
      keyStageId: req.query.keyStageId || '',
      gradeId: req.query.gradeId || '',
      subject: req.query.subject || '',
    });

    const rows = await PastPaper.find(q).select('board tier paperNumber paperType examYear series subject gradeId year').lean();
    const gradeIds = [...new Set(rows.map((r) => r.gradeId?.toString()).filter(Boolean))];
    const grades = gradeIds.length
      ? await Grade.find({ _id: { $in: gradeIds } }).select('name').lean()
      : [];
    const gradeNameById = new Map(grades.map((g) => [g._id.toString(), g.name]));
    const uniq = (arr) => [...new Set(arr.filter((v) => v != null && v !== '').map((v) => String(v)))].sort((a, b) => a.localeCompare(b));

    const yearSeries = sortYearSeriesLabels(rows.map((r) => {
      const yr = r.examYear ?? r.year;
      return formatYearSeries(r.series, yr);
    }));

    const gradeOptions = [...new Set(rows.map((r) => {
      const id = r.gradeId?.toString();
      if (!id) return '';
      const name = gradeNameById.get(id);
      return name ? `${name}|${id}` : '';
    }).filter(Boolean))].map((entry) => {
      const [name, id] = entry.split('|');
      return { id, name };
    });

    res.json({
      boards: uniq(rows.map((r) => r.board)),
      tiers: uniq(rows.map((r) => r.tier)),
      papers: uniq(rows.map((r) => r.paperNumber)),
      yearSeries,
      subjects: uniq(rows.map((r) => String(r.subject || '').toLowerCase())),
      grades: gradeOptions,
    });
  } catch (err) {
    res.status(500).json({ message: 'past papers filters error', error: err.message });
  }
});

export default router;
