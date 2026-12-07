import { LineKey } from "@/components/line-chart";
import { scoreWord } from "@/lib/copy";
import { formatUsd } from "@/lib/format";
import type { Sample } from "@/lib/sample";
import { Arrive, Count, Reveal } from "./motion";
import { SampleReplay } from "./sample-replay";

/** The product itself, on the front page: a replay that runs up to the sale, and the debrief it led to. */
export function SampleSection({ sample: s }: { sample: Sample }) {
  return (
    <Reveal className="mt-20">
      <h2 className="text-title">See what you’ll get</h2>
      <p className="mt-2 max-w-[60ch] text-ink-soft">
        An example, made with real {s.coin} prices. This player put in $50, then sold everything when it hurt.
      </p>
      <div className="mt-6 grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-start">
        <SampleReplay coin={s.coin} days={s.days} replay={s.replay} trades={s.trades} />
        <Arrive className="border-t-2 border-ink pt-4">
          <p className="text-note text-ink-faint">Example debrief, {s.days} days of {s.coin}</p>
          <div className="mt-2 flex items-start justify-between gap-6">
            <h3 className="max-w-[14ch] text-title">{s.headline}</h3>
            <p className="shrink-0 text-right">
              <span className="figures block text-[4rem] leading-[0.85]"><Count value={s.score} /></span>
              <span className="mt-2 block text-note text-ink-faint">of 100, {scoreWord(s.score).toLowerCase()}</span>
            </p>
          </div>
          <Lines you={s.debrief.you} hold={s.debrief.hold} />
          <dl className="mt-3">
            <div className="flex items-baseline justify-between border-t border-rule py-2">
              <dt className="font-semibold"><LineKey tone="accent" />Your $100</dt>
              <dd className="figures text-lede">{formatUsd(s.debrief.value)}</dd>
            </div>
            <div className="flex items-baseline justify-between border-y border-rule py-2">
              <dt><LineKey tone="ink" />Just holding</dt>
              <dd className="figures text-lede">{formatUsd(s.debrief.holdValue)}</dd>
            </div>
          </dl>
          <p className="mt-4 font-serif text-body">
            <strong className="font-semibold">{s.label.name}.</strong> {s.label.story}
          </p>
        </Arrive>
      </div>
    </Reveal>
  );
}

const W = 400;
const H = 90;

function Lines({ you, hold }: { you: number[]; hold: number[] }) {
  const all = [...you, ...hold];
  const min = Math.min(...all);
  const span = Math.max(...all) - min || 1;
  const path = (v: number[]) =>
    v.map((p, i) => `${i ? "L" : "M"}${((i / (v.length - 1)) * W).toFixed(1)},${(4 + (1 - (p - min) / span) * (H - 8)).toFixed(1)}`).join("");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="draw mt-5 w-full" role="img" aria-label="Account value each day: the example player, and just holding">
      <path d={path(hold)} fill="none" stroke="var(--color-ink)" strokeWidth={2} strokeLinejoin="round" />
      <path d={path(you)} fill="none" stroke="var(--color-fall)" strokeWidth={2.5} strokeLinejoin="round" />
    </svg>
  );
}
