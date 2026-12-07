import type { Page } from "@playwright/test";
import { expect, noSidewaysScroll, open, play, quick, test } from "./helpers";
import { hold, pct, replay, usd, type Decision } from "./rules";

const row = (page: Page, name: RegExp) => page.getByRole("row", { name }).locator("td").last();
const figure = (page: Page, name: string) => page.locator("dl > div", { has: page.locator("dt", { hasText: new RegExp(`^${name}$`) }) }).locator("dd").first();

const RUNS: { name: string; slug: string; kind: string; decisions: Decision[] }[] = [
  { name: "buys everything and holds", slug: "nervos-network", kind: "recovery", decisions: [{ day: 0, side: "buy", pct: 100 }] },
  {
    name: "sells a little now and then",
    slug: "solana",
    kind: "recent",
    decisions: [{ day: 0, side: "buy", pct: 50 }, { day: 20, side: "sell", pct: 25 }, { day: 45, side: "sell", pct: 25 }],
  },
  {
    name: "trades far too often",
    slug: "bitcoin",
    kind: "recent",
    decisions: Array.from({ length: 12 }, (_, i): Decision => ({ day: i * 3, side: i % 2 ? "sell" : "buy", pct: i % 4 === 3 ? 100 : 50 })),
  },
  { name: "never buys", slug: "pepe", kind: "crash", decisions: [] },
];

for (const run of RUNS)
  test(`figures match the published rules: a player who ${run.name}`, async ({ page, request }) => {
    const { view, days } = await play(request, run, run.decisions);
    const me = replay(days, run.decisions);
    await page.goto(`/debrief/${view.token}`);

    await expect(page.getByRole("table").first().locator("tr").nth(1).locator("td")).toHaveText(usd(hold(days).value));
    await expect(figure(page, "Final balance")).toHaveText(usd(me.value));
    await expect(figure(page, "Your worst fall")).toHaveText(pct(me.accountFall));
    await expect(figure(page, "Trades")).toHaveText(String(me.trades.length));
    if (me.coinFall >= 0.1) await expect(page.getByText(new RegExp(`^Day \\d+: down ${pct(me.coinFall)} from the peak$`))).toBeVisible();

    if (me.trades.length) {
      const rows = page.getByRole("table").last().locator("tbody tr");
      await expect(rows).toHaveCount(me.trades.length);
      for (const [i, t] of me.trades.entries()) {
        await expect(rows.nth(i)).toContainText(`${t.side === "buy" ? "Bought" : "Sold"} ${usd(t.amount)}`);
        await expect(rows.nth(i)).toContainText(t.day ? `Day ${t.day}` : "At the start");
        await expect(rows.nth(i).locator("td").last()).toHaveText(/^(Extreme fear|Fear|Neutral|Greed|Extreme greed) \(\d+\)$/i);
      }
    }
    if (me.score) {
      for (const [part, max] of [["Calm", 40], ["Patience", 25], ["Restraint", 20], ["Sizing", 15]] as const)
        await expect(figure(page, part), part).toHaveText(`${me.score[part.toLowerCase() as keyof typeof me.score]} of ${max}`);
      await expect(page.locator(".count-value")).toHaveText(String(me.total));
    } else await expect(page.getByRole("heading", { name: "No Mettle score" })).toBeVisible();

    // Bitcoin over the same days. Its own "recent" replay covers the last 90.
    if (run.kind === "recent" && run.slug !== "bitcoin") {
      const btc = (await play(request, { slug: "bitcoin", kind: "recent" }, [])).days;
      const same = days.map((d) => ({ ...btc.find((b) => b.date === d.date)!, day: d.day }));
      expect(same.every((d) => d.date)).toBe(true);
      await expect(row(page, /Bought Bitcoin on day 1 and held/)).toHaveText(usd(hold(same).value));
    }
    await expect(page.getByText(/^Written by /)).toBeVisible();
    // A description list may only wrap its terms once, or screen readers lose the pairs.
    expect(await page.locator("dl dt, dl dd").evaluateAll((l) => l.filter((e) => !e.matches("dl > *, dl > div > *")).length)).toBe(0);
    await noSidewaysScroll(page);
  });

for (const [name, slug] of [["The worst crash", "solana"], ["Down, then back", "nervos-network"]])
  test(`the fall is the same on the card and in the debrief: ${name}`, async ({ page }) => {
    await page.goto(`/coin/${slug}/practice`);
    const card = (await page.getByRole("button", { name: new RegExp(name) }).textContent())!.match(/−(\d+%)/)![1];
    await open(page, slug, new RegExp(name));
    await page.getByRole("button", { name: /^Buy 100%/ }).click();
    await page.getByRole("button", { name: "Skip to the end" }).click();
    await expect(page.getByText(new RegExp(`^Day \\d+: down ${card} from the peak$`))).toBeVisible();
  });

test("the share card is a 1200 × 630 image", async ({ page, request }) => {
  const token = await quick(request, "nervos-network", "recovery", 50);
  const res = await request.get(`/api/card/${token}`);
  expect(res.headers()["content-type"]).toBe("image/png");
  const png = await res.body();
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  await page.goto(`/debrief/${token}`);
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", new RegExp(`/api/card/${token}`));
});

test.describe("bad links", () => {
  test.use({ allowErrors: [/status of 404/] });

  test("an altered or made-up token is a clean not-found", async ({ page, request }) => {
    const token = await quick(request, "nervos-network", "recovery", 50);
    const altered = token.slice(0, 50) + (token[50] === "A" ? "B" : "A") + token.slice(51);
    for (const bad of [altered, token.slice(0, -4), "nonsense", "a".repeat(3000), "%F0%9F%92%A9"]) {
      const res = await page.goto(`/debrief/${bad}`);
      expect(res!.status(), bad.slice(0, 20)).toBe(404);
      await expect(page.getByRole("heading", { name: "There’s nothing at this address." })).toBeVisible();
      expect((await request.get(`/api/card/${bad}`)).status()).toBe(404);
    }
  });
});
