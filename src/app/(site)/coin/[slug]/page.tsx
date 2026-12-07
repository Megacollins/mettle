import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LineChart } from "@/components/line-chart";
import { PageMotion } from "@/components/motion";
import { findCoin, getDaily, getInfo, getMood, getQuote } from "@/lib/cmc/coins";
import { describeCoin, DISCLAIMER, isStablecoin, RISK_NAMES, riskSentence, sizeLabel } from "@/lib/copy";
import { getCurrency } from "@/lib/currency";
import { DAY_MS, SCENARIO } from "@/lib/engine/rules";
import { fallFacts, fomoCheck, riskLevel, RISK_BANDS, type FallFacts, type Fomo } from "@/lib/engine/stats";
import { formatChange, formatDate, formatLarge, formatMonth, formatPrice, formatRound, formatShare, formatTime, plural, times } from "@/lib/format";

const orNull = <T,>(p: Promise<T>) => p.catch(() => null);

export async function generateMetadata({ params }: PageProps<"/coin/[slug]">): Promise<Metadata> {
  const coin = await orNull(findCoin({ slug: (await params).slug }));
  return { title: coin ? `${coin.name} (${coin.symbol})` : "Coin" };
}

export default async function CoinPage({ params }: PageProps<"/coin/[slug]">) {
  const coin = await findCoin({ slug: (await params).slug });
  if (!coin) notFound();
  const currency = await getCurrency();
  const [usd, local, info, daily, mood] = await Promise.all([
    orNull(getQuote(coin.id)),
    currency === "USD" ? null : orNull(getQuote(coin.id, currency)),
    orNull(getInfo(coin.id)),
    orNull(getDaily(coin.id)),
    orNull(getMood()),
  ]);
  const candles = daily ?? [];
  // A failed request is not the same as a short history: only say "too new" when we know it.
  const tooNew = daily !== null && daily.length < SCENARIO.minLead + SCENARIO.minPractice;
  const quote = local ?? usd;
  const shown = local ? currency : "USD";
  const risk = riskLevel(candles);
  const falls = fallFacts(candles);
  const listed = info?.dateAdded ?? coin.since;
  const fomo = fomoCheck({
    change7d: usd?.change7d ?? null,
    change30d: usd?.change30d ?? null,
    // Server component: rendered per request, so reading the clock is fine.
    // eslint-disable-next-line react-hooks/purity
    listedDaysAgo: listed ? Math.floor((Date.now() - listed) / DAY_MS) : null,
    closes: candles.map((c) => c.c),
  });
  // eslint-disable-next-line react-hooks/purity
  const old = quote !== null && Date.now() - quote.updated > 15 * 60_000;
  const hundred = local && usd ? ` (${formatRound((100 * local.price) / usd.price, currency)})` : "";

  return (
    <PageMotion>
      <article className="page pt-8 sm:pt-12">
        <header className="grid gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
          <div>
            <div className="flex items-center gap-3 text-ink-soft">
              {info && <Image src={info.logo} alt="" width={28} height={28} loading="eager" />}
              {coin.symbol}
            </div>
            <h1 className="mt-2 text-headline">{coin.name}</h1>
            <p className="mt-5 max-w-[46ch] font-serif text-lede text-ink-soft">{describeCoin(coin.name, coin.slug, info)}</p>
          </div>
          {quote ? (
            <div className="lg:pt-10">
              <p className="figures text-figure">{formatPrice(quote.price, shown)}</p>
              <dl className="mt-4 flex gap-8">
                <Change label="24 hours" value={usd?.change24h} />
                <Change label="7 days" value={usd?.change7d} />
                <Change label="30 days" value={usd?.change30d} />
              </dl>
              {old && <p className="mt-2 text-note text-ink-faint">Price from {formatTime(quote.updated)}</p>}
              {local && <p className="mt-2 text-note text-ink-faint">Changes are measured in US dollars.</p>}
              {currency !== "USD" && !local && <p className="mt-2 text-note text-ink-faint">No {currency} price right now, so this is in US dollars.</p>}
            </div>
          ) : (
            <p className="text-ink-soft lg:pt-10">CoinMarketCap has no current price for this coin.</p>
          )}
        </header>

        {fomo && <FomoNotice fomo={fomo} name={coin.name} />}

        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Link href={tooNew ? "/coin/pepe/practice" : `/coin/${coin.slug}/practice`} className="btn">
            {tooNew ? "Practice on Pepe first" : `Practice with $100${hundred} first`}
          </Link>
          <p className="text-note text-ink-faint">
            {tooNew ? `${coin.name} is too new to replay. Pepe has been through plenty.` : "Pretend money. No account needed."}
          </p>
        </div>

        <section className="mt-14 grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.9fr)]">
          <div className="space-y-8">
            {risk && (
              <div>
                <h2 className="text-title">Risk: {RISK_NAMES[risk.level]}</h2>
                <RiskScale level={risk.level} />
                <p className="mt-3 text-ink-soft">{riskSentence(risk)}</p>
                <p className="mt-1 text-note text-ink-faint">From daily moves over the last {risk.days} days</p>
              </div>
            )}
            {quote?.marketCap && usd?.marketCap ? (
              <div>
                <h2 className="text-title">{sizeLabel(usd.marketCap)}</h2>
                <p className="mt-1 text-ink-soft">
                  All its coins together are worth {formatLarge(quote.marketCap, shown)}
                  {quote.rank ? `, which makes it number ${quote.rank.toLocaleString("en")} in crypto` : ""}.
                  {usd.marketCap < 100e6 && " At this size, a few large sellers can move the price on their own."}
                  {quote.selfReported && " That figure comes from the project itself and isn’t verified."}
                </p>
              </div>
            ) : null}
            {mood && (
              <div>
                <h2 className="text-title">Market mood: {mood.label.toLowerCase()}</h2>
                <p className="mt-1 text-ink-soft">
                  {mood.value} out of 100 on the Fear &amp; Greed index. {moodNote(mood.value)}
                </p>
              </div>
            )}
          </div>

          {falls && candles.length > 14 ? (
            <div>
              <h2 className="text-title">{fallHeadline(falls, isStablecoin(info))}</h2>
              <p className="mt-2 text-note text-ink-faint">
                Daily closing price in US dollars, {formatDate(candles[0].t)} to {formatDate(candles.at(-1)!.t)}
              </p>
              <div className="mt-3">
                <LineChart
                  dates={candles.map((c) => c.t)}
                  series={[{ name: coin.name, values: candles.map((c) => c.c), tone: "ink" }]}
                  notes={falls.worst.depth >= 0.1 ? [{ at: falls.worst.trough, text: `Down ${formatShare(falls.worst.depth)} from the peak`, side: "below" }] : []}
                  height={320}
                  label={`${coin.name} daily price since ${formatMonth(falls.since)}`}
                />
              </div>
              <p className="mt-4 max-w-[60ch] font-serif text-body">{fallStory(falls)}</p>
            </div>
          ) : daily === null ? (
            <div>
              <h2 className="text-title">Price history isn’t loading</h2>
              <p className="mt-2 max-w-[50ch] text-ink-soft">We couldn’t load the price data. This usually passes within a minute.</p>
            </div>
          ) : (
            <div>
              <h2 className="text-title">Too new to have a past</h2>
              <p className="mt-2 max-w-[50ch] text-ink-soft">
                {candles.length
                  ? `CoinMarketCap has only ${plural(candles.length, "full day")} of prices for this coin. There is no track record to judge it by, good or bad.`
                  : "CoinMarketCap has no daily price history for this coin, so there is nothing here to judge it by."}
              </p>
            </div>
          )}
        </section>

        <p className="mt-14 text-note text-ink-faint">{DISCLAIMER}</p>
      </article>
    </PageMotion>
  );
}

function Change({ label, value }: { label: string; value?: number | null }) {
  return (
    <div>
      <dt className="text-note text-ink-faint">{label}</dt>
      <dd className={`figures text-lede ${!value ? "" : value > 0 ? "text-rise" : "text-fall"}`}>
        {value === null || value === undefined ? "n/a" : formatChange(value)}
      </dd>
    </div>
  );
}

function RiskScale({ level }: { level: string }) {
  const at = RISK_BANDS.findIndex(([name]) => name === level);
  return (
    <div className="mt-3 flex gap-0.5" aria-hidden>
      {RISK_BANDS.map(([name], i) => (
        <span key={name} className={`h-2 flex-1 ${i <= at ? (at >= 3 ? "bg-fall" : "bg-ink") : "bg-paper-deep"}`} />
      ))}
    </div>
  );
}

function FomoNotice({ fomo, name }: { fomo: Fomo; name: string }) {
  const isNew = fomo.reason === "new";
  return (
    <aside className="mt-10 bg-fall px-5 py-6 text-paper sm:px-8 sm:py-7">
      <h2 className="max-w-[30ch] text-title">
        {isNew
          ? `${name} was listed ${fomo.days < 1 ? "today" : `${plural(fomo.days, "day")} ago`}.`
          : `${name} is up ${formatShare(fomo.rise)} ${fomo.reason === "week" ? "this week" : "this month"}. Is that why you’re here?`}
      </h2>
      <p className="mt-2 max-w-[62ch] text-body">
        {isNew
          ? "New coins often jump when they list and fall once early holders can sell. Nobody knows yet what this one is worth."
          : fomo.times >= 2
            ? `In the history we have, it has risen 25% or more in a week ${times(fomo.times)} before. A month later the price was lower ${fomo.lower === fomo.times ? "every time" : fomo.lower === 0 ? "none of those times" : `in ${fomo.lower} of those ${fomo.times} cases`}.`
            : "Most people notice a coin after it has already gone up. The rise you’re looking at belongs to those who bought before it."}
      </p>
    </aside>
  );
}

function moodNote(value: number): string {
  if (value <= 25) return "Most people are scared. Prices swing hard on days like these.";
  if (value < 45) return "People are nervous.";
  if (value <= 55) return "Neither scared nor excited.";
  if (value < 75) return "People are optimistic, and easily carried along.";
  return "Most people are excited. That is when it’s easiest to buy for the wrong reason.";
}

function fallHeadline(f: FallFacts, stable: boolean): string {
  const since = formatMonth(f.since);
  if (!f.threshold) return stable ? "It is meant to stay still, and it has" : `No fall of 10% or more since ${since}`;
  return `It has fallen ${formatShare(f.threshold)} or more ${times(f.count)} since ${since}`;
}

function fallStory(f: FallFacts): string {
  if (f.worst.depth < 0.1) return `Its deepest fall in that time was ${formatShare(f.worst.depth)}.`;
  const left = formatPrice(100 * (1 - f.worst.depth));
  const after =
    f.worst.recoveredAt !== null
      ? "It later climbed back above that peak."
      : f.belowHigh > 0.02
        ? `It has not climbed back since, and is now ${formatShare(f.belowHigh)} below its highest close.`
        : "It is now close to its highest close again.";
  return `At its worst it lost ${formatShare(f.worst.depth)} in ${plural(f.worst.days, "day")}. $100 put in at the top became ${left}. ${after}`;
}
