"use client";

import { useEffect, useId, useState } from "react";
import { formatPrice, formatShortDate, formatUsd } from "@/lib/format";
import { useArrival } from "./motion";

export interface Series {
  name: string;
  values: number[];
  tone: "ink" | "accent" | "faint";
}
export interface Note {
  /** Index of the point the note explains. */
  at: number;
  text: string;
  side: "above" | "below";
}
export interface Mark {
  at: number;
  side: "buy" | "sell";
}

const TONES = {
  ink: { stroke: "var(--color-ink)", width: 2 },
  accent: { stroke: "var(--color-fall)", width: 2.5 },
  faint: { stroke: "#9a9080", width: 2 },
} as const;

const PAD = { top: 30, right: 10, bottom: 26 };
const NOTE_WIDTH = 150;

function niceTicks(min: number, max: number): number[] {
  const span = max - min || max || 1;
  const rough = span / 3;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= rough)!;
  const ticks: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-6; v += step) ticks.push(Number(v.toPrecision(12)));
  return ticks;
}

/** A newspaper-style line chart: few lines, quiet axes, notes that explain the moment. */
export function LineChart({
  dates,
  series,
  notes = [],
  marks = [],
  shadeUntil,
  money = "price",
  height = 300,
  label,
}: {
  dates: number[];
  series: Series[];
  notes?: Note[];
  marks?: Mark[];
  /** Points before this index are context, drawn on a tinted ground. */
  shadeUntil?: number;
  money?: "price" | "balance";
  height?: number;
  label: string;
}) {
  const box = useArrival<HTMLDivElement>();
  const [width, setWidth] = useState(640);
  const [hover, setHover] = useState<number | null>(null);
  const id = useId();

  useEffect(() => {
    const el = box.current!;
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, [box]);

  const all = series.flatMap((s) => s.values);
  const low = Math.min(...all);
  const high = Math.max(...all);
  const room = notes.some((n) => n.side === "below") ? 0.22 : 0.06;
  const min = Math.max(0, low - (high - low) * room);
  const max = high + (high - low) * 0.06 || high * 1.01;
  const n = dates.length;
  const show = money === "price" ? formatPrice : formatUsd;
  const tick = (v: number) => (v === 0 ? "$0" : show(v).replace(/\.00$/, ""));
  const ticks = niceTicks(min, max);
  const gutter = Math.max(...ticks.map((v) => tick(v).length)) * 7 + 10;
  const x = (i: number) => gutter + (i / Math.max(1, n - 1)) * (width - gutter - PAD.right);
  const y = (v: number) => PAD.top + (1 - (v - min) / (max - min)) * (height - PAD.top - PAD.bottom);
  const line = (values: number[]) => values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const main = series[0].values;

  const tickCount = width < 480 ? 3 : 5;
  const dateTicks = Array.from({ length: tickCount }, (_, k) => Math.round((k * (n - 1)) / (tickCount - 1)));

  const pick = (clientX: number) => {
    const left = box.current!.getBoundingClientRect().left;
    const i = Math.round(((clientX - left - gutter) / (width - gutter - PAD.right)) * (n - 1));
    setHover(Math.min(n - 1, Math.max(0, i)));
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!move) return;
    e.preventDefault();
    setHover((h) => Math.min(n - 1, Math.max(0, (h ?? n - 1) + move)));
  };

  return (
    <div
      ref={box}
      className="relative w-full overflow-x-clip select-none"
      style={{ height, touchAction: "pan-y" }}
      onPointerMove={(e) => pick(e.clientX)}
      onPointerDown={(e) => pick(e.clientX)}
      onPointerLeave={() => setHover(null)}
      onKeyDown={onKeyDown}
      onBlur={() => setHover(null)}
      tabIndex={0}
      role="img"
      aria-label={label}
      aria-describedby={hover === null ? undefined : id}
    >
      <svg width={width} height={height} className="absolute inset-0 overflow-visible" aria-hidden>
        {shadeUntil !== undefined && shadeUntil > 0 && (
          <rect x={gutter} y={PAD.top - 8} width={x(shadeUntil) - gutter} height={height - PAD.top - PAD.bottom + 8} fill="var(--color-paper-deep)" />
        )}
        {ticks.map((v) => (
          <g key={v}>
            <line x1={gutter} x2={width} y1={y(v)} y2={y(v)} stroke="var(--color-rule)" />
            <text x={0} y={y(v) + 4} fontSize={12} fill="var(--color-ink-faint)">
              {tick(v)}
            </text>
          </g>
        ))}
        {dateTicks.map((i, k) => (
          <text key={i} x={x(i)} y={height - 6} fontSize={12} fill="var(--color-ink-faint)" textAnchor={k === 0 ? "start" : k === tickCount - 1 ? "end" : "middle"}>
            {formatShortDate(dates[i])}
          </text>
        ))}
      </svg>
      {/* The data sits on its own layer, so it can be drawn from left to right over a still grid. */}
      <svg width={width} height={height} className="draw absolute inset-0 overflow-visible" aria-hidden>
        {[...series].reverse().map((s) => (
          <path key={s.name} d={line(s.values)} fill="none" stroke={TONES[s.tone].stroke} strokeWidth={TONES[s.tone].width} strokeLinejoin="round" strokeLinecap="round" />
        ))}
        {notes.map((note) => (
          <circle key={note.at} cx={x(note.at)} cy={y(main[note.at])} r={4.5} fill="var(--color-fall)" stroke="var(--color-paper)" strokeWidth={2} />
        ))}
        {marks.map((m, i) => {
          // Buys point up from below the line, sells point down from above it.
          const up = m.side === "buy";
          const cy = y(main[m.at]) + (up ? 14 : -14);
          const d = up ? `M0,-6 L6,5 L-6,5Z` : `M0,6 L6,-5 L-6,-5Z`;
          return <path key={i} d={d} transform={`translate(${x(m.at)},${cy})`} fill={up ? "var(--color-rise)" : "var(--color-fall)"} stroke="var(--color-paper)" strokeWidth={1.5} />;
        })}
      </svg>
      <svg width={width} height={height} className="absolute inset-0 overflow-visible" aria-hidden>
        {hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={PAD.top - 8} y2={height - PAD.bottom} stroke="var(--color-ink)" />
            {series.map((s) => (
              <circle key={s.name} cx={x(hover)} cy={y(s.values[hover])} r={4} fill={TONES[s.tone].stroke} stroke="var(--color-paper)" strokeWidth={2} />
            ))}
          </g>
        )}
      </svg>

      {hover === null &&
        notes.map((note) => {
          const left = Math.min(width - NOTE_WIDTH, Math.max(0, x(note.at) - (x(note.at) > width / 2 ? NOTE_WIDTH - 12 : 12)));
          const top = y(main[note.at]);
          return (
            <p
              key={note.at}
              className={`draw-note pointer-events-none absolute text-note leading-tight font-semibold text-ink ${x(note.at) > width / 2 ? "text-right" : ""}`}
              style={{ left, width: NOTE_WIDTH, ...(note.side === "above" ? { bottom: height - top + 9 } : { top: top + 9 }) }}
            >
              {note.text}
            </p>
          );
        })}

      {hover !== null && (
        <div
          id={id}
          role="status"
          className="pointer-events-none absolute top-0 bg-ink px-3 py-2 text-note whitespace-nowrap text-paper"
          style={x(hover) > width / 2 ? { right: width - x(hover) + 10 } : { left: x(hover) + 10 }}
        >
          <p className="opacity-75">{formatShortDate(dates[hover])}</p>
          {series.map((s) => (
            <p key={s.name}>
              <strong>{show(s.values[hover])}</strong> {series.length > 1 && <span className="opacity-75">{s.name}</span>}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

/** The short stroke that ties a name in the text to its line in the chart. */
export function LineKey({ tone }: { tone: Series["tone"] }) {
  return <span aria-hidden className="mr-2 inline-block h-0 w-5 align-middle" style={{ borderTop: `3px solid ${TONES[tone].stroke}` }} />;
}
