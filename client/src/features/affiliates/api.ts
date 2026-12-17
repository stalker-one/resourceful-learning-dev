import type {
  AffiliateAdminRow,
  AffiliateApplication,
  AffiliateDetail,
  AffiliateMe,
  AffiliateReferralRow,
  AffiliateStatus,
} from './types';

export class AffiliateError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'AffiliateError';
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    credentials: 'include',
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json', ...init.headers } : init?.headers,
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as
      | { code?: string; message?: string }
      | null;
    throw new AffiliateError(
      response.status,
      body?.code ?? 'AFFILIATE_REQUEST_FAILED',
      body?.message ?? `Affiliate request failed (${response.status})`,
    );
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

/** The programme as this account sees it: eligibility, their application, their numbers. */
export function getAffiliateMe(): Promise<AffiliateMe> {
  return request<AffiliateMe>('/api/affiliates/me');
}

export function applyToProgramme(body: {
  companyName: string;
  contactName?: string;
  contactEmail?: string;
  website?: string;
  country?: string;
  audience?: string;
  audienceSize?: string;
}): Promise<{ application: AffiliateApplication }> {
  return request<{ application: AffiliateApplication }>('/api/affiliates/apply', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

/**
 * Remember the code a visitor arrived with.
 *
 * Never allowed to fail loudly: an unknown code, a suspended affiliate or a flag that is off all
 * mean the same thing to the person following the link — carry on to the sign-up form.
 */
export async function resolveAffiliateCode(code: string): Promise<boolean> {
  try {
    const body = await request<{ ok: boolean }>(
      `/api/affiliates/resolve/${encodeURIComponent(code)}`,
    );
    return body.ok === true;
  } catch {
    return false;
  }
}

export function listAffiliates(status?: AffiliateStatus): Promise<{ affiliates: AffiliateAdminRow[] }> {
  const query = status ? `?status=${encodeURIComponent(status)}` : '';
  return request<{ affiliates: AffiliateAdminRow[] }>(`/api/affiliates/admin${query}`);
}

export function getAffiliate(id: string): Promise<AffiliateDetail> {
  return request<AffiliateDetail>(`/api/affiliates/admin/${encodeURIComponent(id)}`);
}

export function decideAffiliate(
  id: string,
  decision: 'approved' | 'rejected' | 'suspended',
  reason?: string,
): Promise<{ affiliate: AffiliateAdminRow }> {
  return request<{ affiliate: AffiliateAdminRow }>(
    `/api/affiliates/admin/${encodeURIComponent(id)}/decision`,
    { method: 'POST', body: JSON.stringify({ decision, reason }) },
  );
}

export function listAllAffiliateReferrals(): Promise<{ referrals: AffiliateReferralRow[] }> {
  return request<{ referrals: AffiliateReferralRow[] }>('/api/affiliates/admin/referrals/all');
}
