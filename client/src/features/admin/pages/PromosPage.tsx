// @ts-nocheck
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AdminPage } from '../../../ui/layout/AdminPage';
import {
  adminMe,
  adminGetPromos,
  adminCreatePromo,
  adminUpdatePromo,
  adminDeletePromo,
  adminTogglePromoActive,
  adminFetchYouTubeMetadata,
} from '../../../utils/api.js';

const EMPTY_AD = {
  videoUrl: '',
  title: '',
  description: '',
  ctaText: '',
  ctaUrl: '',
  secondaryCtaText: '',
  secondaryCtaUrl: '',
  badge: 'Ad',
};

const DEFAULT_FORM = {
  slug: 'packs-collections',
  isActive: true,
  ads: [{ ...EMPTY_AD }, { ...EMPTY_AD }, { ...EMPTY_AD }],
};

function promoToForm(promo) {
  const ads = [{ ...EMPTY_AD }, { ...EMPTY_AD }, { ...EMPTY_AD }];
  if (Array.isArray(promo?.ads) && promo.ads.length > 0) {
    promo.ads.slice(0, 3).forEach((ad, index) => {
      ads[index] = { ...EMPTY_AD, ...ad, badge: ad.badge || 'Ad' };
    });
  } else if (promo?.videoUrl) {
    ads[0] = {
      ...EMPTY_AD,
      title: promo.title || '',
      description: promo.description || '',
      videoUrl: promo.videoUrl || '',
      ctaText: promo.ctaText || '',
      ctaUrl: promo.ctaUrl || '',
      secondaryCtaText: promo.secondaryCtaText || '',
      secondaryCtaUrl: promo.secondaryCtaUrl || '',
      badge: promo.badge || 'Ad',
    };
  }

  return {
    slug: promo?.slug || 'packs-collections',
    isActive: promo?.isActive !== false,
    ads,
  };
}

export default function AdminPromos() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [promos, setPromos] = useState([]);
  const [editingId, setEditingId] = useState('');
  const [form, setForm] = useState(DEFAULT_FORM);
  const [titleLoading, setTitleLoading] = useState({});

  useEffect(() => {
    const init = async () => {
      try {
        const me = await adminMe();
        if (!me?.loggedIn) {
          navigate('/admin/login');
          return;
        }
        await loadPromos();
      } catch {
        navigate('/admin/login');
      }
    };
    init();
  }, []);

  const loadPromos = async () => {
    setLoading(true);
    try {
      const list = await adminGetPromos();
      setPromos(Array.isArray(list) ? list : []);
      const packsPromo = (list || []).find((p) => p.slug === 'packs-collections');
      if (packsPromo) {
        setEditingId(packsPromo._id);
        setForm(promoToForm(packsPromo));
      }
    } catch {
      // ignore for now
    } finally {
      setLoading(false);
    }
  };

  const updateAd = (index, patch) => {
    setForm((prev) => {
      const ads = [...prev.ads];
      ads[index] = { ...ads[index], ...patch };
      return { ...prev, ads };
    });
  };

  const fetchTitleForAd = async (index, url) => {
    const trimmed = String(url || '').trim();
    if (!trimmed) {
      updateAd(index, { title: '' });
      return;
    }

    setTitleLoading((prev) => ({ ...prev, [index]: true }));
    try {
      const data = await adminFetchYouTubeMetadata(trimmed);
      if (data?.title) {
        updateAd(index, { title: data.title });
      }
    } catch {
      // keep existing title if fetch fails
    } finally {
      setTitleLoading((prev) => ({ ...prev, [index]: false }));
    }
  };

  const handleVideoUrlChange = (index, videoUrl) => {
    updateAd(index, { videoUrl, title: '' });
  };

  const handleVideoUrlBlur = (index, videoUrl) => {
    fetchTitleForAd(index, videoUrl);
  };

  const save = async (e) => {
    e.preventDefault();
    try {
      const payload = { ...form };
      let res;
      if (editingId) {
        res = await adminUpdatePromo(editingId, payload);
      } else {
        res = await adminCreatePromo(payload);
        setEditingId(res?._id || '');
      }
      await loadPromos();
      alert('Saved');
    } catch {
      alert('Save failed');
    }
  };

  const handleDelete = async () => {
    if (!editingId) return;
    if (!confirm('Delete this promo?')) return;
    try {
      await adminDeletePromo(editingId);
      setEditingId('');
      setForm(DEFAULT_FORM);
      await loadPromos();
    } catch {
      alert('Delete failed');
    }
  };

  const toggleActive = async () => {
    try {
      if (!editingId) return;
      await adminTogglePromoActive(editingId, !form.isActive);
      setForm({ ...form, isActive: !form.isActive });
      await loadPromos();
    } catch {
      alert('Toggle failed');
    }
  };

  const activeAdCount = form.ads.filter((ad) => ad.videoUrl.trim()).length;

  return (
    <AdminPage title="Promotions" description="Manage up to 3 YouTube video ads on the Packs page carousel">

<div className="p-6 max-w-6xl mx-auto">
          <form onSubmit={save} className="bg-white border rounded-xl shadow p-6 space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium">Slug</label>
                <input
                  className="p-2 border w-full rounded"
                  value={form.slug}
                  onChange={(e) => setForm({ ...form, slug: e.target.value })}
                />
                <p className="text-xs text-ink/60 mt-1">Use &quot;packs-collections&quot; for the Packs page promo carousel.</p>
              </div>
              <div className="flex items-center gap-3 mt-6 md:mt-7">
                <label className="inline-flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                  />
                  Active
                </label>
                {editingId && (
                  <button type="button" onClick={toggleActive} className="px-3 py-2 rounded bg-ink/10 text-sm">
                    Toggle Now
                  </button>
                )}
              </div>
            </div>

            <div className="rounded-lg border border-sky-100 bg-sky-50/60 px-4 py-3 text-sm text-sky-900">
              Add up to <strong>3 YouTube videos</strong>. Paste a URL and the title is fetched automatically from YouTube — no need to type it manually.
            </div>

            <div className="space-y-4">
              {form.ads.map((ad, index) => (
                <div key={index} className="border rounded-xl p-4 space-y-3 bg-ink/[0.02]">
                  <div className="flex items-center justify-between gap-3">
                    <h4 className="font-semibold text-ink">Video ad {index + 1}</h4>
                    {titleLoading[index] && (
                      <span className="text-xs text-ink/50">Fetching title…</span>
                    )}
                  </div>

                  <div>
                    <label className="text-sm font-medium">YouTube URL</label>
                    <input
                      className="p-2 border w-full rounded"
                      value={ad.videoUrl}
                      onChange={(e) => handleVideoUrlChange(index, e.target.value)}
                      onBlur={(e) => handleVideoUrlBlur(index, e.target.value)}
                      placeholder="https://www.youtube.com/watch?v=... or youtu.be/..."
                    />
                  </div>

                  <div>
                    <label className="text-sm font-medium">Title</label>
                    <input
                      className="p-2 border w-full rounded bg-slate-50 text-ink/80"
                      value={ad.title}
                      readOnly
                      placeholder="Auto-filled from YouTube when you paste a URL"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="text-sm font-medium">Badge</label>
                      <input
                        className="p-2 border w-full rounded"
                        value={ad.badge}
                        onChange={(e) => updateAd(index, { badge: e.target.value })}
                        placeholder="Ad"
                      />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Description</label>
                      <input
                        className="p-2 border w-full rounded"
                        value={ad.description}
                        onChange={(e) => updateAd(index, { description: e.target.value })}
                        placeholder="Optional short description"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="text-sm font-medium">CTA Text</label>
                      <input
                        className="p-2 border w-full rounded"
                        value={ad.ctaText}
                        onChange={(e) => updateAd(index, { ctaText: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="text-sm font-medium">CTA URL</label>
                      <input
                        className="p-2 border w-full rounded"
                        value={ad.ctaUrl}
                        onChange={(e) => updateAd(index, { ctaUrl: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="text-sm font-medium">Secondary CTA Text</label>
                      <input
                        className="p-2 border w-full rounded"
                        value={ad.secondaryCtaText}
                        onChange={(e) => updateAd(index, { secondaryCtaText: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Secondary CTA URL</label>
                      <input
                        className="p-2 border w-full rounded"
                        value={ad.secondaryCtaUrl}
                        onChange={(e) => updateAd(index, { secondaryCtaUrl: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button type="submit" className="px-4 py-2 rounded bg-blue-600 text-white">
                {editingId ? 'Update Promo' : 'Create Promo'}
              </button>
              {editingId && (
                <button type="button" onClick={handleDelete} className="px-4 py-2 rounded bg-red-600 text-white">
                  Delete
                </button>
              )}
              <span className="text-sm text-ink/60">
                {activeAdCount} of 3 videos configured
                {loading ? ' · Loading…' : ''}
              </span>
            </div>
          </form>

          <section className="mt-6">
            <h3 className="text-lg font-semibold mb-2">Existing Promos</h3>
            <div className="overflow-auto border rounded">
              <table className="min-w-full text-sm">
                <thead className="bg-ink/5">
                  <tr>
                    <th className="text-left p-2">Slug</th>
                    <th className="text-left p-2">Videos</th>
                    <th className="text-left p-2">Active</th>
                    <th className="text-left p-2">Updated</th>
                    <th className="text-left p-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {(promos || []).map((p) => {
                    const videoCount = Array.isArray(p.ads) && p.ads.length
                      ? p.ads.filter((ad) => ad.videoUrl).length
                      : (p.videoUrl ? 1 : 0);
                    return (
                      <tr key={p._id} className="border-t">
                        <td className="p-2">{p.slug}</td>
                        <td className="p-2">{videoCount}</td>
                        <td className="p-2">{p.isActive ? 'Yes' : 'No'}</td>
                        <td className="p-2">{new Date(p.updatedAt).toLocaleString()}</td>
                        <td className="p-2 flex items-center gap-2">
                          <button
                            type="button"
                            className="px-3 py-1 rounded bg-ink/10"
                            onClick={() => {
                              setEditingId(p._id);
                              setForm(promoToForm(p));
                            }}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="px-3 py-1 rounded bg-ink/10"
                            onClick={async () => {
                              await adminTogglePromoActive(p._id, !p.isActive);
                              await loadPromos();
                            }}
                          >
                            Toggle
                          </button>
                          <button
                            type="button"
                            className="px-3 py-1 rounded bg-red-600 text-white"
                            onClick={async () => {
                              await adminDeletePromo(p._id);
                              await loadPromos();
                            }}
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
    </AdminPage>
  );
}
