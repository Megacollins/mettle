import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, it, vi } from "vitest";

const DAY = 86_400_000;

it("the example still appears when CoinMarketCap hangs and the stored prices are old", { timeout: 20_000 }, async () => {
  vi.spyOn(process, "cwd").mockReturnValue(mkdtempSync(path.join(tmpdir(), "mettle-")));
  vi.stubEnv("CMC_API_KEY", "test");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  // Flat, halved over 20 days, then all the way back.
  const price = (i: number) => (i < 200 ? 100 : i < 220 ? 100 - (i - 200) * 2.5 : Math.min(110, 50 + (i - 220) * 2));
  const end = Math.floor(Date.now() / DAY) * DAY - DAY;
  const rows = Array.from({ length: 365 }, (_, i) => {
    const at = new Date(end - (364 - i) * DAY).toISOString();
    return [price(Math.max(0, i - 1)), price(i) + 1, price(i) - 1, price(i), 0, 0, at, at, at, at];
  });
  vi.stubGlobal("fetch", async (url: string) =>
    Response.json({ status: { error_code: 0 }, data: url.includes("/map") ? [{ id: 5426, name: "Solana", symbol: "SOL", slug: "solana", rank: 5 }] : url.includes("ohlcv") ? rows : [] }),
  );
  const { getSample } = await import("@/lib/sample");
  expect((await getSample())?.coin).toBe("Solana");
  // Let the saving finish, or the next visit joins these requests instead of making its own.
  const { getDaily, getMoodHistory } = await import("@/lib/cmc/coins");
  await Promise.all([getDaily(1), getMoodHistory()]);
  await new Promise((r) => setTimeout(r, 500));

  vi.useFakeTimers({ now: Date.now() + 2 * DAY });
  vi.stubGlobal("fetch", () => new Promise(() => {}));
  const started = Date.now();
  let shown: { coin?: string; after: number } | undefined;
  void getSample().then((s) => (shown = { coin: s?.coin, after: Date.now() - started }));
  await vi.advanceTimersByTimeAsync(30_000);
  vi.useRealTimers();
  expect(shown?.coin).toBe("Solana");
  expect(shown?.after).toBeLessThan(5500); // the front page gives up at 6000
});
