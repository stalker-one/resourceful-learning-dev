import { useState } from 'react';
import { grantUserPlan, revokeUserPlan } from '../../../utils/api.js';
import { Button, Modal } from '../../../ui';
import { FormField, SelectField, TextInput } from '../../../ui/FormField/FormField';

/** The plans an admin may hand out, in the pricing page's words. */
const PLANS: { id: string; label: string }[] = [
  { id: 'one-subject', label: 'One Subject' },
  { id: 'full-access', label: 'Full Access' },
  { id: 'family-access', label: 'Family Access' },
  { id: 'insider', label: 'Insider (£1)' },
  { id: 'teacher-individual', label: 'Teacher licence' },
  { id: 'school-pro-teacher', label: 'School licence' },
];

/** Configurable on the server via TRIAL_DAYS_OPTIONS; UI offers the product defaults (#899). */
const TRIAL_OPTIONS: { value: string; label: string }[] = [
  { value: '', label: 'No free trial' },
  { value: '7', label: '7-day free trial' },
  { value: '14', label: '14-day free trial' },
  { value: '30', label: '30-day free trial' },
];

export type PlanTarget = {
  id: string;
  name?: string;
  email?: string;
  plan?: string | null;
  planSubject?: string | null;
  planExpiresAt?: string | null;
  stripe?: boolean;
  trialStatus?: string | null;
  trialDays?: number | null;
  freeTrialClaimed?: boolean;
};

/**
 * Give someone a plan, change it, or take it away (#598).
 *
 * An expiry is a deliberate choice, not a default: open-ended is right for a school's staff and
 * wrong for a trial, so the field is empty and the help text says what empty means. The reason is
 * asked for every time — a plan that appears from nowhere is a support ticket nobody can answer.
 *
 * Free trial (#899): choosing 7 or 14 days sets the plan expiry to that window and unlocks
 * premium for the duration. The same email cannot claim another trial later.
 */
export function PlanDialog({ user, onClose, onDone }: { user: PlanTarget; onClose: () => void; onDone: () => void }) {
  const [plan, setPlan] = useState(user.plan || 'full-access');
  const [subject, setSubject] = useState(user.planSubject || 'maths');
  const [expiresAt, setExpiresAt] = useState(user.planExpiresAt ? user.planExpiresAt.slice(0, 10) : '');
  const [trialDays, setTrialDays] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await work();
      onDone();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That did not work');
    } finally {
      setBusy(false);
    }
  };

  const onTrialChange = (value: string) => {
    setTrialDays(value);
    // A chosen trial length owns the end date; clearing it restores a blank open-ended expiry.
    if (!value) {
      setExpiresAt(user.planExpiresAt ? user.planExpiresAt.slice(0, 10) : '');
      return;
    }
    const days = Number.parseInt(value, 10);
    if (!Number.isFinite(days) || days <= 0) return;
    const end = new Date(Date.now() + days * 86_400_000);
    setExpiresAt(end.toISOString().slice(0, 10));
  };

  return (
    <Modal open onClose={onClose} title={`Plan for ${user.name || user.email}`}>
      <div className="space-y-4">
        {user.stripe && (
          <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            This account pays through Stripe. A grant here changes what the platform believes, not
            what they are billed — and the next webhook from Stripe will overwrite it. Cancel the
            subscription in Stripe first if that is what you mean to do.
          </p>
        )}

        {user.trialStatus === 'active' && (
          <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
            This account is on a{' '}
            <strong>
              {typeof user.trialDays === 'number' && user.trialDays > 0 ? `${user.trialDays}-day free trial` : 'free trial'}
            </strong>
            {user.planExpiresAt
              ? ` until ${new Date(user.planExpiresAt).toLocaleDateString('en-GB')}`
              : ''}
            . Premium access is unlocked for the trial window.
          </p>
        )}

        {user.freeTrialClaimed && user.trialStatus !== 'active' && (
          <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
            This email has already used a free trial
            {user.trialStatus ? ` (status: ${user.trialStatus})` : ''}. Granting another trial
            still unlocks access for the window, but Checkout will not offer Stripe&apos;s trial again.
          </p>
        )}

        <FormField label="Plan" htmlFor="grant-plan">
          <SelectField id="grant-plan" value={plan} onChange={(e) => setPlan(e.target.value)}>
            {PLANS.map((option) => (
              <option key={option.id} value={option.id}>{option.label}</option>
            ))}
          </SelectField>
        </FormField>

        {plan === 'one-subject' && (
          <FormField label="Subject" htmlFor="grant-subject" hint="One Subject is bought for one subject, and the subject locks follow it.">
            <SelectField id="grant-subject" value={subject} onChange={(e) => setSubject(e.target.value)}>
              <option value="maths">Maths</option>
              <option value="science">Science</option>
            </SelectField>
          </FormField>
        )}

        <FormField
          label="Free trial"
          htmlFor="grant-trial"
          hint="Unlocks premium for 7 or 14 days. Leave as none for staff / open-ended grants."
        >
          <SelectField id="grant-trial" value={trialDays} onChange={(e) => onTrialChange(e.target.value)}>
            {TRIAL_OPTIONS.map((option) => (
              <option key={option.value || 'none'} value={option.value}>{option.label}</option>
            ))}
          </SelectField>
        </FormField>

        <FormField
          label="Ends on"
          htmlFor="grant-expires"
          hint={trialDays
            ? 'Set from the free-trial length. Change the trial option to adjust it.'
            : 'Leave empty for an open-ended plan — right for staff, wrong for a trial.'}
        >
          <TextInput
            id="grant-expires"
            type="date"
            value={expiresAt}
            onChange={(e) => setExpiresAt(e.target.value)}
            disabled={Boolean(trialDays)}
          />
        </FormField>

        <FormField label="Reason" htmlFor="grant-reason" hint="Goes in the record beside your name.">
          <TextInput id="grant-reason" value={reason} placeholder="School licence agreed 28 Oct" onChange={(e) => setReason(e.target.value)} />
        </FormField>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button
            variant="secondary"
            disabled={busy || !user.plan}
            onClick={() => run(() => revokeUserPlan(user.id, reason))}
          >
            Remove plan
          </Button>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
            <Button
              loading={busy}
              onClick={() =>
                run(() =>
                  grantUserPlan(user.id, {
                    plan,
                    ...(plan === 'one-subject' ? { subject } : {}),
                    // A date input gives a day; the plan ends at the end of it.
                    ...(expiresAt && !trialDays
                      ? { expiresAt: new Date(`${expiresAt}T23:59:59.000Z`).toISOString() }
                      : {}),
                    ...(trialDays ? { trialDays: Number.parseInt(trialDays, 10) } : {}),
                    ...(reason ? { reason } : {}),
                  }),
                )
              }
            >
              {user.plan ? 'Change plan' : 'Give plan'}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
