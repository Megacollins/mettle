import { expect, noSidewaysScroll, open, play, quick, test } from "./helpers";

const COIN = "nervos-network";
const EMPTY = "Finish a replay and it will show up here";

test("starts empty", async ({ page }) => {
  await page.goto("/progress");
  await expect(page.getByText(EMPTY)).toBeVisible();
});

test("a finished run is saved once and survives a reload", async ({ page }) => {
  await open(page, COIN, /Down, then back/);
  await page.getByRole("button", { name: /^Buy 100%/ }).click();
  await page.getByRole("button", { name: "Skip to the end" }).click();
  const score = (await page.locator(".count-value").textContent())!;
  // Going back and finishing the same replay again must not count twice.
  await page.goto("/replay");
  await page.getByRole("button", { name: "Skip to the end" }).click();
  await expect(page.locator(".count-value")).toHaveText(score);
  await page.goto("/progress");
  for (let i = 0; i < 2; i++) {
    await expect(page.getByRole("heading", { name: "1 run" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Your latest score is ${score}`);
    await expect(page.getByText("Held through a 40% fall, earned")).toBeVisible();
    await page.reload();
  }
  await page.getByRole("link", { name: /Nervos Network, down, then back/ }).click();
  await expect(page.locator(".count-value")).toHaveText(score);
});

test("badges are earned by the runs that deserve them and no others", async ({ page, request }) => {
  /** Badges shown for these runs, newest first. */
  const badges = async (...tokens: string[]) => {
    await page.goto("/progress");
    await page.evaluate((t) => localStorage.setItem("mettle.runs", JSON.stringify(t)), tokens);
    await page.reload();
    await expect(page.getByRole("heading", { name: tokens.length === 1 ? "1 run" : `${tokens.length} runs` })).toBeVisible();
    const lines = await page.locator("li p", { has: page.locator(".sr-only") }).allTextContents();
    expect(lines).toHaveLength(5);
    return lines.filter((l) => l.endsWith(", earned")).map((l) => l.replace("✓ ", "").replace(", earned", ""));
  };

  const calm = await Promise.all([1, 2, 3].map(() => quick(request, COIN, "recovery", 50)));
  expect(await badges(calm[0])).toEqual(["Held through a 40% fall"]);
  expect(await badges(...calm.slice(1))).toEqual(["Held through a 40% fall"]);
  expect(await badges(...calm)).toEqual(["Held through a 40% fall", "Three calm storms"]);

  // All in and all out, every day for a month.
  const hasty = await play(request, { slug: COIN, kind: "recovery" }, Array.from({ length: 30 }, (_, i) => ({ day: i, side: i % 2 ? "sell" : "buy", pct: 100 })));
  expect(await badges(calm[0], hasty.view.token)).toContain("Learned from it");
  expect(await badges(hasty.view.token, calm[0])).not.toContain("Learned from it");

  const coins: string[] = [];
  for (const slug of ["bitcoin", "ethereum", "solana", "pepe", "dogecoin"]) coins.push(await quick(request, slug, "recent", 25));
  expect(await badges(...coins.slice(1))).not.toContain("Looked before leaping");
  expect(await badges(...coins)).toContain("Looked before leaping");

  // A small opening buy scores 85 or more unless Bitcoin had just risen 30% in a week.
  expect(await badges(await quick(request, "bitcoin", "random", 25))).toContain("Went in blind");
  expect(await badges(await quick(request, "bitcoin", "random", 25, false))).not.toContain("Went in blind");
  await noSidewaysScroll(page);
});

test("damaged saved data doesn't break the page", async ({ page }) => {
  await page.goto("/progress");
  for (const bad of ['["nonsense", 5, null]', "{broken"]) {
    await page.evaluate((v) => localStorage.setItem("mettle.runs", v), bad);
    await page.reload();
    await expect(page.getByText(EMPTY)).toBeVisible();
  }
});
