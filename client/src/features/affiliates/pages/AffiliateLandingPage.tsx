import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { resolveAffiliateCode } from '../api';
import styles from '../Affiliates.module.css';

/**
 * `/a/:code` — the address an affiliate shares (#808).
 *
 * All it does is remember the code and get out of the way. The cookie is set server-side by
 * `/resolve`, and the code is passed on in the query as well, so somebody who follows the link in
 * one tab and signs up in another is still attributed. A code we cannot place is not an error
 * anybody should see: they came here to sign up, so they reach the sign-up form either way.
 */
export default function AffiliateLandingPage() {
  const { code = '' } = useParams();
  const navigate = useNavigate();

  useEffect(() => {
    const clean = code.trim().toUpperCase().slice(0, 16);
    let cancelled = false;
    const go = (ok: boolean) => {
      if (cancelled) return;
      navigate(ok && clean ? `/signup?aff=${encodeURIComponent(clean)}` : '/signup', { replace: true });
    };
    if (!clean) {
      go(false);
      return undefined;
    }
    resolveAffiliateCode(clean).then(go, () => go(false));
    return () => {
      cancelled = true;
    };
  }, [code, navigate]);

  return (
    <div className={styles.page}>
      <p className={styles.empty} role="status">
        Taking you to the sign-up form…
      </p>
    </div>
  );
}
