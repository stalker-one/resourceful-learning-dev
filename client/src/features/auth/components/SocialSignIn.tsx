import type { ReactNode } from 'react';
import { IoLogoApple, IoLogoGoogle } from 'react-icons/io5';
import { pendingSprint2, type PendingAuthAction } from '../api';
import styles from './authForm.module.css';

const PROVIDERS: { action: PendingAuthAction; label: string; mark: ReactNode }[] = [
  { action: 'google', label: 'Google', mark: <IoLogoGoogle aria-hidden className="text-lg" /> },
  { action: 'apple', label: 'Apple', mark: <IoLogoApple aria-hidden className="text-lg" /> },
  {
    action: 'microsoft',
    label: 'Microsoft',
    mark: (
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
        <rect width="7" height="7" fill="#f25022" />
        <rect x="9" width="7" height="7" fill="#7fba00" />
        <rect y="9" width="7" height="7" fill="#00a4ef" />
        <rect x="9" y="9" width="7" height="7" fill="#ffb900" />
      </svg>
    ),
  },
];

/** Shown on the login card. None of these providers has an endpoint yet, so each stays inactive. */
export default function SocialSignIn() {
  return (
    <div>
      <p className={styles.divider}>or continue with</p>
      <div className={styles.socials}>
        {PROVIDERS.map((provider) => (
          <button
            key={provider.action}
            type="button"
            className={styles.social}
            disabled
            aria-disabled="true"
            title={`${provider.label} sign-in is not available yet`}
            onClick={() => pendingSprint2(provider.action)}
          >
            {provider.mark}
            {provider.label}
          </button>
        ))}
      </div>
    </div>
  );
}
