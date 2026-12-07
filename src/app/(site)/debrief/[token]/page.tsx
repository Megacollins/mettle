import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache, Suspense } from "react";
import { LineChart, LineKey, type Note, type Series } from "@/components/line-chart";
import { Count, PageMotion, Reveal } from "@/components/motion";
import { ShareResult } from "@/components/share-result";
import {
  DISCLAIMER,
  headline,
  LABEL_NAMES,
  labelStory,
  SCENARIO_NAMES,
  SCORE_NAMES,
  scoreReason,
  scoreWord,
  standfirst,
} from "@/lib/copy";
import { computeDebrief, type Debrief } from "@/lib/debrief";
import { explain } from "@/lib/explain";
import { formatDate, formatGain, formatPrice, formatShare, formatShortDate, formatUsd } from "@/lib/format";
import { ReplayError } from "@/lib/replay";

const load = cache(computeDebrief);

export async function generateMetadata({ params }: PageProps<"/debrief/[token]">): Promise<Metadata> {
  const { token } = await params;
  const d = await load(token).catch(() => null);
  if (!d) return { title: "Debrief" };
  const title = `${d.coin.name} debrief`;
  const description = d.score
    ? `Mettle score ${d.score.total} out of 100. $100 became ${formatUsd(d.value)} in ${d.days} days.`
    : `$100 stayed $100 over ${d.days} days.`;
  const images = [{ url: `/api/card/${token}`, width: 1200, height: 630 }];
  return { title, description, openGraph: { title, description, images }, twitter: { card: "summary_large_image", images } };
}

/** CoinMarketCap only goes back so far on our plan, so trying again won't bring these prices back. */
function Gone() {
  return (
    <div className="page pt-16">
      <h1 className="max-w-[18ch] text-headline">This debrief is too old to show.</h1>
      <p className="mt-5 max-w-[48ch] font-serif text-lede text-ink-soft">
        The price history for this replay is no longer available.
      </p>
      <Link href="/" className="btn mt-8">
        Search for a coin
      </Link>
    </div>
  );
}

export default async function DebriefPage({ params }: PageProps<"/debrief/[token]">) {
  const { token } = await params;
  const d = await load(token).catch((error) => {
    if (error instanceof ReplayError) return "gone" as const;
    throw error;
  });
  if (!d) notFound();
  if (d === "gone") return <Gone />;

  return (
    <PageMotion>
      <article className="page pt-8 sm:pt-12">
        <header>
          <p className="text-ink-soft">
            {d.coin.name}, {SCENARIO_NAMES[d.kind].toLowerCase()}
          </p>
          <h1 className="mt-2 max-w-[17ch] text-headline">{headline(d)}</h1>
          <p className="mt-5 max-w-[52ch] font-serif text-lede text-ink-soft">{standfirst(d)}</p>
        </header>

        <Reveal className="mt-12">
          <h2 className="text-title">
            {d.blind ? "It was " : ""}
            {formatDate(d.dates[d.lead])} to {formatDate(d.dates.at(-1)!)}.
          </h2>
          <p className="mt-1 text-note text-ink-faint">
            {d.coin.name}, daily closing price in US dollars. Tinted days came before your first decision.
          </p>
          <div className="mt-3">
            <PriceChart d={d} />
          </div>
          {d.trades.length > 0 && (
            <p className="mt-2 flex gap-5 text-note text-ink-soft">
              <span><span aria-hidden className="text-rise">▲</span> You bought</span>
              <span><span aria-hidden className="text-fall">▼</span> You sold</span>
            </p>
          )}
        </Reveal>

        <div className="mt-14 grid gap-x-16 gap-y-14 lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
          <div className="min-w-0 space-y-14">
            <Reveal>
              <h2 className="text-title">What you did</h2>
              <div className="mt-4 max-w-[62ch] space-y-5 font-serif text-body">
                {d.labels.map((l) => (
                  <p key={l.kind}>
                    <strong className="font-semibold">{LABEL_NAMES[l.kind]}.</strong> {labelStory(l, d)}
                  </p>
                ))}
                {!d.labels.length && (
                  <p>
                    Nothing stood out. You didn’t sell into a fall, chase a spike or trade too often
                    {d.coinFall.depth < 0.25 ? ", and this stretch never pushed you hard" : ""}. Try a rougher one.
                  </p>
                )}
              </div>
              <Suspense fallback={<p className="mt-8 max-w-[56ch] text-ink-faint">Writing your note…</p>}>
                <ClosingNote d={d} />
              </Suspense>
            </Reveal>

            <Comparison d={d} />
            {d.trades.length > 0 && <Ledger d={d} />}
          </div>

          <aside className="space-y-12">
            <ScoreCard d={d} />
            <Reveal>
              <h2 className="text-title">In numbers</h2>
              <dl className="mt-3">
                <Row name="Final balance" value={formatUsd(d.value)} />
                <Row name="Profit or loss" value={Math.abs(d.gain) < 0.005 ? "$0.00" : formatGain(d.gain)} />
                <Row name="Your worst fall" value={formatShare(d.worstFall)} />
                <Row name="Trades" value={String(d.trades.length)} />
                <Row name="Fees paid" value={formatUsd(d.fees)} />
              </dl>
              <p className="mt-2 text-note text-ink-faint">
                Coins you still held are valued at the last day’s close.
              </p>
            </Reveal>
          </aside>
        </div>

        <Reveal className="mt-16 border-t-2 border-ink pt-6">
          <h2 className="max-w-[26ch] text-title">Would you do the same again?</h2>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href={`/coin/${d.coin.slug}/practice`} className="btn">Practice on {d.coin.name} again</Link>
            <Link href="/" className="btn btn-quiet">Try another coin</Link>
            <ShareResult token={token} name={d.coin.name} score={d.score?.total ?? null} />
          </div>
          <p className="mt-8 text-note text-ink-faint">{DISCLAIMER}</p>
        </Reveal>
      </article>
    </PageMotion>
  );
}

function PriceChart({ d }: { d: Debrief }) {
  const first = d.lead - 1;
  const notes: Note[] =
    d.coinFall.depth >= 0.1
      ? [{ at: first + d.coinFall.troughDay, text: `Day ${d.coinFall.troughDay}: down ${formatShare(d.coinFall.depth)} from the peak`, side: "below" }]
      : [];
  return (
    <LineChart
      dates={d.dates}
      series={[{ name: d.coin.name, values: d.closes, tone: "ink" }]}
      notes={notes}
      marks={d.trades.map((t) => ({ at: first + t.day, side: t.side }))}
      shadeUntil={first}
      height={360}
      label={`${d.coin.name} price during the replay, with your ${d.trades.length} trades marked`}
    />
  );
}

async function ClosingNote({ d }: { d: Debrief }) {
  const note = await explain(d);
  return (
    <figure className="mt-9 max-w-[56ch]">
      <blockquote className="font-note text-lede italic">{note.text}</blockquote>
      <figcaption className="mt-3 text-note text-ink-faint">
        {note.by === "claude"
          ? "Written by Claude from the results on this page. It did none of the calculations."
          : "Written by fixed rules from the results on this page."}
      </figcaption>
    </figure>
  );
}

function Comparison({ d }: { d: Debrief }) {
  const { you, hold, btc } = d.curves;
  const series: (Series & { end: number; text: string })[] = [
    { name: "You", values: you, tone: "accent", end: d.value, text: "Your decisions" },
    { name: `Holding ${d.coin.name}`, values: hold, tone: "ink", end: d.holdValue, text: `Bought ${d.coin.name} on day 1 and held` },
  ];
  if (btc) series.push({ name: "Holding Bitcoin", values: btc, tone: "faint", end: d.btcValue!, text: "Bought Bitcoin on day 1 and held" });
  return (
    <Reveal>
      <h2 className="text-title">You, against doing nothing</h2>
      <p className="mt-1 text-note text-ink-faint">What $100 was worth each day. Holding pays the same fee and slippage you did.</p>
      <table className="mt-4 w-full max-w-xl">
        <tbody>
          {series.map((s) => (
            <tr key={s.name} className="border-t border-rule last:border-b">
              <th scope="row" className={`py-2.5 text-left ${s.tone === "accent" ? "font-semibold" : "font-normal"}`}>
                <LineKey tone={s.tone} />
                {s.text}
              </th>
              <td className="figures py-2.5 pl-4 text-right text-lede">{formatUsd(s.end)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-4">
        <LineChart
          dates={d.dates.slice(d.lead - 1)}
          series={series.map(({ name, values, tone }) => ({ name, values, tone }))}
          money="balance"
          height={280}
          label="Account value each day: you, holding the coin, and holding Bitcoin"
        />
      </div>
    </Reveal>
  );
}

function ScoreCard({ d }: { d: Debrief }) {
  if (!d.score)
    return (
      <Reveal>
        <h2 className="text-title">No Mettle score</h2>
        <p className="mt-2 text-ink-soft">The score measures decisions made with money at stake. You kept all of yours in cash.</p>
      </Reveal>
    );
  return (
    <Reveal>
      <h2 className="text-title">Mettle score: {scoreWord(d.score.total).toLowerCase()}</h2>
      <p className="figures mt-2 text-[6.5rem] leading-[0.95]">
        <Count value={d.score.total} />
        <span className="text-lede text-ink-faint"> of 100</span>
      </p>
      <dl className="mt-5 space-y-4">
        {d.score.parts.map((p) => (
          <div key={p.key} className="grid grid-cols-[1fr_auto]">
            <dt className="font-semibold">{SCORE_NAMES[p.key]}</dt>
            <dd className="figures text-body">
              {p.points} <span className="text-ink-faint">of {p.max}</span>
            </dd>
            <dd className="col-span-2 mt-1 h-1.5 bg-paper-deep" aria-hidden>
              <div className="grow h-full bg-ink" style={{ width: `${(p.points / p.max) * 100}%` }} />
            </dd>
            <dd className="col-span-2 mt-1.5 text-note text-ink-soft">{scoreReason(p)}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-note text-ink-faint">
        It scores how you decided, not what you earned.{" "}
        <Link href="/method" className="link">
          How it’s worked out
        </Link>
      </p>
    </Reveal>
  );
}

function Ledger({ d }: { d: Debrief }) {
  return (
    <Reveal>
      <h2 className="text-title">Your trades, and the mood that day</h2>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[30rem] text-left">
          <thead className="text-note text-ink-faint">
            <tr>
              {["Decided", "Date", "Trade", "Price", "Market mood"].map((h) => (
                <th key={h} scope="col" className="pr-4 pb-2 font-normal">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {d.trades.map((t) => (
              <tr key={t.day} className="border-t border-rule">
                <td className="py-2.5 pr-4 whitespace-nowrap">{t.decided === 0 ? "At the start" : `Day ${t.decided}`}</td>
                <td className="pr-4 whitespace-nowrap">{formatShortDate(t.t)}</td>
                <td className="pr-4 whitespace-nowrap">{t.side === "buy" ? "Bought" : "Sold"} {formatUsd(t.cash)}</td>
                <td className="pr-4">{formatPrice(t.price)}</td>
                <td>{t.mood ? `${t.mood.label} (${t.mood.value})` : "Not available"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-note text-ink-faint">Prices are the next day’s open, slippage included. Mood is CoinMarketCap’s Fear &amp; Greed index, 0 to 100, on the day you decided.</p>
    </Reveal>
  );
}

function Row({ name, value }: { name: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between border-t border-rule py-2 last:border-b">
      <dt className="text-ink-soft">{name}</dt>
      <dd className="figures text-lede">{value}</dd>
    </div>
  );
}
