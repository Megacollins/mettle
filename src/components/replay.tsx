"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { pressureLine } from "@/lib/copy";
import { FEE, SLIPPAGE, START_CASH } from "@/lib/engine/rules";
import type { Fraction, ScenarioKind, Side } from "@/lib/engine/types";
import { formatDate, formatGain, formatPrice, formatShare, formatUsd } from "@/lib/format";
import { options, OrderQueue, type Order, type Turn } from "@/lib/order-queue";
import type { ReplayView, ViewCandle } from "@/lib/replay";
import { callReplay, currentToken, rememberRun, skipToEnd, storeToken } from "@/lib/replay-client";
import { ReplayChart } from "./replay-chart";

const SPEEDS = [1, 2, 4] as const;
const DAY_AT_1X = 1000;
const SIZES: Fraction[] = [25, 50, 100];

/** Continues this tab's replay, or starts the one named in the address (see ScenarioPicker). */
function openReplay(): Promise<ReplayView> {
  const asked = new URLSearchParams(window.location.search);
  const slug = asked.get("coin");
  if (slug) return callReplay({ do: "start", slug, kind: asked.get("kind") as ScenarioKind, blind: asked.has("blind") });
  const token = currentToken();
  return token ? callReplay({ do: "resume", token }) : Promise.reject(new Error("Nothing to resume"));
}

export function Replay() {
  const router = useRouter();
  const [view, setView] = useState<ReplayView | null>(null);
  const [candles, setCandles] = useState<ViewCandle[]>([]);
  /** "stopped" means the market interrupted playback; any decision sets it going again. */
  const [mode, setMode] = useState<"paused" | "playing" | "stopped">("paused");
  const playing = mode === "playing";
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const [waiting, setWaiting] = useState<readonly Turn[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);

  const [queue] = useState(
    () =>
      new OrderQueue<ReplayView>({
        send: (token, order) => {
          setError(null);
          return callReplay({ do: "step", token, order });
        },
        day: (next) => {
          storeToken(next.token);
          setCandles((c) => [...c, ...next.candles]);
          setView(next);
          if (next.done) {
            setMode("paused");
            rememberRun(next.token);
          } else if (next.pressure) {
            setMode((m) => (m === "playing" ? "stopped" : m));
          }
        },
        waiting: setWaiting,
        failed: (e) => {
          setMode("paused");
          setError(e.message);
        },
      }),
  );

  useEffect(() => {
    let gone = false;
    openReplay().then(
      (v) => {
        if (gone) return;
        storeToken(v.token);
        window.history.replaceState(null, "", "/replay");
        queue.start(v);
        setView(v);
        setCandles(v.candles);
      },
      () => !gone && setMissing(true),
    );
    return () => {
      gone = true;
    };
  }, [queue]);

  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => queue.tick(), Math.max(0, DAY_AT_1X / speed - queue.lastWait));
    return () => clearTimeout(timer);
  }, [playing, speed, view, waiting, queue]);

  const decide = (turn: Turn) => {
    queue.add(turn);
    setMode((m) => (m === "stopped" ? "playing" : m));
  };
  const toggle = () => setMode(playing ? "paused" : "playing");

  const finish = async () => {
    setMode("paused");
    const latest = await queue.settled();
    if (!latest) return;
    try {
      const { token } = latest.done ? latest : await skipToEnd(latest.token);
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
  const can = options(view, waiting);
  const orders = waiting.filter((t) => t !== "hold");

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
              <>
                <span className="font-semibold text-night-fall">{error}</span>{" "}
                {orders.length > 0 && `${orderLine(orders)} `}
                {waiting.length > 0 && (
                  <>
                    <button onClick={() => queue.retry()} className="link font-semibold text-night-text">Try again</button>{" "}
                    <button onClick={() => { queue.cancel(); setError(null); }} className="link ml-2">Cancel</button>
                  </>
                )}
              </>
            ) : orders.length ? (
              orderLine(orders)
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
                <TradeRow side="buy" label="Buy" enabled={can.buy} orders={orders} onTrade={decide} of="your cash" />
                <TradeRow side="sell" label="Sell" enabled={can.sell} orders={orders} onTrade={decide} of="your coins" />
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 lg:mt-3">
                <button onClick={() => decide("hold")} disabled={playing || !can.hold} className="min-h-12 rounded-sm font-semibold ring-1 ring-night-rule ring-inset hover:bg-night-raised disabled:opacity-40">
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

const orderLine = (orders: Order[]) =>
  orders.length > 1
    ? `${orders.length} orders placed, one for each day.`
    : `${orders[0].side === "buy" ? "Buy" : "Sell"} ${orders[0].pct === 100 ? "all" : `${orders[0].pct}%`} placed for the next open.`;

interface TradeRowProps {
  side: Side;
  label: string;
  of: string;
  enabled: boolean;
  /** Orders still waiting to be played; their buttons stay marked. */
  orders: Order[];
  onTrade: (order: Order) => void;
}

function TradeRow({ side, label, of, enabled, orders, onTrade }: TradeRowProps) {
  return (
    <div role="group" aria-label={`${label} with a share of ${of}`} className="grid grid-cols-[3rem_1fr_1fr_1fr] items-center gap-2">
      <span className={`font-serif text-lede font-medium ${enabled ? (side === "buy" ? "text-night-rise" : "text-night-fall") : "text-night-soft opacity-50"}`}>{label}</span>
      {SIZES.map((pct) => (
        <button
          key={pct}
          disabled={!enabled}
          onClick={() => onTrade({ side, pct })}
          aria-label={`${label} ${pct}% of ${of}`}
          className={`min-h-12 rounded-sm bg-night-raised font-semibold hover:bg-night-rule ${
            orders.some((o) => o.side === side && o.pct === pct) ? "ring-2 ring-night-text ring-inset" : "disabled:opacity-35"
          }`}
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
  if (v.fall < 0.005) return { title: "The highest since you started.", ask: v.account.invested ? "You’re in." : "You’re watching from the side." };
  return {
    title: `Down ${formatShare(v.fall)} from the peak.`,
    ask: v.account.invested ? "You’re in." : "You’re watching from the side.",
    alarm: v.fall >= 0.2,
  };
}
