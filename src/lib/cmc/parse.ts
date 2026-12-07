import { DAY_MS } from "../engine/rules";
import type { Candle } from "../engine/types";

export interface Coin {
  id: number;
  name: string;
  symbol: string;
  slug: string;
  rank: number | null;
  /** First day CMC has data for, in ms. */
  since: number | null;
}

/** v5 OHLCV rows: open, high, low, close, volume, market cap, open time, high time, low time, close time. */
export type RawCandle = [number, number, number, number, number, number, string, string, string, string];

/** Drops rows no one could have traded at: zero, negative or missing prices. */
export function parseCandles(rows: RawCandle[]): Candle[] {
  return rows
    .map(([o, h, l, c, , , opened]) => ({ t: Math.floor(Date.parse(opened) / DAY_MS) * DAY_MS, o, h, l, c }))
    .filter((k) => Number.isFinite(k.t) && [k.o, k.h, k.l, k.c].every((v) => Number.isFinite(v) && v > 0))
    .sort((a, b) => a.t - b.t);
}

/**
 * Adds new days to stored ones. A day we already have is kept as it was, so a replay of the
 * same scenario gives the same result tomorrow.
 */
export function mergeCandles(stored: Candle[], fresh: Candle[]): Candle[] {
  const byDay = new Map(fresh.map((c) => [c.t, c]));
  for (const c of stored) byDay.set(c.t, c);
  return [...byDay.values()].sort((a, b) => a.t - b.t);
}

/** Matches "sol", "$SOL" and "Solana". Better matches first, then bigger coins. */
export function rankMatches(coins: Coin[], query: string, limit: number): Coin[] {
  const q = query.trim().replace(/^\$/, "").toLowerCase();
  if (!q) return [];
  const tier = (c: Coin) => {
    const symbol = c.symbol.toLowerCase();
    const name = c.name.toLowerCase();
    if (symbol === q || name === q || c.slug === q) return 0;
    if (name.startsWith(q) || symbol.startsWith(q)) return 1;
    return q.length > 2 && (name.includes(q) || c.slug.includes(q)) ? 2 : 3;
  };
  return coins
    .map((coin) => ({ coin, tier: tier(coin) }))
    .filter((m) => m.tier < 3)
    .sort((a, b) => a.tier - b.tier || (a.coin.rank ?? 1e9) - (b.coin.rank ?? 1e9))
    .slice(0, limit)
    .map((m) => m.coin);
}
