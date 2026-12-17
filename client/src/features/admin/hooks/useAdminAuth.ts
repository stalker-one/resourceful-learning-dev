import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { adminMe } from '../../../utils/api.js';

export function useAdminAuth() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    adminMe()
      .then((me: { loggedIn?: boolean }) => {
        if (cancelled) return;
        if (!me?.loggedIn) {
          navigate('/admin/login');
          return;
        }
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) navigate('/admin/login');
      });
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  return ready;
}
