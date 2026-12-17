import type { Ref, RefObject } from 'react';

/** Confetti only — the results screen is the celebration, not a second modal. */
export function CelebrateOverlay({
  celebrate,
  confettiRef,
}: {
  celebrate: boolean;
  confettiRef: RefObject<HTMLCanvasElement | null>;
  onDismiss?: () => void;
}) {
  if (!celebrate) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-50">
      <canvas ref={confettiRef as Ref<HTMLCanvasElement>} className="h-full w-full" />
    </div>
  );
}
