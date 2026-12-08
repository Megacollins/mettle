import "server-only";
import { randomInt } from "node:crypto";
import { findCoin, getDaily } from "./cmc/coins";
import { fallAt, pressureAt, type Pressure } from "./engine/pressure";
import { DAY_MS } from "./engine/rules";
import { detectScenarios, randomScenario } from "./engine/scenarios";
import { simulate } from "./engine/simulate";
import type { Candle, Fraction, ScenarioKind, Side } from "./engine/types";
import { isFinished, newId, seal, unseal, type Session } from "./session";

export class ReplayError extends Error {}

/** What the browser gets. Contains nothing from after the current replay day. */
export interface ReplayView {
  token: string;
  coin: { name: string; symbol: string; slug: string };
  kind: ScenarioKind;
  blind: boolean;
  /** Practice day: 0 before the first decision, `days` on the last. */
  day: number;
  days: number;
  lead: number;
  /** Days newly revealed by this response. Index prices in blind mode, USD otherwise. */
  candles: ViewCandle[];
  account: { value: number; cash: number; coins: number; invested: boolean };
  /** Share below the highest close since the first decision. */
  fall: number;
  /** Every trade so far, oldest first. `day` is the day it filled. */
  trades: { side: Side; price: number; amount: number; day: number }[];
  pressure: Pressure | null;
  done: boolean;
}

export interface ViewCandle {
  /** Practice day; lead-in days are zero or negative. */
  day: number;
  o: number;
  h: number;
  l: number;
  c: number;
  /** Real date, only when not blind. */
  date?: string;
}

export async function loadWindow(s: Session, hurry = false): Promise<Candle[]> {
  const all = await getDaily(s.coin, hurry);
  const from = all.findIndex((c) => c.t === s.start * DAY_MS);
  const window = from < 0 ? [] : all.slice(from, from + s.length);
  if (window.length !== s.length) throw new ReplayError("The price history for this replay is no longer available.");
  return window;
}

export async function startReplay(slug: string, kind: ScenarioKind, blind: boolean): Promise<ReplayView> {
  const coin = await findCoin({ slug });
  if (!coin) throw new ReplayError("We couldn't find that coin.");
  const all = await getDaily(coin.id);
  const roll = (): number => randomInt(1_000_000) / 1_000_000;
  const scenario =
    kind === "random" ? randomScenario(all, [roll(), roll()]) : detectScenarios(all).find((s) => s.kind === kind);
  if (!scenario) throw new ReplayError("This coin doesn't have enough history for that scenario.");
  const session: Session = {
    id: newId(),
    coin: coin.id,
    kind,
    start: all[scenario.from].t / DAY_MS,
    length: scenario.to - scenario.from + 1,
    lead: scenario.lead,
    cursor: scenario.lead - 1,
    blind,
    orders: [],
  };
  return view(session, 0);
}

export function resumeReplay(token: string): Promise<ReplayView> {
  return view(open(token), 0);
}

export async function stepReplay(token: string, order: { side: Side; pct: Fraction } | null): Promise<ReplayView> {
  const s = open(token);
  if (isFinished(s)) return view(s, s.cursor);
  const orders = order ? [...s.orders, { day: s.cursor, ...order }] : s.orders;
  return view({ ...s, orders, cursor: s.cursor + 1 }, s.cursor + 1);
}

/** Jump to the last day without trading again. Returns only the finished token. */
export function finishReplay(token: string): string {
  const s = open(token);
  return seal({ ...s, cursor: s.length - 1 });
}

function open(token: string): Session {
  const s = unseal(token);
  if (!s) throw new ReplayError("This replay has expired. Start a new one.");
  return s;
}

async function view(s: Session, revealFrom: number): Promise<ReplayView> {
  const [window, coin] = await Promise.all([loadWindow(s), findCoin({ id: s.coin })]);
  if (!coin) throw new ReplayError("We couldn't find that coin.");
  const seen = window.slice(0, s.cursor + 1); // nothing below this line can see the future
  const base = s.blind ? 100 / seen[s.lead - 1].c : 1;
  const price = (v: number) => Number((v * base).toPrecision(7));
  const toDay = (i: number) => i - s.lead + 1;

  const sim = simulate(seen, s.orders);
  // Forget orders that couldn't fill, e.g. selling with nothing held.
  const orders = s.orders.filter((o) => sim.fills.some((f) => f.day === o.day));

  return {
    token: seal({ ...s, orders }),
    coin: { name: coin.name, symbol: coin.symbol, slug: coin.slug },
    kind: s.kind,
    blind: s.blind,
    day: toDay(s.cursor),
    days: s.length - s.lead,
    lead: s.lead,
    candles: seen.slice(revealFrom).map((c, i) => ({
      day: toDay(revealFrom + i),
      o: price(c.o),
      h: price(c.h),
      l: price(c.l),
      c: price(c.c),
      ...(s.blind ? {} : { date: new Date(c.t).toISOString().slice(0, 10) }),
    })),
    account: {
      value: sim.value,
      cash: sim.cash,
      coins: sim.value - sim.cash,
      invested: sim.qty > 0,
    },
    fall: fallAt(seen, s.cursor, s.lead).fall,
    trades: sim.fills.map((f) => ({ side: f.side, price: price(f.price), amount: f.cash, day: toDay(f.fillDay) })),
    pressure: pressureAt(seen, s.cursor, s.lead),
    done: isFinished(s),
  };
}
