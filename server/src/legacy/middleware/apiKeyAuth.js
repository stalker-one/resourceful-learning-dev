import crypto from 'crypto';
import ApiKey from '../models/ApiKey.js';
import { log } from '../../core/logger/index.js';

const PREFIX_LENGTH = 8;
const KEY_PREFIX = 'rl_live_';

function hashKey(raw) {
  return crypto.createHash('sha256').update(String(raw)).digest('hex');
}

function parseRawKey(req) {
  const header = req.get('x-api-key') || '';
  if (header) return header.trim();
  const auth = req.get('authorization') || '';
  if (auth.toLowerCase().startsWith('bearer ')) return auth.slice(7).trim();
  return '';
}

/**
 * Generate a new API key. Returns the plaintext (returned to admin once) plus
 * the prefix + hash to be stored in Mongo. The plaintext is never persisted.
 */
export function generateApiKey() {
  const secret = crypto.randomBytes(24).toString('hex');
  const raw = `${KEY_PREFIX}${secret}`;
  const prefix = secret.slice(0, PREFIX_LENGTH);
  const hash = hashKey(raw);
  return { raw, prefix, hash };
}

/**
 * Express middleware factory: validates the API key in `x-api-key` (or
 * `Authorization: Bearer ...`) against active keys in the DB. Optionally
 * requires the key to carry a specific scope.
 *
 * Sets `req.apiClient = { id, name, scopes }` on success.
 */
export function apiKeyAuth(requiredScope = null) {
  return async (req, res, next) => {
    try {
      const raw = parseRawKey(req);
      if (!raw) {
        return res.status(401).json({
          message: 'API key required. Send it as the "x-api-key" header or "Authorization: Bearer <key>".',
        });
      }

      const secretPart = raw.startsWith(KEY_PREFIX) ? raw.slice(KEY_PREFIX.length) : raw;
      const prefix = secretPart.slice(0, PREFIX_LENGTH);
      if (!prefix) return res.status(401).json({ message: 'Invalid API key format' });

      const hash = hashKey(raw);
      const key = await ApiKey.findOne({ prefix, hash });
      if (!key) return res.status(401).json({ message: 'Invalid API key' });
      if (!key.active || key.revokedAt) return res.status(401).json({ message: 'API key has been revoked' });
      if (key.expiresAt && key.expiresAt.getTime() < Date.now()) {
        return res.status(401).json({ message: 'API key has expired' });
      }
      if (requiredScope && !(key.scopes || []).includes(requiredScope)) {
        return res.status(403).json({ message: `API key missing required scope: ${requiredScope}` });
      }

      // Best-effort lastUsedAt update; never block the request on it
      ApiKey.updateOne({ _id: key._id }, { $set: { lastUsedAt: new Date() } }).catch(() => {});

      req.apiClient = {
        id: key._id.toString(),
        name: key.name,
        scopes: key.scopes || [],
      };
      return next();
    } catch (err) {
      log.error('apiKeyAuth error:', err);
      return res.status(500).json({ message: 'API key auth error', error: err.message });
    }
  };
}
