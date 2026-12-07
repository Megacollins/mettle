import { describe, expect, it } from "vitest";
import { replay, type Decision } from "../e2e/rules";
import { mettleScore } from "@/lib/engine/score";
import { simulate } from "@/lib/engine/simulate";
import type { Order } from "@/lib/engine/types";
import { flat, fromCloses, ramp } from "./helpers";

const LEAD = 14;

/** The engine's score and the one worked out from the Method page, for the same decisions. */
function both(closes: number[], decisions: Decision[]) {
  const candles = fromCloses(closes);
  const orders = decisions.map((d): Order => ({ ...d, day: d.day + LEAD - 1 }));
  const score = mettleScore(candles, simulate(candles, orders), LEAD);
  const engine = score && Object.fromEntries(score.parts.map((p) => [p.key, p.points]));
  const published = replay(candles.map((c, i) => ({ ...c, day: i - LEAD + 1 })), decisions).score;
  return { engine, published };
}

describe("the score does what the Method page says", () => {
  it("counts a slow fall as a test of calm even if a little was sold on the way", () => {
    const { engine, published } = both(
      [...flat(LEAD + 2), ...ramp(100, 70, 40)],
      [{ day: 0, side: "buy", pct: 50 }, { day: 20, side: "sell", pct: 25 }],
    );
    expect(published!.calm).toBe(40);
    expect(engine).toEqual(published);
  });

  it("agrees on hundreds of random players and markets", () => {
    let seed = 7;
    const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    for (let run = 0; run < 600; run++) {
      const closes = [100];
      const wild = 0.02 + random() * 0.12;
      while (closes.length < LEAD + 21 + Math.floor(random() * 70)) closes.push(closes.at(-1)! * Math.exp((random() - 0.5) * 2 * wild));
      const decisions: Decision[] = [];
      const busy = random() * 0.4;
      for (let day = 0; day < closes.length - LEAD; day++)
        if (random() < busy) decisions.push({ day, side: random() < 0.5 ? "buy" : "sell", pct: ([25, 50, 100] as const)[Math.floor(random() * 3)] });
      const { engine, published } = both(closes, decisions);
      expect(engine, `run ${run}`).toEqual(published);
    }
  });
});
