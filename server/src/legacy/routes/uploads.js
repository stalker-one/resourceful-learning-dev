import express from 'express';
import multer from 'multer';
import { adminAuth } from '../middleware/adminAuth.js';
import { saveLocalUpload, deleteLocalUpload } from '../utils/localUpload.js';
import { log } from '../../core/logger/index.js';

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: parseInt(process.env.UPLOAD_MAX_BYTES || '10485760', 10) },
});

function uploadErrorHandler(err, req, res, next) {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ message: 'File is too large (max 10MB)' });
    }
    return res.status(400).json({ message: err.message || 'Invalid upload' });
  }
  return next(err);
}

// POST /api/upload?folder=topics|resources|files
router.post('/upload', adminAuth, upload.single('file'), uploadErrorHandler, async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'No file uploaded' });
    const folder = req.query.folder || 'files';
    res.json(saveLocalUpload(req.file, folder));
  } catch (err) {
    log.error('Upload error:', err);
    res.status(500).json({
      message: err.message || 'Upload failed',
      error: err.message,
    });
  }
});

// DELETE /api/upload?path=topics/1234-abc.png
router.delete('/upload', adminAuth, async (req, res) => {
  try {
    const relativePath = req.query.path;
    if (!relativePath) return res.status(400).json({ message: 'File path required' });
    const removed = deleteLocalUpload(relativePath);
    if (!removed) return res.status(404).json({ message: 'File not found' });
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ message: err.message || 'Delete failed' });
  }
});

export default router;
