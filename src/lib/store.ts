import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { adminClient } from "./supabase/admin";

/**
 * Cache for CMC responses, three layers deep:
 *   memory   -> fastest, lives as long as the server instance
 *   Supabase -> shared between instances (table `cmc_cache`)
 *   disk     -> local development, plus the demo-coin snapshot that `npm run seed` bakes into a
 *               deployment, so the demo works even if CMC and Supabase are both down
 */
export interface Entry<T> {
  value: T;
  /** When the value was fetched, in ms. */
  at: number;
}

const DIR = path.join(process.cwd(), ".cache");
const memory = new Map<string, Entry<unknown>>();
const inFlight = new Map<string, Promise<unknown>>();

const fileFor = (key: string) => path.join(DIR, `${key.replace(/[^a-z0-9-]/gi, "_")}.json`);

async function readDisk<T>(key: string): Promise<Entry<T> | null> {
  try {
    return JSON.parse(await readFile(fileFor(key), "utf8"));
  } catch {
    return null;
  }
}

async function readShared<T>(key: string): Promise<Entry<T> | null> {
  const db = adminClient();
  if (!db) return null;
  try {
    const { data } = await db.from("cmc_cache").select("value, fetched_at").eq("key", key).maybeSingle();
    return data ? { value: data.value as T, at: Date.parse(data.fetched_at) } : null;
  } catch {
    return null;
  }
}

export async function readCache<T>(key: string): Promise<Entry<T> | null> {
  const hit = memory.get(key) as Entry<T> | undefined;
  if (hit) return hit;
  const [shared, disk] = await Promise.all([readShared<T>(key), readDisk<T>(key)]);
  const best = shared && disk ? (shared.at >= disk.at ? shared : disk) : (shared ?? disk);
  if (best) memory.set(key, best);
  return best;
}

export async function writeCache<T>(key: string, value: T, at = Date.now()): Promise<void> {
  memory.set(key, { value, at });
  const db = adminClient();
  if (db) {
    const { error } = await db.from("cmc_cache").upsert({ key, value, fetched_at: new Date(at).toISOString() });
    if (error) console.error("cmc_cache write failed:", error.message);
  }
  try {
    await mkdir(DIR, { recursive: true });
    await writeFile(fileFor(key), JSON.stringify({ value, at }));
  } catch {
    // Read-only filesystem in production: the other layers carry it.
  }
}

/** Runs `work` once even if several requests ask for the same key at the same moment. */
export function once<T>(key: string, work: () => Promise<T>): Promise<T> {
  const running = inFlight.get(key) as Promise<T> | undefined;
  if (running) return running;
  const job = work().finally(() => inFlight.delete(key));
  inFlight.set(key, job);
  return job;
}

/** After a failed refresh, show what we have for this long instead of asking again at once. */
const REST = 30_000;
const failures = new Map<string, number>();
export const noteFailure = (key: string) => void failures.set(key, Date.now());
export const justFailed = (key: string) => Date.now() - (failures.get(key) ?? 0) < REST;

/** With a value in hand, wait this long for a newer one before showing what we have. */
const PATIENCE = 2500;
const waits = new WeakMap<Promise<unknown>, Promise<void>>();

/** The wait belongs to the fetch, so asking again while it is still running doesn't start it over. */
export function soonOr<T>(fresh: Promise<T>, stored: T): Promise<T> {
  const wait = waits.get(fresh) ?? new Promise<void>((resolve) => setTimeout(resolve, PATIENCE));
  waits.set(fresh, wait);
  return Promise.race([fresh, wait.then(() => stored)]);
}

/**
 * Returns a value younger than `ttl`, fetching if needed. If the fetch fails, an old value beats
 * none, unless it is older than `keep`. If it is merely slow, the old value is served while the
 * fetch finishes.
 */
export async function cached<T>(key: string, ttl: number, fetcher: () => Promise<T>, keep = Infinity): Promise<T> {
  let hit = await readCache<T>(key);
  const age = () => (hit ? Date.now() - hit.at : Infinity);
  if (hit && age() >= ttl) {
    // Another instance may have refreshed it since we last looked.
    const shared = await readShared<T>(key);
    if (shared && shared.at > hit.at) memory.set(key, (hit = shared));
  }
  if (hit && (age() < ttl || (justFailed(key) && age() <= keep))) return hit.value;

  const stored = hit;
  const fresh = once(key, async () => {
    try {
      const value = await fetcher();
      await writeCache(key, value);
      return value;
    } catch (error) {
      if (!stored || Date.now() - stored.at > keep) throw error;
      noteFailure(key);
      console.error(`Serving stored ${key}:`, (error as Error).message);
      return stored.value;
    }
  });
  return !stored || age() > keep ? fresh : soonOr(fresh, stored.value);
}
