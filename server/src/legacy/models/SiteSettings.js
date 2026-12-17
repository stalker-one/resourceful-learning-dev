import mongoose from 'mongoose';

const SocialMediaLinkSchema = new mongoose.Schema({
  platform: { type: String, required: true },
  label: { type: String, default: '' },
  url: { type: String, default: '' },
  enabled: { type: Boolean, default: true },
}, { _id: false });

const SiteSettingsSchema = new mongoose.Schema({
  key: { type: String, default: 'global', unique: true },
  comingSoonBannerEnabled: { type: Boolean, default: false },
  maintenanceBannerEnabled: { type: Boolean, default: false },
  socialMediaLinks: { type: [SocialMediaLinkSchema], default: [] },
}, { timestamps: true });

const SiteSettings = mongoose.model('SiteSettings', SiteSettingsSchema);
export default SiteSettings;
