"use client";

import { useEffect, useRef, useState } from "react";
import { formatUsd } from "@/lib/format";
import type { Sample } from "@/lib/sample";

const DAY = 120;
const W = 600;
const H = 250;

/** Plays the example once when it scrolls into view, and stops where the player sold. */
export function SampleReplay({ coin, days, replay, trades }: Pick<Sample, "coin" | "days" | "replay" | "trades">) {
  const end = replay.length - 1;
  const start = replay.findIndex((d) => d.day === 0);
  const box = useRef<HTMLElement>(null);
  // The finished picture is the default: it needs no script and suits reduced motion.
  const [at, setAt] = useState(end);
  const [playing, setPlaying] = useState(false);

  const play = () => {
    setAt(start);
    setPlaying(true);
  };

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        seen.disconnect();
        setAt(start);
        setPlaying(true);
      },
      { threshold: 0.5 },
    );
    seen.observe(box.current!);
    return () => seen.disconnect();
  }, [start]);

  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => (at < end ? setAt(at + 1) : setPlaying(false)), DAY);
    return () => clearTimeout(timer);
  }, [playing, at, end]);

  const low = Math.min(...replay.map((d) => d.l));
  const high = Math.max(...replay.map((d) => d.h));
  const slot = W / (replay.length + 2);
  const x = (i: number) => (i + 0.5) * slot;
  const y = (v: number) => 24 + (1 - (v - low) / (high - low)) * (H - 48);
  const now = replay[at];

  return (
    <figure ref={box} className="bg-night p-4 text-night-text sm:p-6">
      <figcaption className="flex items-baseline justify-between text-note text-night-soft">
        <span>Example replay, {coin}</span>
        <span>
          Day <strong className="figures text-body font-medium text-night-text">{now.day}</strong> of {days}
        </span>
      </figcaption>
      <p className={`mt-3 min-h-[1.2em] font-serif text-title font-medium tracking-tight ${now.alarm ? "text-night-fall" : ""}`}>{now.title}</p>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full" role="img" aria-label={`${coin} prices up to the day the example player sold`}>
        {replay.slice(0, at + 1).map((d, i) => {
          const color = d.c >= d.o ? "var(--color-night-rise)" : "var(--color-night-fall)";
          const trade = trades.find((t) => t.day === d.day);
          return (
            <g key={d.day}>
              <line x1={x(i)} x2={x(i)} y1={y(d.h)} y2={y(d.l)} stroke={color} strokeWidth={1.5} />
              <rect x={x(i) - slot * 0.35} width={slot * 0.7} y={y(Math.max(d.o, d.c))} height={Math.max(1.5, Math.abs(y(d.o) - y(d.c)))} fill={color} />
              {trade && (
                <text x={x(i)} y={trade.side === "buy" ? y(d.l) + 20 : y(d.h) - 8} textAnchor="middle" fontSize={15} fontWeight={600} fill="var(--color-night-text)" stroke="var(--color-night)" strokeWidth={5} paintOrder="stroke">
                  {trade.side === "buy" ? "Buy" : "Sell"}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <div className="mt-2 flex items-end justify-between gap-4">
        <div>
          <p className="text-note text-night-soft">Your $100 is now</p>
          <p className="figures mt-1 text-figure">{formatUsd(now.value)}</p>
        </div>
        <button onClick={play} disabled={playing} className="min-h-11 text-night-soft underline underline-offset-4 hover:text-night-text disabled:opacity-40">
          Play again
        </button>
      </div>
    </figure>
  );
}
