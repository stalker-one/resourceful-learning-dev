import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { getJwtSecret } from '../config/env.js';

export async function studentOrAdminAuth(req, res, next) {
  const studentToken = req.cookies?.student_token;
  const adminToken = req.cookies?.admin_token;

  if (!studentToken && !adminToken) {
    return res.status(401).json({ message: 'Unauthorized' });
  }

  try {
    if (studentToken) {
      const decoded = jwt.verify(studentToken, getJwtSecret());
      req.reporter = { id: decoded.id, email: decoded.email || '', source: 'student' };
      return next();
    }

    const decoded = jwt.verify(adminToken, getJwtSecret());
    const userId = decoded.userId || decoded.id;
    let email = decoded.email || '';
    let name = '';

    if (userId) {
      const user = await User.findById(userId).lean();
      if (user) {
        email = user.email || email;
        name = user.name || '';
      }
    }

    req.reporter = { id: userId, email, name, source: 'admin' };
    return next();
  } catch {
    return res.status(401).json({ message: 'Unauthorized' });
  }
}
