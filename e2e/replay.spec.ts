import { call, dayNow, expect, noSidewaysScroll, open, play, test } from "./helpers";

const COIN = "nervos-network";
const trade = (side: "Buy" | "Sell", pct: number) => new RegExp(`^${side} ${pct}% of`);

test("every offered scenario starts, blind and not", async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto(`/coin/${COIN}/practice`);
  const names = await page.locator("form li button span.font-serif.text-title").allTextContents();
  expect(names.length).toBeGreaterThanOrEqual(4);
  for (const name of ["Surprise me", ...names])
    for (const blind of [true, false]) {
      await open(page, COIN, new RegExp(name), blind);
      await expect(page.locator("header span").first()).toHaveText(blind ? /, blind$/ : /, \d{1,2} \w+ 20\d\d$/);
      await expect(page.getByRole("img", { name: /Price chart up to day 0/ })).toBeVisible();
    }
});

test("buy and sell every size, hold a day, and only trade what you have", async ({ page }) => {
  await open(page, COIN, /The worst crash/);
  const buy = [25, 50, 100].map((p) => page.getByRole("button", { name: trade("Buy", p) }));
  const sell = [25, 50, 100].map((p) => page.getByRole("button", { name: trade("Sell", p) }));
  for (const b of sell) await expect(b).toBeDisabled(); // nothing to sell yet

  let day = 0;
  const press = async (b: ReturnType<typeof page.getByRole>) => {
    await b.click();
    await expect(page.locator("header strong")).toHaveText(String(++day));
  };
  await press(page.getByRole("button", { name: "Wait a day" }));
  await press(buy[0]);
  await expect(page.getByText(/^Bought \$25\.00 at/)).toBeVisible();
  await press(buy[1]);
  await expect(page.getByText(/^Bought \$37\.50 at .+ the open of day 3\.$/)).toBeVisible();
  await press(buy[2]);
  await expect(page.getByText(/^Bought \$37\.50 at .+ the open of day 4\.$/)).toBeVisible();
  for (const b of buy) await expect(b).toBeDisabled(); // no cash left
  await press(page.getByRole("button", { name: /^Hold/ }));
  for (const b of sell) await press(b);
  for (const b of sell) await expect(b).toBeDisabled();
  await expect(page.locator("dd").last()).toHaveText("$0.00");
  await noSidewaysScroll(page);
});

test("the server ignores trades you can't make", async ({ request }) => {
  const start = await call(request, { do: "start", slug: COIN, kind: "crash", blind: true });
  const sold = await call(request, { do: "step", token: start.token, order: { side: "sell", pct: 100 } });
  expect(sold.trades).toEqual([]);
  expect(sold.account).toEqual({ value: 100, cash: 100, coins: 0, invested: false });
  const all = await call(request, { do: "step", token: sold.token, order: { side: "buy", pct: 100 } });
  const again = await call(request, { do: "step", token: all.token, order: { side: "buy", pct: 100 } });
  expect(again.trades).toHaveLength(1);
  for (const order of [{ side: "buy", pct: 200 }, { side: "short", pct: 25 }, { side: "buy", pct: -25 }])
    expect((await request.post("/api/replay", { data: { do: "step", token: start.token, order } })).status()).toBe(400);
});

for (const speed of [1, 2, 4])
  test(`no click is lost or doubled while playing at ${speed}×`, async ({ page }) => {
    await open(page, COIN, /Down, then back/);
    const sent: string[] = [];
    page.on("request", (r) => {
      const body = r.url().endsWith("/api/replay") && r.postDataJSON();
      if (body?.do === "step" && body.order) sent.push(`${body.order.side} ${body.order.pct}`);
    });
    await page.getByRole("button", { name: `${speed}×` }).click();
    await page.getByRole("button", { name: "Play", exact: true }).click();
    const clicks: ["Buy" | "Sell", number][] = [["Buy", 25], ["Buy", 50], ["Sell", 25], ["Buy", 25], ["Sell", 50], ["Buy", 50], ["Sell", 100]];
    for (const [side, pct] of clicks) {
      await page.getByRole("button", { name: trade(side, pct) }).click(); // lands wherever the animation happens to be
      await page.waitForTimeout(90);
    }
    await expect.poll(() => sent.length).toBe(clicks.length);
    await page.waitForTimeout(800);
    expect(sent).toEqual(clicks.map(([s, p]) => `${s.toLowerCase()} ${p}`));
    await page.getByRole("button", { name: "Skip to the end" }).click();
    const rows = page.getByRole("table").last().locator("tbody tr");
    await expect(rows).toHaveCount(clicks.length);
    for (const [i, [side]] of clicks.entries()) await expect(rows.nth(i)).toContainText(side === "Buy" ? "Bought" : "Sold");
  });

test("a double tap is one order", async ({ page }) => {
  await open(page, COIN, /Down, then back/);
  await page.getByRole("button", { name: trade("Buy", 25) }).dblclick();
  await page.waitForTimeout(2000);
  expect(await dayNow(page)).toBe(1);
  await expect(page.locator("dd").first()).toHaveText("$75.00");
});

test("playback runs faster at higher speeds and can be paused", async ({ page }) => {
  await open(page, COIN, /The wildest stretch/);
  const playButton = page.getByRole("button", { name: "Play", exact: true });
  const pauseButton = page.getByRole("button", { name: "Pause", exact: true });
  const daysIn = async (speed: number) => {
    await page.getByRole("button", { name: `${speed}×` }).click();
    const from = await dayNow(page);
    const until = Date.now() + 5000;
    while (Date.now() < until) {
      if (await playButton.isVisible()) await playButton.click(); // a sharp move stops it by design
      await page.waitForTimeout(40);
    }
    if (await pauseButton.isVisible()) await pauseButton.click();
    await page.waitForTimeout(900);
    return (await dayNow(page)) - from;
  };
  const slow = await daysIn(1);
  const fast = await daysIn(4);
  expect(slow).toBeGreaterThanOrEqual(3);
  expect(slow).toBeLessThanOrEqual(7);
  expect(fast).toBeGreaterThan(slow * 1.8);
  const at = await dayNow(page);
  await page.waitForTimeout(1500);
  expect(await dayNow(page)).toBe(at);
});

test("a replay survives a reload", async ({ page }) => {
  await open(page, COIN, /The worst crash/);
  await page.getByRole("button", { name: trade("Buy", 50) }).click();
  await expect(page.locator("header strong")).toHaveText("1");
  await page.waitForTimeout(700);
  const value = (await page.locator("aside .text-figure").textContent())!;
  await page.reload();
  await expect(page.locator("header strong")).toHaveText("1");
  await expect(page.locator("dd").first()).toHaveText("$50.00");
  await expect(page.locator("aside .text-figure")).toHaveText(value);
});

test.describe("failed requests", () => {
  test.use({ allowErrors: [/status of 503/] });

  test("a click whose request fails is kept and can be retried", async ({ page }) => {
    await open(page, COIN, /The worst crash/);
    const error = "Price data isn't answering right now. Try again in a moment.";
    await page.route("**/api/replay", (r) => r.fulfill({ status: 503, json: { error } }), { times: 1 });
    await page.getByRole("button", { name: trade("Buy", 25) }).click();
    await expect(page.getByText(error)).toBeVisible();
    expect(await dayNow(page)).toBe(0);
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.locator("header strong")).toHaveText("1");
    await expect(page.locator("dd").first()).toHaveText("$75.00");
  });
});

test("blind: no future days, dates or real prices reach the browser", async ({ page, request }) => {
  test.setTimeout(240_000);
  const REACHED = 12;
  // The same scenario with dates and prices shown, so we know what must stay hidden.
  const { days } = await play(request, { slug: COIN, kind: "crash" }, []);
  const day = (n: number) => days.find((d) => d.day === n)!;

  await page.goto(`/coin/${COIN}/practice`);
  const bodies: Promise<{ url: string; text: string }>[] = [];
  page.on("response", (r) => {
    if (new URL(r.url()).pathname.match(/^\/(api|replay)/)) bodies.push(r.text().then((text) => ({ url: r.url(), text }), () => ({ url: r.url(), text: "" })));
  });
  await page.getByRole("button", { name: /The worst crash/ }).click();
  await expect(page.locator("header strong")).toHaveText("0");
  for (let n = 1; n <= REACHED; n++) {
    await page.waitForTimeout(320); // not a double tap
    await page.getByRole("button", { name: /^(Wait a day|Hold)/ }).click();
    await expect(page.locator("header strong")).toHaveText(String(n));
  }

  const traffic = await Promise.all(bodies);
  const replies = traffic.filter((t) => t.url.endsWith("/api/replay")).map((t) => JSON.parse(t.text));
  const steps = replies.filter((r) => r.candles.length === 1);
  const opened = replies.filter((r) => r.day === 0);
  expect(steps.map((r) => r.candles[0].day)).toEqual(Array.from({ length: REACHED }, (_, i) => i + 1));
  for (const r of opened) {
    expect(r.candles).toHaveLength(r.lead);
    expect(r.candles.at(-1)).toMatchObject({ day: 0, c: 100 });
  }

  const index = (v: number) => Number(((v * 100) / day(0).c).toPrecision(7));
  expect(steps[0].candles[0].c).toBeCloseTo(index(day(1).c), 3); // so the comparison below means something

  const all = traffic.map((t) => t.text.replace(/"token":"[^"]+"/g, "")).join("\n");
  expect(all).not.toMatch(/"date"|20\d\d-\d\d-\d\d|\b1[789]\d{8}(\d{3})?\b/);
  const numbers = new Set((all.match(/-?\d+(\.\d+)?(e-?\d+)?/g) ?? []).map(Number));
  const fields = (d: (typeof days)[number]) => [d.o, d.h, d.l, d.c];
  const shown = new Set(days.filter((d) => d.day <= REACHED).flatMap(fields).map(index));
  for (const d of days) {
    for (const v of fields(d)) expect(numbers.has(v), `real price of day ${d.day}`).toBe(false);
    if (d.day <= REACHED) continue;
    for (const v of fields(d).map(index)) if (!shown.has(v)) expect(numbers.has(v), `future day ${d.day}`).toBe(false);
  }
  // The token the browser holds is encrypted, so its dates can't be read either.
  expect(Buffer.from(opened[0].token, "base64url").toString("latin1")).not.toMatch(/\[1,"|,4948,/);
});

test("an unfinished or altered replay has no debrief", async ({ request }) => {
  const { token } = await call(request, { do: "start", slug: COIN, kind: "crash", blind: true });
  expect((await request.get(`/debrief/${token}`)).status()).toBe(404);
  expect((await request.get(`/api/card/${token}`)).status()).toBe(404);
  const changed = token.slice(0, 40) + (token[40] === "A" ? "B" : "A") + token.slice(41);
  expect((await request.post("/api/replay", { data: { do: "step", token: changed, order: null } })).status()).toBe(409);
});

test.describe("reduced motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("values change at once and nothing animates", async ({ page }) => {
    for (const path of ["/", "/coin/solana", "/method", "/progress"]) {
      await page.goto(path);
      await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(150);
      expect(await page.evaluate(() => document.getAnimations().length), path).toBe(0);
      expect(await page.locator("[data-waiting]").count(), path).toBe(0);
    }
    await open(page, COIN, /The wildest stretch/);
    await page.getByRole("button", { name: trade("Buy", 100) }).click();
    await expect(page.locator("header strong")).toHaveText("1");
    await page.evaluate(() => {
      const w = window as unknown as { seen: Record<string, string[]>; moving: number };
      w.seen = {};
      w.moving = 0;
      const look = () => {
        const list = (w.seen[document.querySelector("header strong")!.textContent!] ??= []);
        const value = document.querySelector("aside .text-figure")!.textContent!;
        if (list.at(-1) !== value) list.push(value);
        w.moving += document.getAnimations().length;
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    for (let i = 2; i <= 6; i++) {
      await page.getByRole("button", { name: /^Hold/ }).click();
      await expect(page.locator("header strong")).toHaveText(String(i));
      await page.waitForTimeout(400);
    }
    const { seen, moving } = await page.evaluate(() => {
      const w = window as unknown as { seen: Record<string, string[]>; moving: number };
      return { seen: w.seen, moving: w.moving };
    });
    for (const [day, values] of Object.entries(seen)) expect(values, `day ${day}`).toHaveLength(1);
    expect(moving).toBe(0);
  });
});
