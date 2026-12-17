import type { BreakerState } from './types.js';

export type BreakerOptions = {
  /** Consecutive failures that open the circuit. */
  threshold: number;
  /** How long the circuit stays open before one trial request is let through (ms). */
  cooldownMs: number;
  now?: () => number;
};

/**
 * Circuit breaker for the engine: after `threshold` consecutive failures every call fails fast
 * with `ENGINE_UNAVAILABLE` for `cooldownMs`, then a single trial call decides whether the
 * engine is back. A hung engine therefore costs one timeout per cooldown, not one per request.
 */
export class CircuitBreaker {
  private failures = 0;
  private openedAt: number | null = null;
  private trialInFlight = false;
  private readonly now: () => number;

  constructor(private readonly options: BreakerOptions) {
    this.now = options.now ?? Date.now;
  }

  get state(): BreakerState {
    if (this.openedAt == null) return 'closed';
    return this.now() - this.openedAt >= this.options.cooldownMs ? 'half-open' : 'open';
  }

  get consecutiveFailures(): number {
    return this.failures;
  }

  /** True when a request may go out now; a half-open circuit admits exactly one trial at a time. */
  allow(): boolean {
    const state = this.state;
    if (state === 'closed') return true;
    if (state === 'half-open' && !this.trialInFlight) {
      this.trialInFlight = true;
      return true;
    }
    return false;
  }

  success(): void {
    this.failures = 0;
    this.openedAt = null;
    this.trialInFlight = false;
  }

  failure(): void {
    this.failures += 1;
    this.trialInFlight = false;
    if (this.openedAt != null || this.failures >= this.options.threshold) {
      // Re-open (and restart the cooldown) on a failed trial, or open for the first time.
      this.openedAt = this.now();
    }
  }

  reset(): void {
    this.success();
  }
}
