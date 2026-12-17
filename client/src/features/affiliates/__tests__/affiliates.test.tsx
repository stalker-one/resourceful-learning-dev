/** @vitest-environment jsdom */
/**
 * The affiliate programme (#808).
 *
 * What matters on these screens is that each audience sees the right one of three pages — the
 * programme, the form, or the dashboard — and that an affiliate is never shown somebody's email
 * address.
 */

import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { api } from '../../../mock/apiPath';
import { server } from '../../../test/msw/server';
import { ToastProvider } from '../../../ui';
import AdminAffiliateDetailPage from '../pages/AdminAffiliateDetailPage';
import AdminAffiliatesPage from '../pages/AdminAffiliatesPage';
import AffiliateProgramPage from '../pages/AffiliateProgramPage';
import { JOIN_STEPS, affiliateUrl, leadFor, rolesSentence, statusChip } from '../format';
import type { AffiliateMe } from '../types';

const BASE: AffiliateMe = {
  eligible: true,
  eligibleRoles: ['parent', 'teacher', 'school_admin'],
  emailVerified: true,
  application: null,
  totals: null,
  referrals: [],
};

let posted: unknown[] = [];

function programme(over: Partial<AffiliateMe> = {}) {
  server.use(
    http.get(api('/api/affiliates/me'), () => HttpResponse.json({ ...BASE, ...over })),
    http.post(api('/api/affiliates/apply'), async ({ request }) => {
      posted.push(await request.json());
      return HttpResponse.json({ application: { status: 'pending' } }, { status: 201 });
    }),
  );
}

function renderAt(path: string) {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/affiliates" element={<AffiliateProgramPage />} />
          <Route path="/admin/affiliates" element={<AdminAffiliatesPage />} />
          <Route path="/admin/affiliates/:id" element={<AdminAffiliateDetailPage />} />
          <Route path="/settings" element={<p>Settings</p>} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
}

const approved = {
  id: 'aff_1',
  kind: 'partner' as const,
  status: 'approved' as const,
  companyName: 'Bright Futures Tutoring',
  contactName: 'Sam',
  contactEmail: '',
  website: 'https://bright.example',
  country: 'United Kingdom',
  audience: 'A newsletter of 2,000 parents',
  audienceSize: '1,000 – 10,000',
  code: 'ABC2345',
  decisionReason: '',
  decidedAt: '2026-10-01T00:00:00.000Z',
  appliedAt: '2026-09-20T00:00:00.000Z',
};

beforeEach(() => {
  posted = [];
  localStorage.clear();
});

describe('the programme page', () => {
  it('shows the steps to everyone', async () => {
    programme();
    renderAt('/affiliates');

    // Awaited on the panel, not the heading: the heading exists in the loading state too, so
    // finding it resolves against a node React then replaces.
    const how = await screen.findByRole('region', { name: 'How it works' });
    for (const step of JOIN_STEPS) {
      expect(within(how).getByText(step.title)).toBeInTheDocument();
    }
  });

  it('shows who can join and a way into the form', async () => {
    programme();
    renderAt('/affiliates');

    expect(await screen.findByRole('heading', { level: 1, name: /Turn Your Recommendation into Rewards/ })).toBeInTheDocument();
    const who = screen.getByRole('region', { name: 'Who Can Join?' });
    for (const audience of ['Students', 'Parents', 'Teachers']) {
      expect(within(who).getByRole('heading', { name: audience })).toBeInTheDocument();
    }
    expect(screen.getByRole('button', { name: /Join the Affiliate Programme Today/ })).toBeInTheDocument();
  });

  it('gives an eligible account the form', async () => {
    programme();
    renderAt('/affiliates');

    expect(await screen.findByRole('region', { name: 'Apply to the programme' })).toBeInTheDocument();
    expect(screen.getByLabelText(/Company or organisation/)).toBeInTheDocument();
  });

  it('tells a student who the programme is for instead of hiding it', async () => {
    programme({ eligible: false });
    renderAt('/affiliates');

    expect(
      await screen.findByText(/open to Students, Parents, Teachers and Education Centres/i),
    ).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Apply to the programme' })).not.toBeInTheDocument();
    // The steps are still there: this is how a parent hears about it.
    expect(screen.getByRole('region', { name: 'How it works' })).toBeInTheDocument();
  });

  it('will not send an application without a company name', async () => {
    programme();
    renderAt('/affiliates');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: /Apply to the programme/ }));

    expect(await screen.findByText(/Tell us what you are called/)).toBeInTheDocument();
    expect(posted).toEqual([]);
  });

  it('sends what was typed', async () => {
    programme();
    renderAt('/affiliates');
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText(/Company or organisation/), 'Bright Futures');
    await user.click(screen.getByRole('button', { name: /Apply to the programme/ }));

    await waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0]).toMatchObject({ companyName: 'Bright Futures' });
  });

  it('tells a pending applicant there is nothing to do', async () => {
    programme({ application: { ...approved, status: 'pending', code: null } });
    renderAt('/affiliates');

    expect(await screen.findByText('Awaiting review')).toBeInTheDocument();
    expect(screen.getByText(/is with us for review/)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Your referral link' })).not.toBeInTheDocument();
  });

  it('shows a rejected applicant why, and lets them try again', async () => {
    programme({
      application: { ...approved, status: 'rejected', code: null, decisionReason: 'tell us more' },
    });
    renderAt('/affiliates');

    expect(await screen.findByText('Not approved')).toBeInTheDocument();
    expect(screen.getByText('tell us more')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Apply again' })).toBeInTheDocument();
  });

  it('gives an approved affiliate their link, numbers and people', async () => {
    programme({
      application: approved,
      totals: { joined: 4, verified: 3, held: 1, rejected: 0 },
      referrals: [
        {
          id: 'r1',
          name: 'Mia Khan',
          role: 'parent',
          joinedAt: '2026-10-02T00:00:00.000Z',
          verified: true,
          status: 'counted',
          holdReason: '',
        },
      ],
    });
    renderAt('/affiliates');

    const link = await screen.findByRole('region', { name: 'Your referral link' });
    expect(within(link).getByText(affiliateUrl('ABC2345'))).toBeInTheDocument();
    expect(within(link).getByText('ABC2345')).toBeInTheDocument();

    const people = screen.getByRole('region', { name: 'Who joined through you' });
    expect(within(people).getByText('Mia Khan')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Your numbers' })).toBeInTheDocument();
  });

  it('tells a suspended affiliate their link is paused', async () => {
    programme({ application: { ...approved, status: 'suspended' }, totals: null });
    renderAt('/affiliates');

    expect(await screen.findByText('Suspended')).toBeInTheDocument();
    expect(screen.getByText(/link is paused/i)).toBeInTheDocument();
  });
});

describe('the admin screens', () => {
  it('lists applications and links each to its company', async () => {
    server.use(
      http.get(api('/api/affiliates/admin'), () =>
        HttpResponse.json({
          affiliates: [
            {
              ...approved,
              status: 'pending',
              userId: 'u1',
              userRole: 'parent',
              userEmail: 'sam@bright.example',
              decidedByEmail: '',
              totals: { joined: 0, verified: 0, held: 0, rejected: 0 },
            },
          ],
        }),
      ),
    );
    renderAt('/admin/affiliates');

    const row = await screen.findByRole('link', { name: 'Bright Futures Tutoring' });
    expect(row).toHaveAttribute('href', '/admin/affiliates/aff_1');
    // The admin does see the applicant's address — they have to be able to reply to them.
    expect(screen.getByText('sam@bright.example')).toBeInTheDocument();
  });

  it('shows everyone referred across every company, not one at a time', async () => {
    server.use(
      http.get(api('/api/affiliates/admin'), () => HttpResponse.json({ affiliates: [] })),
      http.get(api('/api/affiliates/admin/referrals/all'), () =>
        HttpResponse.json({
          referrals: [
            {
              id: 'r1',
              name: 'Mia Khan',
              role: 'parent',
              joinedAt: '2026-10-02T00:00:00.000Z',
              verified: true,
              status: 'counted',
              holdReason: '',
              affiliateId: 'aff_1',
              companyName: 'Bright Futures Tutoring',
              code: 'ABC2345',
            },
            {
              id: 'r2',
              name: 'Sam Patel',
              role: 'student',
              joinedAt: '2026-10-03T00:00:00.000Z',
              verified: false,
              status: 'held',
              holdReason: 'burst',
              affiliateId: 'aff_2',
              companyName: 'Oakfield High',
              code: 'XYZ7788',
            },
          ],
        }),
      ),
    );
    renderAt('/admin/affiliates');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('tab', { name: 'Everyone referred' }));

    const table = await screen.findByRole('region', { name: 'Everyone referred' });
    expect(within(table).getByText('Mia Khan')).toBeInTheDocument();
    expect(within(table).getByText('Sam Patel')).toBeInTheDocument();
    // Each row names the company that claimed it, and links back to it.
    expect(within(table).getByRole('link', { name: 'Oakfield High' })).toHaveAttribute(
      'href',
      '/admin/affiliates/aff_2',
    );
    expect(within(table).getByText('Held')).toBeInTheDocument();
  });

  it('shows one company, its people, and the decision controls', async () => {
    const decisions: unknown[] = [];
    server.use(
      http.get(api('/api/affiliates/admin/aff_1'), () =>
        HttpResponse.json({
          affiliate: {
            ...approved,
            status: 'pending',
            code: null,
            decidedAt: null,
            userId: 'u1',
            userRole: 'parent',
            userEmail: 'sam@bright.example',
            decidedByEmail: '',
          },
          totals: { joined: 0, verified: 0, held: 0, rejected: 0 },
          referrals: [],
        }),
      ),
      http.post(api('/api/affiliates/admin/aff_1/decision'), async ({ request }) => {
        decisions.push(await request.json());
        return HttpResponse.json({ affiliate: { ...approved } });
      }),
    );
    renderAt('/admin/affiliates/aff_1');
    const user = userEvent.setup();

    expect(await screen.findByText('A newsletter of 2,000 parents')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Reason/), 'looks genuine');
    await user.click(screen.getByRole('button', { name: 'Approve' }));

    await waitFor(() =>
      expect(decisions).toEqual([{ decision: 'approved', reason: 'looks genuine' }]),
    );
  });
});

describe('the wording', () => {
  it('names the statuses the way a person would', () => {
    expect(statusChip('approved')).toEqual({ label: 'Approved', tone: 'ok' });
    expect(statusChip('pending').label).toBe('Awaiting review');
    expect(statusChip('rejected').label).toBe('Not approved');
    expect(statusChip('suspended').label).toBe('Suspended');
  });

  it('writes the eligible roles as a sentence', () => {
    expect(rolesSentence(['parent', 'teacher', 'school_admin'])).toBe('Parent, Teacher and School');
    expect(rolesSentence(['parent'])).toBe('Parent');
  });

  it('leads with where they are in the journey', () => {
    expect(leadFor('approved', true)).toMatch(/Share your link/);
    expect(leadFor('pending', true)).toMatch(/with us/);
    expect(leadFor(null, false)).toMatch(/who it is for/);
    expect(leadFor(null, true)).toMatch(/Partner with us/);
  });
});

describe('an unverified address (#814)', () => {
  it('offers the link instead of the form, and never the form', async () => {
    const sent: string[] = [];
    server.use(
      http.post(api('/api/auth/verify/request'), () => {
        sent.push('requested');
        return HttpResponse.json({ success: true, expiresInHours: 48 }, { status: 202 });
      }),
    );
    programme({ emailVerified: false });
    renderAt('/affiliates');
    const user = userEvent.setup();

    const panel = await screen.findByRole('region', { name: 'Confirm your email first' });
    expect(screen.queryByRole('region', { name: 'Apply to the programme' })).not.toBeInTheDocument();

    await user.click(within(panel).getByRole('button', { name: /Send me the link/ }));

    await waitFor(() => expect(sent).toEqual(['requested']));
    expect(await screen.findByRole('button', { name: /check your inbox/i })).toBeInTheDocument();
  });

  it('still shows the programme itself, so they learn what it is', async () => {
    programme({ emailVerified: false });
    renderAt('/affiliates');

    expect(await screen.findByRole('region', { name: 'How it works' })).toBeInTheDocument();
  });

  it('does not get in the way of an affiliate who is already approved', async () => {
    // Gating applies to registering, not to a membership somebody already has.
    programme({
      emailVerified: false,
      application: approved,
      totals: { joined: 2, verified: 1, held: 0, rejected: 0 },
    });
    renderAt('/affiliates');

    expect(await screen.findByRole('region', { name: 'Your referral link' })).toBeInTheDocument();
    expect(
      screen.queryByRole('region', { name: 'Confirm your email first' }),
    ).not.toBeInTheDocument();
  });
});
