import { useState } from 'react';
import { Toggle } from '../../../ui';
import { useSession } from '../../../core/session';
import { SettingsChrome } from '../components/SettingsChrome';
import { getSettingsPrefs, updateSettingsPrefs, type SettingsPrefs } from '../prefs';
import styles from '../Settings.module.css';

export default function SettingsNotificationsPage() {
  const { user } = useSession();
  const [prefs, setPrefs] = useState<SettingsPrefs>(() => getSettingsPrefs());
  const parent = user?.role === 'parent';

  const set = (patch: Partial<SettingsPrefs>) => {
    setPrefs(updateSettingsPrefs(patch));
  };

  return (
    <SettingsChrome
      title="Notifications"
      subtitle={
        parent
          ? 'Weekly progress reports and learning alerts for your family.'
          : 'Learning reminders and streak alerts on this device.'
      }
    >
      <div className={styles.panel}>
        <div className={styles.toggles}>
          {parent ? (
            <Toggle
              label="Weekly progress reports"
              hint="A summary of each child's learning time."
              checked={prefs.weeklyReports}
              onChange={(weeklyReports) => set({ weeklyReports })}
            />
          ) : (
            <Toggle
              label="Learning reminders"
              hint="A nudge when you have a planned revision session."
              checked={prefs.learningReminders}
              onChange={(learningReminders) => set({ learningReminders })}
            />
          )}
          <Toggle
            label="Streak alerts"
            hint="Remind you to keep a daily learning streak going."
            checked={prefs.streakAlerts}
            onChange={(streakAlerts) => set({ streakAlerts })}
          />
        </div>
        <p className={styles.hint}>These choices stay on this device until we ship account-wide alerts.</p>
      </div>
    </SettingsChrome>
  );
}
