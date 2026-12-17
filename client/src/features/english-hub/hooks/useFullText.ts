import { useCallback, useEffect, useState } from 'react';
import { EnglishHubError, getFullTextContents, getFullTextScene, markFullTextSceneRead } from '../api';
import type { FullTextContentsResponse, FullTextPart, FullTextSceneResponse } from '../types';

export type FullTextStatus = 'loading' | 'ready' | 'missing' | 'error';

export type UseFullText = {
  status: FullTextStatus;
  error: string | null;
  parts: FullTextPart[];
  /** Resolved scene key: the requested one, or the first scene when none was asked for. */
  sceneKey: string | null;
  scene: FullTextSceneResponse | null;
  sceneLoading: boolean;
  readSceneKeys: string[];
  totalScenes: number;
  markRead: (sceneKey: string) => void;
};

function firstSceneKey(parts: FullTextPart[]): string | null {
  for (const part of parts) if (part.scenes[0]) return part.scenes[0].key;
  return null;
}

/**
 * Contents and one scene of an article's full text. A 404 on the contents means the text is not
 * imported / published yet (#925), which the page shows as Coming soon rather than an error.
 */
export function useFullText(slug: string, requestedSceneKey: string | null): UseFullText {
  const [contents, setContents] = useState<FullTextContentsResponse | null>(null);
  const [status, setStatus] = useState<FullTextStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [scene, setScene] = useState<FullTextSceneResponse | null>(null);
  const [sceneLoading, setSceneLoading] = useState(false);
  const [readSceneKeys, setReadSceneKeys] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    setError(null);
    setContents(null);
    setScene(null);
    getFullTextContents(slug)
      .then((payload) => {
        if (cancelled) return;
        setContents(payload);
        setReadSceneKeys(payload.progress?.readSceneKeys ?? []);
        setStatus('ready');
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof EnglishHubError && err.status === 404) {
          setStatus('missing');
          return;
        }
        setError(err instanceof Error ? err.message : 'Could not load the text');
        setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const parts = contents?.parts ?? [];
  const known = parts.some((p) => p.scenes.some((s) => s.key === requestedSceneKey));
  const sceneKey = known ? requestedSceneKey : firstSceneKey(parts);

  useEffect(() => {
    if (status !== 'ready' || !sceneKey) return;
    let cancelled = false;
    setSceneLoading(true);
    getFullTextScene(slug, sceneKey)
      .then((payload) => {
        if (!cancelled) setScene(payload);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Could not load this scene');
      })
      .finally(() => {
        if (!cancelled) setSceneLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug, sceneKey, status]);

  const signedIn = contents?.progress != null;
  const markRead = useCallback(
    (key: string) => {
      setReadSceneKeys((prev) => (prev.includes(key) ? prev : [...prev, key]));
      if (!signedIn) return;
      markFullTextSceneRead(slug, key)
        .then((res) => setReadSceneKeys(res.readSceneKeys))
        .catch(() => {
          /* Progress is a nicety; never interrupt reading over it. */
        });
    },
    [slug, signedIn],
  );

  return {
    status,
    error,
    parts,
    sceneKey,
    scene: scene && scene.scene.key === sceneKey ? scene : null,
    sceneLoading,
    readSceneKeys,
    totalScenes: parts.reduce((n, p) => n + p.scenes.length, 0),
    markRead,
  };
}
