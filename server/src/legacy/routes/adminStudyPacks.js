import express from 'express';
import { adminAuth } from '../middleware/adminAuth.js';
import StudyPack from '../models/StudyPack.js';

const router = express.Router();

// GET /api/admin/studypacks
router.get('/studypacks', adminAuth, async (req, res) => {
  const rows = await StudyPack.find({}).sort({ createdAt: -1 }).lean();
  res.json(rows.map(r => ({
    id: r._id.toString(),
    title: r.title,
    description: r.description || '',
    gradeId: r.gradeId?.toString() || '',
    subjectId: r.subjectId?.toString() || '',
    unitIds: (r.unitIds || []).map(id => id.toString()),
    topicIds: (r.topicIds || []).map(id => id.toString()),
    quizIds: (r.quizIds || []).map(id => id.toString()),
    resourceIds: (r.resourceIds || []).map(id => id.toString()),
    links: r.links || [],
    coverImageUrl: r.coverImageUrl || '',
    isPublic: !!r.isPublic,
    isRecommended: !!r.isRecommended,
    createdAt: r.createdAt,
  })));
});

// POST /api/admin/studypacks
router.post('/studypacks', adminAuth, async (req, res) => {
  try {
    const data = req.body || {};
    if (!data.title || !data.gradeId || !data.subjectId) {
      return res.status(400).json({ message: 'title, gradeId, subjectId required' });
    }
  const doc = await StudyPack.create({
    title: data.title,
    description: data.description || '',
    gradeId: data.gradeId,
    subjectId: data.subjectId,
    unitIds: Array.isArray(data.unitIds) ? data.unitIds : [],
    topicIds: Array.isArray(data.topicIds) ? data.topicIds : [],
    quizIds: Array.isArray(data.quizIds) ? data.quizIds : [],
    resourceIds: Array.isArray(data.resourceIds) ? data.resourceIds : [],
    links: Array.isArray(data.links) ? data.links : [],
    coverImageUrl: data.coverImageUrl || '',
    isPublic: data.isPublic !== undefined ? !!data.isPublic : true,
    isRecommended: data.isRecommended !== undefined ? !!data.isRecommended : false,
  });
    res.status(201).json({ id: doc._id.toString() });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// PUT /api/admin/studypacks/:id
router.put('/studypacks/:id', adminAuth, async (req, res) => {
  try {
    const update = req.body || {};
    const doc = await StudyPack.findByIdAndUpdate(req.params.id, update, { new: true });
    if (!doc) return res.status(404).json({ message: 'Pack not found' });
    res.json({ id: doc._id.toString() });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// DELETE /api/admin/studypacks/:id
router.delete('/studypacks/:id', adminAuth, async (req, res) => {
  try {
    await StudyPack.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

export default router;