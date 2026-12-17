import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { AdminPage } from '../../../ui/layout/AdminPage';
import { adminMe } from '../../../utils/api.js';

export default function ToolsHubPage() {
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;
    adminMe()
      .then((me) => {
        if (!cancelled && !me?.loggedIn) {
          navigate('/admin/login', { replace: true });
        }
      })
      .catch(() => {
        if (!cancelled) {
          navigate('/admin/login', { replace: true });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  return (
    <AdminPage title="Tools Hub" description="Feature-flag demo for the tools catalogue">
      <p className="text-sm uppercase tracking-wide text-primary">Demo feature</p>
      <h2 className="mt-2 text-3xl font-semibold text-ink">Tools Hub</h2>
      <p className="mt-3 text-ink/70">
        Admin placeholder for the tools catalogue. This page is registered as
        {' '}
        <code className="rounded bg-ink/5 px-1">tools-hub</code>
        {' '}
        and can be toggled with
        {' '}
        <code className="rounded bg-ink/5 px-1">FEATURES_ENABLED</code>
        {' '}
        without changing code.
      </p>
    </AdminPage>
  );
}
