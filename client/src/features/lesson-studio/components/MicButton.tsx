import { useEffect } from 'react';
import { IoMic, IoMicOutline } from 'react-icons/io5';
import { cx } from '../../../ui/cx';
import { useSpeech } from '../hooks/useSpeech';
import s from '../styles/studio.module.css';

/**
 * A dictate button for a text box. It is not drawn at all where the browser has no speech
 * recognition, so it never offers something that cannot work.
 */
export function MicButton({ onText, label = 'Dictate', autoStart = false }: { onText: (text: string) => void; label?: string; autoStart?: boolean }) {
  const speech = useSpeech(onText);
  // "Dictate improvement" (#1285) opens the box already listening.
  useEffect(() => {
    if (autoStart && speech.supported) speech.start();
    // Once, when the button appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!speech.supported) return null;
  return (
    <span className={s.micWrap}>
      <button
        type="button"
        className={cx(s.micButton, speech.listening && s.micOn)}
        aria-pressed={speech.listening}
        onClick={speech.listening ? speech.stop : speech.start}
      >
        {speech.listening ? <IoMic aria-hidden="true" /> : <IoMicOutline aria-hidden="true" />}
        {speech.listening ? 'Stop dictating' : label}
      </button>
      {speech.error ? <span className={s.micError} role="status">{speech.error}</span> : null}
    </span>
  );
}

