import { useEffect, useMemo } from 'react';

/** Object URLs for chosen pictures, released when they change. */
export function usePicturePreviews(files: (File | null)[]): (string | null)[] {
  const urls = useMemo(() => files.map((file) => (file ? URL.createObjectURL(file) : null)), [files]);
  useEffect(
    () => () => {
      urls.forEach((url) => {
        if (url) URL.revokeObjectURL(url);
      });
    },
    [urls],
  );
  return urls;
}
