import { createHash } from 'node:crypto';
import { mkdir, rename, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { EngineGateway } from '../engineGateway/index.js';
import { loadConfig } from '../config/index.js';
import { logger } from '../logger/index.js';

/**
 * Getting a generated cover from the engine to the browser (#984).
 *
 * In core rather than in the worksheets module because decks want the same thing (#994), and a
 * module may not import another module.
 *
 * The engine writes covers into its own volume (`engine_media`) and mounts nothing statically;
 * the browser is served from this service's (`uploads`). Two volumes, so the file travels once:
 * the engine hands over a key, we fetch that key over the internal network and store it where
 * `/uploads` is already served from.
 *
 * Once per *new* cover, never per view — and never again for a topic another sheet already
 * fetched, because the key is a hash of the topic and the style.
 *
 * **Nothing here may fail a worksheet.** A sheet without a cover is a sheet; the client falls back
 * to the drawn motif and nobody sees a hole.
 */

/** Keys are the first 32 hex characters of a sha256. Anything else is somebody walking the path. */
const KEY = /^[0-9a-f]{32}$/;

/** Covers are a few tens of kilobytes. A megabyte means something other than a cover arrived. */
const MAX_BYTES = 2 * 1024 * 1024;

export function coverFolder(): string {
  return path.join(loadConfig(process.env).paths.uploads, 'covers');
}

/**
 * What the image actually is, read from its first bytes rather than believed from its name.
 *
 * The engine names every cover `<key>.png` because the key is a hash, not a claim about format —
 * and the image model returns JPEG. Trusting the extension meant the signature check below
 * rejected every real cover ever generated, silently, and the drawn motif hid it (#1002).
 */
function imageKind(bytes: Buffer): 'png' | 'jpg' | null {
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'jpg';
  return null;
}

/** The public path for a stored cover — what the client renders through `resolveAssetUrl`. */
export function coverUrl(key: string, kind: 'png' | 'jpg' = 'png'): string {
  return `/uploads/covers/${key}.${kind}`;
}

async function alreadyStored(file: string): Promise<boolean> {
  try {
    return (await stat(file)).size > 0;
  } catch {
    return false;
  }
}

/**
 * Fetch and store the cover a key names; returns the URL to put on the worksheet.
 *
 * `null` for every failure there is: no engine, an unknown key, a body that is not an image, a
 * disk that will not take it.
 */
export async function storeCover(engine: EngineGateway | null, key: unknown): Promise<string | null> {
  if (!engine || typeof key !== 'string' || !KEY.test(key)) return null;

  for (const kind of ['png', 'jpg'] as const) {
    if (await alreadyStored(path.join(coverFolder(), `${key}.${kind}`))) return coverUrl(key, kind);
  }

  try {
    const response = await engine.fetchRaw(`/covers/${key}.png`);
    const bytes = Buffer.from(await response.arrayBuffer());

    // Every image format starts with a fixed signature. Checking it costs nothing and means a
    // JSON error envelope or an HTML login page can never be stored as somebody's cover.
    const kind = bytes.length > 0 && bytes.length <= MAX_BYTES ? imageKind(bytes) : null;
    if (kind === null) {
      logger.warn({ key, bytes: bytes.length }, 'cover was not a usable image; keeping the drawn motif');
      return null;
    }

    await mkdir(coverFolder(), { recursive: true });
    // Written beside the target and moved, so a reader never serves a half-written file.
    const scratch = path.join(coverFolder(), `.${createHash('sha1').update(key).digest('hex').slice(0, 8)}.part`);
    await writeFile(scratch, bytes);
    await rename(scratch, path.join(coverFolder(), `${key}.${kind}`));
    return coverUrl(key, kind);
  } catch (err) {
    logger.warn({ err, key }, 'cover could not be fetched; keeping the drawn motif');
    return null;
  }
}
