import express from 'express';
import { adminAuth } from '../middleware/adminAuth.js';
import ApiKey from '../models/ApiKey.js';
import { generateApiKey } from '../middleware/apiKeyAuth.js';

const router = express.Router();

// `game`: a linked game's server (#993) — swap sign-in codes, read the student, add XP.
const AVAILABLE_SCOPES = ['study-materials:read', 'game'];

// GET /api/admin/api-keys
router.get('/api-keys', adminAuth, async (req, res) => {
  try {
    const docs = await ApiKey.find().sort({ createdAt: -1 }).lean();
    res.json({
      availableScopes: AVAILABLE_SCOPES,
      keys: docs.map((k) => ({
        id: k._id.toString(),
        name: k.name,
        prefix: k.prefix,
        scopes: k.scopes || [],
        active: !!k.active && !k.revokedAt,
        revokedAt: k.revokedAt,
        expiresAt: k.expiresAt,
        lastUsedAt: k.lastUsedAt,
        createdAt: k.createdAt,
        createdBy: k.createdBy || '',
      })),
    });
  } catch (err) {
    res.status(500).json({ message: 'list api keys error', error: err.message });
  }
});

// POST /api/admin/api-keys  { name, scopes?, expiresAt? }
router.post('/api-keys', adminAuth, async (req, res) => {
  try {
    const { name, scopes, expiresAt } = req.body || {};
    const trimmedName = String(name || '').trim();
    if (!trimmedName) return res.status(400).json({ message: 'Name is required' });

    let finalScopes = Array.isArray(scopes) && scopes.length ? scopes : ['study-materials:read'];
    finalScopes = [...new Set(finalScopes.map(String))];
    for (const s of finalScopes) {
      if (!AVAILABLE_SCOPES.includes(s)) {
        return res.status(400).json({ message: `Unknown scope: ${s}` });
      }
    }

    let expires = null;
    if (expiresAt) {
      const d = new Date(expiresAt);
      if (isNaN(d.getTime())) return res.status(400).json({ message: 'Invalid expiresAt' });
      expires = d;
    }

    const { raw, prefix, hash } = generateApiKey();
    const doc = await ApiKey.create({
      name: trimmedName,
      prefix,
      hash,
      scopes: finalScopes,
      expiresAt: expires,
      createdBy: req.admin?.email || req.admin?.id || '',
    });

    res.status(201).json({
      id: doc._id.toString(),
      name: doc.name,
      prefix: doc.prefix,
      scopes: doc.scopes,
      expiresAt: doc.expiresAt,
      key: raw, // plaintext is returned exactly once
      message: 'Copy this key now — it cannot be shown again.',
    });
  } catch (err) {
    res.status(500).json({ message: 'create api key error', error: err.message });
  }
});

// POST /api/admin/api-keys/:id/revoke
router.post('/api-keys/:id/revoke', adminAuth, async (req, res) => {
  try {
    const doc = await ApiKey.findByIdAndUpdate(
      req.params.id,
      { $set: { active: false, revokedAt: new Date() } },
      { new: true }
    );
    if (!doc) return res.status(404).json({ message: 'API key not found' });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ message: 'revoke api key error', error: err.message });
  }
});

// DELETE /api/admin/api-keys/:id
router.delete('/api-keys/:id', adminAuth, async (req, res) => {
  try {
    const doc = await ApiKey.findByIdAndDelete(req.params.id);
    if (!doc) return res.status(404).json({ message: 'API key not found' });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ message: 'delete api key error', error: err.message });
  }
});

export default router;
