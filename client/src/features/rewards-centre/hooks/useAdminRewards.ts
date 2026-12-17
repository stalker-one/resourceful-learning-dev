import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { adminMe } from '../../../utils/api.js';
import { getAdminRewards, isRewardsApiLive, saveAdminReward } from '../api';
import { DEFAULT_REWARDS } from '../catalogue';
import type { RewardAuditEvent, RewardDefinition, UnlockAuditExample } from '../types';
import { mockUnlockExample } from '../mock/fixtures';

const OFFLINE_NOTICE = 'Rewards API is not live yet. Showing the default catalogue.';

export function useAdminRewards() {
  const navigate = useNavigate();
  const [rewards, setRewards] = useState<RewardDefinition[]>(DEFAULT_REWARDS);
  const [audit, setAudit] = useState<RewardAuditEvent[]>([]);
  const [unlockExample, setUnlockExample] = useState<UnlockAuditExample>(mockUnlockExample);
  const [editing, setEditing] = useState<RewardDefinition | null>(null);
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [apiLive, setApiLive] = useState(false);

  useEffect(() => {
    const init = async () => {
      try {
        const me = await adminMe();
        if (!me?.loggedIn) {
          navigate('/admin/login');
          return;
        }
      } catch {
        navigate('/admin/login');
        return;
      }
      // Same gate as the student page (#381): client defaults do not count — only the server catalogue.
      if (!(await isRewardsApiLive())) {
        setApiLive(false);
        setNotice(OFFLINE_NOTICE);
        return;
      }
      try {
        const payload = await getAdminRewards();
        setApiLive(true);
        setRewards(payload.rewards);
        setAudit(payload.audit);
        setUnlockExample(payload.unlockExample);
        setNotice('');
      } catch {
        setApiLive(false);
        setNotice(OFFLINE_NOTICE);
      }
    };
    init();
  }, [navigate]);

  const startEdit = (reward: RewardDefinition) => setEditing({ ...reward });

  const save = async () => {
    if (!editing) return;
    setSaving(true);
    if (!apiLive) {
      setRewards((current) => current.map((item) => (item.id === editing.id ? editing : item)));
      setEditing(null);
      setNotice('Could not reach the server. Local preview updated only.');
      setSaving(false);
      return;
    }
    try {
      const saved = await saveAdminReward(editing);
      setRewards((current) => {
        const exists = current.some((item) => item.id === saved.id);
        return exists ? current.map((item) => (item.id === saved.id ? saved : item)) : [...current, saved];
      });
      setEditing(null);
      setNotice('Saved.');
    } catch {
      setRewards((current) => current.map((item) => (item.id === editing.id ? editing : item)));
      setEditing(null);
      setNotice('Could not reach the server. Local preview updated only.');
    } finally {
      setSaving(false);
    }
  };

  return { rewards, audit, unlockExample, editing, setEditing, startEdit, save, saving, notice };
}
