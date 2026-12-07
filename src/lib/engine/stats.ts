import { DAY_MS, FOMO } from "./rules";
import { maxDrawdown } from "./simulate";
import type { Candle } from "./types";

export const logReturns = (v: number[]) => v.slice(1).map((x, i) => Math.log(x / v[i]));

export function stdev(v: number[]): number {
  if (v.length < 2) return 0;
  const mean = v.reduce((a, b) => a + b, 0) / v.length;
  return Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / (v.length - 1));
}

export type RiskLevel = "steady" | "lower" | "medium" | "high" | "extreme";

/** Upper bounds on annualised volatility for each level. */
export const RISK_BANDS: [RiskLevel, number][] = [
  ["steady", 0.1],
  ["lower", 0.45],
  ["medium", 0.8],
  ["high", 1.3],
  ["extreme", Infinity],
];

export interface Risk {
  level: RiskLevel;
  annualVol: number;
  /** Standard deviation of daily moves: the size of an ordinary day. */
  dailyMove: number;
  days: number;
}

/** Risk from the volatility of daily closes over the last 90 days, or fewer if that's all there is. */
export function riskLevel(candles: Candle[]): Risk | null {
  const recent = candles.slice(-91).map((c) => c.c);
  if (recent.length < 15) return null;
  const dailyMove = stdev(logReturns(recent));
  const annualVol = dailyMove * Math.sqrt(365);
  const level = RISK_BANDS.find(([, max]) => annualVol < max)![0];
  return { level, annualVol, dailyMove, days: recent.length - 1 };
}

/**
 * Counts separate falls of at least `drop`. A fall ends once the price has climbed back far
 * enough from its low to undo a fall of that size, so one long slide counts once.
 */
export function countFalls(closes: number[], drop: number): number {
  let high = closes[0];
  let low = closes[0];
  let falling = false;
  let count = 0;
  for (const c of closes) {
    if (!falling) {
      high = Math.max(high, c);
      if (c <= high * (1 - drop)) {
        falling = true;
        low = c;
        count++;
      }
    } else {
      low = Math.min(low, c);
      if (c >= low / (1 - drop)) {
        falling = false;
        high = c;
      }
    }
  }
  return count;
}

export interface FallFacts {
  since: number;
  /** The steepest threshold this coin has crossed at least once, and how often. */
  threshold: number | null;
  count: number;
  worst: { depth: number; peak: number; trough: number; days: number; recoveredAt: number | null };
  belowHigh: number;
}

export function fallFacts(candles: Candle[]): FallFacts | null {
  if (candles.length < 2) return null;
  const closes = candles.map((c) => c.c);
  const threshold = [0.5, 0.3, 0.2, 0.1].find((t) => countFalls(closes, t) > 0) ?? null;
  const dd = maxDrawdown(closes);
  const back = closes.findIndex((c, i) => i > dd.trough && c >= closes[dd.peak]);
  return {
    since: candles[0].t,
    threshold,
    count: threshold ? countFalls(closes, threshold) : 0,
    worst: {
      depth: dd.depth,
      peak: dd.peak,
      trough: dd.trough,
      days: Math.round((candles[dd.trough].t - candles[dd.peak].t) / DAY_MS),
      recoveredAt: back < 0 ? null : back,
    },
    belowHigh: 1 - closes.at(-1)! / Math.max(...closes),
  };
}

/** What happened in the 30 days after earlier weeks that rose by at least `rise`. */
export function afterSharpWeeks(closes: number[], rise: number = FOMO.week) {
  let times = 0;
  let lower = 0;
  for (let i = 7; i + 30 < closes.length; i++) {
    if (closes[i] / closes[i - 7] - 1 < rise) continue;
    times++;
    if (closes[i + 30] < closes[i]) lower++;
    i += 29; // non-overlapping, so one rally isn't counted many times
  }
  return { times, lower };
}

export type Fomo =
  | { reason: "new"; days: number }
  | { reason: "week" | "month"; rise: number; times: number; lower: number };

/** `change` values are shares: 0.25 means up 25%. */
export function fomoCheck(input: {
  change7d: number | null;
  change30d: number | null;
  listedDaysAgo: number | null;
  closes: number[];
}): Fomo | null {
  const { change7d, change30d, listedDaysAgo, closes } = input;
  if (listedDaysAgo !== null && listedDaysAgo < FOMO.newListingDays) return { reason: "new", days: listedDaysAgo };
  if (change7d !== null && change7d >= FOMO.week)
    return { reason: "week", rise: change7d, ...afterSharpWeeks(closes) };
  if (change30d !== null && change30d >= FOMO.month)
    return { reason: "month", rise: change30d, ...afterSharpWeeks(closes) };
  return null;
}
