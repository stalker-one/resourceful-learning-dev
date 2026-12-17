import express from 'express';
import FlashcardDeck from '../models/FlashcardDeck.js';

const router = express.Router();

// GET /api/flashcard-decks — public list of flashcard decks
// Filters: subject, unit, tags[] (optional)
router.get('/flashcard-decks', async (req, res) => {
  try {
    const { subject = '', unit = '' } = req.query;
    const tags = Array.isArray(req.query.tags) ? req.query.tags : (req.query.tags ? String(req.query.tags).split(',') : []);
    const q = { isPublic: true };
    if (subject) q.subject = subject;
    if (unit) q.unit = unit;
    if (tags.length) q.tags = { $in: tags };
    const rows = await FlashcardDeck.find(q).sort({ createdAt: -1 }).lean();
    const mapped = (rows || []).map(d => ({
      id: d._id.toString(),
      title: d.title,
      subject: d.subject || '',
      unit: d.unit || '',
      tags: Array.isArray(d.tags) ? d.tags : [],
      createdAt: d.createdAt,
    }));
    res.json(mapped);
  } catch (err) {
    res.status(500).json({ message: 'flashcard decks list error', error: err.message });
  }
});

export default router;

