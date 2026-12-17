/** The shapes `/api/affiliates` answers with (#808). */

export type AffiliateStatus = 'pending' | 'approved' | 'rejected' | 'suspended';

export type AffiliateApplication = {
  id: string;
  /** A school never applied: it joins automatically and is approved on sight (#810). */
  kind: 'school' | 'partner';
  status: AffiliateStatus;
  companyName: string;
  contactName: string;
  contactEmail: string;
  website: string;
  country: string;
  audience: string;
  audienceSize: string;
  /** Only ever set once approved — an unapproved affiliate has nothing to hand out. */
  code: string | null;
  decisionReason: string;
  decidedAt: string | null;
  appliedAt: string | null;
};

export type AffiliateTotals = {
  joined: number;
  verified: number;
  held: number;
  rejected: number;
};

/** One person who joined through a link. Deliberately no email address. */
export type AffiliateReferral = {
  id: string;
  name: string;
  role: string;
  joinedAt: string | null;
  verified: boolean;
  status: string;
  holdReason: string;
};

export type AffiliateMe = {
  /** Whether this role may apply at all. The server decides; the page only draws it. */
  eligible: boolean;
  eligibleRoles: string[];
  /** A company can only be registered from a confirmed address (#814). */
  emailVerified: boolean;
  application: AffiliateApplication | null;
  totals: AffiliateTotals | null;
  referrals: AffiliateReferral[];
};

/** What an admin sees about an application: who applied, and who decided. */
export type AffiliateAdminRow = AffiliateApplication & {
  userId: string;
  userRole: string;
  userEmail: string;
  decidedByEmail: string;
  totals: AffiliateTotals;
};

export type AffiliateDetail = {
  affiliate: Omit<AffiliateAdminRow, 'totals'>;
  totals: AffiliateTotals;
  referrals: AffiliateReferral[];
};

/** Everyone referred, across every affiliate, with the company that claimed them. */
export type AffiliateReferralRow = AffiliateReferral & {
  affiliateId: string;
  companyName: string;
  code: string;
};
