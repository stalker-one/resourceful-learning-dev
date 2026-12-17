# Affiliate programme — apply, approve, share, count

Anyone can read the programme. Parents, teachers and schools can join it. An admin decides. An
approved affiliate gets a link and sees who joined through it.

It replaces the school-only referrals of #628 — see **One programme, not two** below for what
moved and what still works.

## Who sees what

| Audience | Route | Gets |
|---|---|---|
| Anybody with a link | `/a/:code` | the cookie set, then the sign-up form |
| Any signed-in account | `/affiliates` | the programme and the steps to join |
| Parent, teacher, school admin | `/affiliates` | the application form, then their dashboard |
| `platform_admin` | `/admin/affiliates` | every application, and one page per company |

**A student sees the programme too.** Hiding it from people who cannot join only means they never
learn it exists and never mention it to a parent — so the page is shown to everyone, and tells
whoever cannot apply who it is for. The rule that matters is enforced on the server: `apply`
refuses a role outside `ELIGIBLE_ROLES` with 403, and no application row is written.

`platform_admin` is deliberately **not** eligible. Admins approve affiliates; being one as well is
a conflict, not a perk.

## The page's layout

`/affiliates` opens on a hero ("Turn Your Recommendation into Rewards", with a laptop showing Skills
Quest drawn in CSS), then:

- three benefits;
- **Who Can Join?**: Students, Parents and Teachers. Students cannot apply themselves (`ELIGIBLE_ROLES`), so their card says how to take part through a parent or teacher;
- **How It Works**: the four `JOIN_STEPS`;
- the join area: the verify-email panel, the form, or the reason there isn't one;
- a call-to-action bar and four promises.

An approved affiliate sees the hero, then their link, numbers and people, with the marketing
sections hidden. The marketing styles live in `AffiliateProgramme.module.css`. Every affiliate page
is padded below the site's fixed navbar.

## One programme, not two (#810)

This **replaces** the school-only referrals of #628 rather than sitting beside them.

Running both meant two codes, two cookies and two collections, each enforcing "one referral per
account" with its own unique index — so a visitor carrying both cookies was recorded **twice**,
once for a school and once for a partner. Two features that exist to make a number trustworthy
could not both be trusted.

So there is one model with two kinds:

| `kind` | Who | How a code appears |
|---|---|---|
| `school` | a `school_admin` with a `SchoolOrg` | automatically, approved on sight, the first time they look |
| `partner` | a parent, teacher or school acting for itself | they apply, a person approves |

A school is not asked to apply — it already has a relationship with us — which is exactly how #628
behaved, kept intact while the storage underneath became shared.

`schoolId` is a **sparse unique** index with no default, and the missing default is the point: a
sparse index skips documents where the field is *absent*, not ones where it is `null`. With
`default: null` every partner would carry the same indexed value and the second to apply would be
refused as a duplicate school. This bit me while writing it, and it is the same class of problem
that made merging look risky in the first place.

### The old paths still work

| Old | Now |
|---|---|
| `/r/:code` | redirects to `/a/:code`, code intact |
| `/school/referrals` | redirects to `/affiliates` |
| `/admin/referrals` | redirects to `/admin/affiliates` |
| `rl_ref` cookie | still read at sign-up, resolved against the same codes |

A code is a string on a newsletter, a poster or a parent's phone. A merge must not strip the
meaning from paper already in the world, so the codes were carried across **unchanged**.

### Nothing to migrate

The school referrals of #628 were switched on but never used: `referralcodes` and
`schoolreferrals` both hold **zero documents** in the one database this platform has. No school
ever generated a code, so there is no data to carry across and no migration script to run.

The old collections are left in place, untouched and empty. If rows ever appear in them — from a
build rolled back and used — they can be copied across by hand; the codes would still be valid
because nothing about the code format changed.

## Approval is what creates a code

A pending or rejected application has **no code**, so there is no window in which an unapproved
affiliate is quietly attributing sign-ups. `decide('approved', …)` allocates one, and re-approving
a suspended affiliate **keeps the code they already had** — a link printed on a flyer in March has
to work in September.

| Status | Link resolves | Existing rows |
|---|---|---|
| `pending` | no code yet | — |
| `approved` | yes | counted |
| `suspended` | no | kept |
| `rejected` | no | kept |

A rejected applicant may apply again: the row is reset to `pending` and the old reason cleared,
because a rejection is usually "tell us more", not "never" — and the alternative is somebody
making a second account to get back in.

Every decision records who made it and why, and **the reason is shown back to the applicant** on
their own page. A refusal they cannot read is a support ticket waiting to happen.

## Attribution, and the three rules

Last touch wins for 30 days. The code is stamped on the account at sign-up, once, and a referral
is never re-pointed at a second affiliate.

**A sign-up is never refused over attribution.** An unknown code, a suspended affiliate, or a
throw inside this module records nothing and the registration carries on — the account matters
more than the marketing. The hook in `modules/auth` is wrapped accordingly.

Nobody is paid here, so the only thing worth protecting is whether the number means anything — and
the person best placed to game it is the affiliate. Each of the three things they would actually
try is **held for a human**, never silently counted and never silently dropped:

| What | Held because |
|---|---|
| Signing up through their own link | `affiliateUserId === userId` |
| A second mailbox of their own | `mailbox()` strips plus-tags and Gmail dots before comparing |
| A burst of accounts from one machine | more than 3 from one `sourceHash` in 60 minutes |

`sourceHash` is an HMAC of the sign-up address keyed on `JWT_SECRET`: enough to notice a burst,
useless to anybody who reads the database. The address itself is never stored.

`verified` is the honest half of the count — an account that confirmed its email — and is shown
beside the raw total rather than instead of it.

## What an affiliate may see

Name, role, join date, verified, status. **Never an email address.** Following a link is not
consent to appear on somebody's contact list, which is the rule the school referrals already set.
An affiliate sees only their own rows; the admin sees every row with the company that claimed it.

Held rows are shown to the affiliate *with the reason*, because somebody who cannot see why their
number is lower than they expected will simply assume we are wrong.

The admin does get the applicant's own address — they have to be able to reply to them.

## The API

| Route | Who | Does |
|---|---|---|
| `GET /api/affiliates/resolve/:code` | anyone | sets the cookie; answers `{ok}` and nothing else |
| `GET /api/affiliates/me` | signed in | eligibility, their application, totals, referrals |
| `POST /api/affiliates/apply` | eligible roles | apply, or re-apply after a rejection |
| `GET /api/affiliates/admin` | admin | every application, filterable by status |
| `GET /api/affiliates/admin/:id` | admin | one company, its totals and its people |
| `POST /api/affiliates/admin/:id/decision` | admin | approve, reject or suspend, with a reason |
| `GET /api/affiliates/admin/referrals/all` | admin | everyone referred, across every affiliate |
| `POST /api/affiliates/admin/referrals/:id/review` | admin | count or reject a held row |

`/admin/referrals/all` is declared **before** `/admin/:id`: Express matches in order, and
`referrals` would otherwise be read as an id.

## Configuration

Flag `affiliates`, **on by default and in `SHIPPED_PAGE_FLAGS`** (#843), so a `FEATURES_ENABLED`
allowlist that names tools cannot take it away — which is exactly what happened on production, where
every signed-in account saw Coming Soon. Naming it in `FEATURES_ENABLED` is harmless but no longer
necessary. The retired `referrals` flag no longer exists — drop it when you touch that line, or it is
a key the catalogue does not recognise.

No environment variables beyond that — there is nothing to configure,
because there is **no money in this programme**. No commission, no payout, no balance. Paying for
referrals is a separate decision with tax and contract questions attached, and none of this code
assumes it.

## Only a verified address can register (#814)

Registering a company needs a confirmed email. An affiliate's address is the one we contact them
on **and** the one the anti-gaming rules compare against — `mailbox()` catches a second mailbox of
the affiliate's own — so an address nobody has proved they own weakens both at once.

`POST /api/affiliates/apply` answers **403 `EMAIL_NOT_VERIFIED`**. The page hiding the form is
presentation; this is the control, and anybody reading the network tab hits it.

What an unverified account still gets:

| | |
|---|---|
| The programme page | yes — the same four steps everyone sees |
| The account-menu entry | yes, badged **Unverified** |
| The application form | replaced by "Confirm your email first" and a **Send me the link** button |
| An existing approved membership | untouched — this gates registering, not a membership |

Hiding the programme from unverified accounts would mean they never learn it exists; greying the
menu item out with no explanation would be worse than either.

### The nudge after signing in

Any role that signs in unverified sees a dismissible prompt once per session: **Send me the
link**, **Skip for now**, and a **Do not ask me again** checkbox. Nothing in the product is
withheld behind it except registering a company, so a modal that could not be dismissed would be a
wall in front of a learner who only wants to open a quiz.

The two answers mean different things and are stored differently: "skip for now" in
`sessionStorage`, "do not ask me again" in `localStorage`. Both live in the browser rather than on
the account, because this is a preference about being interrupted rather than a fact about the
user. It resets on a new device, which is the right way round — seeing the nudge once on a new
machine is a smaller harm than never seeing it.

### Sending the mail

`core/mailer` over nodemailer, from `EMAIL_ENABLED`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`,
`SMTP_PASSWORD` and `EMAIL_FROM`. The rule the rest of the code depends on: **nothing ever
pretends to have sent**. Disabled, misconfigured, or a failed send all answer `false` and write a
line in the log, and `/auth/verify/request` turns that into a 502 rather than a 202 — a 202 for a
mail that never left is how a verified count stops meaning anything.

The token travels in the link and nowhere else: not in the response, not in the log. Only its
sha256 is stored, with a 48-hour life. Confirming also fires the affiliate `markVerified`, which
is what moves a referred account from Joined to Verified.

Addresses are redacted in the log to `***@domain` — support needs to tell a whole domain failing
from a typo; nobody needs a list of customer addresses in the log files.

**Which mailbox (#871):** the company's own SMTP, `mail.resourcefullearning.co.uk` on port **465**
(implicit TLS — `createMailer` turns `secure` on for that port by itself), signing in as
`forms@resourcefullearning.co.uk`. `EMAIL_FROM` is that same address: the server sends as the
account it signs in as, and an invented `noreply@` is rewritten or rejected. The password lives in
`.env` on the box and nowhere else.

**How it looks:** every email goes through `renderEmail` in `core/mailer/template.ts` — logo, the
brand colours from `client/src/ui/tokens.css`, a heading, paragraphs and at most one button. It
returns the HTML and the matching plain text together, so the two cannot drift and nothing ships
HTML-only. Tables and inline styles, because Gmail drops `<style>` from the head and Outlook
renders through Word; that is deliberate, and the opposite of the client's rule.
