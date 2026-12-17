/**
 * Dictation through the browser's Web Speech API (issue #1235: "voice input ... hidden where the
 * browser does not support it"). Speech never leaves the browser's own recogniser for our server;
 * only the words the teacher keeps are saved.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  start: () => void;
  stop: () => void;
};

type RecognitionCtor = new () => Recognition;

function recogniser(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const scope = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
}

export function speechSupported(): boolean {
  return recogniser() !== null;
}

/** `onText` gets each finished phrase; the caller decides where it goes. */
export function useSpeech(onText: (text: string) => void, lang = 'en-GB') {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState('');
  const active = useRef<Recognition | null>(null);
  const handler = useRef(onText);
  handler.current = onText;

  const stop = useCallback(() => {
    active.current?.stop();
  }, []);

  const start = useCallback(() => {
    const Ctor = recogniser();
    if (!Ctor || active.current) return;
    const recognition = new Ctor();
    recognition.lang = lang;
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (result?.isFinal) {
          const text = result[0]?.transcript.trim();
          if (text) handler.current(text);
        }
      }
    };
    recognition.onerror = (event) => {
      setError(event.error === 'not-allowed' ? 'Allow the microphone to dictate.' : 'Dictation stopped. Try again.');
    };
    recognition.onend = () => {
      active.current = null;
      setListening(false);
    };
    setError('');
    active.current = recognition;
    recognition.start();
    setListening(true);
  }, [lang]);

  useEffect(() => () => active.current?.stop(), []);

  return { supported: speechSupported(), listening, error, start, stop };
}
