import jwt from 'jsonwebtoken';
import { getJwtSecret } from '../config/env.js';

export function adminAuth(req, res, next) {
    const token = req.cookies.admin_token;
    if (!token) return res.status(401).json({ message: 'Unauthorized' });
    try {
        req.admin = jwt.verify(token, getJwtSecret());
        next();
    } catch {
        res.status(401).json({ message: 'Unauthorized' });
    }
} 