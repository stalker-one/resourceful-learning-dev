import { Badge } from '../../../ui';
import { joinedOn, roleLabel } from '../format';
import type { AffiliateReferral } from '../types';
import styles from '../Affiliates.module.css';

function tone(status: string): 'success' | 'warn' | 'neutral' {
  if (status === 'counted') return 'success';
  if (status === 'held') return 'warn';
  return 'neutral';
}

function label(status: string): string {
  if (status === 'counted') return 'Counted';
  if (status === 'held') return 'Held';
  if (status === 'rejected') return 'Not counted';
  return status;
}

/**
 * Everyone who joined through a link.
 *
 * Name, role, date and whether they verified — **no email addresses**. Following a link is not
 * consent to appear on somebody's contact list, which is the rule the school referrals already
 * set (#628) and the reason the server never sends one.
 *
 * Held rows are shown rather than hidden, with the reason, because an affiliate who cannot see
 * why a number is lower than they expected will simply assume we are wrong.
 */
export function ReferralTable({
  referrals,
  empty,
}: {
  referrals: AffiliateReferral[];
  empty: string;
}) {
  if (referrals.length === 0) return <p className={styles.empty}>{empty}</p>;

  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">Role</th>
            <th scope="col">Joined</th>
            <th scope="col">Verified</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {referrals.map((row) => (
            <tr key={row.id}>
              <td>{row.name || 'A new member'}</td>
              <td>{roleLabel(row.role)}</td>
              <td>{joinedOn(row.joinedAt)}</td>
              <td>{row.verified ? 'Yes' : 'Not yet'}</td>
              <td>
                <Badge tone={tone(row.status)}>{label(row.status)}</Badge>
                {row.holdReason ? <p className={styles.panelSub}>{row.holdReason}</p> : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
