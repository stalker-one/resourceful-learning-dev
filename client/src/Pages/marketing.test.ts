import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));

const MARKETING_FILES = [
  'About.tsx',
  'HowItWorks.tsx',
  'ForParents.tsx',
  'ForSchools.tsx',
  'Pricing.tsx',
  'PrivacyPolicy.tsx',
  'TermsAndConditions.tsx',
  path.join('..', 'components', 'LegalLayout.tsx'),
];

describe('marketing pages', () => {
  it('does not use inline style={{ on restyled pages', () => {
    for (const file of MARKETING_FILES) {
      const src = readFileSync(path.join(here, file), 'utf8');
      expect(src, file).not.toMatch(/style=\{\{/);
    }
  });
});
