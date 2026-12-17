import express from 'express';
import SiteSettings from '../models/SiteSettings.js';
import mongoose from 'mongoose';
import { adminAuth } from '../middleware/adminAuth.js';
import { log } from '../../core/logger/index.js';

const router = express.Router();

const STANDARD_SOCIAL_PLATFORMS = [
  { platform: 'facebook', label: 'Facebook' },
  { platform: 'instagram', label: 'Instagram' },
  { platform: 'youtube', label: 'YouTube' },
  { platform: 'twitter', label: 'Twitter / X' },
  { platform: 'linkedin', label: 'LinkedIn' },
];

function mergeSocialLinks(links) {
  const stored = Array.isArray(links) ? links.filter((l) => l?.platform !== 'tiktok') : [];
  const custom = stored.filter((l) => l.platform === 'custom');
  const merged = STANDARD_SOCIAL_PLATFORMS.map((def) => {
    const saved = stored.find((s) => s.platform === def.platform);
    return saved
      ? { platform: def.platform, label: def.label, url: saved.url || '', enabled: !!saved.enabled }
      : { platform: def.platform, label: def.label, url: '', enabled: false };
  });
  return [
    ...merged,
    ...custom.map((l) => ({
      platform: 'custom',
      label: String(l.label || 'Link').trim() || 'Link',
      url: String(l.url || '').trim(),
      enabled: l.enabled !== false,
    })),
  ];
}

function sanitizeSocialLinks(rawLinks) {
  if (!Array.isArray(rawLinks)) return null;

  const cleaned = rawLinks
    .filter((l) => l && typeof l === 'object' && l.platform !== 'tiktok')
    .map((l) => {
      const platform = String(l.platform || '').trim().toLowerCase();
      const url = String(l.url || '').trim();
      const enabled = !!l.enabled;
      const label = String(l.label || '').trim();

      if (!platform) return null;
      if (enabled && url && !/^https?:\/\//i.test(url)) return null;

      if (platform === 'custom') {
        if (!label) return null;
        return { platform: 'custom', label, url, enabled };
      }

      if (!STANDARD_SOCIAL_PLATFORMS.some((p) => p.platform === platform)) return null;
      const def = STANDARD_SOCIAL_PLATFORMS.find((p) => p.platform === platform);
      return { platform, label: def.label, url, enabled };
    })
    .filter(Boolean);

  return mergeSocialLinks(cleaned);
}

async function getOrCreateSettings() {
  let settings = await SiteSettings.findOne({ key: 'global' }).lean();
  if (!settings) {
    settings = await SiteSettings.create({ key: 'global' });
    settings = settings.toObject();
  }
  return settings;
}

function defaultPublicPayload() {
  return {
    comingSoonBannerEnabled: false,
    maintenanceBannerEnabled: false,
    socialMediaLinks: mergeSocialLinks([]),
  };
}

function dbReady() {
  return mongoose.connection.readyState === 1;
}

function toPublicPayload(settings) {
  return {
    comingSoonBannerEnabled: !!settings.comingSoonBannerEnabled,
    maintenanceBannerEnabled: !!settings.maintenanceBannerEnabled,
    socialMediaLinks: mergeSocialLinks(settings.socialMediaLinks),
  };
}

// Public read
router.get('/site-settings', async (req, res) => {
  try {
    if (!dbReady()) {
      return res.json(defaultPublicPayload());
    }
    const settings = await getOrCreateSettings();
    res.json(toPublicPayload(settings));
  } catch (err) {
    log.error('site-settings error:', err.message);
    res.json(defaultPublicPayload());
  }
});

// Admin read
router.get('/admin/site-settings', adminAuth, async (req, res) => {
  try {
    const settings = await getOrCreateSettings();
    res.json(toPublicPayload(settings));
  } catch (err) {
    res.status(500).json({ message: 'Failed to load site settings', error: err.message });
  }
});

// Admin update
router.put('/admin/site-settings', adminAuth, async (req, res) => {
  try {
    const { comingSoonBannerEnabled, maintenanceBannerEnabled, socialMediaLinks } = req.body || {};
    const update = {};

    if (typeof comingSoonBannerEnabled === 'boolean') {
      update.comingSoonBannerEnabled = comingSoonBannerEnabled;
    }
    if (typeof maintenanceBannerEnabled === 'boolean') {
      update.maintenanceBannerEnabled = maintenanceBannerEnabled;
    }
    if (socialMediaLinks !== undefined) {
      const sanitized = sanitizeSocialLinks(socialMediaLinks);
      if (!sanitized) {
        return res.status(400).json({ message: 'Invalid social media links' });
      }
      update.socialMediaLinks = sanitized;
    }

    if (update.comingSoonBannerEnabled && update.maintenanceBannerEnabled) {
      update.comingSoonBannerEnabled = false;
    }
    if (update.comingSoonBannerEnabled === true) {
      update.maintenanceBannerEnabled = false;
    } else if (update.maintenanceBannerEnabled === true) {
      update.comingSoonBannerEnabled = false;
    }

    const settings = await SiteSettings.findOneAndUpdate(
      { key: 'global' },
      { $set: update },
      { new: true, upsert: true }
    ).lean();

    res.json(toPublicPayload(settings));
  } catch (err) {
    res.status(500).json({ message: 'Failed to update site settings', error: err.message });
  }
});

export default router;
