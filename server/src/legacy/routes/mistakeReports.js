import express from 'express';
import MistakeReport from '../models/MistakeReport.js';
import User from '../models/User.js';
import { studentOrAdminAuth } from '../middleware/studentOrAdminAuth.js';

const router = express.Router();

const CONTENT_TYPES = ['worksheet', 'quiz', 'powerpoint', 'video', 'other'];

// POST /api/mistake-reports
router.post('/', studentOrAdminAuth, async (req, res) => {
  try {
    const {
      contentType,
      contentTitle,
      contentUrl,
      resourceId,
      quizId,
      topicId,
      topicName,
      subject,
      pagePath,
      description,
    } = req.body || {};

    const type = String(contentType || '').trim().toLowerCase();
    const title = String(contentTitle || '').trim();
    const details = String(description || '').trim();

    if (!CONTENT_TYPES.includes(type)) {
      return res.status(400).json({ message: 'Invalid content type' });
    }
    if (!title) {
      return res.status(400).json({ message: 'Content title is required' });
    }
    if (!details || details.length < 5) {
      return res.status(400).json({ message: 'Please describe the mistake (at least 5 characters)' });
    }

    let userName = req.reporter?.name || '';
    let userEmail = req.reporter?.email || '';
    if (req.reporter?.id) {
      const user = await User.findById(req.reporter.id).lean();
      if (user) {
        userName = user.name || userName;
        userEmail = user.email || userEmail;
      }
    }

    const doc = await MistakeReport.create({
      userId: req.reporter?.id || null,
      userName,
      userEmail,
      contentType: type,
      contentTitle: title,
      contentUrl: String(contentUrl || '').trim(),
      resourceId: String(resourceId || '').trim(),
      quizId: String(quizId || '').trim(),
      topicId: String(topicId || '').trim(),
      topicName: String(topicName || '').trim(),
      subject: String(subject || '').trim(),
      pagePath: String(pagePath || '').trim(),
      description: details,
      status: 'open',
    });

    res.status(201).json({ success: true, id: doc._id.toString() });
  } catch (err) {
    res.status(500).json({ message: 'Failed to submit report', error: err.message });
  }
});

export default router;
