import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageMotion } from "@/components/motion";
import { ScenarioPicker, type Choice } from "@/components/scenario-picker";
import { findCoin, getDaily } from "@/lib/cmc/coins";
import { SCENARIO_NAMES, scenarioBlurb } from "@/lib/copy";
import { SCENARIO } from "@/lib/engine/rules";
import { detectScenarios } from "@/lib/engine/scenarios";
import type { ScenarioKind } from "@/lib/engine/types";
import { formatChange, formatMonth, formatShare, plural } from "@/lib/format";

export const metadata: Metadata = { title: "Choose a scenario" };

const MISSING: Partial<Record<ScenarioKind, string>> = {
  crash: "no fall of 20% or more within 45 days",
  rally: "no rise of 30% or more within 45 days",
  recovery: "no clean fall of 20% or more that it climbed back from",
  volatile: "not enough days to compare one stretch with another",
};

export default async function PracticePage({ params }: PageProps<"/coin/[slug]/practice">) {
  const coin = await findCoin({ slug: (await params).slug });
  if (!coin) notFound();
  const candles = await getDaily(coin.id);
  const scenarios = detectScenarios(candles);

  if (!scenarios.length) {
    const need = SCENARIO.minLead + SCENARIO.minPractice;
    return (
      <PageMotion><div className="page pt-10 sm:pt-14">
        <h1 className="max-w-[18ch] text-headline">{coin.name} is too new to practice on.</h1>
        <p className="mt-5 max-w-[50ch] font-serif text-lede text-ink-soft">
          CoinMarketCap has {candles.length ? `only ${plural(candles.length, "full day")}` : "no full days"} of prices for
          it, and a replay needs at least {need}. Anyone telling you how it behaves is guessing.
        </p>
        <p className="mt-8 flex flex-wrap gap-4">
          <Link href="/coin/pepe/practice" className="btn">Practice on Pepe instead</Link>
          <Link href={`/coin/${coin.slug}`} className="btn btn-quiet">Back to {coin.name}</Link>
        </p>
      </div></PageMotion>
    );
  }

  const choices: Choice[] = scenarios.map((s) => ({
    kind: s.kind,
    figure: s.kind === "volatile" ? `±${formatShare(s.move)}` : formatChange(s.move),
    name: s.kind === "recent" ? `The last ${s.to - s.from + 1 - s.lead} days` : SCENARIO_NAMES[s.kind],
    blurb: scenarioBlurb(s),
    days: s.to - s.from + 1 - s.lead,
  }));
  const absent = (Object.keys(MISSING) as ScenarioKind[]).filter((k) => !scenarios.some((s) => s.kind === k));

  return (
    <PageMotion><div className="page pt-8 sm:pt-12">
      <Link href={`/coin/${coin.slug}`} className="link text-ink-soft">
        {coin.name}
      </Link>
      <h1 className="mt-3 max-w-[16ch] text-headline">What do you want to live through?</h1>
      <p className="mt-5 max-w-[54ch] font-serif text-lede text-ink-soft">
        These are real stretches of {coin.name}’s history since {formatMonth(candles[0].t)}. You start with $100 of pretend
        money.
      </p>
      <ScenarioPicker slug={coin.slug} choices={choices} />
      {absent.length > 0 && (
        <p className="mt-8 max-w-[64ch] text-note text-ink-faint">
          Not offered, because the history doesn’t support it:{" "}
          {absent.map((k) => `${SCENARIO_NAMES[k].toLowerCase()} (${MISSING[k]})`).join("; ")}.
        </p>
      )}
    </div></PageMotion>
  );
}
