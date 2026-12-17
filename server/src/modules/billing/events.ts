/**
 * Remembering which Stripe events we have already acted on.
 *
 * Stripe delivery is at-least-once and it retries anything that does not answer 2xx — including
 * the 500s a bug produces, which is how one payment can arrive five times. So the handlers have
 * to be safe to run twice on the same event.
 *
 * A unique index does the work. The first delivery inserts the row and processes the event; a
 * repeat cannot insert, and is answered without doing anything. If processing throws, the claim
 * is released again so Stripe's next retry can still pick the event up — otherwise a transient
 * failure would swallow the event permanently, which is the worse of the two mistakes.
 */

import mongoose, { Schema, type Model } from 'mongoose';

export type StripeEventAttrs = {
  /** Stripe's own `evt_…` id: the thing that is stable across retries. */
  eventId: string;
  type: string;
  createdAt: Date;
};

const StripeEventSchema = new Schema<StripeEventAttrs>(
  {
    eventId: { type: String, required: true, unique: true },
    type: { type: String, required: true },
    // Set explicitly rather than by `timestamps`, which would also add it to `$setOnInsert`
    // below and make Mongo refuse the update for writing the same path twice.
    createdAt: { type: Date, default: Date.now },
  },
  { collection: 'stripe_events' },
);
// Stripe gives up retrying long before this; the rows are only useful while it might not have.
StripeEventSchema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

export const StripeEvent: Model<StripeEventAttrs> =
  (mongoose.models.StripeEvent as Model<StripeEventAttrs> | undefined) ??
  mongoose.model<StripeEventAttrs>('StripeEvent', StripeEventSchema);

/** Mongo's duplicate-key error, which is how a repeat delivery announces itself. */
const DUPLICATE_KEY = 11000;

/**
 * True when this delivery is the first for `eventId`; false when it is a repeat.
 *
 * An upsert settles it in one atomic operation, so two deliveries racing each other cannot both
 * be told they won. Doing it with `create` and catching the duplicate-key error would instead
 * depend on the unique index having finished building — which it has not in the first moments
 * after a deploy, exactly when a queue of retried events arrives.
 */
export async function claimEvent(eventId: string, type: string): Promise<boolean> {
  try {
    const result = await StripeEvent.updateOne(
      { eventId },
      { $setOnInsert: { eventId, type, createdAt: new Date() } },
      { upsert: true },
    );
    return result.upsertedCount === 1;
  } catch (error) {
    // Two upserts can still collide once the unique index exists; losing that race is a repeat.
    if ((error as { code?: number }).code === DUPLICATE_KEY) return false;
    throw error;
  }
}

/** Give the claim back, so a handler that failed can be retried by Stripe. */
export async function releaseEvent(eventId: string): Promise<void> {
  await StripeEvent.deleteOne({ eventId });
}
