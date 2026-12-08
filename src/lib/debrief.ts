import "server-only";
import { BTC_ID, findCoin, getDaily, getMoodHistory, type Mood } from "./cmc/coins";
import { labelBehaviour, type Label } from "./engine/behaviour";
import { START_CASH } from "./engine/rules";
import { mettleScore, type Score } from "./engine/score";
import { buyAndHold, maxDrawdown, simulate } from "./engine/simulate";
import type { Candle, ScenarioKind, Side } from "./engine/types";
import { loadWindow } from "./replay";
import { isFinished, unseal, type Session } from "./session";

export interface Trade {
  side: Side;
  pct: number;
  /** Practice day the user decided on, and its date. Day 0 is the opening decision. */
  decided: number;
  t: number;
  /** Practice day the order filled on: always the next one. */
  day: number;
  price: number;
  cash: number;
  fee: number;
  /** Fear & Greed on the day the decision was made. */
  mood: Mood | null;
}

export interface Debrief {
  id: string;
  coin: { id: number; name: string; symbol: string; slug: string };
  kind: ScenarioKind;
  blind: boolean;
  days: number;
  lead: number;
  /** One entry per candle, lead-in included. */
  dates: number[];
  closes: number[];
  /** Account values from the day before the first decision to the end. */
  curves: { you: number[]; hold: number[]; btc: number[] | null };
  value: number;
  gain: number;
  fees: number;
  worstFall: number;
  coinFall: { depth: number; peakDay: number; troughDay: number };
  holdValue: number;
  btcValue: number | null;
  trades: Trade[];
  /** Label days are practice days (day 1 is the first day after your opening decision). */
  labels: Label[];
  score: Score | null;
}

/** Everything the debrief says, recomputed from candles and orders. Null if the run isn't finished. */
export async function computeDebrief(token: string): Promise<Debrief | null> {
  const s = unseal(token);
  return s && isFinished(s) ? debriefFor(s) : null;
}

export async function debriefFor(s: Session, hurry = false): Promise<Debrief | null> {
  const [window, coin, btcAll, moods] = await Promise.all([
    loadWindow(s, hurry),
    findCoin({ id: s.coin }),
    s.coin === BTC_ID ? null : getDaily(BTC_ID, hurry).catch(() => null),
    getMoodHistory().catch((): Record<string, Mood> => ({})),
  ]);
  if (!coin) return null;

  const first = s.lead - 1; // the day of the opening decision
  const toDay = (i: number) => i - first;
  const sim = simulate(window, s.orders);
  const hold = buyAndHold(window, first);
  const btcWindow = btcAll && sameDays(btcAll, window);
  const btc = btcWindow && buyAndHold(btcWindow, first);
  const closes = window.map((c) => c.c);
  const coinDrop = maxDrawdown(closes.slice(first));

  return {
    id: s.id,
    coin: { id: coin.id, name: coin.name, symbol: coin.symbol, slug: coin.slug },
    kind: s.kind,
    blind: s.blind,
    days: s.length - s.lead,
    lead: s.lead,
    dates: window.map((c) => c.t),
    closes,
    curves: {
      you: sim.equity.slice(first),
      hold: hold.equity.slice(first),
      btc: btc ? btc.equity.slice(first) : null,
    },
    value: sim.value,
    gain: sim.value - START_CASH,
    fees: sim.feesPaid,
    worstFall: maxDrawdown(sim.equity.slice(first)).depth,
    coinFall: { depth: coinDrop.depth, peakDay: coinDrop.peak, troughDay: coinDrop.trough },
    holdValue: hold.value,
    btcValue: btc ? btc.value : null,
    trades: sim.fills.map((f) => ({
      side: f.side,
      pct: f.pct,
      decided: toDay(f.day),
      t: window[f.day].t,
      day: toDay(f.fillDay),
      price: f.price,
      cash: f.cash,
      fee: f.fee,
      mood: moods[window[f.day].t] ?? null,
    })),
    labels: labelBehaviour(window, sim, s.lead).map((l) => ({ ...l, days: l.days.map(toDay) })),
    score: mettleScore(window, sim, s.lead),
  };
}

/** BTC candles for exactly the same days, or null if any are missing. */
function sameDays(btc: Candle[], window: Candle[]): Candle[] | null {
  const byDay = new Map(btc.map((c) => [c.t, c]));
  const matched = window.flatMap((c) => byDay.get(c.t) ?? []);
  return matched.length === window.length ? matched : null;
}
