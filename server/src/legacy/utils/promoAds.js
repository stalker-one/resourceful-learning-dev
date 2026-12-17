const EMPTY_AD = {
  title: '',
  description: '',
  videoUrl: '',
  ctaText: '',
  ctaUrl: '',
  secondaryCtaText: '',
  secondaryCtaUrl: '',
  badge: 'Ad',
};

export function sanitizeAd(ad = {}) {
  return {
    title: String(ad.title || '').trim(),
    description: String(ad.description || '').trim(),
    videoUrl: String(ad.videoUrl || '').trim(),
    ctaText: String(ad.ctaText || '').trim(),
    ctaUrl: String(ad.ctaUrl || '').trim(),
    secondaryCtaText: String(ad.secondaryCtaText || '').trim(),
    secondaryCtaUrl: String(ad.secondaryCtaUrl || '').trim(),
    badge: String(ad.badge || 'Ad').trim() || 'Ad',
  };
}

export function expandPromoAds(promo) {
  if (!promo) return [];

  if (Array.isArray(promo.ads) && promo.ads.length > 0) {
    return promo.ads.map(sanitizeAd).filter((ad) => ad.videoUrl);
  }

  const legacy = sanitizeAd({
    title: promo.title,
    description: promo.description,
    videoUrl: promo.videoUrl,
    ctaText: promo.ctaText,
    ctaUrl: promo.ctaUrl,
    secondaryCtaText: promo.secondaryCtaText,
    secondaryCtaUrl: promo.secondaryCtaUrl,
    badge: promo.badge,
  });

  return legacy.videoUrl ? [legacy] : [];
}

/** Always returns exactly 3 ad slots (preserves index for carousel fallbacks). */
export function getPromoAdSlots(promo) {
  if (!promo) {
    return normalizeAdsForSave([]).map(sanitizeAd);
  }

  if (Array.isArray(promo.ads) && promo.ads.length > 0) {
    return normalizeAdsForSave(promo.ads).map(sanitizeAd);
  }

  const slots = normalizeAdsForSave([]).map(sanitizeAd);
  const legacy = sanitizeAd({
    title: promo.title,
    description: promo.description,
    videoUrl: promo.videoUrl,
    ctaText: promo.ctaText,
    ctaUrl: promo.ctaUrl,
    secondaryCtaText: promo.secondaryCtaText,
    secondaryCtaUrl: promo.secondaryCtaUrl,
    badge: promo.badge,
  });

  if (legacy.videoUrl) slots[0] = legacy;
  return slots;
}

export function normalizeAdsForSave(ads = []) {
  const list = (Array.isArray(ads) ? ads : []).slice(0, 3).map(sanitizeAd);
  while (list.length < 3) {
    list.push({ ...EMPTY_AD });
  }
  return list;
}

export function promoPayloadFromBody(body = {}) {
  const ads = normalizeAdsForSave(body.ads);
  const firstWithVideo = ads.find((ad) => ad.videoUrl) || ads[0];

  return {
    slug: String(body.slug || '').trim(),
    isActive: body.isActive !== false,
    ads,
    title: firstWithVideo.title,
    description: firstWithVideo.description,
    videoUrl: firstWithVideo.videoUrl,
    ctaText: firstWithVideo.ctaText,
    ctaUrl: firstWithVideo.ctaUrl,
    secondaryCtaText: firstWithVideo.secondaryCtaText,
    secondaryCtaUrl: firstWithVideo.secondaryCtaUrl,
    badge: firstWithVideo.badge || 'Ad',
  };
}

export function emptyAdSlot() {
  return { ...EMPTY_AD };
}
