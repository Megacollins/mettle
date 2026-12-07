import type { Params } from "./client";

/**
 * The requests visitors can run on the API page: each endpoint Mettle uses, with small fixed
 * parameters. A fixed list means nobody can spend our credits on arbitrary calls.
 */
export interface LiveCall {
  path: string;
  params: Params;
  powers: string;
}

export const LIVE_CALLS = {
  ohlcv: {
    path: "/v5/cryptocurrency/ohlcv/historical",
    params: { id: 22691, interval: "1d", count: 5 },
    powers: "The replay itself, scenario detection, risk level, fall history and both benchmarks.",
  },
  quotes: {
    path: "/v3/cryptocurrency/quotes/latest",
    params: { id: 5426, convert: "NGN" },
    powers: "Price, market cap, rank and recent changes on the coin page, in the reader’s own currency.",
  },
  map: {
    path: "/v1/cryptocurrency/map",
    params: { symbol: "LUNC" },
    powers: "Search by name, ticker or $ticker across every active coin.",
  },
  info: {
    path: "/v2/cryptocurrency/info",
    params: { id: 24478, aux: "logo,tags,platform,date_added,notice,urls" },
    powers: "Logos, plain-English descriptions built from tags, and the new-listing warning.",
  },
  listings: {
    path: "/v3/cryptocurrency/listings/latest",
    params: { limit: 2 },
    powers: "“Tempting this week” on the front page: the biggest risers among the 250 largest coins.",
  },
  mood: {
    path: "/v3/fear-and-greed/latest",
    params: {},
    powers: "Today’s market mood.",
  },
  moodHistory: {
    path: "/v3/fear-and-greed/historical",
    params: { limit: 5 },
    powers: "The debrief’s “mood that day” beside each trade.",
  },
  market: {
    path: "/v1/global-metrics/quotes/latest",
    params: {},
    powers: "The size of the whole market on the front page.",
  },
} satisfies Record<string, LiveCall>;

export type LiveCallName = keyof typeof LIVE_CALLS;
export const isLiveCall = (v: unknown): v is LiveCallName => typeof v === "string" && Object.hasOwn(LIVE_CALLS, v);
