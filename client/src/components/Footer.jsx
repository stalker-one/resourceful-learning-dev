import React, { useEffect, useState } from 'react';
import { clearConsent } from '../core/consent';
import { Link } from 'react-router-dom';
import { 
  IoMailOutline,
  IoHeartOutline,
  IoCheckmarkCircleOutline,
  IoShieldCheckmarkOutline,
  IoRocketOutline,
  IoArrowForward,
  IoChatbubbleEllipsesOutline,
  IoBookOutline,
  IoStarOutline,
  IoChevronForward,
  IoCompassOutline,
  IoDocumentTextOutline,
  IoGameControllerOutline,
  IoLibraryOutline,
  IoPeopleOutline,
  IoSchoolOutline,
} from 'react-icons/io5';
import { getSiteSettings } from '../utils/api.js';
import { getActiveSocialLinks, SOCIAL_ICON_MAP, STANDARD_SOCIAL_PLATFORMS } from '../utils/socialMedia.js';
import { KEY_STAGE_IDS } from '../utils/keyStages.js';

const quickLinks = [
  { label: 'Early Years', href: `/packs?keyStage=${KEY_STAGE_IDS.eyfs}` },
  { label: 'KS1', href: `/packs?keyStage=${KEY_STAGE_IDS.ks1}` },
  { label: 'KS2', href: `/packs?keyStage=${KEY_STAGE_IDS.ks2}` },
  { label: 'KS3', href: `/packs?keyStage=${KEY_STAGE_IDS.ks3}` },
  { label: 'GCSE', href: `/packs?keyStage=${KEY_STAGE_IDS.gcse}` },
  { label: 'A Level', href: '/coming-soon', comingSoon: true },
];

/** The places the design points a reader at from the footer, each with its own mark (#326). */
const explore = [
  { label: 'Resources', href: '/resources', icon: IoLibraryOutline },
  { label: 'Skill Quest', href: '/skill-quest', icon: IoSchoolOutline },
  { label: 'Past Papers', href: '/past-papers', icon: IoDocumentTextOutline },
  { label: 'Tools & Games', href: '/tools', icon: IoGameControllerOutline },
  { label: 'For Parents & Schools', href: '/for-parents', icon: IoPeopleOutline },
];

function getSocialStyle(platform) {
  const def = STANDARD_SOCIAL_PLATFORMS.find((p) => p.platform === platform);
  return def?.gradient || 'from-slate-500 to-slate-700';
}

export default function Footer() {
  const [email, setEmail] = useState('');
  const [socialLinks, setSocialLinks] = useState([]);

  useEffect(() => {
    const load = async () => {
      try {
        const data = await getSiteSettings();
        setSocialLinks(getActiveSocialLinks(data?.socialMediaLinks));
      } catch {
        setSocialLinks([]);
      }
    };
    load();
  }, []);

  return (
    <footer className="relative overflow-hidden">
      {/* Background Image */}
      <div 
        className="absolute inset-0 bg-cover bg-center bg-no-repeat"
        style={{ backgroundImage: "url('/images/footer-bg.jpg')" }}
      />
      
      {/* Fallback gradient if image doesn't load */}
      <div className="absolute inset-0 bg-[#0a1628]" style={{ zIndex: -1 }} />
      
      {/* Decorative Elements */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {/* Stars */}
        <div className="absolute top-20 left-[10%] w-2 h-2 bg-green-400 rounded-full animate-pulse" />
        <div className="absolute top-32 left-[25%] w-1.5 h-1.5 bg-purple-400 rounded-full animate-pulse" style={{ animationDelay: '0.5s' }} />
        <div className="absolute top-16 left-[40%] w-1 h-1 bg-blue-400 rounded-full animate-pulse" style={{ animationDelay: '1s' }} />
        <div className="absolute top-40 left-[55%] w-1.5 h-1.5 bg-yellow-400 rounded-full animate-pulse" style={{ animationDelay: '0.3s' }} />
        <div className="absolute top-24 right-[30%] w-2 h-2 bg-green-400 rounded-full animate-pulse" style={{ animationDelay: '0.7s' }} />
        <div className="absolute top-36 right-[15%] w-1 h-1 bg-purple-400 rounded-full animate-pulse" style={{ animationDelay: '1.2s' }} />
      </div>

      {/* Main Footer Content */}
      {/* The artwork puts a reader and a stack of books down the left, so the content starts to
          the right of him on a wide screen and over him on a narrow one, where he is cropped out
          anyway (#326). */}
      <div className="relative z-10 max-w-6xl mx-auto px-4 lg:pl-48 xl:pl-56 pt-16 pb-8">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 lg:gap-12">
          
          {/* Brand + Support - 4 cols */}
          <div className="md:col-span-4">
            {/* Logo */}
            <div className="flex items-center gap-3 mb-4">
              <div className="relative">
                <img 
                  src="/logos/logo-new.png" 
                  alt="Resourceful Learning" 
                  className="w-16 h-16 object-contain drop-shadow-lg"
                />
              </div>
              <div>
                <h2 className="text-white text-lg tracking-tight">
                  RESOURCEFUL
                </h2>
                <p className="text-secondary text-sm -mt-0.5 flex items-center gap-1">LEARNING <IoStarOutline className="text-yellow-400 text-xs" aria-hidden /></p>
              </div>
            </div>
            
            <p className="font-['Caveat',cursive] text-secondary text-2xl leading-none mb-3">
              Small steps, big futures.
            </p>

            <p className="text-white/60 text-sm leading-relaxed mb-6 max-w-xs">
              Premium, curriculum-aligned resources and tutoring that help every learner achieve more.
            </p>

            {/* Need Help Box */}
            <div className="bg-white/5 backdrop-blur-sm border border-white/10 rounded-2xl p-4">
              <div className="flex items-center gap-2 mb-2">
                <IoChatbubbleEllipsesOutline className="text-mint text-lg" aria-hidden />
                <span className="text-white text-sm">Need Help?</span>
              </div>
              <p className="text-white/50 text-xs mb-3">Our team typically replies in under an hour.</p>
              <a 
                href="mailto:support@resourcefullearning.co.uk" 
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-transparent border border-secondary text-secondary text-sm hover:bg-secondary hover:text-ink transition-all"
              >
                Contact Support <IoArrowForward />
              </a>
            </div>
          </div>

          {/* Quick Links + Socials - 4 cols */}
          <div className="md:col-span-4">
            {/* Explore — the places the design points a reader at, each with its own mark. */}
            <div className="flex items-center gap-2 mb-4">
              <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center">
                <IoCompassOutline className="text-secondary text-lg" aria-hidden />
              </div>
              <h3 className="text-white">Explore</h3>
            </div>
            <ul className="mb-6 space-y-1">
              {explore.map(({ label, href, icon: Icon }) => (
                <li key={label}>
                  <Link
                    to={href}
                    className="group flex items-center gap-3 rounded-xl px-2 py-1.5 text-white/75 text-sm hover:bg-white/5 hover:text-white transition-colors"
                  >
                    <Icon className="text-secondary text-base shrink-0" aria-hidden />
                    <span className="flex-1">{label}</span>
                    <IoChevronForward className="text-xs opacity-0 group-hover:opacity-70 transition-opacity" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>

            {/* Quick Links */}
            <div className="flex items-center gap-2 mb-4">
              <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center">
                <IoBookOutline className="text-secondary text-lg" aria-hidden />
              </div>
              <h3 className="text-white">Quick Links</h3>
            </div>
            <div className="flex flex-wrap gap-2 mb-8">
              {quickLinks.map((link) => (
                link.comingSoon ? (
                  <Link
                    key={link.label}
                    to={link.href}
                    className="inline-flex items-center gap-1 px-4 py-1.5 rounded-full bg-white/5 border border-white/10 text-white/50 text-sm"
                  >
                    {link.label}
                    <span className="text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded-full bg-white/10 text-white/60">Soon</span>
                  </Link>
                ) : (
                  <Link 
                    key={link.label} 
                    to={link.href}
                    className="inline-flex items-center gap-1 px-4 py-1.5 rounded-full bg-white/5 border border-white/15 text-white/80 text-sm hover:bg-white/10 hover:border-white/25 transition-all"
                  >
                    {link.label} <IoArrowForward className="text-xs opacity-60" />
                  </Link>
                )
              ))}
            </div>

            {/* Connect With Us */}
            <h3 className="text-white mb-3">Connect With Us</h3>
            {socialLinks.length > 0 ? (
              <>
                <div className="flex items-center gap-3 mb-3 flex-wrap">
                  {socialLinks.map((link) => {
                    const Icon = SOCIAL_ICON_MAP[link.platform] || SOCIAL_ICON_MAP.custom;
                    return (
                      <a
                        key={`${link.platform}-${link.label}-${link.url}`}
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={link.label}
                        className={`w-10 h-10 rounded-full bg-gradient-to-br ${getSocialStyle(link.platform)} flex items-center justify-center text-white hover:scale-110 transition-transform shadow-lg`}
                      >
                        <Icon className="text-lg" />
                      </a>
                    );
                  })}
                </div>
                <p className="text-white/40 text-xs flex items-center gap-1">
                  Follow us for updates, tips & resources. <IoHeartOutline className="text-pink-400" />
                </p>
              </>
            ) : (
              <p className="text-white/40 text-xs">
                Social links will appear here once added in admin settings.
              </p>
            )}
          </div>

          {/* Newsletter - 4 cols */}
          <div className="md:col-span-4">
            <div className="flex items-center gap-2 mb-4">
              <IoMailOutline className="text-secondary text-2xl" />
              <h3 className="text-white">Newsletter</h3>
            </div>
            <p className="text-white/60 text-sm mb-4">
              Get free weekly resources, study tips and updates — no spam.
            </p>
            
            <div className="space-y-3">
              <div className="relative">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Your email address"
                  className="w-full px-4 py-3 pl-10 rounded-xl bg-white/5 border border-white/15 text-white placeholder:text-white/40 text-sm focus:outline-none focus:ring-2 focus:ring-secondary focus:border-transparent transition-all"
                />
                <IoMailOutline className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40" />
              </div>
              <button className="w-full flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-secondary text-ink text-sm font-semibold shadow-lg shadow-secondary/30 hover:shadow-secondary/50 hover:-translate-y-0.5 transition-all">
                Subscribe <IoArrowForward />
              </button>
            </div>
            
            <p className="text-white/40 text-xs mt-3 flex items-center gap-1">
              <IoShieldCheckmarkOutline className="text-mint" aria-hidden /> We respect your privacy. Unsubscribe anytime.
            </p>
          </div>
        </div>
      </div>

      {/* Bottom Bar */}
      <div className="relative z-10 border-t border-white/10">
        <div className="max-w-6xl mx-auto px-4 py-5">
            <div className="flex flex-col items-center justify-between gap-4 lg:flex-row">
            
            {/* Copyright */}
            <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center text-sm text-white/50 sm:justify-start">
              <span>© 2025</span>
              <span className="text-secondary">Resourceful Learning.</span>
              <span>All rights reserved.</span>
            </div>
            
            {/* Trust Badges */}
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 sm:gap-6">
              <div className="flex items-center gap-1.5 text-white/50 text-xs">
                <IoCheckmarkCircleOutline className="text-mint" aria-hidden />
                <span>Trusted by Learners</span>
              </div>
              <div className="flex items-center gap-1.5 text-white/50 text-xs">
                <IoCheckmarkCircleOutline className="text-mint" aria-hidden />
                <span>Curriculum Aligned</span>
              </div>
              <div className="flex items-center gap-1.5 text-white/50 text-xs">
                <IoRocketOutline className="text-secondary" aria-hidden />
                <span>Built for Success</span>
              </div>
            </div>
            
            {/* Legal Links */}
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm sm:gap-6">
              <Link to="/privacy" className="text-white/50 hover:text-white transition-colors">Privacy Policy</Link>
              <Link to="/terms" className="text-white/50 hover:text-white transition-colors">Terms of Service</Link>
              <a href="mailto:support@resourcefullearning.co.uk" className="text-white/50 hover:text-white transition-colors">Contact Us</a>
              {/* The analytics choice can always be changed (#591); this asks the banner again. */}
              <button
                type="button"
                onClick={() => { clearConsent(); window.location.reload(); }}
                className="text-white/50 hover:text-white transition-colors"
              >
                Cookie choices
              </button>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}

