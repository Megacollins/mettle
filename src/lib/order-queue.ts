import type { Fraction, Side } from "./engine/types";

export interface Order {
  side: Side;
  pct: Fraction;
}
/** One day's decision. */
export type Turn = Order | "hold";

/** The parts of a replay view the queue needs. */
export interface TurnView {
  token: string;
  day: number;
  days: number;
  done: boolean;
  pressure: unknown;
  account: { cash: number; invested: boolean };
}

/** Two taps on the same button this close together are one tap. */
export const DOUBLE_TAP = 300;
const CENT = 0.01;

const same = (a: Turn, b: Turn) => (a === "hold" || b === "hold" ? a === b : a.side === b.side && a.pct === b.pct);

/** What could still be done once every waiting turn has been played. */
export function options(view: TurnView, waiting: readonly Turn[]) {
  let cash = view.account.cash >= CENT;
  let coins = view.account.invested;
  for (const t of waiting) {
    if (t === "hold") continue;
    if (t.side === "buy") [cash, coins] = [cash && t.pct < 100, true];
    else [cash, coins] = [true, coins && t.pct < 100];
  }
  const daysLeft = !view.done && view.day + waiting.length < view.days;
  return { buy: daysLeft && cash, sell: daysLeft && coins, hold: daysLeft };
}

/**
 * Plays decisions one at a time, in the order they were made. A click made while a day is
 * loading waits its turn, and a failed request leaves the queue as it was. Sending a turn
 * again is safe: the server derives everything from the token, so a token plus a turn always
 * gives the same next day.
 */
export class OrderQueue<V extends TurnView> {
  /** How long the last request took in ms, so a slow connection doesn't stretch every day. */
  lastWait = 0;
  private waiting: Turn[] = [];
  private view: V | null = null;
  private running: Promise<void> | null = null;
  private lastTap: { turn: Turn; at: number } | null = null;

  constructor(
    private readonly on: {
      send: (token: string, order: Order | null) => Promise<V>;
      day: (view: V) => void;
      waiting: (turns: readonly Turn[]) => void;
      failed: (error: Error) => void;
    },
    private readonly now: () => number = () => performance.now(),
  ) {}

  start(view: V) {
    this.view = view;
  }

  /** A click. False when it was the second half of a double tap, or there is nothing to do it with. */
  add(turn: Turn): boolean {
    if (!this.view) return false;
    const at = this.now();
    const doubled = this.lastTap && same(this.lastTap.turn, turn) && at - this.lastTap.at < DOUBLE_TAP;
    if (doubled || !options(this.view, this.waiting)[turn === "hold" ? "hold" : turn.side]) return false;
    this.lastTap = { turn, at };
    this.change([...this.waiting, turn]);
    void this.run();
    return true;
  }

  /** Playback: one day passes, unless a decision is already moving time along. */
  tick() {
    if (!this.waiting.length) void this.run(true);
  }

  retry() {
    return this.run();
  }

  cancel() {
    if (!this.running) this.change([]);
  }

  /** The latest token, once everything clicked so far has been played. Null if that failed. */
  async settled(): Promise<V | null> {
    await this.run();
    return this.waiting.length ? null : this.view;
  }

  private run(tick = false): Promise<void> {
    this.running ??= this.play(tick).finally(() => (this.running = null));
    return this.running;
  }

  private async play(tick: boolean) {
    try {
      if (tick) await this.send(null);
      while (this.waiting.length && !this.view!.done) {
        const turn = this.waiting[0];
        await this.send(turn === "hold" ? null : turn, true);
      }
    } catch (error) {
      this.on.failed(error as Error);
    }
  }

  private async send(order: Order | null, fromQueue = false) {
    const asked = this.now();
    const next = await this.on.send(this.view!.token, order);
    this.lastWait = this.now() - asked;
    this.view = next;
    const rest = fromQueue ? this.waiting.slice(1) : this.waiting;
    // When the market does something sudden, days skipped in advance are no longer a decision.
    const kept = next.done ? [] : next.pressure ? rest.filter((t) => t !== "hold") : rest;
    if (kept.length !== this.waiting.length) this.change(kept);
    this.on.day(next);
  }

  private change(turns: Turn[]) {
    this.waiting = turns;
    this.on.waiting(turns);
  }
}
