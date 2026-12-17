import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useSession } from '../../../core/session';
import { shouldAskToVerify } from '../verifyPrompt';
import { VerifyEmailPrompt } from './VerifyEmailPrompt';

/**
 * Decides whether to show the verify-email nudge, anywhere in the app (#814).
 *
 * Mounted once at the root rather than inside a shell, because the two shells render different
 * halves of the product — `MarketingFrame` for product pages, `LearnerShell` for the hubs — and
 * somebody who has just signed in may land in either. A prompt that only exists in one of them is
 * a prompt most people never see.
 *
 * Waits for the session to settle before asking: `emailVerified` is undefined until `/auth/me`
 * answers, and a modal that flashes at somebody who is in fact verified is worse than one that
 * arrives a second late.
 */
export function VerifyEmailGate() {
  const { status, user } = useSession();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    // Not on the page that is confirming the address. Asking somebody to verify their email
    // while they are mid-way through doing exactly that is absurd, and it covers the result.
    if (pathname.startsWith('/verify-email')) return;
    if (status !== 'authenticated') return;
    // Strictly `false`: an older session payload without the field is treated as verified, so a
    // stale cache nags nobody. The server is the real gate either way.
    if (user?.emailVerified !== false) return;
    if (!shouldAskToVerify()) return;
    setOpen(true);
  }, [pathname, status, user?.emailVerified]);

  if (!open) return null;
  return <VerifyEmailPrompt open={open} email={user?.email} onClose={() => setOpen(false)} />;
}
