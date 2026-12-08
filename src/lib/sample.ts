import "server-only";
import { BTC_ID, findCoin, getDaily, getMoodHistory } from "./cmc/coins";
import { headline, labelStory, LABEL_NAMES, pressureLine } from "./copy";
import { debriefFor, type Debrief } from "./debrief";
import { fallAt, pressureAt } from "./engine/pressure";
import { DAY_MS } from "./engine/rules";
import { detectScenarios } from "./engine/scenarios";
import { formatShare } from "./format";
import type { Session } from "./session";

/** One day of the example replay, indexed to 100 like a blind one. */
export interface SampleDay {
  /** Practice day; zero or less before the first decision. */
  day: number;
  o: number;
  h: number;
  l: number;
  c: number;
  value: number;
  title: string;
  alarm: boolean;
}

export interface Sample {
  coin: string;
  days: number;
  lead: number;
  replay: SampleDay[];
  trades: { day: number; side: "buy" | "sell" }[];
  headline: string;
  label: { name: string; story: string };
  score: number;
  debrief: Pick<Debrief, "value" | "holdValue"> & { you: number[]; hold: number[] };
}

/** Seeded with every deployment. Solana first; the others only if its history stops telling the story. */
const COINS = ["solana", "pepe", "dogwifhat", "avalanche"];
/** The example player sells at the first automatic stop this deep. */
const NERVE = 0.3;

/**
 * The front page's example: a real stretch of prices and a scripted player who puts in half,
 * then sells everything when it hurts. Every figure comes from the same code as a real debrief.
 */
export async function getSample(): Promise<Sample | null> {
  // All at once, so a slow CMC isn't waited for again and again. The debrief needs the first two.
  void Promise.allSettled([getDaily(BTC_ID, true), getMoodHistory()]);
  const samples = await Promise.all(COINS.map((slug) => build(slug).catch(() => null)));
  return samples.find((s) => s) ?? null;
}

async function build(slug: string): Promise<Sample | null> {
  const coin = await findCoin({ slug });
  if (!coin) return null;
  const all = await getDaily(coin.id, true);
  const s = detectScenarios(all).find((s) => s.kind === "recovery");
  if (!s) return null;
  const window = all.slice(s.from, s.to + 1);
  const first = s.lead - 1;
  const stops = window.map((_, d) => pressureAt(window, d, s.lead));
  const sold = stops.findIndex((p) => p?.kind === "drop" && p.size >= NERVE);
  if (sold < 0 || sold > window.length - 4) return null;

  const session: Session = {
    id: "example",
    coin: coin.id,
    kind: "recovery",
    start: window[0].t / DAY_MS,
    length: window.length,
    lead: s.lead,
    cursor: window.length - 1,
    blind: true,
    orders: [
      { day: first, side: "buy", pct: 50 },
      { day: sold, side: "sell", pct: 100 },
    ],
  };
  const d = await debriefFor(session, true);
  const label = d?.labels.find((l) => l.kind === "panic_sold");
  if (!d?.score || !label || d.value >= d.holdValue) return null;

  const base = 100 / window[first].c;
  return {
    coin: coin.name,
    days: d.days,
    lead: s.lead,
    // Ends two days after the sale: the rest is for the debrief to tell.
    replay: window.slice(0, sold + 3).map((c, i) => {
      const stop = stops[i];
      const { fall } = fallAt(window, Math.max(i, first), s.lead);
      return {
        day: i - first,
        o: c.o * base,
        h: c.h * base,
        l: c.l * base,
        c: c.c * base,
        value: i < first ? 100 : d.curves.you[i - first],
        title: stop ? pressureLine(stop).title : fall < 0.005 ? "The highest since you started." : `Down ${formatShare(fall)} from the peak.`,
        alarm: stop ? stop.kind !== "surge" : fall >= 0.2,
      };
    }),
    trades: d.trades.map((t) => ({ day: t.day, side: t.side })),
    headline: headline(d),
    label: { name: LABEL_NAMES[label.kind], story: labelStory(label, d) },
    score: d.score.total,
    debrief: { value: d.value, holdValue: d.holdValue, you: d.curves.you, hold: d.curves.hold },
  };
}
