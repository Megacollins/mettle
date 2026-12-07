import type { Candle } from "@/lib/engine/types";

const T0 = Date.UTC(2024, 0, 1);

/** Candles whose open is the previous close, like a market that never shuts. */
export const fromCloses = (closes: number[]): Candle[] =>
  closes.map((c, i) => {
    const o = i ? closes[i - 1] : c;
    return { t: T0 + i * 86_400_000, o, h: Math.max(o, c), l: Math.min(o, c), c };
  });

export const flat = (n: number, v = 100) => Array<number>(n).fill(v);

/** n values moving in equal ratio steps from a (excluded) to b (included). */
export const ramp = (a: number, b: number, n: number) =>
  Array.from({ length: n }, (_, i) => a * (b / a) ** ((i + 1) / n));
