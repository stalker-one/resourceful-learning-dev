import express from 'express';
import { adminAuth } from '../middleware/adminAuth.js';
import User from '../models/User.js';
import SkillProgress from '../models/SkillProgress.js';
import bcrypt from 'bcryptjs';

const router = express.Router();

router.get('/users', adminAuth, async (req, res) => {
  const rows = await User.find({}).sort({ createdAt: -1 }).lean();
  // The plan travels with the row so the console can show it and #598 can change it.
  res.json(rows.map(u => ({
    id: u._id,
    email: u.email,
    name: u.name,
    role: u.role,
    createdAt: u.createdAt,
    plan: u.subscriptionPlan || null,
    planSubject: u.subscriptionSubject || null,
    planExpiresAt: u.subscriptionExpiresAt || null,
    planActive: u.hasActiveSubscription === true,
    stripe: Boolean(u.stripeCustomerId),
    trialStatus: u.trialStatus || 'none',
    trialEndsAt: u.trialEndsAt || null,
    trialDays: u.trialDays ?? null,
    freeTrialClaimed: u.freeTrialClaimed === true,
  })));
});

// Create user (admin only)
router.post('/users', adminAuth, async (req, res) => {
  try {
    const { email, password, name, role } = req.body;
    if (!email || !password) return res.status(400).json({ message: 'Email and password are required' });
    const exists = await User.findOne({ email });
    if (exists) return res.status(400).json({ message: 'Email already exists' });
    const password_hash = await bcrypt.hash(password, 10);
    const doc = await User.create({ email, password_hash, name: name || '', role: role || 'student' });
    res.status(201).json({ id: doc._id, email: doc.email, name: doc.name, role: doc.role, createdAt: doc.createdAt });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.put('/users/:id/role', adminAuth, async (req, res) => {
  try {
    const { role } = req.body;
    const doc = await User.findByIdAndUpdate(req.params.id, { role }, { new: true });
    res.json({ id: doc._id, role: doc.role });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Update user basic info (name, email, role, optional password)
router.put('/users/:id', adminAuth, async (req, res) => {
  try {
    const { name, email, role, password } = req.body;
    const updates = {};
    if (typeof name !== 'undefined') updates.name = name;
    if (typeof role !== 'undefined') updates.role = role;
    if (typeof email !== 'undefined') {
      const exists = await User.findOne({ email, _id: { $ne: req.params.id } });
      if (exists) return res.status(400).json({ message: 'Email already exists' });
      updates.email = email;
    }
    if (password) {
      updates.password_hash = await bcrypt.hash(password, 10);
    }
    const doc = await User.findByIdAndUpdate(req.params.id, updates, { new: true });
    if (!doc) return res.status(404).json({ message: 'User not found' });
    res.json({ id: doc._id, email: doc.email, name: doc.name, role: doc.role });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.get('/users/:id/progress-summary', adminAuth, async (req, res) => {
  const userId = req.params.id;
  const progress = await SkillProgress.find({ userId }).lean();
  const counts = { not_started: 0, learning: 0, stronger: 0, champion: 0 };
  let totalPoints = 0;
  progress.forEach(p => { counts[p.status] = (counts[p.status] || 0) + 1; totalPoints += (p.points || 0); });
  res.json({ counts, totalPoints });
});

// Delete user (and basic cleanup)
router.delete('/users/:id', adminAuth, async (req, res) => {
  try {
    const id = req.params.id;
    await User.findByIdAndDelete(id);
    await SkillProgress.deleteMany({ userId: id });
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

export default router;