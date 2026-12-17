import express from 'express';
import Promo from '../models/Promo.js';
import { expandPromoAds, getPromoAdSlots } from '../utils/promoAds.js';

const router = express.Router();

function defaultAdList() {
  const badge = process.env.PROMO_BADGE || 'Ad';
  return [{
    title: process.env.PROMO_TITLE || 'SmartTuition.online — Learn Your Way',
    description: process.env.PROMO_DESCRIPTION || '10 seconds to see how flexible homeschooling & tuition can be.',
    videoUrl: process.env.PROMO_VIDEO_URL || 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
    ctaText: process.env.PROMO_CTA_TEXT || 'Visit SmartTuition.online',
    ctaUrl: process.env.PROMO_CTA_URL || 'https://smarttuition.online/',
    secondaryCtaText: process.env.PROMO_SECONDARY_CTA_TEXT || 'Learn about Smart Global Academy',
    secondaryCtaUrl: process.env.PROMO_SECONDARY_CTA_URL || 'https://smartglobal.academy/',
    badge,
  }];
}

// Public: promo/ad content for the Packs page carousel
// GET /api/promo?slug=all | packs-collections
router.get('/promo', async (req, res) => {
  try {
    const slug = (req.query.slug || 'packs-collections').toString();

    if (slug === 'all') {
      const activePromos = await Promo.find({ isActive: true }).sort({ updatedAt: -1 }).lean();
      const ads = activePromos.flatMap(expandPromoAds).slice(0, 3);
      if (ads.length > 0) return res.json(ads);
      return res.json(defaultAdList());
    }

    const active = await Promo.findOne({ slug, isActive: true }).lean();
    if (active) {
      return res.json(getPromoAdSlots(active));
    }

    return res.json(defaultAdList());
  } catch (err) {
    res.status(500).json({ message: 'promo fetch error', error: err.message });
  }
});

export default router;
