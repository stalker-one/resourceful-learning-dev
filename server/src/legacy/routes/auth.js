import express from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import { studentAuth } from '../middleware/studentAuth.js';
import { getJwtSecret } from '../config/env.js';

const router = express.Router();

function toPublicUser(user) {
  return {
    id: user._id,
    email: user.email,
    name: user.name,
    role: user.role,
    isOwner: !!user.isOwner,
  };
}

// POST /api/auth/register
router.post('/register', async (req, res) => {
  try {
    const { email, password, name = '', role } = req.body;
    const em = String(email || '').trim().toLowerCase();
    if (!em || !password) return res.status(400).json({ message: 'Email and password required' });
    const allowedRoles = new Set(['student', 'teacher', 'parent']);
    const finalRole = allowedRoles.has((role || '').trim()) ? (role || '').trim() : 'student';

    const existing = await User.findOne({ email: em });
    if (existing) return res.status(409).json({ message: 'Email already registered' });

    const hash = await bcrypt.hash(password, 10);
    const user = await User.create({ email: em, password_hash: hash, name, role: finalRole });

    const token = jwt.sign({ id: user._id.toString(), email: user.email }, getJwtSecret(), { expiresIn: '7d' });
    res.cookie('student_token', token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.status(201).json({ success: true, user: toPublicUser(user) });
  } catch (err) {
    res.status(500).json({ message: 'register error', error: err.message });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password, role } = req.body;
    const em = String(email || '').trim().toLowerCase();
    if (!em || !password) return res.status(400).json({ message: 'Email and password required' });
    const allowedRoles = new Set(['student', 'teacher', 'parent']);

    let user = await User.findOne({ email: em });
    if (!user) {
      try { user = await User.findOne({ email: { $regex: new RegExp(`^${em}$`, 'i') } }); } catch {}
    }
    if (!user) return res.status(401).json({ message: 'Invalid credentials' });

    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) return res.status(401).json({ message: 'Invalid credentials' });

    // Enforce client roles and optional role selection match
    if (!allowedRoles.has(user.role) && !user.isOwner) {
      return res.status(403).json({ message: 'Please use the admin login.' });
    }
    if (role && allowedRoles.has(role) && user.role !== role && !user.isOwner) {
      return res.status(403).json({ message: `This account is registered as ${user.role}.` });
    }

    const token = jwt.sign({ id: user._id.toString(), email: user.email }, getJwtSecret(), { expiresIn: '7d' });
    res.cookie('student_token', token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.json({ success: true, user: toPublicUser(user) });
  } catch (err) {
    res.status(500).json({ message: 'login error', error: err.message });
  }
});

// GET /api/auth/me
router.get('/me', async (req, res) => {
  try {
    const token = req.cookies?.student_token;
    if (!token) return res.status(401).json({ loggedIn: false });
    const decoded = jwt.verify(token, getJwtSecret());
    const user = await User.findById(decoded.id).lean();
    if (!user) return res.status(401).json({ loggedIn: false });
    res.json({ loggedIn: true, user: toPublicUser(user) });
  } catch {
    res.status(401).json({ loggedIn: false });
  }
});

// PUT /api/auth/profile — update current user's profile
router.put('/profile', studentAuth, async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    if (!name) return res.status(400).json({ message: 'Name is required' });
    if (name.length > 80) return res.status(400).json({ message: 'Name is too long' });

    const user = await User.findByIdAndUpdate(
      req.student.id,
      { $set: { name } },
      { new: true },
    );
    if (!user) return res.status(404).json({ message: 'User not found' });

    res.json({ success: true, user: toPublicUser(user) });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update profile', error: err.message });
  }
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
  res.clearCookie('student_token');
  res.json({ success: true });
});

export default router;