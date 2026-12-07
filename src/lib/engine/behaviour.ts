import { BEHAVIOUR } from "./rules";
import { fallAt } from "./pressure";
import { maxDrawdown, type Simulation } from "./simulate";
import type { Candle, Fill } from "./types";

export type LabelKind =
  | "panic_sold"
  | "chased_rally"
  | "sold_before_recovery"
  | "held_through"
  | "overtraded"
  | "sat_out";

export interface Label {
  kind: LabelKind;
  /** Days (window indices) this label points at, oldest first. */
  days: number[];
  /** The size of the move behind the label as a positive share, e.g. 0.34. Trade count for `overtraded`. */
  size: number;
}

/** Fall from the highest close of the recent lookback, as seen on the decision day. Falls before the first decision don't count. */
function recentFall(candles: Candle[], day: number, lead: number): number {
  const from = Math.max(lead - 1, day - BEHAVIOUR.panicLookback);
  const high = Math.max(...candles.slice(from, day + 1).map((c) => c.c));
  return 1 - candles[day].c / high;
}

/** Rise over the chase lookback, as seen on the decision day. */
export function recentRise(candles: Candle[], day: number): number {
  const base = candles[Math.max(0, day - BEHAVIOUR.chaseLookback)].c;
  return candles[day].c / base - 1;
}

export const isPanicSale = (candles: Candle[], f: Fill, lead: number) =>
  f.side === "sell" && recentFall(candles, f.day, lead) >= BEHAVIOUR.panicDrop;

export const isChase = (candles: Candle[], f: Fill) =>
  f.side === "buy" && recentRise(candles, f.day) >= BEHAVIOUR.chaseRise;

/** Highest close in the days after a sale, relative to the sale price. */
function reboundAfter(candles: Candle[], f: Fill): number {
  const after = candles.slice(f.fillDay, f.fillDay + BEHAVIOUR.recoveryLookahead).map((c) => c.c);
  return after.length ? Math.max(...after) / f.price - 1 : 0;
}

/** Stretches of days on which the user held coins and did not sell any. */
function unsoldStretches(sim: Simulation): [number, number][] {
  const sellDays = new Set(sim.fills.filter((f) => f.side === "sell").map((f) => f.fillDay));
  const out: [number, number][] = [];
  let start = -1;
  sim.held.forEach((qty, i) => {
    if (start >= 0 && (qty <= 0 || sellDays.has(i))) {
      out.push([start, i - 1]);
      start = -1;
    }
    if (start < 0 && qty > 0) start = i;
  });
  if (start >= 0) out.push([start, sim.held.length - 1]);
  return out;
}

/** Selling this soon after the low means the fall was not held through. */
const BAIL_DAYS = 3;

/** The deepest fall in closes the user sat through without selling. */
export function deepestHeld(candles: Candle[], sim: Simulation) {
  let best = { depth: 0, peak: 0, trough: 0 };
  for (const [a, b] of unsoldStretches(sim)) {
    const dd = maxDrawdown(candles.slice(a, b + 1).map((c) => c.c));
    const trough = dd.trough + a;
    const bailed = sim.fills.some((f) => f.side === "sell" && f.fillDay > b && f.day - trough <= BAIL_DAYS);
    if (!bailed && dd.depth > best.depth) best = { depth: dd.depth, peak: dd.peak + a, trough };
  }
  return best;
}

/** Whether a sharp fall came while the user held any coins, whatever they did about it. */
export function facedSharpFall(candles: Candle[], sim: Simulation): boolean {
  let high = 0;
  return sim.held.some((qty, i) => {
    high = qty > 0 ? Math.max(high, candles[i].c) : 0;
    return high > 0 && 1 - candles[i].c / high >= BEHAVIOUR.panicDrop;
  });
}

export const isOvertraded = (trades: number, practiceDays: number) =>
  trades >= BEHAVIOUR.minTrades && trades > practiceDays / BEHAVIOUR.daysPerTrade;

export function labelBehaviour(candles: Candle[], sim: Simulation, lead: number): Label[] {
  const { fills } = sim;
  if (!fills.length) return [{ kind: "sat_out", days: [], size: 0 }];
  const labels: Label[] = [];

  const add = (kind: LabelKind, hits: Fill[], size: (f: Fill) => number) => {
    if (hits.length) labels.push({ kind, days: hits.map((f) => f.day), size: Math.max(...hits.map(size)) });
  };
  // The size shown is the fall the replay showed on the day of the sale.
  add("panic_sold", fills.filter((f) => isPanicSale(candles, f, lead)), (f) => fallAt(candles, f.day, lead).fall);
  add(
    "sold_before_recovery",
    fills.filter((f) => f.side === "sell" && reboundAfter(candles, f) >= BEHAVIOUR.recoveryRise),
    (f) => reboundAfter(candles, f),
  );
  add("chased_rally", fills.filter((f) => isChase(candles, f)), (f) => recentRise(candles, f.day));

  const held = deepestHeld(candles, sim);
  if (held.depth >= BEHAVIOUR.heldDrop)
    labels.push({ kind: "held_through", days: [held.peak, held.trough], size: held.depth });

  if (isOvertraded(fills.length, candles.length - lead))
    labels.push({ kind: "overtraded", days: fills.map((f) => f.day), size: fills.length });
  return labels;
}
