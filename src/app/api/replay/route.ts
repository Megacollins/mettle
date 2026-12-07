import { z } from "zod";
import { finishReplay, ReplayError, resumeReplay, startReplay, stepReplay } from "@/lib/replay";

const token = z.string().max(4000);
const body = z.discriminatedUnion("do", [
  z.object({
    do: z.literal("start"),
    slug: z.string().max(120),
    kind: z.enum(["crash", "rally", "volatile", "recovery", "recent", "random"]),
    blind: z.boolean(),
  }),
  z.object({ do: z.literal("resume"), token }),
  z.object({ do: z.literal("finish"), token }),
  z.object({
    do: z.literal("step"),
    token,
    order: z
      .object({ side: z.enum(["buy", "sell"]), pct: z.union([z.literal(25), z.literal(50), z.literal(100)]) })
      .nullable(),
  }),
]);

export async function POST(request: Request) {
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "That request doesn't make sense." }, { status: 400 });
  const input = parsed.data;
  try {
    switch (input.do) {
      case "start":
        return Response.json(await startReplay(input.slug, input.kind, input.blind));
      case "resume":
        return Response.json(await resumeReplay(input.token));
      case "step":
        return Response.json(await stepReplay(input.token, input.order));
      case "finish":
        return Response.json({ token: finishReplay(input.token) });
    }
  } catch (error) {
    if (error instanceof ReplayError) return Response.json({ error: error.message }, { status: 409 });
    console.error("Replay failed:", (error as Error).message);
    return Response.json({ error: "Price data isn't answering right now. Try again in a moment." }, { status: 503 });
  }
}
