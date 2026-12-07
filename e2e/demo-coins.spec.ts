import { DEMO_COINS } from "../src/lib/cmc/demo";
import { call, expect, test } from "./helpers";

/** Every coin the demo relies on must work with one year of history, which is all the free plan gives. */
for (const { slug } of DEMO_COINS)
  test(`demo coin ${slug}`, async ({ page, request }, info) => {
    test.skip(info.project.name !== "desktop", "Same on every screen size");
    await page.goto(`/coin/${slug}`);
    await expect(page.getByRole("heading", { name: /^Risk: / })).toBeVisible();
    await expect(page.getByRole("img", { name: /daily price since/ })).toBeVisible();
    await page.goto(`/coin/${slug}/practice`);
    const kinds = await page.locator('button[name="kind"]').evaluateAll((l) => l.map((b) => (b as HTMLButtonElement).value));
    expect(kinds.length).toBeGreaterThanOrEqual(3);
    for (const kind of kinds) {
      const start = await call(request, { do: "start", slug, kind, blind: true });
      const bought = await call(request, { do: "step", token: start.token, order: { side: "buy", pct: 50 } });
      const { token } = await call(request, { do: "finish", token: bought.token });
      expect((await request.get(`/debrief/${token}`)).status(), kind).toBe(200);
    }
  });
