import type { Debrief } from "./debrief";
import type { LabelKind } from "./engine/behaviour";
import type { ScenarioKind } from "./engine/types";

/** What Progress keeps about a finished run. */
export interface RunSummary {
  id: string;
  token: string;
  coin: { name: string; symbol: string; slug: string };
  kind: ScenarioKind;
  days: number;
  blind: boolean;
  value: number;
  holdValue: number;
  score: number | null;
  calmTested: boolean;
  labels: LabelKind[];
  /** Deepest fall held through without selling, 0 if none. */
  heldDepth: number;
}

export function summarise(d: Debrief, token: string): RunSummary {
  const calm = d.score?.parts.find((p) => p.key === "calm");
  return {
    id: d.id,
    token,
    coin: { name: d.coin.name, symbol: d.coin.symbol, slug: d.coin.slug },
    kind: d.kind,
    days: d.days,
    blind: d.blind,
    value: d.value,
    holdValue: d.holdValue,
    score: d.score?.total ?? null,
    calmTested: !!calm && !calm.untested,
    labels: d.labels.map((l) => l.kind),
    heldDepth: d.labels.find((l) => l.kind === "held_through")?.size ?? 0,
  };
}

export interface Achievement {
  name: string;
  how: string;
  earned: boolean;
}

/** Earned by behaviour, never by profit. */
export function achievements(runs: RunSummary[]): Achievement[] {
  const scored = runs.filter((r) => r.score !== null);
  const calm = (r: RunSummary) => r.calmTested && !r.labels.includes("panic_sold");
  return [
    {
      name: "Held through a 40% drop",
      how: "Keep your coins through a fall of 40% or more.",
      earned: runs.some((r) => r.heldDepth >= 0.4),
    },
    {
      name: "Three calm storms",
      how: "Face a 20% fall in three replays without selling into any of them.",
      earned: runs.filter(calm).length >= 3,
    },
    {
      name: "Learned from it",
      how: "Beat your first score on a coin by 20 points.",
      // Runs arrive newest first.
      earned: scored.some((r, i) => {
        const first = scored.slice(i + 1).findLast((o) => o.coin.slug === r.coin.slug);
        return !!first && r.score! - first.score! >= 20;
      }),
    },
    {
      name: "Went in blind",
      how: "Finish a blind “Surprise me” with a score of 70 or more.",
      earned: scored.some((r) => r.blind && r.kind === "random" && r.score! >= 70),
    },
    {
      name: "Looked before leaping",
      how: "Practice on five different coins.",
      earned: new Set(scored.map((r) => r.coin.slug)).size >= 5,
    },
  ];
}
