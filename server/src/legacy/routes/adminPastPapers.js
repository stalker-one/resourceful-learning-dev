import express from 'express';
import { adminAuth } from '../middleware/adminAuth.js';
import PastPaper from '../models/PastPaper.js';
import Grade from '../models/Grade.js';
import KeyStage from '../models/KeyStage.js';
import SchoolSubject from '../models/SchoolSubject.js';
import { normalizeSeries, sortPapers } from '../utils/pastPaperSort.js';

const router = express.Router();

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

async function normalizePayload(body = {}) {
  const payload = { ...body };

  if (payload.subjectId) {
    const subj = await SchoolSubject.findById(payload.subjectId).lean();
    if (subj) {
      payload.subject = String(subj.key || subj.name).toLowerCase().trim();
      if (!payload.gradeId && subj.gradeId) payload.gradeId = subj.gradeId;
    }
  } else {
    payload.subjectId = null;
  }

  if (payload.subject) {
    payload.subject = String(payload.subject)
      .toLowerCase()
      .trim()
      .replace(/\s+/g, '-');
  }

  if (payload.gradeId) {
    const grade = await Grade.findById(payload.gradeId).lean();
    if (payload.keyStageId) {
      // keep explicit key stage from admin UI
    } else if (grade?.keyStageId) {
      payload.keyStageId = grade.keyStageId;
    } else if (grade) {
      // Infer key stage from grade name when grade.keyStageId is missing (common for A Level).
      const stages = await KeyStage.find({}).lean();
      const match = stages.find((ks) => matchGradeToKeyStage(grade, ks));
      if (match) payload.keyStageId = match._id;
    }
  } else if (payload.keyStageId) {
    // grade missing but key stage provided — ok
  }

  payload.series = normalizeSeries(payload.series);
  payload.board = String(payload.board || 'General').trim() || 'General';

  if (payload.examYear !== undefined && payload.examYear !== '') {
    payload.examYear = Number(payload.examYear);
    payload.year = payload.examYear;
  } else if (payload.year !== undefined && payload.year !== '') {
    payload.examYear = Number(payload.year);
    payload.year = payload.examYear;
  }

  if (!payload.examPaperUrl && payload.url) payload.examPaperUrl = payload.url;

  if (!payload.title) {
    const parts = [
      payload.board,
      payload.subject,
      payload.paperNumber,
      payload.tier,
      payload.series,
      payload.examYear,
    ].filter(Boolean);
    if (parts.length) payload.title = parts.join(' · ');
  }

  return payload;
}

async function buildQuery(query) {
  const q = {};
  const and = [];

  if (query.gradeId) {
    q.gradeId = query.gradeId;
  } else if (query.keyStageId) {
    const gradeIds = await gradesForKeyStage(query.keyStageId);
    const stageMatch = [{ keyStageId: query.keyStageId }];
    if (gradeIds.length) stageMatch.push({ gradeId: { $in: gradeIds } });
    and.push({ $or: stageMatch });
  }

  if (query.subjectId) q.subjectId = query.subjectId;
  if (query.subject) q.subject = String(query.subject).toLowerCase();
  if (query.board) q.board = query.board;
  if (query.tier) q.tier = query.tier;
  if (query.paperNumber || query.paper) q.paperNumber = query.paperNumber || query.paper;
  if (query.series) q.series = { $regex: `^${normalizeSeries(query.series)}$`, $options: 'i' };

  const yr = query.examYear || query.year;
  if (yr !== '' && yr != null) {
    const num = Number(yr);
    if (Number.isFinite(num) && num > 0) {
      and.push({
        $or: [
          { examYear: num },
          { year: num },
          { examYear: String(num) },
          { year: String(num) },
        ],
      });
    }
  }

  if (and.length) q.$and = and;
  return q;
}

router.get('/past-papers', adminAuth, async (req, res) => {
  try {
    const rows = await PastPaper.find(await buildQuery(req.query))
      .populate('gradeId', 'name keyStageId')
      .populate('subjectId', 'name key')
      .lean();
    res.json(sortPapers(rows));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/past-papers', adminAuth, async (req, res) => {
  try {
    const payload = await normalizePayload(req.body);
    if (!payload.gradeId) return res.status(400).json({ message: 'gradeId is required' });
    if (!payload.subjectId && !payload.subject) return res.status(400).json({ message: 'subject is required' });
    if (!payload.examYear) return res.status(400).json({ message: 'examYear is required' });
    if (!payload.board) payload.board = 'General';
    if (payload.isPublic === undefined || payload.isPublic === null) payload.isPublic = true;
    // Prefer explicit key stage from the admin UI when grade linkage is missing.
    if (!payload.keyStageId && req.body?.keyStageId) payload.keyStageId = req.body.keyStageId;
    const doc = await PastPaper.create(payload);
    res.status(201).json(doc);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.put('/past-papers/:id', adminAuth, async (req, res) => {
  try {
    const payload = await normalizePayload(req.body);
    const doc = await PastPaper.findByIdAndUpdate(req.params.id, payload, { new: true });
    if (!doc) return res.status(404).json({ message: 'Past paper not found' });
    res.json(doc);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.delete('/past-papers/:id', adminAuth, async (req, res) => {
  try {
    await PastPaper.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

export default router;
