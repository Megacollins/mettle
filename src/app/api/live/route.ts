import { CMC_BASE, cmcPath, cmcRequest } from "@/lib/cmc/client";
import { isLiveCall, LIVE_CALLS } from "@/lib/cmc/live-calls";

export interface LiveResult {
  url: string;
  status: number;
  ms: number;
  credits: number | null;
  body: unknown;
}

// Uncached on purpose, so it is capped: the free plan allows 50 requests a minute for the whole app.
const PER_MINUTE = 15;
let recent: number[] = [];

export async function GET(request: Request) {
  const name = new URL(request.url).searchParams.get("call");
  if (!isLiveCall(name)) return Response.json({ error: "Unknown request" }, { status: 400 });

  const now = Date.now();
  recent = recent.filter((t) => now - t < 60_000);
  if (recent.length >= PER_MINUTE)
    return Response.json({ error: "Too many live requests in the last minute. Wait a moment and run it again." }, { status: 429 });
  recent.push(now);

  const { path, params } = LIVE_CALLS[name];
  try {
    const { status, body, ms } = await cmcRequest(path, params);
    const result: LiveResult = {
      url: CMC_BASE + cmcPath(path, params),
      status,
      ms,
      credits: body.status?.credit_count ?? null,
      body,
    };
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Live request failed:", (error as Error).message);
    return Response.json({ error: "CoinMarketCap didn’t answer. Run it again in a moment." }, { status: 502 });
  }
}
