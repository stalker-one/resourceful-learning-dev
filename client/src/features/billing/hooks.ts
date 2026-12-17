import { useCallback, useEffect, useRef, useState } from 'react';
import {
  acceptBillingOffer,
  cancelBillingSubscription,
  getBillingInvoices,
  getBillingOverview,
  setBillingAutoRenew,
  setBillingInterval,
} from '../../utils/api.js';
import type { BillingInvoice, BillingOverview } from './types';

const messageOf = (err: unknown, fallback: string): string =>
  err instanceof Error && err.message ? err.message : fallback;

/**
 * The billing page's state, and the four things it can do.
 *
 * Every action **re-reads the overview afterwards** rather than patching the local copy. The page
 * is about money: guessing what Stripe did and showing the guess is how somebody ends up
 * believing they cancelled when they did not. One extra request is a cheap price for the page
 * never being able to lie.
 */
export function useBilling() {
  const [view, setView] = useState<BillingOverview | null>(null);
  const [invoices, setInvoices] = useState<BillingInvoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [invoicesLoading, setInvoicesLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const loadOverview = useCallback(async () => {
    try {
      const payload = (await getBillingOverview()) as BillingOverview;
      if (alive.current) setView(payload);
    } catch (err) {
      if (alive.current) setError(messageOf(err, 'We could not load your billing details.'));
    } finally {
      if (alive.current) setLoading(false);
    }
  }, []);

  const loadInvoices = useCallback(async () => {
    try {
      const payload = (await getBillingInvoices()) as { invoices?: BillingInvoice[] };
      if (alive.current) setInvoices(payload?.invoices ?? []);
    } catch {
      // An invoice list that will not load must not take the plan controls down with it.
      if (alive.current) setInvoices([]);
    } finally {
      if (alive.current) setInvoicesLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
    void loadInvoices();
  }, [loadOverview, loadInvoices]);

  /** Run one billing action, then re-read the truth from the server. */
  const act = useCallback(
    async (work: () => Promise<unknown>, success: string, failure: string) => {
      setBusy(true);
      setError('');
      setNotice('');
      try {
        await work();
        await loadOverview();
        await loadInvoices();
        if (alive.current) setNotice(success);
        return true;
      } catch (err) {
        if (alive.current) setError(messageOf(err, failure));
        return false;
      } finally {
        if (alive.current) setBusy(false);
      }
    },
    [loadOverview, loadInvoices],
  );

  const setAutoRenew = useCallback(
    (enabled: boolean) =>
      act(
        () => setBillingAutoRenew(enabled),
        enabled
          ? 'Automatic renewal is back on. Your membership will continue as normal.'
          : 'Automatic renewal is off. You keep your access until the end of this period.',
        'We could not change your renewal setting. Please try again.',
      ),
    [act],
  );

  const cancel = useCallback(
    () =>
      act(
        () => cancelBillingSubscription(),
        'Your membership is cancelled. You keep full access until the end of this period.',
        'We could not cancel your membership. Please try again.',
      ),
    [act],
  );

  const switchInterval = useCallback(
    (interval: 'monthly' | 'yearly') =>
      act(
        () => setBillingInterval(interval),
        `You are now billed ${interval}. Only the difference for this period has been charged.`,
        'We could not change your billing period. Please try again.',
      ),
    [act],
  );

  const acceptOffer = useCallback(
    () =>
      act(
        () => acceptBillingOffer(),
        'Your discount is applied. It will come off your next payment.',
        'We could not apply the discount. Please try again.',
      ),
    [act],
  );

  return {
    view,
    invoices,
    loading,
    invoicesLoading,
    busy,
    error,
    notice,
    setError,
    setNotice,
    setAutoRenew,
    switchInterval,
    cancel,
    acceptOffer,
    reload: loadOverview,
  };
}
