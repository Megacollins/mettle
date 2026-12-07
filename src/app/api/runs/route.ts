import { z } from "zod";
import { computeDebrief } from "@/lib/debrief";
import { ReplayError } from "@/lib/replay";
import { summarise, type RunSummary } from "@/lib/progress";
import { adminClient } from "@/lib/supabase/admin";
import { userClient } from "@/lib/supabase/server";

const body = z.object({ tokens: z.array(z.string().max(4000)).max(30) });

/**
 * Turns finished tokens into summaries, newest first. For a signed-in user the runs are also
 * saved, and everything saved earlier (on any device) comes back with them.
 */
export async function POST(request: Request) {
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Bad request" }, { status: 400 });

  const runs = new Map<string, RunSummary>();
  let unreachable = false;
  let gone = 0;
  const results = await Promise.all(
    parsed.data.tokens.map(async (token) => {
      const d = await computeDebrief(token).catch((error) => {
        if (error instanceof ReplayError) gone++;
        else unreachable = true;
        return null;
      });
      return d && summarise(d, token);
    }),
  );
  for (const run of results) if (run && !runs.has(run.id)) runs.set(run.id, run);
  // Missing price data must not look like having no runs.
  if (!runs.size && unreachable) return Response.json({ error: "Price data isn't answering" }, { status: 503 });

  const supabase = await userClient();
  const user = supabase && (await supabase.auth.getUser()).data.user;
  const admin = adminClient();
  if (!supabase || !user || !admin) return Response.json({ runs: [...runs.values()], saved: false, gone });

  // Oldest first, a millisecond apart, so the saved order matches the order they were played in.
  const now = Date.now();
  const rows = [...runs.values()].map((run, i) => ({
    user_id: user.id,
    id: run.id,
    token: run.token,
    summary: run,
    finished_at: new Date(now - i).toISOString(),
  }));
  if (rows.length) {
    const { error } = await admin.from("runs").upsert(rows, { onConflict: "user_id,id", ignoreDuplicates: true });
    if (error) console.error("Saving runs failed:", error.message);
  }
  const { data, error } = await supabase.from("runs").select("summary").order("finished_at", { ascending: false }).limit(200);
  if (error) return Response.json({ runs: [...runs.values()], saved: false });
  return Response.json({ runs: data.map((r) => r.summary as RunSummary), saved: true });
}
