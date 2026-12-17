import mongoose from 'mongoose';

const AdSlotSchema = new mongoose.Schema({
  title: { type: String, default: '' },
  description: { type: String, default: '' },
  videoUrl: { type: String, default: '' },
  ctaText: { type: String, default: '' },
  ctaUrl: { type: String, default: '' },
  secondaryCtaText: { type: String, default: '' },
  secondaryCtaUrl: { type: String, default: '' },
  badge: { type: String, default: 'Ad' },
}, { _id: false });

const PromoSchema = new mongoose.Schema({
  slug: { type: String, required: true, unique: true },
  title: { type: String, default: '' },
  description: { type: String, default: '' },
  videoUrl: { type: String, default: '' },
  ctaText: { type: String, default: '' },
  ctaUrl: { type: String, default: '' },
  secondaryCtaText: { type: String, default: '' },
  secondaryCtaUrl: { type: String, default: '' },
  badge: { type: String, default: '' },
  /** Up to 3 rotating video ads for the Packs page carousel. */
  ads: { type: [AdSlotSchema], default: [] },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

const Promo = mongoose.model('Promo', PromoSchema);
export default Promo;
