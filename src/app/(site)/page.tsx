import Link from "next/link";
import { LineChart } from "@/components/line-chart";
import { PageMotion, Reveal } from "@/components/motion";
import { SampleSection } from "@/components/sample";
import { Search } from "@/components/search";
import { getDaily, getMarket, getMood, getMovers, type Mover } from "@/lib/cmc/coins";
import { DAY_MS } from "@/lib/engine/rules";
import { fallFacts, type FallFacts } from "@/lib/engine/stats";
import type { Candle } from "@/lib/engine/types";
import { getSample } from "@/lib/sample";
import { formatChange, formatDate, formatLarge, formatMonth, formatShare } from "@/lib/format";

export const dynamic = "force-dynamic";

/** Every section here is optional: one that fails, or takes too long, is left out. */
const PATIENCE = 6000;
const orNull = <T,>(p: Promise<T>) =>
  Promise.race([p.catch(() => null), new Promise<null>((resolve) => setTimeout(() => resolve(null), PATIENCE))]);

interface Story {
  mover: Mover;
  candles: Candle[];
  facts: FallFacts;
}

/** The best-known of this week's risers with a year of history and a real fall in it: temptation, with its past attached. */
async function leadStory(movers: Mover[]): Promise<Story | null> {
  for (const mover of [...movers].sort((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9))) {
    const candles = await orNull(getDaily(mover.id, true));
    const facts = candles && candles.length > 300 ? fallFacts(candles) : null;
    // Skip coins so extreme that the chart would be a single spike.
    if (candles && facts && facts.worst.depth > 0.5 && facts.worst.depth < 0.95) return { mover, candles, facts };
  }
  return null;
}

export default async function Home() {
  const [movers, mood, market, sample] = await Promise.all([
    orNull(getMovers()),
    orNull(getMood()),
    orNull(getMarket()),
    orNull(getSample()),
  ]);
  // If CMC has been out of reach for a day, say which week "this week" was.
  // eslint-disable-next-line react-hooks/purity
  const asOf = movers && Date.now() - movers.at > DAY_MS ? formatDate(movers.at) : null;
  const story = movers && (await orNull(leadStory(movers.up)));

  return (
    <PageMotion>
      <div className="page">
        <section className="grid gap-x-16 gap-y-12 pt-10 sm:pt-16 lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
          <div>
            <h1 className="max-w-[12ch] text-headline">Test your nerve before you risk your money.</h1>
            <p className="mt-6 max-w-[34ch] font-serif text-lede text-ink-soft">
              Replay what really happened to a coin, one day at a time, with $100 of pretend money. Then read what your
              decisions say about you.
            </p>
            <div className="mt-10 max-w-xl">
              <Search />
            </div>
          </div>

          {movers && (
            <aside className="lg:pt-3">
              <h2 className="text-title">Tempting this week</h2>
              <p className="mt-1 text-note text-ink-faint">Biggest 7-day rises among the 250 largest coins{asOf && `, as of ${asOf}`}</p>
              <ol className="mt-4">
                {movers.up.map((m) => (
                  <li key={m.id} className="border-t border-rule">
                    <Link href={`/coin/${m.slug}`} className="group flex min-h-12 items-baseline gap-3 py-2.5">
                      <span className="font-serif text-lede group-hover:underline">{m.name}</span>
                      <span className="text-note text-ink-faint">{m.symbol}</span>
                      <span className="figures ml-auto text-lede text-rise">{formatChange(m.change7d)}</span>
                    </Link>
                  </li>
                ))}
              </ol>
            </aside>
          )}
        </section>

        {story && <LeadStory {...story} asOf={asOf} />}

        <Reveal className="mt-20 grid gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.9fr)]">
          <h2 className="text-title">What happens here</h2>
          <div className="max-w-[60ch] space-y-5 font-serif text-body">
            <p>
              <strong className="font-semibold">You check a coin.</strong> How big it is, how hard it swings, how often it
              has fallen, and whether you’re looking at it only because it just went up.
            </p>
            <p>
              <strong className="font-semibold">You live through part of its past.</strong> The dates and real prices are
              hidden, so you can’t remember how it ended. You buy, sell or sit still.
            </p>
            <p>
              <strong className="font-semibold">You get a debrief.</strong> What you did under pressure, what it cost, and
              how it compares with doing nothing at all.
            </p>
          </div>
        </Reveal>

        {sample && <SampleSection sample={sample} />}

        {mood && (
          <p className="mt-16 max-w-[44ch] font-serif text-lede text-ink-soft">
            Today’s market mood is <strong className="font-semibold text-ink">{mood.label.toLowerCase()}</strong>, at{" "}
            {mood.value} out of 100{market && `, and all of crypto is worth about ${formatLarge(market.cap)}`}. A good day
            to practice.
          </p>
        )}
      </div>
    </PageMotion>
  );
}

function LeadStory({ mover, candles, facts: { worst }, asOf }: Story & { asOf: string | null }) {
  return (
    <Reveal className="mt-20">
      <h2 className="max-w-[38ch] text-title">
        {mover.name} {asOf ? "was" : "is"} up {formatShare(mover.change7d)} {asOf ? `in the week to ${asOf}` : "this week"}. Within the past year it also lost{" "}
        {formatShare(worst.depth)}.
      </h2>
      <p className="mt-2 text-note text-ink-faint">Daily closing price in US dollars, since {formatMonth(candles[0].t)}</p>
      <div className="mt-4">
        <LineChart
          dates={candles.map((c) => c.t)}
          series={[{ name: mover.name, values: candles.map((c) => c.c), tone: "ink" }]}
          notes={[
            { at: worst.peak, text: "People who bought here…", side: "above" },
            { at: worst.trough, text: `…were down ${formatShare(worst.depth)} after ${worst.days} days`, side: "below" },
          ]}
          height={340}
          label={`${mover.name} daily price. At its worst it fell ${formatShare(worst.depth)} in ${worst.days} days.`}
        />
      </div>
      <Link href={`/coin/${mover.slug}`} className="btn mt-6">
        See if you’d have held
      </Link>
    </Reveal>
  );
}
