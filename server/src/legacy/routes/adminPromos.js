import express from 'express';
import Promo from '../models/Promo.js';
import { adminAuth } from '../middleware/adminAuth.js';
import { fetchYouTubeTitle } from '../utils/youtube.js';
import { promoPayloadFromBody } from '../utils/promoAds.js';

async function enrichPromoTitles(payload) {
  const ads = Array.isArray(payload.ads) ? payload.ads : [];
  await Promise.all(
    ads.map(async (ad) => {
      if (!ad.videoUrl || ad.title) return;
      try {
        ad.title = await fetchYouTubeTitle(ad.videoUrl);
      } catch {
        // keep empty title if YouTube lookup fails
      }
    })
  );
  const firstWithVideo = ads.find((ad) => ad.videoUrl) || ads[0];
  if (firstWithVideo) {
    payload.title = firstWithVideo.title || payload.title;
  }
  return payload;
}

const router = express.Router();

// List promos (optionally filter by slug)
router.get('/promos', adminAuth, async (req, res) => {
  try {
    const { slug } = req.query;
    const filter = slug ? { slug } : {};
    const promos = await Promo.find(filter).sort({ updatedAt: -1 }).lean();
    res.json(promos);
  } catch (err) {
    res.status(500).json({ message: 'Failed to list promos', error: err.message });
  }
});

// Fetch YouTube title for admin auto-fill
router.get('/youtube/metadata', adminAuth, async (req, res) => {
  try {
    const url = String(req.query.url || '').trim();
    if (!url) return res.status(400).json({ message: 'url is required' });
    const title = await fetchYouTubeTitle(url);
    res.json({ title });
  } catch (err) {
    res.status(400).json({ message: err.message || 'Failed to fetch YouTube metadata' });
  }
});

// Create promo
router.post('/promos', adminAuth, async (req, res) => {
  try {
    const payload = promoPayloadFromBody(req.body || {});
    if (!payload.slug) return res.status(400).json({ message: 'slug is required' });
    await enrichPromoTitles(payload);
    const promo = await Promo.findOneAndUpdate(
      { slug: payload.slug },
      { $set: payload },
      { new: true, upsert: true }
    );
    res.json(promo);
  } catch (err) {
    res.status(500).json({ message: 'Failed to create promo', error: err.message });
  }
});

// Update promo by id
router.put('/promos/:id', adminAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const payload = promoPayloadFromBody(req.body || {});
    await enrichPromoTitles(payload);
    const promo = await Promo.findByIdAndUpdate(id, { $set: payload }, { new: true });
    if (!promo) return res.status(404).json({ message: 'Promo not found' });
    res.json(promo);
  } catch (err) {
    res.status(500).json({ message: 'Failed to update promo', error: err.message });
  }
});

// Toggle active
router.put('/promos/:id/active', adminAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const { isActive } = req.body;
    const promo = await Promo.findByIdAndUpdate(id, { $set: { isActive: !!isActive } }, { new: true });
    if (!promo) return res.status(404).json({ message: 'Promo not found' });
    res.json(promo);
  } catch (err) {
    res.status(500).json({ message: 'Failed to toggle active', error: err.message });
  }
});

// Delete promo
router.delete('/promos/:id', adminAuth, async (req, res) => {
  try {
    const { id } = req.params;
    await Promo.findByIdAndDelete(id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ message: 'Failed to delete promo', error: err.message });
  }
});

export default router;
