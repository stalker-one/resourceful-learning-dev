import express from 'express';
import StudyPack from '../models/StudyPack.js';
import Grade from '../models/Grade.js';
import SchoolSubject from '../models/SchoolSubject.js';
import Unit from '../models/Unit.js';
import Topic from '../models/Topic.js';
import Resource from '../models/Resource.js';
import Quiz from '../models/Quiz.js';
import QuizAttempt from '../models/QuizAttempt.js';
import KeyStage from '../models/KeyStage.js';
import { studentAuth } from '../middleware/studentAuth.js';
import { requireSubscription } from '../../core/entitlements/subscription.js';

const router = express.Router();

// Helper: map grade & subject names
async function attachGradeSubject(rows) {
  const gradeIds = Array.from(new Set(rows.map(r => r.gradeId?.toString()).filter(Boolean)));
  const subjectIds = Array.from(new Set(rows.map(r => r.subjectId?.toString()).filter(Boolean)));
  const [grades, subjects] = await Promise.all([
    Grade.find({ _id: { $in: gradeIds } }).lean(),
    SchoolSubject.find({ _id: { $in: subjectIds } }).lean(),
  ]);
  const gmap = new Map(grades.map(g => [g._id.toString(), g]));
  const smap = new Map(subjects.map(s => [s._id.toString(), s]));
  return rows.map(r => ({
    id: r._id.toString(),
    title: r.title,
    description: r.description || '',
    coverImageUrl: r.coverImageUrl || '',
    grade: { id: r.gradeId?.toString() || '', name: gmap.get(r.gradeId?.toString())?.name || '' },
    subject: { id: r.subjectId?.toString() || '', name: smap.get(r.subjectId?.toString())?.name || '' },
    counts: {
      units: (r.unitIds || []).length,
      topics: (r.topicIds || []).length,
      resources: (r.resourceIds || []).length,
      quizzes: (r.quizIds || []).length,
    },
    createdAt: r.createdAt,
  }));
}

// GET /api/studypacks?grade=&subject=
router.get('/studypacks', async (req, res) => {
  try {
    const q = { isPublic: true };
    if (req.query.grade) q.gradeId = req.query.grade;
    if (req.query.subject) q.subjectId = req.query.subject;
    if (req.query.recommended === 'true') q.isRecommended = true;
    const rows = await StudyPack.find(q).sort({ createdAt: -1 }).lean();
    const mapped = await attachGradeSubject(rows);
    res.json(mapped);
  } catch (err) {
    res.status(500).json({ message: 'packs list error', error: err.message });
  }
});

// GET /api/key-stages
function matchGradeToKeyStage(grade, keyStage) {
  const gn = String(grade.name || '').toLowerCase();
  const gk = String(grade.key || '').toLowerCase();
  const kn = String(keyStage.name || '').toLowerCase();
  const kk = String(keyStage.key || '').toLowerCase();

  const stageIs = (...patterns) => patterns.some((p) => kn.includes(p) || kk.includes(p));
  const gradeIs = (...patterns) => patterns.some((p) => gn.includes(p) || gk.includes(p) || new RegExp(p, 'i').test(gn));

  if (stageIs('eyfs', 'early')) return gradeIs('eyfs', 'early', 'nursery', 'reception');
  if (stageIs('ks1', 'ks 1')) return gradeIs('ks1', 'ks 1', 'year\\s*1', 'year\\s*2');
  if (stageIs('ks2', 'ks 2')) return gradeIs('ks2', 'ks 2', 'year\\s*3', 'year\\s*4', 'year\\s*5', 'year\\s*6');
  if (stageIs('ks3', 'ks 3')) return gradeIs('ks3', 'ks 3', 'year\\s*7', 'year\\s*8', 'year\\s*9');
  if (stageIs('ks4', 'ks 4', 'gcse')) {
    return gradeIs('gcse', 'ks4', 'ks 4', 'year\\s*10', 'year\\s*11');
  }
  if (stageIs('alevel', 'a level', 'a-level', 'a levels')) {
    return gradeIs('alevel', 'a-level', 'a level', 'a levels', 'year\\s*12', 'year\\s*13');
  }

  if (kn && (gn.includes(kn) || gk.includes(kk))) return true;
  return false;
}

router.get('/key-stages', async (req, res) => {
  try {
    const rows = await KeyStage.find({}).sort({ name: 1 }).lean();
    const grades = await Grade.find({}).sort({ name: 1 }).lean();
    const byKs = new Map(rows.map((r) => [r._id.toString(), {
      id: r._id.toString(),
      key: r.key,
      name: r.name,
      grades: [],
    }]));

    const unassigned = [];
    for (const g of grades) {
      const gradePayload = { id: g._id.toString(), name: g.name, key: g.key };
      const ksId = (g.keyStageId || '').toString();
      const entry = byKs.get(ksId);
      if (entry) {
        entry.grades.push(gradePayload);
      } else {
        unassigned.push(g);
      }
    }

    for (const g of unassigned) {
      const gradePayload = { id: g._id.toString(), name: g.name, key: g.key };
      for (const ks of rows) {
        const entry = byKs.get(ks._id.toString());
        if (!entry) continue;
        const already = entry.grades.some((x) => x.id === gradePayload.id);
        if (already) continue;
        if (matchGradeToKeyStage(g, ks)) {
          entry.grades.push(gradePayload);
          break;
        }
      }
    }

    res.json(Array.from(byKs.values()));
  } catch (err) {
    res.status(500).json({ message: 'key stages list error', error: err.message });
  }
});

// GET /api/studypacks/:id — the pack's own contents: lessons, resources and quizzes (#588).
router.get('/studypacks/:id', studentAuth, requireSubscription(), async (req, res) => {
  try {
    const pack = await StudyPack.findById(req.params.id).lean();
    if (!pack || !pack.isPublic) return res.status(404).json({ message: 'Pack not found' });

    const [grade, subject, units, topics, resources, quizzes] = await Promise.all([
      Grade.findById(pack.gradeId).lean(),
      SchoolSubject.findById(pack.subjectId).lean(),
      Unit.find({ _id: { $in: (pack.unitIds || []) } }).lean(),
      Topic.find({ _id: { $in: (pack.topicIds || []) } }).lean(),
      Resource.find({ _id: { $in: (pack.resourceIds || []) } }).lean(),
      Quiz.find({ _id: { $in: (pack.quizIds || []) } }).lean(),
    ]);

    const unitsMap = new Map((units || []).map(u => [u._id.toString(), u]));
    const orderedUnits = (pack.unitIds || []).map(id => unitsMap.get(id.toString())).filter(Boolean);

    res.json({
      id: pack._id.toString(),
      title: pack.title,
      description: pack.description || '',
      coverImageUrl: pack.coverImageUrl || '',
      grade: grade ? { id: grade._id.toString(), name: grade.name } : { id: '', name: '' },
      subject: subject ? { id: subject._id.toString(), name: subject.name } : { id: '', name: '' },
      units: orderedUnits.map(u => ({ id: u._id.toString(), name: u.name, key: u.key })),
      topics: (topics || []).map(t => ({ id: t._id.toString(), name: t.name, key: t.key, unitId: t.unitId.toString(), videoUrl: t.videoUrl || '' })),
      resources: (resources || []).map(r => ({ id: r._id.toString(), title: r.title, type: r.type, url: r.url, format: r.format, unit: r.unit || '', subject: r.subject || '' })),
      quizzes: (quizzes || []).map(q => ({ id: q._id.toString(), title: q.title, subject: q.subject, unit: q.unit })),
      links: pack.links || [],
    });
  } catch (err) {
    res.status(500).json({ message: 'pack detail error', error: err.message });
  }
});

// GET /api/studypacks/:id/progress (student)
router.get('/studypacks/:id/progress', studentAuth, async (req, res) => {
  try {
    const pack = await StudyPack.findById(req.params.id).lean();
    if (!pack || !pack.isPublic) return res.status(404).json({ message: 'Pack not found' });
    const userId = req.student.id;
    const quizIds = (pack.quizIds || []).map(id => id.toString());
    const attempts = await QuizAttempt.find({ userId, quizId: { $in: quizIds } }).sort({ createdAt: -1 }).lean();
    const latest = new Map();
    for (const a of attempts) {
      const qid = a.quizId.toString();
      if (!latest.has(qid)) latest.set(qid, a);
    }
    const items = quizIds.map(qid => {
      const a = latest.get(qid);
      return a ? { quizId: qid, scorePct: a.scorePct, passed: a.passed, date: a.createdAt } : { quizId: qid, scorePct: 0, passed: false };
    });
    res.json({ quizzes: items });
  } catch (err) {
    res.status(500).json({ message: 'pack progress error', error: err.message });
  }
});

// GET /api/resources — public list filtered by subject/unit (only public resources)
// The resource links themselves are what a plan buys (#588); the lists above are the catalogue.
router.get('/resources', studentAuth, requireSubscription(), async (req, res) => {
  try {
    const subject = req.query.subject || '';
    const unitParam = req.query.unit || '';
    const unitId = req.query.unitId || '';

    const base = { isPublic: true };
    // Only apply subject filter when unitId is not provided (unit filter is stricter)

    let rows = [];
    if (unitId) {
      const tag = `unit:${unitId}`;
      const unitDoc = await Unit.findById(unitId).lean();
      const variants = [];
      if (unitDoc?.name) variants.push(unitDoc.name);
      if (unitDoc?.key) variants.push(unitDoc.key);
      const or = [{ tags: { $in: [tag] } }];
      if (variants.length) or.push({ unit: { $in: variants } });
      // In unitId mode, keep subject filter if provided to prevent cross-subject leakage
      const baseWithSubject = { ...base };
      if (subject) baseWithSubject.subject = subject;
      rows = await Resource.find({ ...baseWithSubject, $or: or }).sort({ createdAt: -1 }).lean();
    } else {
      const q = { ...base };
      if (subject) q.subject = subject;
      if (unitParam) q.unit = unitParam;
      rows = await Resource.find(q).sort({ createdAt: -1 }).lean();
    }

    const mapped = (rows || []).map(r => ({
      id: r._id.toString(),
      title: r.title,
      type: r.type,
      url: r.url,
      format: r.format,
      unit: r.unit || '',
      subject: r.subject || '',
      rating: typeof r.rating === 'number' ? r.rating : null,
      imageUrl: r.imageUrl || '',
      tags: Array.isArray(r.tags) ? r.tags : [],
    }));
    // Ensure uniqueness
    const uniq = [];
    const seen = new Set();
    for (const m of mapped) { if (!seen.has(m.id)) { seen.add(m.id); uniq.push(m); } }
    res.json(uniq);
  } catch (err) {
    res.status(500).json({ message: 'resources list error', error: err.message });
  }
});

export default router;
