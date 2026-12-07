import { test as base, expect, type APIRequestContext, type Page } from "@playwright/test";
import type { Day, Decision } from "./rules";

/** Fails any test whose page logs an error or throws, unless the test expects that error. */
export const test = base.extend<{ allowErrors: RegExp[]; quiet: void }>({
  allowErrors: [[], { option: true }],
  quiet: [
    async ({ page, allowErrors }, run) => {
      const seen: string[] = [];
      page.on("console", (m) => m.type() === "error" && seen.push(`${m.text()} (${m.location().url})`));
      page.on("pageerror", (e) => seen.push(String(e)));
      await run();
      expect(seen.filter((s) => !allowErrors.some((ok) => ok.test(s))), "console errors").toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

export interface View {
  token: string;
  day: number;
  days: number;
  lead: number;
  candles: Day[];
  done: boolean;
  trades: { side: string; price: number; amount: number; day: number }[];
  account: { value: number; cash: number; coins: number; invested: boolean };
}

export async function call(request: APIRequestContext, data: object): Promise<View> {
  const res = await request.post("/api/replay", { data });
  expect(res.ok(), `${JSON.stringify(data).slice(0, 80)}: ${res.status()}`).toBe(true);
  return res.json();
}

/** Plays a whole replay through the API, one day at a time, and keeps every candle it was shown. */
export async function play(request: APIRequestContext, start: { slug: string; kind: string }, decisions: Decision[]) {
  let view = await call(request, { do: "start", slug: start.slug, kind: start.kind, blind: false });
  const days = [...view.candles];
  while (!view.done) {
    const d = decisions.find((x) => x.day === view.day);
    view = await call(request, { do: "step", token: view.token, order: d ? { side: d.side, pct: d.pct } : null });
    days.push(...view.candles);
  }
  return { view, days };
}

/** Makes one opening buy, then skips to the end. */
export async function quick(request: APIRequestContext, slug: string, kind: string, pct: 25 | 50 | 100, blind = true) {
  const start = await call(request, { do: "start", slug, kind, blind });
  const bought = await call(request, { do: "step", token: start.token, order: { side: "buy", pct } });
  return (await call(request, { do: "finish", token: bought.token })).token;
}

/** Opens a scenario from the picker, as a visitor would. */
export async function open(page: Page, slug: string, name: RegExp, blind = true) {
  await page.goto(`/coin/${slug}/practice`);
  const box = page.getByRole("checkbox");
  await expect(box).toBeChecked();
  if (!blind) await box.uncheck();
  await page.getByRole("button", { name }).click();
  await expect(page.locator("header strong")).toHaveText("0");
}

export const dayNow = async (page: Page) => Number(await page.locator("header strong").textContent());

export const noSidewaysScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), "sideways scroll").toBeLessThanOrEqual(0);
