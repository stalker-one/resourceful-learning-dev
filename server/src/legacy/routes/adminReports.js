import express from 'express';
import { adminAuth } from '../middleware/adminAuth.js';
import Resource from '../models/Resource.js';
import User from '../models/User.js';
import SkillProgress from '../models/SkillProgress.js';
import MistakeReport from '../models/MistakeReport.js';

const router = express.Router();

// Dashboard metrics: users, storage, uploads, popular resources
router.get('/metrics', adminAuth, async (req, res) => {
  try {
    const [users, uploads, storageBytes] = await Promise.all([
      User.countDocuments({}),
      Resource.countDocuments({}),
      Resource.aggregate([{ $group: { _id: null, bytes: { $sum: { $ifNull: ['$bytes', 0] } } } }]).then(r => r[0]?.bytes || 0)
    ]);
    const popular = await Resource.find({}).sort({ createdAt: -1 }).limit(10).lean(); // placeholder popularity
    res.json({ users, uploads, storageBytes, popular });
  } catch (err) {
    res.status(500).json({ message: 'metrics error', error: err.message });
  }
});

// Report: student progress overview (aggregate)
router.get('/reports/progress', adminAuth, async (req, res) => {
  try {
    const agg = await SkillProgress.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 }, points: { $sum: { $ifNull: ['$points', 0] } } } },
    ]);
    const map = agg.reduce((acc, r) => { acc[r._id] = { count: r.count, points: r.points }; return acc; }, {});
    res.json({ summary: map });
  } catch (err) {
    res.status(500).json({ message: 'progress report error', error: err.message });
  }
});

// Mistake reports submitted by students
router.get('/mistake-reports', adminAuth, async (req, res) => {
  try {
    const status = String(req.query.status || '').trim();
    const filter = status ? { status } : {};
    const rows = await MistakeReport.find(filter).sort({ createdAt: -1 }).limit(500).lean();
    res.json(rows.map((r) => ({
      id: r._id.toString(),
      userId: r.userId?.toString() || '',
      userName: r.userName || '',
      userEmail: r.userEmail || '',
      contentType: r.contentType,
      contentTitle: r.contentTitle,
      contentUrl: r.contentUrl || '',
      resourceId: r.resourceId || '',
      quizId: r.quizId || '',
      topicId: r.topicId || '',
      topicName: r.topicName || '',
      subject: r.subject || '',
      pagePath: r.pagePath || '',
      description: r.description,
      status: r.status,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    })));
  } catch (err) {
    res.status(500).json({ message: 'mistake reports error', error: err.message });
  }
});

router.patch('/mistake-reports/:id', adminAuth, async (req, res) => {
  try {
    const { status } = req.body || {};
    const allowed = ['open', 'resolved', 'dismissed'];
    if (!allowed.includes(status)) {
      return res.status(400).json({ message: 'Invalid status' });
    }
    const doc = await MistakeReport.findByIdAndUpdate(
      req.params.id,
      { $set: { status } },
      { new: true }
    ).lean();
    if (!doc) return res.status(404).json({ message: 'Report not found' });
    res.json({ success: true, id: doc._id.toString(), status: doc.status });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

export default router;