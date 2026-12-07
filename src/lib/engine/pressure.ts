import type { Candle } from "./types";

/**
 * Pressure moments: the replay stops by itself when the market does something that would make
 * a real person reach for their phone. Uses only days up to and including `day`.
 */
export interface Pressure {
  kind: "drop" | "day_drop" | "surge";
  /** Positive share: how far it fell from the peak, fell today, or rose in a week. */
  size: number;
}

const DEPTHS = [0.2, 0.35, 0.5, 0.65, 0.8, 0.9];
const DAY_DROP = 0.15;
const SURGE = 0.3;
const QUIET_DAYS = 3;

/** Fall from the highest close since the first decision, and how many depth lines it has crossed. */
export function fallAt(c: Candle[], day: number, lead: number) {
  let peak = lead - 1;
  for (let i = peak; i <= day; i++) if (c[i].c >= c[peak].c) peak = i;
  const fall = 1 - c[day].c / c[peak].c;
  return { peak, fall, band: DEPTHS.filter((d) => fall >= d).length };
}

const weekRise = (c: Candle[], day: number) => (day >= 7 ? c[day].c / c[day - 7].c - 1 : 0);

function detect(c: Candle[], day: number, lead: number): Pressure | null {
  if (day < lead) return null;
  const { peak, fall, band } = fallAt(c, day, lead);
  let deepest = 0;
  for (let d = peak; d < day; d++) deepest = Math.max(deepest, fallAt(c, d, lead).band);
  if (band > deepest) return { kind: "drop", size: fall };
  const today = 1 - c[day].c / c[day - 1].c;
  if (today >= DAY_DROP) return { kind: "day_drop", size: today };
  if (weekRise(c, day) >= SURGE && weekRise(c, day - 1) < SURGE) return { kind: "surge", size: weekRise(c, day) };
  return null;
}

export function pressureAt(candles: Candle[], day: number, lead: number): Pressure | null {
  const now = detect(candles, day, lead);
  if (!now || now.kind === "drop") return now;
  // Don't interrupt again straight after a stop, unless it is a fresh depth.
  for (let d = day - 1; d >= Math.max(lead, day - QUIET_DAYS); d--) if (detect(candles, d, lead)) return null;
  return now;
}
