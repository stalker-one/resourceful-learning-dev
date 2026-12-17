import { describe, expect, it } from 'vitest';
import config from '../../tailwind.config';

type ColorFn = (args: { opacityValue?: string }) => string;

const colors = (config.theme?.extend?.colors ?? {}) as unknown as Record<string, ColorFn | Record<string, ColorFn>>;
const primary = (colors.primary as Record<string, ColorFn>).DEFAULT;

describe('tailwind token colours', () => {
  it('resolves plain utilities to the token itself', () => {
    expect(primary({})).toBe('var(--color-primary)');
    expect(primary({ opacityValue: '1' })).toBe('var(--color-primary)');
  });

  it('keeps the runtime opacity variable Tailwind passes for bg-* / text-* utilities', () => {
    // Tailwind hands over `var(--tw-bg-opacity)` here; running it through Number() gave `NaN%`.
    const css = primary({ opacityValue: 'var(--tw-bg-opacity)' });
    expect(css).toBe('color-mix(in srgb, var(--color-primary) calc(var(--tw-bg-opacity) * 100%), transparent)');
    expect(css).not.toContain('NaN');
  });

  it('applies numeric modifiers such as bg-primary/50', () => {
    expect(primary({ opacityValue: '0.5' })).toBe('color-mix(in srgb, var(--color-primary) 50%, transparent)');
  });
});
