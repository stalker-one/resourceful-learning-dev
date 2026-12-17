# Billing — Stripe Checkout and subscription state

How a plan is bought on the pricing page, and how the platform comes to believe the customer has
it. The partner-facing billing API, the Payment Element and automated payouts are not here; they
are #485 and #487.

## The flow

```
Pricing page                server                       Stripe
    │  POST /api/subscription/create-checkout-session
    ├──────────────────────────────▶ create a Customer (once)
    │                                create a Checkout Session ─────▶
    │  ◀── { url }
    ├── browser follows the url ───────────────────────────────────▶ Stripe-hosted page
    │                                                                 card entered there
    │  ◀── redirect to /subscription/success?session_id=…   ◀─────────┘
    │                               POST /api/stripe/webhook ◀──────── checkout.session.completed
    │                                 writes Subscription + User
```

Card details are entered on Stripe's own page. **Nothing in this repository sees, stores or logs a
card number**, which is what keeps the PCI obligation at its lightest tier. Do not add an endpoint
that accepts one.

### A stored customer id can go stale (#730)

The `Customer` is created once and its id kept on the `User`, but an id is only valid in the mode
and account it was made in. Switching the keys from test to live left every existing user holding
an id live mode had never heard of, and Checkout answered `No such customer` — which the generic
mapping showed as "Billing is not set up correctly", so the real cause was invisible.

So `ensureCustomer` in `legacy/utils/stripeClient.js` **checks a stored id before reusing it**: it
retrieves the customer, and on `resource_missing` (or a deleted one) creates a replacement and
persists the new id. Any other Stripe error is re-thrown — a network blip must not orphan a
customer. The replacement is logged as a warning, because it is normal exactly once per user after
a key change and suspicious at any other time.

The billing portal cannot do the same: it manages an id's existing subscriptions, and a fresh
customer has none. It checks the same way and answers "No subscription found" instead.

## The webhook is the source of truth, not the redirect

A customer who closes the tab before the success page has still paid, and the success page is a
redirect anyone can visit. So entitlement is written only by the webhook:

| Event | Effect |
|-------|--------|
| `checkout.session.completed` | creates or updates the `Subscription`, mirrors plan and expiry onto the `User`; records trial metadata when status is `trialing` |
| `customer.subscription.updated` | status, period, `cancelAtPeriodEnd`; trial → active converts, trial → cancelled expires |
| `customer.subscription.deleted` | status `cancelled`, access off |
| `customer.subscription.trial_will_end` | reminder email (~2–3 days before end) |
| `invoice.paid` | renewal: moves the period end forward, status `active`; converts an active trial |
| `invoice.payment_failed` | status `past_due`, access off |

## Free trials (#899)

Layered on the existing gates — no rewrite of Checkout, admin grants, or `SubscriptionGuard`.

- **Trial length** (#1305): **30 days**. `TRIAL_DAYS_DEFAULT` overrides it (code default 30, was
  7). The server owns the number: `GET /api/billing/trial` (public, `{ days }`) gives it to the
  client, and `useTrialDays()` in `components/premium/trial.ts` reads it once per page load, so the
  pricing cards, the trial banner, Unlock Premium, the welcome email and Stripe always agree. No
  screen hard-codes it.
- **Checkout**: subscription sessions get `subscription_data.trial_period_days` (default
  `TRIAL_DAYS_DEFAULT`, 30) unless `User.freeTrialClaimed` is already true. One trial per
  email. Teacher/school licences stay payment-mode and never get a trial.
- **Admin grant**: `PUT /api/admin/plans/users/:id` accepts `trialDays` of `7`, `14` or `30` (from
  `TRIAL_DAYS_OPTIONS`). That sets `subscriptionExpiresAt`, unlocks premium, and marks the trial
  claimed. `0` / omitted = no trial (open-ended or an explicit `expiresAt`).
- **Access**: Stripe `trialing` already grants access via the webhook; admin trials set
  `hasActiveSubscription` + expiry the same way a paid grant does. When the trial ends unpaid,
  access is revoked and an expiry email is sent (pricing link). Paying converts `trialStatus` to
  `converted` with no gap.
- **Mail**: reminder (~`TRIAL_REMINDER_DAYS_BEFORE` days early) and expiry, via the existing SMTP
  mailer. Admin trials are swept hourly in-process; Stripe trials also use `trial_will_end`.
- **User fields**: `freeTrialClaimed`, `trialStatus`, `trialStartedAt`, `trialEndsAt`,
  `trialDays`, `trialPlan`, `trialSource`, reminder/expiry sent-at stamps.
- **Where it is offered** (#1075): `client/src/components/premium/trial.ts` `trialOnOffer` —
  no active plan and `freeTrialClaimed` not true (signed-out visitors count as on offer). Two
  places use it, both linking to `/pricing?plan=full-access`:
  - The **Unlock Premium** page (`premium/UnlockPremium.tsx`, rendered by `SubscriptionGuard` for
    every paid route). It uses `/images/unlock-premium.png` as the background on desktop; on a phone
    the illustration is cropped from the same file above the feature card. It shows **Start Free
    Trial** and the *Try it free for 30 days* benefit only while a trial is on offer, and otherwise
    **Choose your plan** (or **Upgrade to Full Access** on a One Subject plan in another subject).
  - The **Try Premium Free for 30 Days** banner under the home hero (`premium/TrialBanner.tsx`,
    `/images/7-day-trial.png`). It renders nothing while loading, for subscribers and staff with
    access, and once the trial has been used.

`GET /api/subscription/verify-session` exists for the success page to show a friendly
confirmation. It is a read: it must never be the thing that grants access.

### Signature, always

The handler verifies the signature over the **raw** body before anything parses it — re-serialising
changes the bytes and the signature stops matching. Without `STRIPE_WEBHOOK_SECRET` we cannot tell
Stripe from anyone else, and a forged `checkout.session.completed` carrying a `userId` in its
metadata would hand out a paid plan for free. So a missing secret is tolerated only when
`NODE_ENV` is `development` or `test`, where the Stripe CLI forwards events; anywhere else the
request is refused with 503.

### Deliveries repeat

Delivery is at-least-once and Stripe retries anything that is not a 2xx, including the 500s a bug
produces — one payment can arrive many times. Each event id is claimed in `stripe_events` by an
atomic upsert before its handler runs, and the claim is released if the handler throws so the next
retry can still pick the event up. A swallowed payment event is worse than a repeated one.

## Pin the API version

`getStripe()` passes an explicit `apiVersion`, and that is not decoration. `new Stripe(key)` with
no version follows whatever the installed SDK pins, which moves with every major upgrade — and it
moved under us once. Stripe's 2025 "basil" releases took two fields off the objects this code
reads:

| Was | Is now |
|-----|--------|
| `subscription.current_period_start` / `_end` | per item: `subscription.items.data[].current_period_*` |
| `invoice.subscription` | `invoice.parent.subscription_details.subscription` |

The webhook went on reading the old places, got `undefined`, wrote `Invalid Date`, and threw — so
customers paid and were never granted anything, while renewals and failed payments silently did
nothing. `currentPeriod()` and `invoiceSubscriptionId()` in `legacy/utils/stripeClient.js` read
both shapes, and either returns `null` rather than a date made from nothing: a period end of 1970
would revoke a subscription that had just been paid for.

**When bumping the Stripe SDK**, read its changelog for field moves, update `STRIPE_API_VERSION`
deliberately, and run the billing tests — they cover both shapes precisely so this cannot regress
unnoticed.

## Plans

Prices live in Stripe; the ids are configuration, so changing a price is not a deployment.

| Plan | Includes |
|------|----------|
| `one-subject` | one subject's lessons, topics, quizzes and worksheets — `subscriptionSubject` says which |
| `full-access` | Maths and Science, GCSE resources, all Skill Quest, revision tools and AI quizzes |
| `family-access` | everything in Full Access, for up to 3 children |
| `insider` | everything, £1/month, **sold only to the team** — see below (#696) |

### Campaign discounts (#704)

**List prices on the page; a code at checkout.** Every Checkout session is created with
`allow_promotion_codes: true`, so Stripe shows its own "Add promotion code" field and validates
whatever the customer types. Nothing is applied automatically and the pricing page always quotes
the list price.

There is **no configuration in this repository** for a campaign. The promotion code lives only in
Stripe, and the dashboard owns which coupon it points at, the percentage, expiry, redemption
limits and first-time-customer-only — so starting or ending a campaign needs no deploy and no
env var. The `promo_…` object id is never needed; the customer types the short human code
beside it.

`allow_promotion_codes` is **mutually exclusive with `discounts`**: Stripe refuses a session that
both pre-applies a discount and invites a code. #697 pre-applied a coupon and showed a badge
derived from the same variable; that was replaced wholesale, so re-adding `discounts` without
removing this flag would break every checkout.

The pricing page also lists **teacher** and **school** one-time licences under those three cards (#523):

| Licence | Fee | Path |
|---------|-----|------|
| Individual teacher | £120 one-time (1 classroom, 30 students) | `/signup?role=teacher` — not Stripe Checkout |
| School (Pro Teacher) | £349 for 4 licences, £80 extra | `/for-schools` enquiry — not Stripe Checkout |

`priceIdFor` and `POST /api/subscription/create-checkout-session` still only accept the three family plans. Do not send `teacher-individual` or `school-pro-teacher` to Checkout until Stripe price IDs exist.

`User.canAccessSubject(subject)` is the server-side check for the one-subject scope.

## Configuration

Names only — values belong in the root `.env`, never here.

```
STRIPE_SECRET_KEY            unset disables billing: endpoints answer 503 rather than failing oddly
STRIPE_PUBLISHABLE_KEY
STRIPE_WEBHOOK_SECRET        required outside development, or the webhook refuses
STRIPE_PRICE_ONE_SUBJECT_MONTHLY / _YEARLY
STRIPE_PRICE_FULL_ACCESS_MONTHLY / _YEARLY
STRIPE_PRICE_FAMILY_ACCESS_MONTHLY / _YEARLY
CLIENT_URI                   where Checkout returns to; must be the public https origin in production
TRIAL_DAYS_DEFAULT           Trial length in days for Checkout, banners and emails (default 30)
TRIAL_DAYS_OPTIONS           Admin-selectable lengths, comma-separated (default 7,14,30)
TRIAL_REMINDER_DAYS_BEFORE   Days before end to send the reminder (default 2)
```

## Testing it

Stripe test mode plus the CLI, which also prints the signing secret to use locally:

```bash
stripe listen --forward-to localhost:5002/api/stripe/webhook
stripe trigger checkout.session.completed
```

Card `4242 4242 4242 4242` with any future expiry completes; `4000 0000 0000 0341` attaches but
fails on the first charge, which is how to exercise `invoice.payment_failed`.

After a test purchase the user should hold `hasActiveSubscription: true`, the right
`subscriptionPlan`, and a `subscriptionExpiresAt` that is a real future date — a missing or 1970
expiry means the period fields moved again.
