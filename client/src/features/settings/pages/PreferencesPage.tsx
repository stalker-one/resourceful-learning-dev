import { useState } from 'react';
import { Toggle } from '../../../ui';
import { SettingsChrome } from '../components/SettingsChrome';
import { getSettingsPrefs, updateSettingsPrefs, type SettingsPrefs } from '../prefs';
import styles from '../Settings.module.css';

export default function SettingsPreferencesPage() {
  const [prefs, setPrefs] = useState<SettingsPrefs>(() => getSettingsPrefs());

  const set = (patch: Partial<SettingsPrefs>) => {
    setPrefs(updateSettingsPrefs(patch));
  };

  return (
    <SettingsChrome
      title="Preferences"
      subtitle="Sound, motion and how busy the screens feel."
    >
      <div className={styles.panel}>
        <div className={styles.toggles}>
          <Toggle
            label="Sound effects"
            hint="Short sounds on quizzes, the wheel and celebrations."
            checked={prefs.soundEffects}
            onChange={(soundEffects) => set({ soundEffects })}
          />
          <Toggle
            label="Reduce motion"
            hint="Prefer calmer transitions where the app supports it."
            checked={prefs.reduceMotion}
            onChange={(reduceMotion) => set({ reduceMotion })}
          />
        </div>
      </div>
    </SettingsChrome>
  );
}
