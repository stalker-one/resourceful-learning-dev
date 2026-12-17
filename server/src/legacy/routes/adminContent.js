import express from 'express';
import { adminAuth } from '../middleware/adminAuth.js';
import Grade from '../models/Grade.js';
import KeyStage from '../models/KeyStage.js';
import SchoolSubject from '../models/SchoolSubject.js';
import Unit from '../models/Unit.js';
import Topic from '../models/Topic.js';
import Quiz from '../models/Quiz.js';
import { normalizeQuizSubjectInput } from '../utils/canonicalSubject.js';
import StudyPack from '../models/StudyPack.js';

const router = express.Router();

// Grades
router.get('/grades', adminAuth, async (req, res) => {
  const q = {};
  if (req.query.keyStageId) q.keyStageId = req.query.keyStageId;
  const rows = await Grade.find(q).sort({ name: 1 }).lean();
  res.json(rows);
});
router.post('/grades', adminAuth, async (req, res) => {
  try { const doc = await Grade.create(req.body); res.status(201).json(doc); } catch (err) { res.status(400).json({ message: err.message }); }
});
// Update grade
router.put('/grades/:id', adminAuth, async (req, res) => {
  try {
    const id = req.params.id;
    const { name, key, keyStageId } = req.body;
    const update = { name, key };
    if (keyStageId !== undefined) update.keyStageId = keyStageId || null;
    const doc = await Grade.findByIdAndUpdate(id, update, { new: true });
    if (!doc) return res.status(404).json({ message: 'Grade not found' });
    res.json(doc);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});
// Delete grade (cascade units, topics, packs)
router.delete('/grades/:id', adminAuth, async (req, res) => {
  try {
    const id = req.params.id;
    await Grade.findByIdAndDelete(id);
    await Unit.deleteMany({ gradeId: id });
    await Topic.deleteMany({ gradeId: id });
    await StudyPack.deleteMany({ gradeId: id });
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Subjects
router.get('/subjects', adminAuth, async (req, res) => {
  const q = {};
  if (req.query.gradeId) q.gradeId = req.query.gradeId;
  const rows = await SchoolSubject.find(q).sort({ name: 1 }).lean();
  res.json(rows);
});
router.post('/subjects', adminAuth, async (req, res) => {
  try {
    const data = req.body || {};
    if (!data.gradeId) return res.status(400).json({ message: 'gradeId is required' });
    const doc = await SchoolSubject.create(data);
    res.status(201).json(doc);
  } catch (err) { res.status(400).json({ message: err.message }); }
});
// Update subject
router.put('/subjects/:id', adminAuth, async (req, res) => {
  try {
    const id = req.params.id;
    const { name, key, imageUrl } = req.body;
    const update = { name, key };
    if (imageUrl !== undefined) update.imageUrl = String(imageUrl || '').trim();
    const doc = await SchoolSubject.findByIdAndUpdate(id, update, { new: true });
    if (!doc) return res.status(404).json({ message: 'Subject not found' });
    res.json(doc);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});
// Delete subject (cascade units, topics, packs)
router.delete('/subjects/:id', adminAuth, async (req, res) => {
  try {
    const id = req.params.id;
    await SchoolSubject.findByIdAndDelete(id);
    await Unit.deleteMany({ subjectId: id });
    await Topic.deleteMany({ subjectId: id });
    await StudyPack.deleteMany({ subjectId: id });
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Migration: duplicate unscoped subjects per grade and relink units/topics/packs
router.post('/subjects/migrate-to-grade', adminAuth, async (req, res) => {
  try {
    const unscoped = await SchoolSubject.find({ $or: [{ gradeId: { $exists: false } }, { gradeId: null }] }).lean();
    const results = [];
    for (const subj of unscoped) {
      const gradeIds = await Unit.distinct('gradeId', { subjectId: subj._id });
      if (!gradeIds || gradeIds.length === 0) {
        results.push({ subjectId: subj._id, key: subj.key, name: subj.name, action: 'skipped_no_units' });
        continue;
      }
      const migratedFor = [];
      for (const gId of gradeIds) {
        let newSubj = await SchoolSubject.findOne({ key: subj.key, gradeId: gId });
        if (!newSubj) {
          newSubj = await SchoolSubject.create({ key: subj.key, name: subj.name, gradeId: gId });
        }
        await Unit.updateMany({ subjectId: subj._id, gradeId: gId }, { $set: { subjectId: newSubj._id } });
        await Topic.updateMany({ subjectId: subj._id, gradeId: gId }, { $set: { subjectId: newSubj._id } });
        await StudyPack.updateMany({ subjectId: subj._id, gradeId: gId }, { $set: { subjectId: newSubj._id } });
        migratedFor.push(gId);
      }
      await SchoolSubject.deleteOne({ _id: subj._id });
      results.push({ subjectId: subj._id, migratedFor });
    }
    res.json({ migratedCount: results.length, details: results });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Units
router.get('/units', adminAuth, async (req, res) => {
  const rows = await Unit.find({}).sort({ createdAt: 1 }).lean();
  res.json(rows);
});
router.post('/units', adminAuth, async (req, res) => {
  try { const doc = await Unit.create(req.body); res.status(201).json(doc); } catch (err) { res.status(400).json({ message: err.message }); }
});
// Update unit
router.put('/units/:id', adminAuth, async (req, res) => {
  try {
    const id = req.params.id;
    const { name, key } = req.body;
    const doc = await Unit.findByIdAndUpdate(id, { name, key }, { new: true });
    if (!doc) return res.status(404).json({ message: 'Unit not found' });
    res.json(doc);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});
// Delete unit (cascade topics)
router.delete('/units/:id', adminAuth, async (req, res) => {
  try {
    const id = req.params.id;
    await Unit.findByIdAndDelete(id);
    await Topic.deleteMany({ unitId: id });
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Topics
router.get('/topics', adminAuth, async (req, res) => {
  const rows = await Topic.find({}).sort({ createdAt: 1 }).lean();
  res.json(rows);
});
router.post('/topics', adminAuth, async (req, res) => {
  try {
    const { name, key, gradeId, subjectId, unitId, videoUrl, overviewImageUrl, trophyImageUrl, resources } = req.body || {};
    if (!name || !unitId || !gradeId || !subjectId) return res.status(400).json({ message: 'name, gradeId, subjectId, unitId are required' });
    const toKey = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
    const base = key ? toKey(key) : toKey(name);
    let finalKey = base || `topic-${Date.now()}`;
    const exists = await Topic.findOne({ unitId, key: finalKey }).lean();
    if (exists) {
      for (let i = 2; i < 1000; i++) {
        const candidate = `${base}-${i}`;
        const hit = await Topic.findOne({ unitId, key: candidate }).lean();
        if (!hit) { finalKey = candidate; break; }
      }
    }
    const payload = {
      key: finalKey,
      name,
      gradeId,
      subjectId,
      unitId,
      videoUrl: videoUrl || '',
      overviewImageUrl: overviewImageUrl || '',
      trophyImageUrl: trophyImageUrl || '',
    };
    if (resources && typeof resources === 'object') payload.resources = resources;
    const doc = await Topic.create(payload);
    res.status(201).json(doc);
  } catch (err) { res.status(400).json({ message: err.message }); }
});
// Update topic
router.put('/topics/:id', adminAuth, async (req, res) => {
  try {
    const id = req.params.id;
    const { name, key, videoUrl, overviewImageUrl, trophyImageUrl, resources } = req.body;
    const current = await Topic.findById(id).lean();
    if (!current) return res.status(404).json({ message: 'Topic not found' });
    const toKey = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
    let nextKey = key !== undefined ? toKey(key) : current.key;
    if (name !== undefined && key === undefined) nextKey = toKey(name);
    if (nextKey !== current.key) {
      let candidate = nextKey;
      const exists = await Topic.findOne({ unitId: current.unitId, key: candidate, _id: { $ne: id } }).lean();
      if (exists) {
        for (let i = 2; i < 1000; i++) {
          const c = `${nextKey}-${i}`;
          const hit = await Topic.findOne({ unitId: current.unitId, key: c, _id: { $ne: id } }).lean();
          if (!hit) { candidate = c; break; }
        }
      }
      nextKey = candidate;
    }
    const update = {};
    if (name !== undefined) update.name = name;
    update.key = nextKey;
    if (typeof videoUrl === 'string') update.videoUrl = videoUrl;
    if (typeof overviewImageUrl === 'string') update.overviewImageUrl = overviewImageUrl;
    if (typeof trophyImageUrl === 'string') update.trophyImageUrl = trophyImageUrl;
    if (resources !== undefined) update.resources = resources;
    const doc = await Topic.findByIdAndUpdate(id, update, { new: true });
    if (!doc) return res.status(404).json({ message: 'Topic not found' });
    res.json(doc);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});
// Delete topic
router.delete('/topics/:id', adminAuth, async (req, res) => {
  try {
    await Topic.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Quizzes CRUD (basic create)
router.get('/quizzes', adminAuth, async (req, res) => {
  const rows = await Quiz.find({}).sort({ createdAt: -1 }).lean();
  const topicIds = rows.map((q) => q.topicId).filter(Boolean);
  const topics = topicIds.length
    ? await Topic.find({ _id: { $in: topicIds } }).lean()
    : [];
  const topicMap = new Map(topics.map((t) => [t._id.toString(), t]));

  const gradeIds = [...new Set(topics.map((t) => t.gradeId?.toString()).filter(Boolean))];
  const grades = gradeIds.length
    ? await Grade.find({ _id: { $in: gradeIds } }).lean()
    : [];
  const gradeMap = new Map(grades.map((g) => [g._id.toString(), g]));

  const ksIds = [...new Set(grades.map((g) => g.keyStageId?.toString()).filter(Boolean))];
  const keyStages = ksIds.length
    ? await KeyStage.find({ _id: { $in: ksIds } }).lean()
    : [];
  const ksMap = new Map(keyStages.map((ks) => [ks._id.toString(), ks]));

  const subjectIds = [...new Set(topics.map((t) => t.subjectId?.toString()).filter(Boolean))];
  const subjects = subjectIds.length
    ? await SchoolSubject.find({ _id: { $in: subjectIds } }).lean()
    : [];
  const subjectMap = new Map(subjects.map((s) => [s._id.toString(), s]));

  res.json(rows.map((q) => {
    const topic = q.topicId ? topicMap.get(q.topicId.toString()) : null;
    const grade = topic?.gradeId ? gradeMap.get(topic.gradeId.toString()) : null;
    const ks = grade?.keyStageId ? ksMap.get(grade.keyStageId.toString()) : null;
    const subject = topic?.subjectId ? subjectMap.get(topic.subjectId.toString()) : null;
    return {
      id: q._id,
      title: q.title,
      subject: q.subject,
      unit: q.unit,
      topicId: q.topicId || null,
      keyStageId: ks?._id?.toString() || null,
      keyStageName: ks?.name || 'Unassigned',
      gradeId: grade?._id?.toString() || null,
      gradeName: grade?.name || '',
      subjectName: subject?.name || q.subject,
    };
  }));
});
router.post('/quizzes', adminAuth, async (req, res) => {
  try {
    const { title, subject, unit, topicId, questions, passThresholdPct } = req.body;
    const normalizedSubject = normalizeQuizSubjectInput(subject);
    const doc = await Quiz.create({ title, subject: normalizedSubject, unit, topicId, questions, passThresholdPct });
    res.status(201).json({ id: doc._id });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Quiz detail (admin)
router.get('/quizzes/:id', adminAuth, async (req, res) => {
  try {
    const q = await Quiz.findById(req.params.id).lean();
    if (!q) return res.status(404).json({ message: 'Quiz not found' });
    res.json({
      id: q._id.toString(),
      title: q.title,
      subject: q.subject,
      unit: q.unit,
      topicId: q.topicId || null,
      questions: q.questions || [],
      passThresholdPct: q.passThresholdPct,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Update quiz (admin)
router.put('/quizzes/:id', adminAuth, async (req, res) => {
  try {
    const id = req.params.id;
    const { title, subject, unit, topicId, questions, passThresholdPct } = req.body;
    const updates = {};
    if (title !== undefined) updates.title = title;
    if (subject !== undefined) updates.subject = normalizeQuizSubjectInput(subject);
    if (unit !== undefined) updates.unit = unit;
    if (topicId !== undefined) updates.topicId = topicId || null;
    if (questions !== undefined) updates.questions = questions;
    if (passThresholdPct !== undefined) updates.passThresholdPct = passThresholdPct;
    const doc = await Quiz.findByIdAndUpdate(id, updates, { new: true });
    if (!doc) return res.status(404).json({ message: 'Quiz not found' });
    res.json({ id: doc._id });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Delete quiz (admin)
router.delete('/quizzes/:id', adminAuth, async (req, res) => {
  try {
    const id = req.params.id;
    await Quiz.findByIdAndDelete(id);
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

export default router;
// Key Stages
router.get('/key-stages', adminAuth, async (req, res) => {
  const rows = await KeyStage.find({}).sort({ name: 1 }).lean();
  res.json(rows);
});
router.post('/key-stages', adminAuth, async (req, res) => {
  try { const doc = await KeyStage.create(req.body); res.status(201).json(doc); } catch (err) { res.status(400).json({ message: err.message }); }
});
router.put('/key-stages/:id', adminAuth, async (req, res) => {
  try {
    const id = req.params.id;
    const { name, key } = req.body;
    const doc = await KeyStage.findByIdAndUpdate(id, { name, key }, { new: true });
    if (!doc) return res.status(404).json({ message: 'Key Stage not found' });
    res.json(doc);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});
router.delete('/key-stages/:id', adminAuth, async (req, res) => {
  try {
    const id = req.params.id;
    await KeyStage.findByIdAndDelete(id);
    const grades = await Grade.find({ keyStageId: id }).lean();
    const gradeIds = grades.map(g => g._id.toString());
    await Grade.deleteMany({ _id: { $in: gradeIds } });
    await Unit.deleteMany({ gradeId: { $in: gradeIds } });
    await Topic.deleteMany({ gradeId: { $in: gradeIds } });
    await StudyPack.deleteMany({ gradeId: { $in: gradeIds } });
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});
