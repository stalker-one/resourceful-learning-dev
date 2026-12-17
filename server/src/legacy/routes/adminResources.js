import express from 'express';
import { adminAuth } from '../middleware/adminAuth.js';
import Resource from '../models/Resource.js';

const router = express.Router();

// List resources
router.get('/resources', adminAuth, async (req, res) => {
  const q = {};
  if (req.query.subject) q.subject = req.query.subject;
  if (req.query.unit) q.unit = req.query.unit;
  const rows = await Resource.find(q).sort({ createdAt: -1 }).lean();
  res.json(rows);
});

// Create a resource record (e.g., after file upload)
router.post('/resources', adminAuth, async (req, res) => {
  try {
    const doc = await Resource.create(req.body);
    res.status(201).json(doc);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Update resource
router.put('/resources/:id', adminAuth, async (req, res) => {
  try {
    const doc = await Resource.findByIdAndUpdate(req.params.id, req.body, { new: true });
    res.json(doc);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Toggle public/private
router.put('/resources/:id/visibility', adminAuth, async (req, res) => {
  try {
    const doc = await Resource.findById(req.params.id);
    if (!doc) return res.status(404).json({ message: 'Resource not found' });
    doc.isPublic = !!req.body.isPublic;
    await doc.save();
    res.json({ success: true, isPublic: doc.isPublic });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Delete resource
router.delete('/resources/:id', adminAuth, async (req, res) => {
  try {
    await Resource.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

export default router;