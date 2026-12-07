import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Debrief } from "@/lib/debrief";

/** A stand-in for Claude: these tests check what we do with a note, not how well it is written. */
const create = vi.fn();
vi.mock("@anthropic-ai/sdk", () => {
  class Anthropic {
    static APIError = class extends Error {};
    beta = { messages: { create } };
  }
  return { default: Anthropic };
});
vi.mock("@/lib/store", () => ({ cached: (_: string, __: number, work: () => Promise<unknown>) => work() }));
const { explain } = await import("@/lib/explain");

const debrief = {
  id: "x",
  coin: { id: 9, name: "Testcoin", symbol: "TST", slug: "testcoin" },
  days: 52,
  value: 92.81,
  holdValue: 92.81,
  btcValue: 56.39,
  worstFall: 0.53,
  coinFall: { depth: 0.53, peakDay: 6, troughDay: 40 },
  fees: 0.1,
  trades: [{ side: "buy", pct: 100, decided: 0, mood: null }],
  labels: [],
  score: { total: 85, parts: [{ key: "calm", points: 40, max: 40 }, { key: "sizing", points: 0, max: 15 }] },
} as unknown as Debrief;
const says = (text: string, stop_reason = "end_turn") => create.mockResolvedValue({ stop_reason, content: [{ type: "text", text }] });
const GOOD = "You put everything in at once and then sat through a 53% fall without selling. That took nerve, but did you decide to hold, or just freeze?";

beforeEach(() => {
  create.mockReset();
  vi.stubEnv("ANTHROPIC_API_KEY", "test");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("the debrief note", () => {
  it("uses Claude's note when it keeps to the facts", async () => {
    says(GOOD);
    expect(await explain(debrief)).toEqual({ text: GOOD, by: "claude" });
  });

  it.each([
    ["a number that isn't in the results", () => says(GOOD.replace("53%", "61%"))],
    ["advice", () => says(`${GOOD} You should sell earlier next time.`)],
    ["a forecast", () => says(`${GOOD} Testcoin will recover.`)],
    ["a note that was cut off", () => says(GOOD, "max_tokens")],
    ["a failed request", () => create.mockRejectedValue(new Error("overloaded"))],
  ])("shows the rule-written note instead of %s", async (_, given) => {
    given();
    const note = await explain(debrief);
    expect(note.by).toBe("rules");
    expect(note.text).toContain("while Testcoin itself fell 53%");
  });

  it("doesn't call Claude without a key, or when nothing was bought", async () => {
    expect((await explain({ ...debrief, score: null })).by).toBe("rules");
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect((await explain(debrief)).by).toBe("rules");
    expect(create).not.toHaveBeenCalled();
  });
});
