import type { Metadata } from "next";
import { PageMotion } from "@/components/motion";
import { DISCLAIMER, LABEL_NAMES, RISK_NAMES, SCORE_NAMES } from "@/lib/copy";
import { BEHAVIOUR as B, FEE, FOMO, SCENARIO, SCORE as S, SLIPPAGE, START_CASH } from "@/lib/engine/rules";
import { RISK_BANDS } from "@/lib/engine/stats";
import { formatShare as pct } from "@/lib/format";

export const metadata: Metadata = { title: "Method" };

/** Every number on this page is read from the engine's own rules. */
export default function MethodPage() {
  return (
    <PageMotion>
      <article className="page pt-8 sm:pt-12">
        <h1 className="max-w-[16ch] text-headline">How Mettle works things out</h1>
        <p className="mt-5 max-w-[56ch] font-serif text-lede text-ink-soft">
          Fixed rules do all the math, so the same decisions in the same stretch always give the same result. The numbers below
          are the ones the app uses.
        </p>

        <Section title="The Mettle score">
          <p>
            Four parts add up to 100. Profit isn’t one of them, because a bad decision can pay off and a good one can lose. The
            score looks only at how you decided.
          </p>
          <Terms
            items={[
              [`${SCORE_NAMES.calm}, ${S.calm}`, `You lose the share of your coins that you sold into a sharp fall. Sell half and you lose half the points. If no fall of ${pct(B.panicDrop)} came while you were holding, calm wasn’t tested and scores ${S.calmUntested}.`],
              [`${SCORE_NAMES.patience}, ${S.patience}`, `The share of your money that went in without chasing a run-up of ${pct(B.chaseRise)} in ${B.chaseLookback} days.`],
              [`${SCORE_NAMES.restraint}, ${S.restraint}`, `Full points up to one trade per ${S.daysPerFreeTrade} days, rounded up, with ${S.freeTrades} always allowed. Falls steadily to zero at three times that.`],
              [`${SCORE_NAMES.sizing}, ${S.sizing}`, `Full points if no single buy used more than half of your starting $${START_CASH}. Zero if one buy used all of it.`],
            ]}
          />
          <p>If you never buy, there is no score. Staying out is a fair choice, but it doesn’t test your nerve.</p>
        </Section>

        <Section title="What we call what you did">
          <Terms
            items={[
              [LABEL_NAMES.panic_sold, `You sold when the close was ${pct(B.panicDrop)} or more below the highest close of the previous ${B.panicLookback} days, not counting days before your first decision.`],
              [LABEL_NAMES.sold_before_recovery, `Within ${B.recoveryLookahead} days of your sale, the price closed ${pct(B.recoveryRise)} or more above what you got.`],
              [LABEL_NAMES.chased_rally, `You bought when the price had risen ${pct(B.chaseRise)} or more in ${B.chaseLookback} days.`],
              [LABEL_NAMES.held_through, `You kept your coins through a fall of ${pct(B.heldDrop)} or more without selling any.`],
              [LABEL_NAMES.overtraded, `At least ${B.minTrades} trades, and more than one every ${B.daysPerTrade} days.`],
            ]}
          />
        </Section>

        <Section title="How trades fill">
          <p>
            You decide after seeing a day’s close. Your order fills at the next day’s opening price, made {pct(SLIPPAGE)} worse
            for slippage, and you pay a {pct(FEE)} fee. There is no borrowing and no betting on falls. Coins you still hold at the
            end are valued at the last close.
          </p>
          <p>
            “Holding” means putting all ${START_CASH} in at the first price you could have bought at, with the same fee and
            slippage. Bitcoin is measured over exactly the same days.
          </p>
          <p>
            Real trading is messier. Prices move within the day, small coins can cost far more than {pct(SLIPPAGE)} to buy or
            sell, and pretend money never hurts as much as your own.
          </p>
        </Section>

        <Section title="Where scenarios come from">
          <p>
            We look through every daily price we have for the coin. The worst crash and biggest rally are the largest moves
            between two closes at most {SCENARIO.moveWindow} days apart. “Down, then back” is the deepest fall of{" "}
            {pct(SCENARIO.minRecoveryDrop)} or more that climbed back to {pct(SCENARIO.recoveredShare)} of its old peak. If a
            coin’s history doesn’t contain one of these, we don’t offer it.
          </p>
          <p>
            A fall is always measured the same way: from the highest close since your first decision. The scenario list, the
            replay, the debrief and the share card all use it, so they show the same figure for the same stretch.
          </p>
          <p>
            Your browser never receives a day before you reach it. In a blind replay it doesn’t receive dates or real prices
            either.
          </p>
        </Section>

        <Section title="Risk and warnings">
          <p>The risk level comes from how much the price moved from day to day over the last 90 days, scaled to a year.</p>
          <Terms
            items={RISK_BANDS.map(([level, max], i) => [
              RISK_NAMES[level],
              max === Infinity ? `${pct(RISK_BANDS[i - 1][1])} a year or more` : i === 0 ? `Under ${pct(max)} a year` : `${pct(RISK_BANDS[i - 1][1])} to ${pct(max)} a year`,
            ])}
          />
          <p>
            The red warning appears when a coin is up {pct(FOMO.week)} or more in a week, up {pct(FOMO.month)} or more in a month,
            or was listed less than {FOMO.newListingDays} days ago.
          </p>
        </Section>

        <Section title="What the AI does">
          <p>
            It writes the short note in your debrief, from results that are already worked out. It does no math. If a note
            contains a number that isn’t in your results, or reads like advice, we throw it away and show one written by fixed
            rules.
          </p>
        </Section>
        <p className="mt-14 text-note text-ink-faint">{DISCLAIMER}</p>
      </article>
    </PageMotion>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-14 grid gap-x-16 gap-y-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.9fr)]">
      <h2 className="text-title">{title}</h2>
      <div className="max-w-[62ch] space-y-5 font-serif text-body">{children}</div>
    </section>
  );
}

function Terms({ items }: { items: string[][] }) {
  return (
    <dl className="font-sans text-ui">
      {items.map(([term, text]) => (
        <div key={term} className="gap-6 border-t border-rule py-3 last:border-b sm:grid sm:grid-cols-[11rem_1fr]">
          <dt className="font-semibold">{term}</dt>
          <dd className="text-ink-soft">{text}</dd>
        </div>
      ))}
    </dl>
  );
}
