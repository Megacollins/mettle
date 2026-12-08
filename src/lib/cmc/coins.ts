import "server-only";
import { DAY_MS } from "../engine/rules";
import type { Candle } from "../engine/types";
import { cached, justFailed, noteFailure, once, readCache, soonOr, writeCache } from "../store";
import { CmcError, cmcGet, PLAN_LIMIT } from "./client";
import { mergeCandles, parseCandles, rankMatches, type Coin, type RawCandle } from "./parse";

export type { Coin } from "./parse";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
export const BTC_ID = 1;

// ---------------------------------------------------------------- coin map and search

interface RawMapRow {
  id: number;
  name: string;
  symbol: string;
  slug: string;
  rank: number | null;
  first_historical_data?: string | null;
}

const PAGE = 5000;

function getMap(): Promise<Coin[]> {
  return cached("map", 24 * HOUR, async () => {
    const coins: Coin[] = [];
    for (let start = 1; ; start += PAGE) {
      const rows = await cmcGet<RawMapRow[]>("/v1/cryptocurrency/map", { start, limit: PAGE, sort: "cmc_rank" });
      for (const r of rows)
        coins.push({
          id: r.id,
          name: r.name,
          symbol: r.symbol,
          slug: r.slug,
          rank: r.rank,
          since: r.first_historical_data ? Date.parse(r.first_historical_data) : null,
        });
      if (rows.length < PAGE) return coins;
    }
  });
}

export async function searchCoins(query: string, limit = 8): Promise<Coin[]> {
  return rankMatches(await getMap(), query, limit);
}

export async function findCoin(by: { slug: string } | { id: number }): Promise<Coin | null> {
  const map = await getMap();
  return map.find((c) => ("slug" in by ? c.slug === by.slug : c.id === by.id)) ?? null;
}

// ---------------------------------------------------------------- coin details and quotes

export interface CoinInfo {
  logo: string;
  category: string;
  tags: string[];
  platform: string | null;
  dateAdded: number | null;
  dateLaunched: number | null;
  notice: string | null;
  website: string | null;
}

interface RawInfo {
  logo: string;
  category: string;
  tags: string[] | null;
  platform: { name: string } | null;
  date_added: string | null;
  date_launched: string | null;
  notice: string | null;
  urls: { website?: string[] };
}

export function getInfo(id: number): Promise<CoinInfo> {
  return cached(`info:${id}`, 7 * 24 * HOUR, async () => {
    const r = (await cmcGet<Record<string, RawInfo>>("/v2/cryptocurrency/info", { id }))[id];
    return {
      logo: r.logo,
      category: r.category,
      tags: r.tags ?? [],
      platform: r.platform?.name ?? null,
      dateAdded: r.date_added ? Date.parse(r.date_added) : null,
      dateLaunched: r.date_launched ? Date.parse(r.date_launched) : null,
      notice: r.notice?.replace(/<[^>]+>|[*_#]/g, "").trim() || null,
      website: r.urls.website?.[0] ?? null,
    };
  });
}

interface RawQuote {
  price: number | null;
  market_cap: number | null;
  percent_change_24h: number | null;
  percent_change_7d: number | null;
  percent_change_30d: number | null;
  last_updated: string;
}
interface RawQuoteRow {
  id: number;
  name: string;
  symbol: string;
  slug: string;
  cmc_rank: number | null;
  self_reported_market_cap: number | null;
  tags: (string | { slug: string })[] | null;
  quote: RawQuote[];
}

export interface Quote {
  price: number;
  marketCap: number | null;
  /** True when CMC hasn't verified the supply and the figure comes from the project itself. */
  selfReported: boolean;
  rank: number | null;
  /** Changes are shares: 0.25 means up 25%. */
  change24h: number | null;
  change7d: number | null;
  change30d: number | null;
  updated: number;
}

const share = (pct: number | null) => (pct === null || pct === undefined ? null : pct / 100);

function toQuote(r: RawQuoteRow): Quote | null {
  const q = r.quote[0];
  if (!q?.price) return null;
  const verified = q.market_cap && q.market_cap > 0 ? q.market_cap : null;
  return {
    price: q.price,
    marketCap: verified ?? r.self_reported_market_cap ?? null,
    selfReported: !verified && !!r.self_reported_market_cap,
    rank: r.cmc_rank,
    change24h: share(q.percent_change_24h),
    change7d: share(q.percent_change_7d),
    change30d: share(q.percent_change_30d),
    updated: Date.parse(q.last_updated),
  };
}

/** Latest quote, converted by CMC. The free plan allows one currency per call, so one call per currency. */
export function getQuote(id: number, convert = "USD"): Promise<Quote | null> {
  return cached(`quote:${id}:${convert}`, MINUTE, async () => {
    const rows = await cmcGet<RawQuoteRow[]>("/v3/cryptocurrency/quotes/latest", { id, convert });
    return rows[0] ? toQuote(rows[0]) : null;
  });
}

export interface Mover {
  id: number;
  name: string;
  symbol: string;
  slug: string;
  rank: number | null;
  change7d: number;
}

/** The week's biggest risers and fallers among the 250 largest coins: where FOMO is coming from. */
export function getMovers(): Promise<{ up: Mover[]; down: Mover[]; at: number }> {
  return cached("movers", 15 * MINUTE, async () => {
    const rows = await cmcGet<RawQuoteRow[]>("/v3/cryptocurrency/listings/latest", { limit: 250 });
    const movers = rows.flatMap((r): Mover[] => {
      const change7d = share(r.quote[0]?.percent_change_7d ?? null);
      const tags = (r.tags ?? []).map((t) => (typeof t === "string" ? t : t.slug));
      if (change7d === null || tags.includes("stablecoin")) return [];
      return [{ id: r.id, name: r.name, symbol: r.symbol, slug: r.slug, rank: r.cmc_rank, change7d }];
    });
    movers.sort((a, b) => b.change7d - a.change7d);
    return { up: movers.slice(0, 6), down: movers.slice(-6).reverse(), at: Date.now() };
  });
}

// ---------------------------------------------------------------- market mood

export interface Mood {
  value: number;
  label: string;
}

export function getMood(): Promise<Mood> {
  return cached("mood", 15 * MINUTE, async () => {
    const r = await cmcGet<{ value: number; value_classification: string }>("/v3/fear-and-greed/latest");
    return { value: r.value, label: r.value_classification };
  }, DAY_MS); // shown as today's, so never an older one
}

/** Fear & Greed for each UTC day, keyed by day start in ms. One credit covers 500 days. */
export function getMoodHistory(): Promise<Record<string, Mood>> {
  return cached("mood-history", 12 * HOUR, async () => {
    const rows = await cmcGet<{ timestamp: string; value: number; value_classification: string }[]>(
      "/v3/fear-and-greed/historical",
      { limit: 500 },
    );
    return Object.fromEntries(
      rows.map((r) => [Number(r.timestamp) * 1000, { value: r.value, label: r.value_classification }]),
    );
  });
}

export interface Market {
  cap: number;
  change24h: number;
}

export function getMarket(): Promise<Market> {
  return cached("market", 15 * MINUTE, async () => {
    const r = await cmcGet<{
      quote: { USD: { total_market_cap: number; total_market_cap_yesterday_percentage_change: number } };
    }>("/v1/global-metrics/quotes/latest");
    const usd = r.quote.USD;
    return { cap: usd.total_market_cap, change24h: usd.total_market_cap_yesterday_percentage_change / 100 };
  }, DAY_MS);
}

// ---------------------------------------------------------------- daily history

const OHLCV = "/v5/cryptocurrency/ohlcv/historical";
const FULL_HISTORY = 10_000;
const FREE_PLAN_DAYS = 365;

interface History {
  candles: Candle[];
  /** How many days the plan allowed when this was first fetched. */
  limit: number;
}

const fetchDaily = async (id: number, count: number) =>
  parseCandles(await cmcGet<RawCandle[]>(OHLCV, { id, interval: "1d", count }));

/** Full history on paid plans, 365 days on the free one. Asks once a day, so an upgrade is picked up by itself. */
export function historyLimit(): Promise<number> {
  return cached("history-limit", 24 * HOUR, async () => {
    try {
      await fetchDaily(BTC_ID, FREE_PLAN_DAYS + 1);
      return FULL_HISTORY;
    } catch (error) {
      if (error instanceof CmcError && error.code === PLAN_LIMIT) return FREE_PLAN_DAYS;
      throw error;
    }
  });
}

/**
 * Every daily candle we can get for a coin, oldest first. The whole history is fetched once;
 * after that only missing days are requested and appended. Closed days never change, so the
 * cache keeps days that later slide out of the free plan's 365-day window.
 * A replay needs its exact days, so it waits for them; `hurry` settles for stored ones when CMC is slow.
 */
export async function getDaily(id: number, hurry = false): Promise<Candle[]> {
  const key = `daily:${id}`;
  const hit = await readCache<History>(key);
  const lastClosed = Math.floor(Date.now() / DAY_MS) * DAY_MS - DAY_MS;
  const last = hit?.value.candles.at(-1)?.t ?? 0;
  // Up to date, or checked within the hour (a coin with no trades has no candle to wait for).
  if (hit && (last >= lastClosed || Date.now() - hit.at < HOUR || justFailed(key))) return hit.value.candles;

  const fresh = once(key, async () => {
    try {
      const limit = await historyLimit();
      const missing = Math.ceil((lastClosed - last) / DAY_MS);
      const append = hit && last && hit.value.limit >= limit && missing < limit;
      const fresh = await fetchDaily(id, append ? missing : limit);
      const candles = mergeCandles(hit?.value.candles ?? [], fresh);
      await writeCache<History>(key, { candles, limit });
      return candles;
    } catch (error) {
      if (!hit) throw error;
      noteFailure(key);
      console.error(`Serving stored history for ${id}:`, (error as Error).message);
      return hit.value.candles;
    }
  });
  return hurry && hit ? soonOr(fresh, hit.value.candles) : fresh;
}
