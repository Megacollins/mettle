"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { pressureLine } from "@/lib/copy";
import { FEE, SLIPPAGE, START_CASH } from "@/lib/engine/rules";
import type { Fraction, Side } from "@/lib/engine/types";
import { formatDate, formatGain, formatPrice, formatShare, formatUsd } from "@/lib/format";
import type { ReplayView, ViewCandle } from "@/lib/replay";
import { callReplay, currentToken, rememberRun, skipToEnd, storeToken, type Decision } from "@/lib/replay-client";
import { ReplayChart } from "./replay-chart";

const SPEEDS = [1, 2, 4] as const;
const DAY_AT_1X = 1000;
const SIZES: Fraction[] = [25, 50, 100];

export function Replay() {
  const router = useRouter();
  const [view, setView] = useState<ReplayView | null>(null);
  const [candles, setCandles] = useState<ViewCandle[]>([]);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const [queued, setQueued] = useState<Decision>(null);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const busy = useRef(false);
  /** How long the last request took, so a slow connection doesn't stretch every day. */
  const waited = useRef(0);
  const stoppedByMarket = useRef(false);

  useEffect(() => {
    const token = currentToken();
    const load = token ? callReplay({ do: "resume", token }) : Promise.reject(new Error());
    let gone = false;
    load.then(
      (v) => {
        if (gone) return;
        setView(v);
        setCandles(v.candles);
      },
      () => !gone && setMissing(true),
    );
    return () => {
      gone = true;
    };
  }, []);

  /** Moves one day forward, taking an order along if there is one. */
  const step = useCallback(
    async (order: Decision) => {
      if (!view || view.done || busy.current) return;
      busy.current = true;
      setError(null);
      const asked = performance.now();
      try {
        const next = await callReplay({ do: "step", token: view.token, order });
        waited.current = performance.now() - asked;
        storeToken(next.token);
        if (order) setQueued(null);
        setCandles((c) => [...c, ...next.candles]);
        setView(next);
        if (next.done) {
          setPlaying(false);
          rememberRun(next.token);
        } else if (next.pressure) {
          setPlaying((was) => {
            stoppedByMarket.current ||= was;
            return false;
          });
        }
      } catch (e) {
        setPlaying(false);
        setQueued(null);
        setError((e as Error).message);
      } finally {
        busy.current = false;
      }
    },
    [view],
  );

  useEffect(() => {
    if (!playing && !queued) return;
    const timer = setTimeout(() => step(queued), queued ? 0 : Math.max(0, DAY_AT_1X / speed - waited.current));
    return () => clearTimeout(timer);
  }, [playing, queued, speed, step]);

  /** Any decision answers the market's question, so a replay it interrupted carries on. */
  const carryOn = () => {
    if (stoppedByMarket.current) setPlaying(true);
    stoppedByMarket.current = false;
  };
  const trade = (side: Side, pct: Fraction) => {
    setQueued({ side, pct });
    carryOn();
  };
  const hold = () => {
    if (!playing) step(null);
    carryOn();
  };
  const toggle = () => {
    stoppedByMarket.current = false;
    setPlaying((p) => !p);
  };

  const finish = async () => {
    if (!view) return;
    setPlaying(false);
    try {
      const { token } = view.done ? view : await skipToEnd(view.token);
      rememberRun(token);
      router.push(`/debrief/${token}`);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  if (missing)
    return (
      <Dark>
        <div className="page pt-20">
          <h1 className="text-headline">No replay is running.</h1>
          <p className="mt-4 text-body text-night-soft">Pick a coin and a stretch of its past to begin.</p>
          <Link href="/" className="btn mt-8 bg-paper text-ink hover:bg-paper-deep">Search for a coin</Link>
        </div>
      </Dark>
    );
  if (!view)
    return (
      <Dark>
        <p className="page pt-20 font-serif text-title text-night-soft">Loading prices…</p>
      </Dark>
    );

  const { account, day, days, done } = view;
  const gain = account.value - START_CASH;
  const last = view.trades.at(-1);
  const line = headline(view);
  const canBuy = account.cash >= 0.01 && !done && !queued;
  const canSell = account.invested && !done && !queued;

  return (
    <Dark>
      <div className="mx-auto flex h-dvh min-h-[38rem] max-w-[90rem] flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_23rem] lg:grid-rows-[auto_minmax(0,1fr)_auto]">
        <header className="px-4 pt-3 lg:px-8 lg:pt-6">
          <div className="flex items-baseline gap-4 text-ui text-night-soft">
            <span>
              {view.coin.name}
              {view.blind ? ", blind" : `, ${formatDate(Date.parse(candles.at(-1)!.date!))}`}
            </span>
            <span className="ml-auto" aria-live="off">
              Day <strong className="figures text-lede font-medium text-night-text">{day}</strong> of {days}
            </span>
          </div>
          <div className="mt-1 h-0.5 bg-night-raised" aria-hidden>
            <div className="h-full bg-night-soft transition-[width] duration-200" style={{ width: `${(day / days) * 100}%` }} />
          </div>
          <div className="min-h-[5.25rem] pt-3 lg:min-h-28 lg:pt-5" aria-live="polite">
            <h1 className={`text-title lg:text-figure ${line.alarm ? "text-night-fall" : ""}`}>{line.title}</h1>
            <p className="mt-1 text-ui text-night-soft lg:text-body">{line.ask}</p>
          </div>
        </header>

        <div className="min-h-0 flex-1 pl-2 lg:col-start-1 lg:row-start-2 lg:pl-8">
          <ReplayChart candles={candles} trades={view.trades} days={days} lead={view.lead} blind={view.blind} />
        </div>

        <aside className="flex flex-col px-4 pt-3 pb-4 lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:justify-end lg:border-l lg:border-night-raised lg:px-7 lg:pb-8">
          <div className="flex items-end justify-between gap-4 lg:mb-auto lg:block lg:pt-3">
            <div>
              <p className="text-note text-night-soft">Your $100 is now</p>
              <p className="figures mt-1 text-figure">{formatUsd(account.value)}</p>
              <p className={`text-ui font-semibold ${gain > 0.005 ? "text-night-rise" : gain < -0.005 ? "text-night-fall" : "text-night-soft"}`}>
                {Math.abs(gain) < 0.005 ? "No change" : formatGain(gain)}
              </p>
            </div>
            <dl className="grid grid-cols-[auto_auto] gap-x-3 text-right text-note lg:mt-6 lg:justify-between lg:gap-y-1 lg:text-left lg:text-ui">
              <dt className="text-night-soft">Cash</dt>
              <dd className="figures text-right text-ui lg:text-body">{formatUsd(account.cash)}</dd>
              <dt className="text-night-soft">In {view.coin.symbol}</dt>
              <dd className="figures text-right text-ui lg:text-body">{formatUsd(account.coins)}</dd>
            </dl>
          </div>

          <p className="mt-2 min-h-5 text-note text-night-soft" aria-live="polite">
            {error ? (
              <span className="font-semibold text-night-fall">{error}</span>
            ) : last && day - last.day < 4 ? (
              `${last.side === "buy" ? "Bought" : "Sold"} ${formatUsd(last.amount)} at ${view.blind ? last.price.toFixed(2) : formatPrice(last.price)}, the open of day ${last.day}.`
            ) : null}
          </p>

          {done ? (
            <button onClick={finish} className="btn mt-2 min-h-14 bg-paper text-ink hover:bg-paper-deep">
              Read your debrief
            </button>
          ) : (
            <>
              <div className="mt-1 grid gap-2 lg:mt-3 lg:gap-3">
                <TradeRow side="buy" label="Buy" enabled={canBuy} onTrade={trade} of="your cash" />
                <TradeRow side="sell" label="Sell" enabled={canSell} onTrade={trade} of="your coins" />
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 lg:mt-3">
                <button onClick={hold} disabled={playing} className="min-h-12 rounded-sm font-semibold ring-1 ring-night-rule ring-inset hover:bg-night-raised disabled:opacity-40">
                  {!account.invested ? "Wait a day" : view.pressure ? "Hold" : "Hold a day"}
                </button>
                <button onClick={toggle} className="min-h-12 rounded-sm bg-paper font-semibold text-ink hover:bg-paper-deep">
                  {playing ? "Pause" : "Play"}
                </button>
              </div>
              <div className="mt-2 flex items-center justify-between text-note lg:mt-4">
                <div role="group" aria-label="Speed" className="flex">
                  {SPEEDS.map((s) => (
                    <button key={s} onClick={() => setSpeed(s)} aria-pressed={speed === s} className={`min-h-11 min-w-11 ${speed === s ? "font-semibold text-night-text underline underline-offset-4" : "text-night-soft"}`}>
                      {s}×
                    </button>
                  ))}
                </div>
                <button onClick={finish} className="min-h-11 text-night-soft underline underline-offset-4 hover:text-night-text">
                  Skip to the end
                </button>
              </div>
            </>
          )}
          <p className="text-note leading-snug text-night-soft lg:mt-3">
            Orders fill at the next day’s opening price. Each costs a {formatShare(FEE)} fee and {formatShare(SLIPPAGE)}{" "}
            slippage. No borrowing, no betting on falls.
          </p>
        </aside>
      </div>
    </Dark>
  );
}

function Dark({ children }: { children: React.ReactNode }) {
  return <main className="min-h-dvh bg-night text-night-text">{children}</main>;
}

function TradeRow({ side, label, of, enabled, onTrade }: { side: Side; label: string; of: string; enabled: boolean; onTrade: (side: Side, pct: Fraction) => void }) {
  return (
    <div role="group" aria-label={`${label} with a share of ${of}`} className="grid grid-cols-[3rem_1fr_1fr_1fr] items-center gap-2">
      <span className={`font-serif text-lede font-medium ${enabled ? (side === "buy" ? "text-night-rise" : "text-night-fall") : "text-night-soft opacity-50"}`}>{label}</span>
      {SIZES.map((pct) => (
        <button
          key={pct}
          disabled={!enabled}
          onClick={() => onTrade(side, pct)}
          aria-label={`${label} ${pct}% of ${of}`}
          className="min-h-12 rounded-sm bg-night-raised font-semibold hover:bg-night-rule disabled:opacity-35"
        >
          {pct === 100 ? "All" : `${pct}%`}
        </button>
      ))}
    </div>
  );
}

function headline(v: ReplayView): { title: string; ask: string; alarm?: boolean } {
  if (v.done) return { title: "That was the last day.", ask: v.blind ? "Now find out when this was, and how you did." : "Now see how you did." };
  if (v.day === 0) return { title: "Your $100 is waiting.", ask: "Put some in now, or press play and watch first." };
  if (v.pressure) return { ...pressureLine(v.pressure), alarm: v.pressure.kind !== "surge" };
  if (v.fall < 0.005) return { title: "The highest it has been.", ask: v.account.invested ? "You’re in." : "You’re watching from the side." };
  return {
    title: `Down ${formatShare(v.fall)} from the peak.`,
    ask: v.account.invested ? "You’re in." : "You’re watching from the side.",
    alarm: v.fall >= 0.2,
  };
}
