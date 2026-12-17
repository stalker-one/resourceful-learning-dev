// @ts-nocheck
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppLoadingScreen } from '../../../components/AppLoadingScreen';
import { AdminPage } from '../../../ui/layout/AdminPage';
import { adminMe, adminGetSiteSettings, adminUpdateSiteSettings } from '../../../utils/api.js';
import { DEFAULT_SOCIAL_LINKS, mergeSocialLinks, STANDARD_SOCIAL_PLATFORMS } from '../../../utils/socialMedia.js';

function ToggleRow({ label, description, imageSrc, enabled, onToggle, saving }) {
  return (
    <div className="flex flex-col md:flex-row md:items-center gap-4 p-4 border rounded-lg bg-white">
      <img src={imageSrc} alt={label} className="w-full md:w-48 h-28 object-cover rounded-md border" />
      <div className="flex-1">
        <h3 className="font-semibold text-lg">{label}</h3>
        <p className="text-sm text-ink/70 mt-1">{description}</p>
      </div>
      <button
        type="button"
        disabled={saving}
        onClick={onToggle}
        className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition ${
          enabled ? 'bg-primary' : 'bg-ink/20'
        } ${saving ? 'opacity-60 cursor-not-allowed' : ''}`}
        aria-pressed={enabled}
        aria-label={`Toggle ${label}`}
      >
        <span
          className={`inline-block h-6 w-6 transform rounded-full bg-white shadow transition ${
            enabled ? 'translate-x-7' : 'translate-x-1'
          }`}
        />
      </button>
    </div>
  );
}

function SocialLinkRow({ link, onChange, onRemove, saving, isCustom }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-4 border rounded-lg bg-white">
      <div className="sm:w-36 shrink-0">
        {isCustom ? (
          <input
            type="text"
            value={link.label}
            onChange={(e) => onChange({ label: e.target.value })}
            placeholder="Link name"
            className="w-full px-3 py-2 rounded-md border border-ink/15 text-sm"
          />
        ) : (
          <div className="font-semibold text-ink">{link.label}</div>
        )}
      </div>
      <input
        type="url"
        value={link.url}
        onChange={(e) => onChange({ url: e.target.value })}
        placeholder="https://..."
        className="flex-1 px-3 py-2 rounded-md border border-ink/15 text-sm"
      />
      <label className="inline-flex items-center gap-2 text-sm text-ink/70 shrink-0">
        <input
          type="checkbox"
          checked={!!link.enabled}
          onChange={(e) => onChange({ enabled: e.target.checked })}
          className="rounded border-ink/20 text-primary focus:ring-primary"
        />
        Show in footer
      </label>
      {isCustom && (
        <button
          type="button"
          disabled={saving}
          onClick={onRemove}
          className="px-3 py-2 rounded-md bg-red-50 text-red-600 text-sm font-medium hover:bg-red-100 transition"
        >
          Remove
        </button>
      )}
    </div>
  );
}

export default function AdminSiteSettings() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingSocial, setSavingSocial] = useState(false);
  const [settings, setSettings] = useState({
    comingSoonBannerEnabled: false,
    maintenanceBannerEnabled: false,
  });
  const [socialLinks, setSocialLinks] = useState(DEFAULT_SOCIAL_LINKS);

  useEffect(() => {
    const init = async () => {
      try {
        const me = await adminMe();
        if (!me?.loggedIn) {
          navigate('/admin/login');
          return;
        }
        const data = await adminGetSiteSettings();
        setSettings({
          comingSoonBannerEnabled: !!data?.comingSoonBannerEnabled,
          maintenanceBannerEnabled: !!data?.maintenanceBannerEnabled,
        });
        setSocialLinks(mergeSocialLinks(data?.socialMediaLinks));
      } catch {
        navigate('/admin/login');
      } finally {
        setLoading(false);
      }
    };
    init();
  }, [navigate]);

  const updateSetting = async (key, nextValue) => {
    setSaving(true);
    try {
      const payload = key === 'comingSoonBannerEnabled'
        ? {
            comingSoonBannerEnabled: nextValue,
            maintenanceBannerEnabled: nextValue ? false : settings.maintenanceBannerEnabled,
          }
        : {
            maintenanceBannerEnabled: nextValue,
            comingSoonBannerEnabled: nextValue ? false : settings.comingSoonBannerEnabled,
          };
      const data = await adminUpdateSiteSettings(payload);
      setSettings({
        comingSoonBannerEnabled: !!data?.comingSoonBannerEnabled,
        maintenanceBannerEnabled: !!data?.maintenanceBannerEnabled,
      });
    } catch {
      alert('Failed to update setting');
    } finally {
      setSaving(false);
    }
  };

  const updateSocialLink = (index, patch) => {
    setSocialLinks((prev) => prev.map((link, i) => (i === index ? { ...link, ...patch } : link)));
  };

  const addCustomLink = () => {
    setSocialLinks((prev) => [
      ...prev,
      { platform: 'custom', label: 'Custom Link', url: '', enabled: true },
    ]);
  };

  const removeCustomLink = (index) => {
    setSocialLinks((prev) => prev.filter((_, i) => i !== index));
  };

  const saveSocialLinks = async () => {
    const invalid = socialLinks.find((l) => l.enabled && l.url && !/^https?:\/\//i.test(l.url.trim()));
    if (invalid) {
      alert('Please enter valid URLs starting with http:// or https://');
      return;
    }

    setSavingSocial(true);
    try {
      const data = await adminUpdateSiteSettings({
        socialMediaLinks: socialLinks.map((l) => ({
          platform: l.platform,
          label: l.label,
          url: l.url.trim(),
          enabled: !!l.enabled,
        })),
      });
      setSocialLinks(mergeSocialLinks(data?.socialMediaLinks));
    } catch {
      alert('Failed to save social media links');
    } finally {
      setSavingSocial(false);
    }
  };

  const standardLinks = socialLinks.filter((l) => l.platform !== 'custom');
  const customLinks = socialLinks
    .map((l, index) => ({ ...l, index }))
    .filter((l) => l.platform === 'custom');

  return (
    <AdminPage title="Site Settings" description="Manage banners and footer social links">

<div className="p-6 max-w-4xl mx-auto space-y-8">
          {loading ? (
            <AppLoadingScreen variant="section" />
          ) : (
            <>
              <section className="space-y-4">
                <div>
                  <h3 className="text-lg font-semibold text-ink">Site Banners</h3>
                  <p className="text-sm text-ink/70 mt-1">
                    When enabled, visitors see only the selected banner at full screen. Admin pages are not affected.
                    Only one banner can be active at a time.
                  </p>
                </div>

                <ToggleRow
                  label="Coming Soon Banner"
                  description="Shows the coming soon banner across the entire site."
                  imageSrc="/images/coming-soon-banner-new.png"
                  enabled={settings.comingSoonBannerEnabled}
                  saving={saving}
                  onToggle={() => updateSetting('comingSoonBannerEnabled', !settings.comingSoonBannerEnabled)}
                />

                <ToggleRow
                  label="Maintenance Banner"
                  description="Shows the down for maintenance banner across the entire site."
                  imageSrc="/images/down-banner.png"
                  enabled={settings.maintenanceBannerEnabled}
                  saving={saving}
                  onToggle={() => updateSetting('maintenanceBannerEnabled', !settings.maintenanceBannerEnabled)}
                />
              </section>

              <section className="space-y-4 pt-4 border-t border-ink/10">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-semibold text-ink">Social Media Links</h3>
                    <p className="text-sm text-ink/70 mt-1">
                      Add links for Facebook, Instagram, YouTube, and more. Enabled links appear in the footer.
                      TikTok is no longer supported.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addCustomLink}
                    className="px-4 py-2 rounded-md bg-ink/5 text-ink text-sm font-medium hover:bg-ink/10 transition"
                  >
                    + Add custom link
                  </button>
                </div>

                <div className="space-y-3">
                  {standardLinks.map((link) => {
                    const index = socialLinks.findIndex((l) => l.platform === link.platform);
                    return (
                      <SocialLinkRow
                        key={link.platform}
                        link={link}
                        saving={savingSocial}
                        onChange={(patch) => updateSocialLink(index, patch)}
                      />
                    );
                  })}

                  {customLinks.map((link) => (
                    <SocialLinkRow
                      key={`custom-${link.index}`}
                      link={link}
                      isCustom
                      saving={savingSocial}
                      onChange={(patch) => updateSocialLink(link.index, patch)}
                      onRemove={() => removeCustomLink(link.index)}
                    />
                  ))}
                </div>

                <div className="flex items-center justify-between gap-4 pt-2">
                  <p className="text-xs text-ink/60">
                    Supported platforms: {STANDARD_SOCIAL_PLATFORMS.map((p) => p.label).join(', ')}
                  </p>
                  <button
                    type="button"
                    disabled={savingSocial}
                    onClick={saveSocialLinks}
                    className="px-5 py-2 rounded-md bg-primary text-white text-sm font-semibold hover:bg-primary/90 transition disabled:opacity-60"
                  >
                    {savingSocial ? 'Saving…' : 'Save social links'}
                  </button>
                </div>
              </section>
            </>
          )}
        </div>
    </AdminPage>
  );
}
