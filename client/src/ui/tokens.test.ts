import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { contrastRatio } from './contrast';
import { extractRootCustomProperties, TOKEN_GROUPS, TOKEN_NAMES } from './tokenCatalogue';

const here = path.dirname(fileURLToPath(import.meta.url));
const tokensCss = readFileSync(path.join(here, 'tokens.css'), 'utf8');

describe('design tokens', () => {
  it('catalogues every :root custom property', () => {
    const declared = extractRootCustomProperties(tokensCss);
    expect(declared.sort()).toEqual([...TOKEN_NAMES].sort());
  });

  it('keeps catalogue values in tokens.css', () => {
    for (const group of TOKEN_GROUPS) {
      for (const token of group.tokens) {
        expect(tokensCss).toContain(`${token.name}:`);
        if (!token.value.startsWith('var(') && !token.value.includes('color-mix') && !token.value.includes('linear-gradient')) {
          expect(tokensCss).toContain(token.value);
        }
      }
    }
  });

  it('scaffolds a dark theme block', () => {
    expect(tokensCss).toContain('[data-theme="dark"]');
  });
});

describe('token contrast', () => {
  const hex = (name: string): string => {
    const match = tokensCss.match(new RegExp(`${name}: *(#[0-9a-fA-F]{6})`));
    if (!match) throw new Error(`${name} is not a plain hex token`);
    return match[1]!;
  };

  it('meets WCAG body contrast (≥ 4.5:1) for ink on milk and white on primary', () => {
    expect(contrastRatio(hex('--color-ink'), hex('--color-milk'))).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(hex('--color-on-primary'), hex('--color-primary'))).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(hex('--color-primary'), hex('--color-milk'))).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(hex('--color-on-primary'), hex('--color-primary-strong'))).toBeGreaterThanOrEqual(4.5);
  });

  it('meets WCAG large/UI contrast (≥ 3:1) for ink on accent surfaces', () => {
    expect(contrastRatio(hex('--color-ink'), hex('--color-secondary'))).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(hex('--color-ink'), hex('--color-mint'))).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(hex('--color-ink'), hex('--color-lavender'))).toBeGreaterThanOrEqual(3);
  });
});
