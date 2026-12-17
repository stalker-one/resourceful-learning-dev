const KEY = 'rl.settings.prefs';

export type SettingsPrefs = {
  learningReminders: boolean;
  streakAlerts: boolean;
  weeklyReports: boolean;
  soundEffects: boolean;
  reduceMotion: boolean;
};

export const DEFAULT_SETTINGS_PREFS: SettingsPrefs = {
  learningReminders: true,
  streakAlerts: true,
  weeklyReports: true,
  soundEffects: true,
  reduceMotion: false,
};

function read(): SettingsPrefs {
  if (typeof localStorage === 'undefined') return { ...DEFAULT_SETTINGS_PREFS };
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_SETTINGS_PREFS };
    return { ...DEFAULT_SETTINGS_PREFS, ...(JSON.parse(raw) as Partial<SettingsPrefs>) };
  } catch {
    return { ...DEFAULT_SETTINGS_PREFS };
  }
}

export function getSettingsPrefs(): SettingsPrefs {
  return read();
}

export function updateSettingsPrefs(patch: Partial<SettingsPrefs>): SettingsPrefs {
  const next = { ...read(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    return next;
  }
  return next;
}
