import {
  IoLogoFacebook,
  IoLogoInstagram,
  IoLogoYoutube,
  IoLogoTwitter,
  IoLogoLinkedin,
  IoLinkOutline,
} from 'react-icons/io5';

export const STANDARD_SOCIAL_PLATFORMS = [
  { platform: 'facebook', label: 'Facebook', gradient: 'from-blue-500 to-blue-700' },
  { platform: 'instagram', label: 'Instagram', gradient: 'from-pink-500 via-red-500 to-yellow-500' },
  { platform: 'youtube', label: 'YouTube', gradient: 'from-red-500 to-red-700' },
  { platform: 'twitter', label: 'Twitter / X', gradient: 'from-slate-700 to-slate-900' },
  { platform: 'linkedin', label: 'LinkedIn', gradient: 'from-blue-600 to-blue-800' },
];

export const DEFAULT_SOCIAL_LINKS = STANDARD_SOCIAL_PLATFORMS.map(({ platform, label }) => ({
  platform,
  label,
  url: '',
  enabled: false,
}));

export const SOCIAL_ICON_MAP = {
  facebook: IoLogoFacebook,
  instagram: IoLogoInstagram,
  youtube: IoLogoYoutube,
  twitter: IoLogoTwitter,
  linkedin: IoLogoLinkedin,
  custom: IoLinkOutline,
};

export function mergeSocialLinks(links) {
  const stored = Array.isArray(links) ? links.filter((l) => l?.platform !== 'tiktok') : [];
  const custom = stored.filter((l) => l.platform === 'custom');
  const merged = STANDARD_SOCIAL_PLATFORMS.map((def) => {
    const saved = stored.find((s) => s.platform === def.platform);
    return saved
      ? { platform: def.platform, label: def.label, url: saved.url || '', enabled: !!saved.enabled }
      : { platform: def.platform, label: def.label, url: '', enabled: false };
  });
  return [...merged, ...custom.map((l) => ({
    platform: 'custom',
    label: l.label || 'Link',
    url: l.url || '',
    enabled: l.enabled !== false,
  }))];
}

export function getActiveSocialLinks(links) {
  return mergeSocialLinks(links).filter((l) => l.enabled && String(l.url || '').trim());
}
