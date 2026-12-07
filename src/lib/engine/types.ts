/** One UTC day of trading. Prices are in USD. */
export interface Candle {
  /** UTC midnight that opens the day, in ms. */
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
}

export type Side = "buy" | "sell";
export type Fraction = 25 | 50 | 100;

/**
 * A decision made after seeing the close of `day`. Fills at the next candle's open.
 * `day` is an index into the replay window (lead-in days included).
 */
export interface Order {
  day: number;
  side: Side;
  /** Percent of available cash (buy) or of coins held (sell). */
  pct: Fraction;
}

export interface Fill extends Order {
  /** Index of the candle whose open filled the order (always `day + 1`). */
  fillDay: number;
  /** Price actually paid or received per coin, slippage included. */
  price: number;
  qty: number;
  /** Cash that left (buy) or arrived (sell), fee included. */
  cash: number;
  fee: number;
}

export type ScenarioKind = "crash" | "rally" | "volatile" | "recovery" | "recent" | "random";

export interface Scenario {
  kind: ScenarioKind;
  /** First and last candle of the window in the coin's full history, inclusive. */
  from: number;
  to: number;
  /** Days shown before the first decision, for context. */
  lead: number;
  /** The move that defines the scenario, e.g. -0.62 for a 62% fall. */
  move: number;
}
