/** The shapes `/api/billing` answers with (#780). Kept here so the page never guesses. */

/** How an account came to have a plan. Each one gets a different page. */
export type BillingSource =
  | 'stripe'
  | 'complimentary'
  | 'granted'
  | 'family'
  /** Holds a subscription id Stripe has never heard of — a key that changed account or mode. */
  | 'detached'
  | 'none';

export type Money = { amount: number | null; currency: string };

export type BillingDiscount = {
  percentOff: number | null;
  amountOff: number | null;
  name: string;
  /** null means it never expires, which is a thing to say out loud rather than leave blank. */
  validUntil: string | null;
};

export type BillingCard = {
  brand: string;
  last4: string;
  expMonth: number | null;
  expYear: number | null;
};

export type BillingOverview = {
  source: BillingSource;
  hasPlan: boolean;
  plan: string | null;
  planLabel: string;
  subject: string | null;
  status: string;
  interval: 'monthly' | 'yearly' | 'one-time' | null;
  autoRenew: boolean;
  /** Only a Stripe subscription this account owns may be changed from here. */
  manageable: boolean;
  startedAt: string | null;
  currentPeriodEnd: string | null;
  endsAt: string | null;
  cancelAtPeriodEnd: boolean;
  listPrice: Money;
  nextPayment: Money;
  discount: BillingDiscount | null;
  card: BillingCard | null;
  offerAvailable: boolean;
  offerPercentOff: number | null;
  /** The other interval this plan is sold on, when switching to it is possible. */
  altInterval: 'monthly' | 'yearly' | null;
  altPrice: Money | null;
  altSavingPct: number | null;
  /** Stripe could not be reached; this came from our mirror and may be a little behind. */
  stale: boolean;
  notice: string;
  /** Free trial (#899 / #901). Prefer these over detached "Not billed" copy when active. */
  trialStatus?: 'none' | 'active' | 'expired' | 'converted' | null;
  trialDays?: number | null;
  trialEndsAt?: string | null;
  trialSource?: 'admin' | 'stripe' | null;
};

export type BillingInvoice = {
  id: string;
  number: string;
  date: string | null;
  description: string;
  amount: number;
  currency: string;
  status: string;
  paid: boolean;
  hostedUrl: string | null;
  pdfUrl: string | null;
};
