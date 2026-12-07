import { FEE, SLIPPAGE, START_CASH } from "./rules";
import type { Candle, Fill, Order } from "./types";

export interface Simulation {
  cash: number;
  qty: number;
  fills: Fill[];
  feesPaid: number;
  /** Account value at each day's close, for every candle passed in. */
  equity: number[];
  /** Coins held at each day's close. */
  held: number[];
  value: number;
}

/** Amounts below this are rounding dust, not something a user can trade. */
export const DUST = 0.005;

/**
 * Replays `orders` over `candles`. Pure: the same inputs always give the same result.
 * An order placed on the last candle stays pending, because there is no next open yet.
 */
export function simulate(candles: Candle[], orders: Order[]): Simulation {
  const byDay = new Map(orders.map((o) => [o.day, o]));
  let cash = START_CASH;
  let qty = 0;
  let feesPaid = 0;
  const fills: Fill[] = [];
  const equity: number[] = [];
  const held: number[] = [];

  candles.forEach((candle, i) => {
    const order = byDay.get(i - 1);
    const fill = order && fillOrder(order, candle.o, cash, qty);
    if (fill) {
      fills.push(fill);
      feesPaid += fill.fee;
      if (fill.side === "buy") {
        cash = fill.pct === 100 ? 0 : cash - fill.cash;
        qty += fill.qty;
      } else {
        cash += fill.cash;
        qty = fill.pct === 100 ? 0 : qty - fill.qty;
      }
    }
    equity.push(cash + qty * candle.c);
    held.push(qty);
  });

  return { cash, qty, fills, feesPaid, equity, held, value: equity.at(-1) ?? START_CASH };
}

function fillOrder(order: Order, open: number, cash: number, qty: number): Fill | null {
  const share = order.pct / 100;
  if (order.side === "buy") {
    const spend = cash * share;
    if (spend < DUST) return null;
    const fee = spend * FEE;
    const price = open * (1 + SLIPPAGE);
    return { ...order, fillDay: order.day + 1, price, qty: (spend - fee) / price, cash: spend, fee };
  }
  const coins = qty * share;
  if (coins <= 0) return null;
  const price = open * (1 - SLIPPAGE);
  const gross = coins * price;
  const fee = gross * FEE;
  return { ...order, fillDay: order.day + 1, price, qty: coins, cash: gross - fee, fee };
}

/** Buy everything at the first possible fill and never touch it: same costs as the user pays. */
export function buyAndHold(candles: Candle[], firstDecisionDay: number): Simulation {
  return simulate(candles, [{ day: firstDecisionDay, side: "buy", pct: 100 }]);
}

export interface Drawdown {
  /** Positive share lost from peak to trough, 0 to 1. */
  depth: number;
  peak: number;
  trough: number;
}

/** Deepest fall from a running peak. Indices refer to `values`. */
export function maxDrawdown(values: number[]): Drawdown {
  let peakAt = 0;
  let worst: Drawdown = { depth: 0, peak: 0, trough: 0 };
  values.forEach((v, i) => {
    if (v > values[peakAt]) peakAt = i;
    const depth = values[peakAt] > 0 ? 1 - v / values[peakAt] : 0;
    if (depth > worst.depth) worst = { depth, peak: peakAt, trough: i };
  });
  return worst;
}
