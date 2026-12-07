import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";

/** A finished run whose days have left the history CoinMarketCap gives us. */
let getDaily: () => Promise<unknown[]>;
vi.mock("@/lib/cmc/coins", () => ({
  BTC_ID: 1,
  getDaily: () => getDaily(),
  getMoodHistory: async () => ({}),
  findCoin: async () => ({ id: 7, name: "T", symbol: "T", slug: "t" }),
}));
vi.mock("@/lib/supabase/server", () => ({ userClient: async () => null }));

const token = async () => {
  const { seal } = await import("@/lib/session");
  return seal({ id: "a", coin: 7, kind: "crash", start: 20000, length: 40, lead: 14, cursor: 39, blind: true, orders: [] });
};
const open = async () => {
  const { default: Page } = await import("@/app/(site)/debrief/[token]/page");
  return Page({ params: Promise.resolve({ token: await token() }), searchParams: Promise.resolve({}) });
};

beforeEach(() => {
  getDaily = async () => [];
});

it("the debrief says the history is gone, and doesn't suggest trying again", async () => {
  const html = renderToStaticMarkup(await open());
  expect(html).toContain("The price history for this replay is no longer available.");
  expect(html).not.toContain("Try again");
});

it("a passing failure still reaches the page that offers to try again", async () => {
  getDaily = async () => {
    throw new Error("timeout");
  };
  await expect(open()).rejects.toThrow("timeout");
});

it("Progress is told how many runs it can't show", async () => {
  const { POST } = await import("@/app/api/runs/route");
  const res = await POST(new Request("http://x", { method: "POST", body: JSON.stringify({ tokens: [await token(), "nonsense"] }) }));
  expect(await res.json()).toEqual({ runs: [], saved: false, gone: 1 });
});
