import type { Page } from "@playwright/test";
import { expect, noSidewaysScroll, test } from "./helpers";

const MOVERS = "aside li a[href^='/coin/']";
const options = (page: Page) => page.getByRole("listbox").getByRole("option");
const PRICE = "article header .figures.text-figure";

test.describe("home", () => {
  test("shows this week's risers, the mood, a chart and the example", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Test your nerve before you risk your money.");
    await expect(page.getByRole("heading", { name: "Tempting this week" })).toBeVisible();
    await expect(page.locator(MOVERS)).toHaveCount(6);
    for (const m of await page.locator(MOVERS).allInnerTexts()) expect(m).toMatch(/[+−][\d.,]+%/);
    await expect(page.getByText(/Today’s market mood is .+, at \d+ out of 100, and all of crypto is worth about \$[\d.]+ trillion/)).toBeVisible();
    await expect(page.getByRole("img", { name: /daily price\. At its worst it fell/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: "See what you’ll get" })).toBeVisible();
    await expect(page.getByText(/^Example debrief, \d+ days of/)).toBeVisible();
    await noSidewaysScroll(page);
  });

  test("a riser's link opens that coin, with the red warning", async ({ page }) => {
    await page.goto("/");
    const first = page.locator(MOVERS).first();
    const name = (await first.locator("span").first().textContent())!;
    await first.click();
    await expect(page.getByRole("heading", { level: 1, name, exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: /is up [\d.,]+% this (week|month)\. Is that why you’re here\?|was listed (today|\d+ days? ago)/ })).toBeVisible();
    await noSidewaysScroll(page);
  });

  for (const [code, sign] of [["NGN", "₦"], ["EUR", "€"], ["INR", "₹"], ["USD", "$"]])
    test(`currency ${code} applies to prices and is remembered`, async ({ page }) => {
      await page.goto("/");
      const picker = page.getByLabel("Show prices in");
      if (code === "USD") await picker.selectOption("NGN");
      await picker.selectOption(code);
      await page.goto("/coin/solana");
      await expect(picker).toHaveValue(code);
      await expect(page.locator(PRICE)).toHaveText(new RegExp(`^\\${sign}[\\d,.]+$`));
      if (code !== "USD") {
        await expect(page.getByRole("link", { name: /Practice with \$100 \(/ })).toContainText(sign);
        await expect(page.getByText("Changes are measured in US dollars.")).toBeVisible();
      }
      await noSidewaysScroll(page);
    });
});

test.describe("search", () => {
  for (const [query, name, slug] of [["Solana", "Solana", "solana"], ["$PEPE", "Pepe", "pepe"], ["btc", "Bitcoin", "bitcoin"]])
    test(`"${query}" finds ${name}`, async ({ page }) => {
      await page.goto("/");
      await page.getByRole("combobox", { name: /Which coin/ }).fill(query);
      await expect(options(page).first()).toContainText(name);
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`/coin/${slug}$`));
      await expect(page.getByRole("heading", { level: 1, name, exact: true })).toBeVisible();
    });

  for (const query of ["solanna", "zzqxnotacoin"])
    test(`"${query}" says nothing was found`, async ({ page }) => {
      await page.goto("/");
      await page.getByRole("combobox", { name: /Which coin/ }).fill(query);
      await expect(page.getByText(`No coin called “${query}” on CoinMarketCap.`)).toBeVisible();
      await page.getByRole("button", { name: "Check it" }).click();
      await expect(page).toHaveURL(/\/$/);
    });

  test("works from the keyboard", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("combobox", { name: /Which coin/ }).fill("strk");
    await expect(options(page).nth(1)).toBeVisible();
    await page.keyboard.press("ArrowDown");
    await expect(options(page).nth(1)).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Escape");
    await expect(options(page)).toHaveCount(0);
  });
});

test.describe("coin page", () => {
  test("price, changes, risk and fall history", async ({ page }) => {
    await page.goto("/coin/solana");
    await expect(page.locator(PRICE)).toHaveText(/^\$[\d,.]+$/);
    for (const span of ["24 hours", "7 days", "30 days"])
      await expect(page.locator("dl > div", { has: page.getByText(span, { exact: true }) }).locator("dd")).toHaveText(/^[+−]?[\d.,]+%$/);
    await expect(page.getByRole("heading", { name: /^Risk: / })).toBeVisible();
    await expect(page.getByRole("heading", { name: /^Market mood: / })).toBeVisible();
    await expect(page.getByRole("img", { name: /Solana daily price since/ })).toBeVisible();
    const note = page.getByText(/^Down \d+% from the peak$/);
    await note.evaluate((e) => e.scrollIntoView({ block: "center" })); // drawn when scrolled to
    await expect(note).toBeVisible();
  });

  test("a newly listed coin is called new", async ({ page, request }) => {
    // NEW_COIN is a coin listed in the last 60 days. There is no fixed one, so the runner names it.
    const slug = process.env.NEW_COIN;
    test.skip(!slug, "Set NEW_COIN to the slug of a coin listed in the last 60 days");
    expect((await request.get(`/coin/${slug}`)).status()).toBe(200);
    await page.goto(`/coin/${slug}`);
    await expect(page.getByRole("heading", { name: /was listed (today|\d+ days? ago)\./ })).toBeVisible();
    await noSidewaysScroll(page);
  });
});

test.describe("API page", () => {
  test("every request runs live", async ({ page }) => {
    test.setTimeout(240_000);
    await page.goto("/cmc");
    const choices = page.getByRole("radio");
    await expect(choices).toHaveCount(8);
    for (let i = 0; i < 8; i++) {
      await choices.nth(i).check();
      const path = (await page.locator("fieldset label").nth(i).locator("span span").first().textContent())!;
      const run = page.getByRole("button", { name: "Run it live" });
      await run.click();
      const status = page.getByText(/^Status \d+, \d+ ms, (\d+|unknown) credits?, received/);
      const busy = page.getByText("Too many live requests in the last minute.");
      await expect(status.or(busy)).toBeVisible({ timeout: 20_000 });
      if (await busy.isVisible()) {
        await page.waitForTimeout(61_000); // the page allows 15 a minute
        await run.click();
      }
      await expect(status, path).toContainText("Status 200");
      await expect(page.locator("pre").first()).toContainText(path);
      await expect(page.locator("pre").nth(1)).toContainText('"data"');
    }
    await noSidewaysScroll(page);
  });

  test("only the listed requests can be run", async ({ request }) => {
    expect((await request.get("/api/live?call=/v1/key/info")).status()).toBe(400);
    expect((await request.get("/api/live?call=__proto__")).status()).toBe(400);
  });
});

test("a page loads only the two fonts it needs up front", async ({ request }) => {
  const res = await request.get("/method");
  const sent = (await res.text()) + (res.headers().link ?? "");
  const fonts = new Set(sent.match(/[\w-]+\.p\.[\w.-]+\.woff2/g));
  expect(fonts.size).toBe(2);
});

test("method page states the rules", async ({ page }) => {
  await page.goto("/method");
  for (const term of ["Calm, 40", "Patience, 25", "Restraint, 20", "Sizing, 15"]) await expect(page.getByText(term, { exact: true })).toBeVisible();
  await expect(page.getByText(/made 0\.1% worse for slippage, and you pay a 0\.1% fee/)).toBeVisible();
  await noSidewaysScroll(page);
});

test.describe("not found", () => {
  test.use({ allowErrors: [/status of 404/] });

  test("an unknown address", async ({ page }) => {
    const res = await page.goto("/nowhere");
    expect(res!.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "There’s nothing at this address." })).toBeVisible();
    await page.getByRole("link", { name: "Search for a coin" }).click();
    await expect(page.getByRole("combobox", { name: /Which coin/ })).toBeVisible();
  });

  test("an unknown coin", async ({ page }) => {
    const res = await page.goto("/coin/zzqxnotacoin");
    await expect(page.getByRole("heading", { name: "There’s nothing at this address." })).toBeVisible();
    // The loading screen streams first, so the status can already be 200. Search engines then rely on noindex.
    if (res!.status() !== 404) await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
  });
});
