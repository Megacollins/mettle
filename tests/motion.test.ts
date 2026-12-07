import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DAY_MOTION, ease, partCandle } from "@/lib/motion";

describe("motion", () => {
  it("eases from 0 to 1 without overshooting", () => {
    let last = 0;
    for (let x = 0; x <= 1; x += 0.01) {
      expect(ease(x)).toBeGreaterThanOrEqual(last - 1e-6);
      expect(ease(x)).toBeLessThanOrEqual(1);
      last = ease(x);
    }
    expect([ease(0), ease(1)]).toEqual([0, 1]);
  });

  it("uses the same curve as the stylesheet", () => {
    const css = readFileSync("src/app/globals.css", "utf8").match(/--ease: cubic-bezier\(([^)]+)\)/)![1];
    const ts = readFileSync("src/lib/motion.ts", "utf8").match(/CURVE = \[([^\]]+)\]/)![1];
    expect(css).toBe(ts);
  });

  it("finishes each day within its tick", () => {
    for (const speed of [1, 2, 4] as const) expect(DAY_MOTION[speed]).toBeLessThan(1000 / speed);
  });

  it("keeps a half-drawn candle inside the real one", () => {
    const k = { o: 100, h: 112, l: 70, c: 80 };
    for (const p of [0, 0.2, 0.5, 0.9, 1]) {
      const part = partCandle(k, p);
      expect(part.h).toBeLessThanOrEqual(k.h);
      expect(part.l).toBeGreaterThanOrEqual(k.l);
      expect(part.h).toBeGreaterThanOrEqual(Math.max(part.o, part.c));
      expect(part.l).toBeLessThanOrEqual(Math.min(part.o, part.c));
    }
    expect(partCandle(k, 1)).toEqual(k);
  });
});
