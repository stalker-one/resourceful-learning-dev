import { mkdtemp, readFile, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Covers travelling from the engine's volume to this one (#984, #994, #1002).
 *
 * These exist because the first real covers ever generated were silently thrown away: the engine
 * names every cover `<key>.png` because the key is a hash, Gemini returns JPEG, and a PNG-only
 * signature check rejected all of them. `storeCover` never throws, so nothing went red — the
 * drawn motif simply appeared instead and the feature looked like it was working.
 */

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);

let uploads: string;

vi.mock('../config/index.js', () => ({
  loadConfig: () => ({ paths: { uploads } }),
}));

const { coverFolder, coverUrl, storeCover } = await import('./index.js');

function engineServing(body: Buffer | string, calls: string[] = []) {
  return {
    calls,
    fetchRaw: async (route: string) => {
      calls.push(route);
      return new Response(typeof body === 'string' ? body : new Uint8Array(body));
    },
  } as never;
}

beforeEach(async () => {
  uploads = await mkdtemp(path.join(tmpdir(), 'rl-covers-'));
});
afterEach(async () => {
  await rm(uploads, { recursive: true, force: true });
});

const KEY = 'a'.repeat(32);

describe('storing a generated cover', () => {
  it('keeps a JPEG, because that is what the image model actually returns', async () => {
    // The regression. Before #1002 this returned null and every real cover was discarded.
    const url = await storeCover(engineServing(JPEG), KEY);

    expect(url).toBe(`/uploads/covers/${KEY}.jpg`);
    expect(await readFile(path.join(coverFolder(), `${KEY}.jpg`))).toEqual(JPEG);
  });

  it('keeps a PNG under its own extension', async () => {
    const url = await storeCover(engineServing(PNG), KEY);

    expect(url).toBe(`/uploads/covers/${KEY}.png`);
    expect(await readFile(path.join(coverFolder(), `${KEY}.png`))).toEqual(PNG);
  });

  it('asks the engine once and serves the stored file ever after', async () => {
    const calls: string[] = [];
    const engine = engineServing(JPEG, calls);

    expect(await storeCover(engine, KEY)).toBe(`/uploads/covers/${KEY}.jpg`);
    expect(await storeCover(engine, KEY)).toBe(`/uploads/covers/${KEY}.jpg`);

    // Once per new cover, never per view — whatever extension it happened to land under.
    expect(calls).toHaveLength(1);
  });

  it('refuses a body that is not an image, so an error page cannot become a cover', async () => {
    expect(await storeCover(engineServing('{"code":"not_found"}'), KEY)).toBeNull();
  });

  it('refuses a body too large to be a cover', async () => {
    expect(await storeCover(engineServing(Buffer.concat([JPEG, Buffer.alloc(3 * 1024 * 1024)])), KEY)).toBeNull();
  });

  it('never calls the engine for a key that is not a key', async () => {
    const calls: string[] = [];
    const engine = engineServing(JPEG, calls);

    for (const bad of ['../../etc/passwd', 'ZZZZ', '', 'a'.repeat(31), null, undefined, 42]) {
      expect(await storeCover(engine, bad)).toBeNull();
    }
    expect(calls).toHaveLength(0);
  });

  it('is null without an engine rather than throwing into a deck', async () => {
    expect(await storeCover(null, KEY)).toBeNull();
  });

  it('survives a disk that will not take the file', async () => {
    // A file where the folder should be: writing cannot work, and a deck must not care.
    await mkdir(path.dirname(coverFolder()), { recursive: true });
    await writeFile(coverFolder(), 'not a folder');

    expect(await storeCover(engineServing(JPEG), KEY)).toBeNull();
  });

  it('names the public path after the key', () => {
    expect(coverUrl(KEY)).toBe(`/uploads/covers/${KEY}.png`);
    expect(coverUrl(KEY, 'jpg')).toBe(`/uploads/covers/${KEY}.jpg`);
  });
});
