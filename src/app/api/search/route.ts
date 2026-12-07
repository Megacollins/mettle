import { searchCoins } from "@/lib/cmc/coins";

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q")?.slice(0, 40) ?? "";
  try {
    const coins = await searchCoins(q);
    return Response.json(coins, { headers: { "Cache-Control": "public, max-age=300, s-maxage=3600" } });
  } catch (error) {
    console.error("Search failed:", (error as Error).message);
    return Response.json({ error: "Search is unavailable" }, { status: 503 });
  }
}
