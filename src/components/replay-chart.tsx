"use client";

import {
  CandlestickSeries,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";
import { useEffect, useRef } from "react";
import { formatPrice, formatShortDate } from "@/lib/format";
import type { ReplayView, ViewCandle } from "@/lib/replay";

// The chart library needs timestamps. These are made up from the day number, so a blind
// replay carries no real dates even inside the chart.
const DAY = 86_400;
const EPOCH_DAY = 1000;
const toTime = (day: number) => ((day + EPOCH_DAY) * DAY) as UTCTimestamp;
const toDay = (time: Time) => Number(time) / DAY - EPOCH_DAY;

const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export function ReplayChart({ candles, trades, days, lead, blind }: Pick<ReplayView, "trades" | "days" | "lead" | "blind"> & { candles: ViewCandle[] }) {
  const box = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi>(null);
  const series = useRef<ISeriesApi<"Candlestick">>(null);
  const markers = useRef<ISeriesMarkersPluginApi<Time>>(null);
  const dates = useRef(new Map<number, string>());

  useEffect(() => {
    const label = (time: Time) => {
      const day = toDay(time);
      const date = dates.current.get(day);
      if (date) return formatShortDate(Date.parse(date));
      return day > 0 ? `Day ${day}` : day === 0 ? "Start" : `${-day} before`;
    };
    const rise = css("--color-night-rise");
    const fall = css("--color-night-fall");
    const c = createChart(box.current!, {
      autoSize: true,
      layout: {
        background: { color: css("--color-night") },
        textColor: css("--color-night-soft"),
        fontFamily: getComputedStyle(document.body).fontFamily,
        fontSize: 12,
      },
      grid: { vertLines: { visible: false }, horzLines: { color: css("--color-night-raised") } },
      rightPriceScale: { borderVisible: false, scaleMargins: { top: 0.1, bottom: 0.08 } },
      // The header says which day it is; an axis would only repeat it.
      timeScale: { visible: false, fixLeftEdge: true },
      localization: {
        timeFormatter: label,
        priceFormatter: (v: number) => (blind ? v.toFixed(v < 10 ? 2 : 0) : formatPrice(v)),
      },
      // The view is fixed: the empty space on the right is the time you have left.
      handleScroll: false,
      handleScale: false,
    });
    series.current = c.addSeries(CandlestickSeries, {
      upColor: rise,
      wickUpColor: rise,
      downColor: fall,
      wickDownColor: fall,
      borderVisible: false,
      priceLineColor: css("--color-night-soft"),
      priceFormat: { type: "price", minMove: 1e-9 },
    });
    markers.current = createSeriesMarkers(series.current, []);
    chart.current = c;
    return () => c.remove();
  }, [blind]);

  useEffect(() => {
    for (const k of candles) if (k.date) dates.current.set(k.day, k.date);
    series.current?.setData(candles.map((k) => ({ time: toTime(k.day), open: k.o, high: k.h, low: k.l, close: k.c })));
    chart.current?.timeScale().setVisibleLogicalRange({ from: -0.5, to: lead + days - 0.5 });
  }, [candles, days, lead, blind]);

  useEffect(() => {
    markers.current?.setMarkers(
      trades.map((t) => ({
        time: toTime(t.day),
        position: t.side === "buy" ? "belowBar" : "aboveBar",
        shape: t.side === "buy" ? "arrowUp" : "arrowDown",
        color: css("--color-night-text"),
        text: t.side === "buy" ? "Buy" : "Sell",
      })),
    );
  }, [trades, blind]);

  const last = candles.at(-1);
  return (
    <div
      ref={box}
      className="h-full w-full"
      role="img"
      aria-label={last ? `Price chart up to day ${last.day}. Last close ${blind ? last.c.toFixed(1) : formatPrice(last.c)}.` : "Price chart"}
    />
  );
}
