import { useCallback, useState } from 'react';

/**
 * Little sounds for the youngest learners (#968): a "ding" for a card they knew, a soft tap on a
 * flip, a lower note for "again" and a short fanfare at the end. Generated with the Web Audio API,
 * so there are no files to ship, and silent wherever the browser has no audio (tests, old browsers).
 */

type Tone = { freq: number; at: number; length: number; wave?: OscillatorType; volume?: number };

let context: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    const Ctor =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    context ??= new Ctor();
    if (context.state === 'suspended') void context.resume();
    return context;
  } catch {
    return null;
  }
}

function play(tones: Tone[]): void {
  const ctx = audio();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    for (const tone of tones) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + tone.at;
      osc.type = tone.wave ?? 'sine';
      osc.frequency.value = tone.freq;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(tone.volume ?? 0.16, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + tone.length);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + tone.length + 0.05);
    }
  } catch {
    // A sound that cannot play is not worth interrupting a child's deck for.
  }
}

export const sounds = {
  flip: () => play([{ freq: 540, at: 0, length: 0.1, wave: 'triangle', volume: 0.07 }]),
  known: () =>
    play([
      { freq: 880, at: 0, length: 0.22 },
      { freq: 1320, at: 0.08, length: 0.32 },
    ]),
  again: () => play([{ freq: 330, at: 0, length: 0.22, wave: 'triangle', volume: 0.08 }]),
  finish: () =>
    play([
      { freq: 523, at: 0, length: 0.18 },
      { freq: 659, at: 0.12, length: 0.18 },
      { freq: 784, at: 0.24, length: 0.18 },
      { freq: 1047, at: 0.36, length: 0.45 },
    ]),
};

export type SoundName = keyof typeof sounds;

const MUTE_KEY = 'flashcardsSoundOff';

function readMuted(): boolean {
  try {
    return window.localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

/** Sound on by default, with a mute the learner's browser remembers. */
export function useSound(enabled: boolean) {
  const [muted, setMutedState] = useState(readMuted);

  const setMuted = useCallback((next: boolean) => {
    setMutedState(next);
    try {
      window.localStorage.setItem(MUTE_KEY, next ? '1' : '0');
    } catch {
      // Not remembered this time; the toggle still works for this visit.
    }
  }, []);

  const playSound = useCallback(
    (name: SoundName) => {
      if (enabled && !muted) sounds[name]();
    },
    [enabled, muted],
  );

  return { muted, setMuted, play: playSound };
}
