/**
 * Mettle's one easing curve and its timings. `--ease` in globals.css is the same curve.
 * Motion never holds anything back: state changes first, then the picture catches up.
 */
const CURVE = [0.22, 0.8, 0.3, 1] as const;

/** How long one replay day takes to play out, by speed. Always shorter than the day itself (1000, 500 and 250 ms). */
export const DAY_MOTION = { 1: 500, 2: 300, 4: 180 } as const;

export const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

const bezier = (a: number, b: number, t: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t ** 2 * (1 - t) + t ** 3;

/** The cubic-bezier above as a function of time: 0 to 1 in, 0 to 1 out, never overshooting. */
export function ease(x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const [x1, y1, x2, y2] = CURVE;
  let low = 0;
  let high = 1;
  for (let i = 0; i < 20; i++) {
    const mid = (low + high) / 2;
    if (bezier(x1, x2, mid) < x) low = mid;
    else high = mid;
  }
  return bezier(y1, y2, (low + high) / 2);
}

export const between = (from: number, to: number, p: number) => from + (to - from) * p;

/**
 * Calls `frame` with eased progress until it reaches 1. Returns a function that stops it.
 * The clock starts now, not at the first frame, so a slow phone skips frames but still ends on time.
 */
export function tween(ms: number, frame: (p: number) => void): () => void {
  const start = performance.now();
  let id = requestAnimationFrame(function next() {
    const t = (performance.now() - start) / ms;
    frame(ease(t));
    if (t < 1) id = requestAnimationFrame(next);
  });
  return () => cancelAnimationFrame(id);
}

/** A day's candle part-way through: it opens at the open and reaches its high, low and close together. */
export function partCandle<T extends { o: number; h: number; l: number; c: number }>(k: T, p: number): T {
  return p >= 1 ? k : { ...k, h: between(k.o, k.h, p), l: between(k.o, k.l, p), c: between(k.o, k.c, p) };
}
