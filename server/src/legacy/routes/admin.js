import express from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import { getJwtSecret } from '../config/env.js';
import { log } from '../../core/logger/index.js';

const router = express.Router();

// Admin Login route (using User model with role 'admin')
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  try {
    const user = await User.findOne({ email, role: 'admin' });
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }
    const token = jwt.sign({ userId: user._id }, getJwtSecret(), { expiresIn: '1d' });
    res.cookie('admin_token', token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 24 * 60 * 60 * 1000,
    });
    return res.json({ success: true });
  } catch (err) {
    log.error('Admin login error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Logout route
router.get('/logout', (req, res) => {
  res.clearCookie('admin_token');
  res.json({ success: true });
});

// Me route
router.get('/me', (req, res) => {
  const token = req.cookies.admin_token;
  if (!token) return res.status(401).json({ loggedIn: false });
  try {
    const decoded = jwt.verify(token, getJwtSecret());
    res.json({ loggedIn: true, userId: decoded.userId });
  } catch {
    res.status(401).json({ loggedIn: false });
  }
});

export default router;