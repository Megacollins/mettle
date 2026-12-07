import { deepestHeld, isChase, isPanicSale } from "./behaviour";
import { BEHAVIOUR, SCORE, START_CASH } from "./rules";
import type { Simulation } from "./simulate";
import type { Candle } from "./types";

export interface ScorePart {
  key: "calm" | "patience" | "restraint" | "sizing";
  points: number;
  max: number;
  untested?: boolean;
}
export interface Score {
  total: number;
  parts: ScorePart[];
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/**
 * The Mettle score measures how decisions were made, not whether they paid off.
 * Returns null when nothing was ever bought: there was no nerve to test.
 */
export function mettleScore(candles: Candle[], sim: Simulation, lead: number): Score | null {
  const buys = sim.fills.filter((f) => f.side === "buy");
  if (!buys.length) return null;

  // Calm: lose the share of the position dumped into a sharp fall.
  const panicked = sim.fills.filter((f) => isPanicSale(candles, f, lead)).reduce((s, f) => s + f.pct / 100, 0);
  const tested = panicked > 0 || deepestHeld(candles, sim).depth >= BEHAVIOUR.panicDrop;
  const calm = tested ? SCORE.calm * (1 - clamp01(panicked)) : SCORE.calmUntested;

  // Patience: the share of money that went in without chasing a run-up.
  const spent = buys.reduce((s, f) => s + f.cash, 0);
  const chased = buys.filter((f) => isChase(candles, f)).reduce((s, f) => s + f.cash, 0);
  const patience = SCORE.patience * (1 - chased / spent);

  // Restraint: full marks up to the allowance, falling to zero at three times it.
  const allowance = Math.max(SCORE.freeTrades, Math.ceil((candles.length - lead) / SCORE.daysPerFreeTrade));
  const restraint = SCORE.restraint * (1 - clamp01((sim.fills.length - allowance) / (2 * allowance)));

  // Sizing: full marks if no single buy used more than half the starting money.
  const biggest = Math.max(...buys.map((f) => f.cash)) / START_CASH;
  const sizing = SCORE.sizing * (1 - clamp01((biggest - 0.5) / 0.5));

  const parts: ScorePart[] = [
    { key: "calm", points: Math.round(calm), max: SCORE.calm, untested: !tested },
    { key: "patience", points: Math.round(patience), max: SCORE.patience },
    { key: "restraint", points: Math.round(restraint), max: SCORE.restraint },
    { key: "sizing", points: Math.round(sizing), max: SCORE.sizing },
  ];
  return { parts, total: parts.reduce((s, p) => s + p.points, 0) };
}
