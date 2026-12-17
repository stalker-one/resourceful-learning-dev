import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { getSiteSettings } from '../utils/api.js';

const BANNERS = {
  maintenance: '/images/down-banner.png',
  comingSoon: '/images/coming-soon-banner-new.png',
};

function FullScreenBanner({ src, alt }) {
  return (
    <div className="fixed inset-0 z-[9999] h-screen w-screen overflow-hidden">
      <img
        src={src}
        alt={alt}
        className="h-full w-full object-cover object-center"
      />
    </div>
  );
}

export default function SiteBannerGate({ children }) {
  const location = useLocation();
  const [settings, setSettings] = useState(null);
  const isAdminRoute = location.pathname.startsWith('/admin');

  useEffect(() => {
    if (isAdminRoute) return;

    let cancelled = false;
    const load = async () => {
      try {
        const data = await getSiteSettings();
        if (!cancelled) setSettings(data);
      } catch {
        if (!cancelled) setSettings({ comingSoonBannerEnabled: false, maintenanceBannerEnabled: false });
      }
    };

    load();
    return () => { cancelled = true; };
  }, [isAdminRoute, location.pathname]);

  if (isAdminRoute) {
    return children;
  }

  if (settings === null) {
    return <div className="fixed inset-0 h-screen w-screen bg-[#2d1b69]" aria-hidden />;
  }

  if (settings.maintenanceBannerEnabled) {
    return <FullScreenBanner src={BANNERS.maintenance} alt="Down for maintenance" />;
  }

  if (settings.comingSoonBannerEnabled) {
    return <FullScreenBanner src={BANNERS.comingSoon} alt="Coming soon" />;
  }

  return children;
}
