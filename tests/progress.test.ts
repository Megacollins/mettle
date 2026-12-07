import { describe, expect, it } from "vitest";
import { achievements, type RunSummary } from "@/lib/progress";

const run = (over: Partial<RunSummary> = {}, slug = "solana"): RunSummary => ({
  id: "x",
  token: "x",
  coin: { name: slug, symbol: slug, slug },
  kind: "crash",
  days: 60,
  blind: true,
  value: 90,
  holdValue: 80,
  score: 60,
  calmTested: false,
  labels: [],
  heldDepth: 0,
  ...over,
});
const earned = (runs: RunSummary[]) => achievements(runs).filter((a) => a.earned).map((a) => a.name);

describe("achievements", () => {
  it("start unearned", () => {
    expect(earned([])).toEqual([]);
    expect(earned([run()])).toEqual([]);
  });
  it("need the behaviour itself, not a lucky result", () => {
    expect(earned([run({ value: 900 })])).toEqual([]);
    expect(earned([run({ heldDepth: 0.39 })])).toEqual([]);
    expect(earned([run({ heldDepth: 0.4 })])).toEqual(["Held through a 40% drop"]);
  });
  it("count calm only when it was tested and kept", () => {
    const calm = run({ calmTested: true });
    expect(earned([calm, calm, run()])).toEqual([]);
    expect(earned([calm, calm, run({ calmTested: true, labels: ["panic_sold"] })])).toEqual([]);
    expect(earned([calm, calm, calm])).toEqual(["Three calm storms"]);
  });
  it("compare a later run with the first on the same coin (newest first)", () => {
    expect(earned([run({ score: 80 }), run({ score: 60 })])).toEqual(["Learned from it"]);
    expect(earned([run({ score: 60 }), run({ score: 80 })])).toEqual([]);
    expect(earned([run({ score: 80 }), run({ score: 60 }, "pepe")])).toEqual([]);
  });
});
