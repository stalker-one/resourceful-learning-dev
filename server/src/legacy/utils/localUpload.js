import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const UPLOADS_ROOT = path.join(__dirname, '..', '..', '..', 'uploads');

export function ensureUploadsRoot() {
  fs.mkdirSync(UPLOADS_ROOT, { recursive: true });
}

export function saveLocalUpload(file, subfolder = 'files') {
  ensureUploadsRoot();
  const safeFolder = String(subfolder || 'files').replace(/[^a-z0-9-_]/gi, '') || 'files';
  const dir = path.join(UPLOADS_ROOT, safeFolder);
  fs.mkdirSync(dir, { recursive: true });

  const original = String(file.originalname || 'image');
  const extMatch = original.match(/\.[a-z0-9]+$/i);
  const ext = extMatch ? extMatch[0].toLowerCase() : '.png';
  const filename = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;
  const filepath = path.join(dir, filename);

  fs.writeFileSync(filepath, file.buffer);

  return {
    success: true,
    public_id: `${safeFolder}/${filename}`,
    
    url: `/api/uploads/${safeFolder}/${filename}`,
    bytes: file.size || file.buffer?.length || 0,
    format: ext.replace('.', ''),
    resource_type: 'image',
    storage: 'local',
  };
}

export function deleteLocalUpload(relativePath) {
  const normalized = String(relativePath || '').replace(/^\/+/, '').replace(/^uploads\//, '');
  if (!normalized || normalized.includes('..')) {
    throw new Error('Invalid file path');
  }
  const filepath = path.join(UPLOADS_ROOT, normalized);
  if (!filepath.startsWith(UPLOADS_ROOT)) {
    throw new Error('Invalid file path');
  }
  if (fs.existsSync(filepath)) {
    fs.unlinkSync(filepath);
    return true;
  }
  return false;
}
