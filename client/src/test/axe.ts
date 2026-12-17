import axe from 'axe-core';

const BLOCKING = new Set(['serious', 'critical']);

/** Fail on serious/critical WCAG violations; minor/moderate ones are reported by Lighthouse instead. */
export async function assertNoSeriousAxeViolations(container: HTMLElement): Promise<void> {
  const results = await axe.run(container, {
    // Colour contrast needs real layout and computed styles; jsdom has neither, Lighthouse covers it.
    rules: { 'color-contrast': { enabled: false } },
  });
  const blocking = results.violations.filter((violation) => BLOCKING.has(violation.impact ?? ''));
  if (blocking.length === 0) return;
  const detail = blocking
    .map((violation) => `${violation.id} (${violation.impact}): ${violation.help} [${violation.nodes.length} nodes]`)
    .join('\n');
  throw new Error(`Serious/critical axe violations:\n${detail}`);
}
