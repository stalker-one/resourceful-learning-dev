import { useCallback, useEffect, useState } from 'react';
import { IoArrowBack } from 'react-icons/io5';
import { Link, useParams } from 'react-router-dom';
import { Badge, Button, Card, cx } from '../../../ui';
import { AdminPage } from '../../../ui/layout/AdminPage';
import { FormField, TextInput } from '../../../ui/FormField/FormField';
import { decideAffiliate, getAffiliate } from '../api';
import { ReferralTable } from '../components/ReferralTable';
import { affiliateUrl, joinedOn, roleLabel, statusChip } from '../format';
import type { AffiliateDetail } from '../types';
import styles from '../Affiliates.module.css';

const TONE_TO_BADGE = { ok: 'success', warn: 'warn', bad: 'danger', muted: 'neutral' } as const;

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className={styles.detailLabel}>{label}</p>
      <p className={styles.detailValue}>{value || '—'}</p>
    </div>
  );
}

/**
 * `/admin/affiliates/:id` — one company (#808).
 *
 * What they told us, who decided and why, and **everyone who joined through them**. The decision
 * controls carry a reason field because a rejection the applicant cannot read is a support ticket
 * waiting to happen — the reason is shown back to them on their own page.
 */
export default function AdminAffiliateDetailPage() {
  const { id = '' } = useParams();
  const [data, setData] = useState<AffiliateDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await getAffiliate(id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load this affiliate.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const decide = async (decision: 'approved' | 'rejected' | 'suspended') => {
    setBusy(true);
    setError('');
    try {
      await decideAffiliate(id, decision, reason.trim() || undefined);
      setReason('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save that decision.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <AdminPage title="Affiliate" width="wide">
        <p className={styles.empty} role="status">
          Loading…
        </p>
      </AdminPage>
    );
  }

  if (!data) {
    return (
      <AdminPage title="Affiliate" width="wide">
        <p className={styles.error} role="alert">
          {error || 'This affiliate could not be found.'}
        </p>
      </AdminPage>
    );
  }

  const { affiliate, totals, referrals } = data;
  const chip = statusChip(affiliate.status);

  return (
    <AdminPage
      title={affiliate.companyName}
      description="What they told us, and everyone who joined through them."
      width="wide"
      eyebrow={
        <Link to="/admin/affiliates" className={styles.back}>
          <IoArrowBack aria-hidden /> All affiliates
        </Link>
      }
      actions={<Badge tone={TONE_TO_BADGE[chip.tone]} dot>{chip.label}</Badge>}
    >
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}

      <Card as="section" aria-label="Company details">
        <dl className={styles.details}>
          <Detail label="Company" value={affiliate.companyName} />
          <Detail label="Contact" value={affiliate.contactName} />
          <Detail label="Contact email" value={affiliate.contactEmail || affiliate.userEmail} />
          <Detail label="Account" value={`${affiliate.userEmail} · ${roleLabel(affiliate.userRole)}`} />
          <Detail label="Website" value={affiliate.website} />
          <Detail label="Country" value={affiliate.country} />
          <Detail label="Audience size (their estimate)" value={affiliate.audienceSize} />
          <Detail label="Applied" value={joinedOn(affiliate.appliedAt)} />
          <Detail label="Code" value={affiliate.code ?? 'Not issued yet'} />
          <Detail label="Link" value={affiliate.code ? affiliateUrl(affiliate.code) : '—'} />
        </dl>
        {affiliate.audience ? (
          <>
            <p className={styles.detailLabel}>How they will share us</p>
            <p className={styles.detailValue}>{affiliate.audience}</p>
          </>
        ) : null}

        {affiliate.decidedAt ? (
          <p className={cx(styles.banner, styles.bannerOk)}>
            <span>
              {chip.label} on {joinedOn(affiliate.decidedAt)}
              {affiliate.decidedByEmail ? ` by ${affiliate.decidedByEmail}` : ''}
              {affiliate.decisionReason ? ` — ${affiliate.decisionReason}` : ''}
            </span>
          </p>
        ) : null}

        <div className={styles.decisionRow}>
          <div className={styles.reasonField}>
            <FormField
              label="Reason"
              htmlFor="aff-reason"
              hint="Shown to the applicant on their own page, so write it for them."
            >
              <TextInput
                id="aff-reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </FormField>
          </div>
          <div className={styles.rowActions}>
            {affiliate.status !== 'approved' ? (
              <Button type="button" loading={busy} onClick={() => void decide('approved')}>
                Approve
              </Button>
            ) : null}
            {affiliate.status === 'approved' ? (
              <Button
                type="button"
                variant="secondary"
                loading={busy}
                onClick={() => void decide('suspended')}
              >
                Suspend
              </Button>
            ) : null}
            {affiliate.status !== 'rejected' ? (
              <Button type="button" variant="danger" loading={busy} onClick={() => void decide('rejected')}>
                Reject
              </Button>
            ) : null}
          </div>
        </div>
      </Card>

      <Card as="section" aria-label="Their numbers">
        <dl className={styles.stats}>
          <div className={styles.stat}>
            <dt className={styles.statLabel}>Joined</dt>
            <dd className={styles.statValue}>{totals.joined}</dd>
          </div>
          <div className={styles.stat}>
            <dt className={styles.statLabel}>Verified</dt>
            <dd className={styles.statValue}>{totals.verified}</dd>
          </div>
          <div className={styles.stat}>
            <dt className={styles.statLabel}>Held</dt>
            <dd className={styles.statValue}>{totals.held}</dd>
          </div>
          <div className={styles.stat}>
            <dt className={styles.statLabel}>Not counted</dt>
            <dd className={styles.statValue}>{totals.rejected}</dd>
          </div>
        </dl>
      </Card>

      <Card as="section" aria-label="People they referred">
        <div className={styles.panelHead}>
          <div>
            <h2 className={styles.panelTitle}>People they referred</h2>
            <p className={styles.panelSub}>Everyone who signed up through this company’s link.</p>
          </div>
        </div>
        <ReferralTable referrals={referrals} empty="Nobody has joined through this link yet." />
      </Card>
    </AdminPage>
  );
}
