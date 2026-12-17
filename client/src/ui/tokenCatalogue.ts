export type TokenKind =
  | 'color'
  | 'gradient'
  | 'radius'
  | 'shadow'
  | 'font'
  | 'text'
  | 'space'
  | 'z'
  | 'motion'
  | 'size';

export type TokenEntry = {
  name: string;
  kind: TokenKind;
  value: string;
};

export type TokenGroup = {
  id: string;
  title: string;
  description: string;
  tokens: TokenEntry[];
};

export const TOKEN_GROUPS: TokenGroup[] = [
  {
    id: 'color',
    title: 'Colour',
    description: 'Ink, brand blues, violet, surfaces, and status colours. Tailwind maps these as bg-*, text-*, and border-*.',
    tokens: [
      { name: '--color-ink', kind: 'color', value: '#0b1220' },
      { name: '--color-ink-muted', kind: 'color', value: '#475569' },
      { name: '--color-primary', kind: 'color', value: '#2f6bb3' },
      { name: '--color-primary-strong', kind: 'color', value: '#255a9c' },
      { name: '--color-violet', kind: 'color', value: '#6d5efc' },
      { name: '--color-violet-soft', kind: 'color', value: '#8b7cff' },
      { name: '--color-secondary', kind: 'color', value: '#f8d654' },
      { name: '--color-mint', kind: 'color', value: '#7bcfa4' },
      { name: '--color-lavender', kind: 'color', value: '#cab8ec' },
      { name: '--color-milk', kind: 'color', value: '#fbfbf8' },
      { name: '--color-surface', kind: 'color', value: '#ffffff' },
      { name: '--color-surface-muted', kind: 'color', value: '#f8fbff' },
      { name: '--color-blue-50', kind: 'color', value: '#eff6ff' },
      { name: '--color-blue-100', kind: 'color', value: '#dbeafe' },
      { name: '--color-success', kind: 'color', value: '#16a34a' },
      { name: '--color-warn', kind: 'color', value: '#d97706' },
      { name: '--color-danger', kind: 'color', value: '#dc2626' },
      { name: '--color-border', kind: 'color', value: '#d7e3f4' },
      { name: '--color-border-strong', kind: 'color', value: '#b8c9e0' },
      { name: '--color-glass', kind: 'color', value: 'rgba(255, 255, 255, 0.82)' },
      { name: '--color-glass-dark', kind: 'color', value: 'rgba(15, 23, 42, 0.72)' },
      { name: '--color-on-primary', kind: 'color', value: '#ffffff' },
      { name: '--color-on-ink', kind: 'color', value: '#ffffff' },
      { name: '--color-focus', kind: 'color', value: '#2f6bb3' },
      { name: '--color-violet-wash', kind: 'color', value: '#f3e8ff' },
      { name: '--color-hero-night', kind: 'color', value: '#0b1230' },
      { name: '--color-glow-sky', kind: 'color', value: '#38bdf8' },
      { name: '--color-glow-mint', kind: 'color', value: '#34d399' },
      { name: '--color-glow-violet', kind: 'color', value: '#c084fc' },
      { name: '--color-glow-amber', kind: 'color', value: '#fbbf24' },
      { name: '--color-banner-sky', kind: 'color', value: '#8ec8f0' },
      { name: '--color-teal', kind: 'color', value: '#0e9aa7' },
      { name: '--color-amber-wash', kind: 'color', value: '#fffbeb' },
      { name: '--color-amber-edge', kind: 'color', value: '#fde68a' },
    ],
  },
  {
    id: 'gradient',
    title: 'Gradients',
    description: 'Blue → violet brand gradient for titles and primary CTAs.',
    tokens: [
      { name: '--gradient-brand', kind: 'gradient', value: 'linear-gradient(90deg, var(--color-primary) 0%, var(--color-violet) 100%)' },
      { name: '--gradient-brand-soft', kind: 'gradient', value: 'linear-gradient(135deg, var(--color-blue-50) 0%, var(--color-violet-wash) 100%)' },
      { name: '--gradient-cta', kind: 'gradient', value: 'linear-gradient(90deg, var(--color-primary) 0%, var(--color-violet) 100%)' },
    ],
  },
  {
    id: 'radius',
    title: 'Radius',
    description: 'Mockup corners: md 12px, lg 16px, xl 24px.',
    tokens: [
      { name: '--radius-sm', kind: 'radius', value: '8px' },
      { name: '--radius-md', kind: 'radius', value: '12px' },
      { name: '--radius-lg', kind: 'radius', value: '16px' },
      { name: '--radius-xl', kind: 'radius', value: '24px' },
      { name: '--radius-full', kind: 'radius', value: '9999px' },
    ],
  },
  {
    id: 'shadow',
    title: 'Shadows',
    description: 'Soft card elevation and a primary glow for CTAs.',
    tokens: [
      { name: '--shadow-card', kind: 'shadow', value: '0 12px 40px color-mix(in srgb, var(--color-ink) 8%, transparent)' },
      { name: '--shadow-card-hover', kind: 'shadow', value: '0 18px 48px color-mix(in srgb, var(--color-ink) 12%, transparent)' },
      { name: '--shadow-glow', kind: 'shadow', value: '0 8px 24px color-mix(in srgb, var(--color-primary) 35%, transparent)' },
      { name: '--shadow-glow-strong', kind: 'shadow', value: '0 12px 32px color-mix(in srgb, var(--color-violet) 40%, transparent)' },
      { name: '--shadow-glass', kind: 'shadow', value: '0 20px 55px color-mix(in srgb, var(--color-primary) 18%, transparent)' },
    ],
  },
  {
    id: 'type',
    title: 'Typography',
    description: 'Poppins for UI, Caveat for handwritten accents. Display 48/40/32, body 16/14, caption 12.',
    tokens: [
      { name: '--font-sans', kind: 'font', value: "'Poppins', ui-sans-serif, system-ui, sans-serif" },
      { name: '--font-accent', kind: 'font', value: "'Caveat', ui-serif, cursive" },
      { name: '--text-display', kind: 'text', value: '3rem' },
      { name: '--text-display-md', kind: 'text', value: '2.5rem' },
      { name: '--text-display-sm', kind: 'text', value: '2rem' },
      { name: '--text-body', kind: 'text', value: '1rem' },
      { name: '--text-body-sm', kind: 'text', value: '0.875rem' },
      { name: '--text-caption', kind: 'text', value: '0.75rem' },
      { name: '--leading-display', kind: 'text', value: '1.1' },
      { name: '--leading-body', kind: 'text', value: '1.6' },
    ],
  },
  {
    id: 'space',
    title: 'Spacing',
    description: '4px grid plus a page gutter. Tailwind’s default spacing scale stays for layout.',
    tokens: [
      { name: '--space-1', kind: 'space', value: '0.25rem' },
      { name: '--space-2', kind: 'space', value: '0.5rem' },
      { name: '--space-3', kind: 'space', value: '0.75rem' },
      { name: '--space-4', kind: 'space', value: '1rem' },
      { name: '--space-5', kind: 'space', value: '1.5rem' },
      { name: '--space-6', kind: 'space', value: '2rem' },
      { name: '--space-7', kind: 'space', value: '3rem' },
      { name: '--space-8', kind: 'space', value: '4rem' },
      { name: '--space-page', kind: 'space', value: '1.5rem' },
    ],
  },
  {
    id: 'z',
    title: 'Z-index',
    description: 'Stacking scale for nav, overlays, and toasts.',
    tokens: [
      { name: '--z-base', kind: 'z', value: '0' },
      { name: '--z-raised', kind: 'z', value: '10' },
      { name: '--z-dropdown', kind: 'z', value: '20' },
      { name: '--z-sticky', kind: 'z', value: '30' },
      { name: '--z-nav', kind: 'z', value: '40' },
      { name: '--z-modal', kind: 'z', value: '50' },
      { name: '--z-toast', kind: 'z', value: '60' },
      { name: '--z-max', kind: 'z', value: '999' },
    ],
  },
  {
    id: 'motion',
    title: 'Motion',
    description: 'Durations collapse to 0ms when prefers-reduced-motion is set.',
    tokens: [
      { name: '--duration-fast', kind: 'motion', value: '150ms' },
      { name: '--duration-base', kind: 'motion', value: '300ms' },
      { name: '--duration-slow', kind: 'motion', value: '500ms' },
      { name: '--ease-standard', kind: 'motion', value: 'cubic-bezier(0.2, 0, 0, 1)' },
      { name: '--ease-out', kind: 'motion', value: 'cubic-bezier(0.16, 1, 0.3, 1)' },
      { name: '--ease-in', kind: 'motion', value: 'cubic-bezier(0.4, 0, 1, 1)' },
    ],
  },
  {
    id: 'size',
    title: 'Layout',
    description:
      'Navbar offset, and how wide a tool page may get. --site-nav-height aliases --size-nav for '
      + 'existing layout CSS; --size-page-max is the one measure every tool page shares.',
    tokens: [
      { name: '--size-nav', kind: 'size', value: '64px' },
      { name: '--site-nav-height', kind: 'size', value: 'var(--size-nav)' },
      { name: '--size-page-max', kind: 'size', value: '120rem' },
      { name: '--size-tool-banner', kind: 'size', value: '18.5rem' },
    ],
  },
];

export const TOKEN_NAMES = TOKEN_GROUPS.flatMap((group) => group.tokens.map((token) => token.name));

export function extractRootCustomProperties(css: string): string[] {
  const start = css.indexOf(':root');
  if (start < 0) {
    throw new Error('tokens.css is missing a :root block');
  }
  const open = css.indexOf('{', start);
  let depth = 0;
  let end = open;
  for (let index = open; index < css.length; index += 1) {
    const char = css[index];
    if (char === '{') depth += 1;
    if (char === '}') {
      depth -= 1;
      if (depth === 0) {
        end = index;
        break;
      }
    }
  }
  const body = css.slice(open + 1, end);
  return [...body.matchAll(/(--[a-z0-9-]+)\s*:/gi)].map((match) => match[1]);
}
