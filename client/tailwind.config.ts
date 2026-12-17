import type { Config } from 'tailwindcss';

type ColorArgs = { opacityValue?: string };

/**
 * Map a CSS token to a Tailwind colour. Tailwind calls this with `opacityValue` as a number string
 * for `bg-primary/50`, but as `var(--tw-bg-opacity)` for plain `bg-primary` — that case must not be
 * run through `Number()` (it produced `NaN%` and made every token-coloured utility transparent).
 */
function tokenColor(variable: string) {
  return ({ opacityValue }: ColorArgs) => {
    if (opacityValue === undefined || opacityValue === '1') return `var(${variable})`;
    const numeric = Number(opacityValue);
    const amount = Number.isFinite(numeric) ? `${numeric * 100}%` : `calc(${opacityValue} * 100%)`;
    return `color-mix(in srgb, var(${variable}) ${amount}, transparent)`;
  };
}

const config = {
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Poppins', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        accent: ['Caveat', 'ui-serif', 'cursive'],
      },
      fontSize: {
        display: ['var(--text-display)', { lineHeight: 'var(--leading-display)', fontWeight: '700' }],
        'display-md': ['var(--text-display-md)', { lineHeight: 'var(--leading-display)', fontWeight: '700' }],
        'display-sm': ['var(--text-display-sm)', { lineHeight: 'var(--leading-display)', fontWeight: '700' }],
        body: ['var(--text-body)', { lineHeight: 'var(--leading-body)' }],
        'body-sm': ['var(--text-body-sm)', { lineHeight: 'var(--leading-body)' }],
        caption: ['var(--text-caption)', { lineHeight: '1.4' }],
      },
      colors: {
        ink: {
          DEFAULT: tokenColor('--color-ink'),
          muted: tokenColor('--color-ink-muted'),
        },
        primary: {
          DEFAULT: tokenColor('--color-primary'),
          strong: tokenColor('--color-primary-strong'),
        },
        'brand-violet': {
          DEFAULT: tokenColor('--color-violet'),
          soft: tokenColor('--color-violet-soft'),
          wash: tokenColor('--color-violet-wash'),
        },
        secondary: tokenColor('--color-secondary'),
        mint: tokenColor('--color-mint'),
        lavender: tokenColor('--color-lavender'),
        milk: tokenColor('--color-milk'),
        surface: {
          DEFAULT: tokenColor('--color-surface'),
          muted: tokenColor('--color-surface-muted'),
          50: tokenColor('--color-blue-50'),
          100: tokenColor('--color-blue-100'),
        },
        success: tokenColor('--color-success'),
        warn: tokenColor('--color-warn'),
        danger: tokenColor('--color-danger'),
        border: {
          DEFAULT: tokenColor('--color-border'),
          strong: tokenColor('--color-border-strong'),
        },
        glass: {
          DEFAULT: tokenColor('--color-glass'),
          dark: tokenColor('--color-glass-dark'),
        },
        'on-primary': tokenColor('--color-on-primary'),
        'on-ink': tokenColor('--color-on-ink'),
        focus: tokenColor('--color-focus'),
      },
      borderRadius: {
        sm: 'var(--radius-sm)',
        md: 'var(--radius-md)',
        lg: 'var(--radius-lg)',
        xl: 'var(--radius-xl)',
        full: 'var(--radius-full)',
      },
      boxShadow: {
        card: 'var(--shadow-card)',
        'card-hover': 'var(--shadow-card-hover)',
        glow: 'var(--shadow-glow)',
        'glow-strong': 'var(--shadow-glow-strong)',
        glass: 'var(--shadow-glass)',
      },
      backgroundImage: {
        'brand-gradient': 'var(--gradient-brand)',
        'brand-gradient-soft': 'var(--gradient-brand-soft)',
        'brand-cta': 'var(--gradient-cta)',
      },
      spacing: {
        page: 'var(--space-page)',
      },
      zIndex: {
        base: 'var(--z-base)',
        raised: 'var(--z-raised)',
        dropdown: 'var(--z-dropdown)',
        sticky: 'var(--z-sticky)',
        nav: 'var(--z-nav)',
        modal: 'var(--z-modal)',
        toast: 'var(--z-toast)',
        max: 'var(--z-max)',
      },
      transitionDuration: {
        fast: 'var(--duration-fast)',
        base: 'var(--duration-base)',
        slow: 'var(--duration-slow)',
      },
      transitionTimingFunction: {
        standard: 'var(--ease-standard)',
        out: 'var(--ease-out)',
        in: 'var(--ease-in)',
      },
    },
  },
  plugins: [],
} as unknown as Config;

export default config;
