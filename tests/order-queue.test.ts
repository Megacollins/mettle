import { describe, expect, it } from "vitest";
import { DOUBLE_TAP, options, OrderQueue, type Order, type Turn, type TurnView } from "@/lib/order-queue";

const BUY: Order = { side: "buy", pct: 100 };
const SELL: Order = { side: "sell", pct: 100 };
const SELL_25: Order = { side: "sell", pct: 25 };

const first = (over: Partial<TurnView> = {}): TurnView => ({
  token: "0",
  day: 0,
  days: 20,
  done: false,
  pressure: null,
  account: { cash: 0, invested: true },
  ...over,
});

/** A server that answers only when told to, so clicks can land while a day is loading. */
function setup(start = first()) {
  const sent: { token: string; order: Order | null }[] = [];
  const answers: { ok: (over?: Partial<TurnView>) => Promise<void>; fail: () => Promise<void> }[] = [];
  const errors: string[] = [];
  const days: number[] = [];
  let waiting: readonly Turn[] = [];
  let clock = 0;
  let view = start;
  const flush = () => new Promise<void>((r) => setTimeout(r));
  const queue = new OrderQueue<TurnView>(
    {
      send: (token, order) =>
        new Promise((resolve, reject) => {
          sent.push({ token, order });
          answers.push({
            ok: (over = {}) => {
              const day = view.day + 1;
              const account = order ? { cash: order.side === "sell" ? 50 : 0, invested: order.side === "buy" || order.pct < 100 } : view.account;
              view = { ...view, pressure: null, token: String(day), day, done: day >= view.days, account, ...over };
              resolve(view);
              return flush();
            },
            fail: () => {
              reject(new Error("offline"));
              return flush();
            },
          });
        }),
      day: (v) => days.push(v.day),
      waiting: (t) => (waiting = t),
      failed: (e) => errors.push(e.message),
    },
    () => clock,
  );
  queue.start(start);
  return { queue, sent, answers, errors, days, waiting: () => waiting, wait: (ms: number) => (clock += ms) };
}

describe("order queue", () => {
  it("keeps a Sell clicked while Hold a day is loading, and sends it once", async () => {
    const t = setup();
    t.queue.add("hold");
    t.wait(50);
    expect(t.queue.add(SELL)).toBe(true);
    expect(t.waiting()).toEqual(["hold", SELL]); // visible at once
    expect(t.sent).toHaveLength(1);
    await t.answers[0].ok();
    await t.answers[1].ok();
    expect(t.sent).toEqual([{ token: "0", order: null }, { token: "1", order: SELL }]);
    expect(t.waiting()).toEqual([]);
  });

  it("keeps a Sell when the day before it fails to load", async () => {
    const t = setup();
    t.queue.add("hold");
    t.queue.add(SELL);
    await t.answers[0].fail();
    expect(t.errors).toEqual(["offline"]);
    expect(t.waiting()).toEqual(["hold", SELL]);
    void t.queue.retry();
    await t.answers[1].ok();
    await t.answers[2].ok();
    expect(t.sent.map((s) => s.order)).toEqual([null, null, SELL]);
    expect(t.days).toEqual([1, 2]);
  });

  it("keeps a Sell clicked while playback is loading a day", async () => {
    const t = setup();
    t.queue.tick();
    t.queue.add(SELL);
    t.queue.tick(); // a late timer must not add a second day
    await t.answers[0].ok();
    await t.answers[1].ok();
    expect(t.sent.map((s) => s.order)).toEqual([null, SELL]);
  });

  it("plays a second order clicked while the first is loading", async () => {
    const t = setup();
    t.queue.add(SELL_25);
    t.wait(DOUBLE_TAP);
    expect(t.queue.add(SELL_25)).toBe(true);
    await t.answers[0].ok();
    await t.answers[1].ok();
    expect(t.sent.map((s) => s.order)).toEqual([SELL_25, SELL_25]);
  });

  it("treats a double tap as one order", async () => {
    const t = setup();
    expect(t.queue.add(SELL_25)).toBe(true);
    t.wait(DOUBLE_TAP - 1);
    expect(t.queue.add(SELL_25)).toBe(false);
    await t.answers[0].ok();
    expect(t.sent).toHaveLength(1);
  });

  it("doesn't spend a day on an order that can't fill", async () => {
    const t = setup();
    t.queue.add(SELL);
    t.wait(1000);
    expect(t.queue.add(SELL)).toBe(false);
    expect(t.queue.add(BUY)).toBe(true); // the sale will bring in cash
    await t.answers[0].ok();
    await t.answers[1].ok();
    expect(t.sent.map((s) => s.order)).toEqual([SELL, BUY]);
  });

  it("drops days skipped in advance when the market lurches, but not orders", async () => {
    const t = setup();
    t.queue.add("hold");
    t.wait(1000);
    t.queue.add("hold");
    t.queue.add(SELL);
    await t.answers[0].ok({ pressure: { kind: "drop", size: 0.3 } });
    expect(t.waiting()).toEqual([SELL]);
  });

  it("takes no more decisions than there are days left", () => {
    const view = first({ day: 18 });
    expect(options(view, ["hold"]).sell).toBe(true);
    expect(options(view, ["hold", "hold"]).sell).toBe(false);
  });

  it("waits for clicks in progress before the replay is finished early", async () => {
    const t = setup();
    t.queue.add(SELL);
    const settled = t.queue.settled();
    await t.answers[0].ok();
    expect((await settled)?.token).toBe("1");
  });
});
