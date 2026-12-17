import { useCallback, useEffect, useMemo, useState } from 'react';

/**
 * Reading a card out loud (#986).
 *
 * A seven-year-old revising spelling cannot always read the card they are being asked about, and
 * a tool that insists they can is a tool they cannot use. Web Speech is in every browser we care
 * about and costs nothing — no service, no key, no audio to store.
 *
 * **The button is not rendered where there is no voice.** `speechSynthesis` exists on devices that
 * have no installed voices at all — some Android builds, most locked-down school machines — and
 * there it silently does nothing. A button that does nothing is worse than no button, so the
 * hook reports `supported: false` and the screen leaves it out.
 *
 * Voices arrive asynchronously in Chrome: `getVoices()` is empty on the first call and fills in
 * later, which is why this listens for `voiceschanged` rather than asking once and believing it.
 */

export type ReadAloud = {
  /** There is a voice to use. False means do not render the button at all. */
  supported: boolean;
  speaking: boolean;
  speak: (text: string) => void;
  stop: () => void;
};

/**
 * A voice for this learner, preferring a British one.
 *
 * `en-GB` first because the curriculum is a UK one and "zebra" and "aluminium" are not said the
 * same way in Ohio. Any English voice beats none; the browser's default beats failing.
 */
function pickVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null;
  return (
    voices.find((voice) => voice.lang === 'en-GB' && voice.localService)
    ?? voices.find((voice) => voice.lang === 'en-GB')
    ?? voices.find((voice) => voice.lang.startsWith('en'))
    ?? voices[0]
    ?? null
  );
}

export function useReadAloud(enabled = true): ReadAloud {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return undefined;
    const synth = window.speechSynthesis;
    const read = () => setVoices(synth.getVoices());
    read();
    synth.addEventListener?.('voiceschanged', read);
    return () => {
      synth.removeEventListener?.('voiceschanged', read);
      synth.cancel();
    };
  }, [enabled]);

  const voice = useMemo(() => pickVoice(voices), [voices]);

  const stop = useCallback(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    setSpeaking(false);
  }, []);

  const speak = useCallback(
    (text: string) => {
      const words = (text || '').trim();
      if (!words || !voice || typeof window === 'undefined') return;
      const synth = window.speechSynthesis;
      // Pressing it twice should stop, not stack: a queue of three readings over each other is
      // what happens otherwise, and there is no way out of it but waiting.
      synth.cancel();
      const utterance = new SpeechSynthesisUtterance(words);
      utterance.voice = voice;
      utterance.lang = voice.lang;
      // Slower than default. This is being read to somebody who is still learning to read.
      utterance.rate = 0.92;
      utterance.onend = () => setSpeaking(false);
      utterance.onerror = () => setSpeaking(false);
      setSpeaking(true);
      synth.speak(utterance);
    },
    [voice],
  );

  // Stop when the component goes: a card read aloud should not follow the learner to the next page.
  useEffect(() => stop, [stop]);

  return { supported: enabled && voice !== null, speaking, speak, stop };
}
