# Subscription & Billing — the page a customer controls their plan from

`/billing`, for every signed-in role. What a plan costs, when it renews, what has been paid, how
to stop it and how to start it again — without leaving the product.

`docs/tools/billing.md` is the other half of this: how a plan is **bought**, and how the webhook
writes entitlement. Nothing here writes entitlement.

## Five kinds of account, one page

A billing page that only understood a paying customer would show the other four a broken version
of somebody else's subscription. `GET /api/billing/overview` answers with a `source`, and the page
branches on that rather than on the person's role.

| `source` | Who | What they get |
|---|---|---|
| `stripe` | bought a plan themselves | everything: dates, price, discount, card, invoices, auto-renew, cancel |
| `complimentary` | on `COMPLIMENTARY_ACCESS_EMAILS` | "100% off", **No expiry**, £0.00, no payment method, nothing to cancel |
| `granted` | an admin gave them a plan (#598), or a one-time licence | plan and expiry, "managed for you", nothing to cancel |
| `family` | a child reading a parent's Family Access | what they have and until when, no controls at all |
| `detached` | holds a subscription id Stripe has never heard of | the plan and "this will not renew or be charged", no controls |
| `none` | no plan | the upgrade call to action for their role |

Only `stripe` sets `manageable: true`, and the toggle, the cancel button and the offer are all
drawn from that one field. A role never decides what is shown — the account does. A teacher who
bought Full Access gets the same controls a parent does.

## Deliberately outside the paywall

`/billing` is **not** behind `RequireSubscription`, and `billing-centre` has no `plans` entry in
the feature catalogue. The account that most needs this page is the one whose payment just
failed: putting the paywall in front of the means to pay would be a loop with no way out. It is
behind sign-in, and nothing else.

For the same reason `billing-centre` is in `SHIPPED_PAGE_FLAGS`. A production `FEATURES_ENABLED`
allowlist usually names tools only, and an allowlist that forgot billing would silently take away
cancelling and invoices from everybody.

## Stripe is read live, the mirror is the fallback

`overview` retrieves the subscription from Stripe on every load. Our Mongo `Subscription` row is
written by the webhook and is right nearly always, and "nearly" is not good enough for a page
whose promise is that you can trust what it says about your own money — a card changed an hour
ago, a discount applied this morning, a cancellation from another device.

When Stripe cannot be reached the mirror is served instead with `stale: true`, and the page says
so. A billing page that fails closed tells the customer nothing.

Both Stripe shapes are read defensively, the same way `legacy/utils/stripeClient.js` does, because
these fields have moved between API versions once already — see the API-version section of
`docs/tools/billing.md` before bumping the SDK.

## Nothing is taken from the request

Every route answers about the caller and nobody else. The subscription id and the customer id are
**looked up from the signed-in user's own rows**, never read from a body, query or header, so
there is no id a caller could swap for somebody else's. A `subscriptionId` in a request body is
ignored, and the test suite proves it.

The retention coupon is configuration for the same reason: a discount the browser could name is a
discount the browser could invent.

## Cancelling

| Step | What happens |
|---|---|
| **Cancel membership** | opens "Are you sure?", which states the date access actually stops |
| **Keep my membership** | nothing is sent |
| **Yes, cancel** | if a retention coupon is configured, the offer appears; otherwise it cancels now |
| **Apply my discount** | `POST /offer/accept` — coupon applied, pending cancellation cleared |
| **No thank you, cancel** | `POST /cancel` — and it never loops back to another offer |

Cancelling is `cancel_at_period_end`, never an immediate deletion: they paid for the period and
they keep it. That also makes it undoable right up to the last day, which is what **Renew now**
and the **Automatic renewal** toggle both do — the same `POST /auto-renew` with `enabled: true`.

The offer is shown **only after** they confirm. Dangling a discount in front of somebody who
clicked Cancel by accident is a dark pattern, and the confirmation is where intent is established.

## The API

| Route | Does |
|---|---|
| `GET /api/billing/overview` | the whole page's state, including `source` and `manageable` |
| `GET /api/billing/invoices?limit=` | paid history from Stripe, with hosted and PDF links |
| `POST /api/billing/auto-renew` `{enabled}` | renewal off (cancel at period end) or back on |
| `POST /api/billing/cancel` | the same thing, logged as the intent it is |
| `POST /api/billing/offer/accept` | apply the retention coupon and stay |

Invoices are never reconstructed from our mirror. An invoice is a financial record and a close
approximation of one is worse than a link to the real thing, so the amounts and the documents are
Stripe's own. An account that has never been charged is told exactly that.

## No card, anywhere

Card details are entered on Stripe's page and nowhere else. This module renders a brand and last
four and nothing more; there is no endpoint here that accepts a card number and none should be
added (`docs/tools/billing.md`).

## Configuration

Names only — values belong in the root `.env`.

```
STRIPE_RETENTION_COUPON   a Stripe coupon id offered to someone who clicks Cancel.
                          Unset means no offer is made and cancelling goes straight through.
```

The percentage is **not** configured here. It is read off the coupon in Stripe and cached for the
life of the process, because a second variable holding the same number is a copy that can disagree
with the real one — the trap #704 removed.

## Changing a plan

"Change plan" sends a parent to `/parent/subscription`, which is the family plan picker and
checkout, and everyone else to `/pricing`. Restarting a lapsed plan goes the same way: a
subscription Stripe has already ended cannot be resumed, it has to be bought again.

## `detached`: when Stripe says the subscription does not exist

Moving the Stripe keys between accounts or between test and live orphans **every id written under
the old key**. #730 repaired the customer half of that at checkout; the subscription half had
nothing to repair it, and the billing page is where it surfaces.

So `resource_missing` from Stripe is handled as its own case, separate from "Stripe is
unreachable":

| What happened | `source` | `stale` | What the page says |
|---|---|---|---|
| Stripe answered: no such subscription | `detached` | `false` | access is fine, nothing will be charged, nothing will renew |
| Could not reach Stripe at all | unchanged | `true` | these figures may be a moment behind |

Conflating the two would be a lie in both directions — "we could not reach our payment provider"
when we reached it and it answered, and a Cancel button that can only return 400. A detached
membership sets `manageable: false`, so the controls are not drawn at all.

Entitlement is untouched by this: they keep their access, because access is written by the webhook
onto the `User` and does not depend on the subscription still existing in Stripe.

## Monthly ↔ yearly

`POST /api/billing/interval` swaps the subscription item onto the other interval's price with
`proration_behavior: 'create_prorations'` — Stripe credits the unused part of the period and bills
the difference, rather than charging a fresh year on day three of a month already paid for.

The caller sends **only** `interval`. The price id comes from `priceIdFor(plan, interval)` and the
plan comes from our own `Subscription` row, so this can never become a way to choose a cheaper
price or a different plan. A plan with no configured price for the other interval (insider is
monthly-only) is answered 400 and the panel is never drawn.

The saving shown is worked out **over a year** — £15.99 × 12 against £159.99 is 17%, where
comparing a month to a year would claim 90%.

## What the page deliberately does not have

- **No card panel, and no card entry.** Card details belong on Stripe's page; this one never
  renders, stores or collects them.
- **No pause.** Stripe's `pause_collection` stops charging but does not stop access, and our
  entitlement comes from the `User` row rather than from Stripe — so a pause button as it stands
  would hand out free access. It needs an entitlement decision first, not just an endpoint.

## Choosing a plan: `/parent/subscription`

The picker and the control centre are two different jobs and now live in two different places.
`/billing` manages the plan you have; `/parent/subscription` chooses one.

The picker asks for the **billing period first** and then prices all three plans by it — One
Subject, Full Access and Family Access, the same three the pricing page sells. Asking which plan
before showing a price made a parent choose blind and discover the number afterwards.

It no longer replaces itself with a summary panel once a member is active. "Change plan" on
`/billing` is the link that lands here, and somebody upgrading from Full Access to Family Access
needs the cards exactly as much as a newcomer does — the old behaviour made that link a dead end
out to the Stripe portal. An active member sees their current plan summarised above the cards,
with a link back to `/billing` for managing it.

One Subject asks which subject on the card itself, because the server refuses it without one.

## Changing plan (#788)

`POST /api/billing/plan` `{ plan, billing, subject? }` swaps the price on the subscription they
already have, prorated, exactly as the interval switch does. **An existing member never goes
through Checkout again** — that creates a second subscription in Stripe and bills them twice,
which is why the picker used to refuse them outright and why "Change plan" went nowhere.

Entitlement follows without anything extra here: `handleSubscriptionUpdated` in the webhook copies
**our** `Subscription.plan` onto the `User`, so writing the new plan on the row is what turns an
upgrade into Family Access actually granting Family Access.

Where Stripe answers `resource_missing` there is nothing to swap, so the route answers **409
`NEEDS_CHECKOUT`** and the client falls through to Checkout. That is the correct path for a
`detached` membership whose subscription belongs to a Stripe key we no longer use.

As with the interval switch, the caller names a plan and a period and nothing else: the price id
is resolved from the environment, and the plan is checked against `SWAPPABLE_PLANS` — the one-time
teacher and school licences have no subscription to move.

## Where "manage my subscription" leads

Every one of these lands on `/billing`:

| From | Control |
|---|---|
| Settings (all four roles) | Subscription & Billing card |
| Account menu (all roles) | Subscription & Billing |
| Pricing page, while subscribed | **Manage** |
| School hub settings | **Manage school subscription** |
| After paying | **View your subscription** |
| Parent plan picker, while subscribed | **Manage billing and invoices** |

`/pricing` keeps the links that sell to somebody with **no** plan — the paywall upsells, the
worksheet allowance prompt and the marketing pages. Those are a different question from managing
one.
