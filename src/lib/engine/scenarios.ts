import { DAY_MS, SCENARIO as S } from "./rules";
import { maxDrawdown } from "./simulate";
import { logReturns, stdev } from "./stats";
import type { Candle, Scenario, ScenarioKind } from "./types";

/** Fit a desired practice window to the data, keeping a lead-in for context. */
function frame(
  candles: Candle[],
  kind: ScenarioKind,
  firstDay: number,
  lastDay: number,
  move: number,
  maxPractice: number = S.maxPractice,
): Scenario | null {
  const last = candles.length - 1;
  let begin = Math.max(S.minLead, firstDay);
  // Too short: extend forward first, then backward.
  let to = Math.min(last, Math.max(lastDay, begin + S.minPractice - 1));
  begin = Math.max(S.minLead, Math.min(begin, to - S.minPractice + 1));
  to = Math.min(to, begin + maxPractice - 1);
  if (to - begin + 1 < S.minPractice) return null;
  const from = Math.max(0, begin - S.lead);
  return { kind, from, to, lead: begin - from, move };
}

/** The fall every screen quotes for a stretch: from the highest close since the first decision. */
export const stretchFall = (candles: Candle[], s: Pick<Scenario, "from" | "to" | "lead">) =>
  maxDrawdown(candles.slice(s.from + s.lead - 1, s.to + 1).map((c) => c.c)).depth;

/**
 * Frames a recovery so that its fall is the biggest in the window. Without this, an older and
 * higher peak could get in, and "it fell 80%, then climbed back" would not be true.
 */
function frameRecovery(candles: Candle[], rec: NonNullable<ReturnType<typeof deepestRecovery>>): Scenario | null {
  let first = rec.peak;
  while (first > 0 && rec.peak - first < 6 && candles[first - 1].c <= candles[rec.peak].c) first--;
  for (const to of [rec.back + 5, rec.back]) {
    const s = frame(candles, "recovery", first + 1, to, -rec.depth, S.maxRecoveryPractice);
    if (s && stretchFall(candles, s) <= rec.depth + 1e-9) return s;
  }
  return null;
}

/** Largest close-to-close fall (or rise) completed within `S.moveWindow` days. */
export function biggestMove(candles: Candle[], direction: "fall" | "rise") {
  let best = { start: 0, end: 0, move: 0 };
  for (let end = 1; end < candles.length; end++) {
    for (let start = Math.max(0, end - S.moveWindow); start < end; start++) {
      const move = candles[end].c / candles[start].c - 1;
      if (direction === "fall" ? move < best.move : move > best.move) best = { start, end, move };
    }
  }
  return best;
}

/** Deepest fall that later climbed back to (nearly) its old peak, short enough to replay. */
export function deepestRecovery(candles: Candle[]) {
  let best: { peak: number; trough: number; back: number; depth: number } | null = null;
  const reach = S.maxRecoveryPractice - 10;
  for (let peak = 0; peak < candles.length - 2; peak++) {
    const top = candles[peak].c;
    let trough = peak;
    for (let i = peak + 1; i < candles.length && i - peak <= reach; i++) {
      if (candles[i].c < candles[trough].c) trough = i;
      const depth = 1 - candles[trough].c / top;
      if (i > trough && candles[i].c >= top * S.recoveredShare && depth >= S.minRecoveryDrop) {
        if (!best || depth > best.depth) best = { peak, trough, back: i, depth };
        break;
      }
      if (candles[i].c > top) break; // a higher peak starts its own search
    }
  }
  return best;
}

function mostVolatile(candles: Candle[]) {
  const days = S.volatileDays;
  const returns = logReturns(candles.map((c) => c.c));
  let best = { start: 0, vol: 0 };
  for (let start = S.minLead; start + days <= candles.length; start++) {
    const vol = stdev(returns.slice(start, start + days - 1));
    if (vol > best.vol) best = { start, vol };
  }
  return best.vol > 0 ? best : null;
}

/** Scenarios the coin's history actually supports. Anything the data can't back up is left out. */
export function detectScenarios(candles: Candle[]): Scenario[] {
  const n = candles.length;
  if (n < S.minLead + S.minPractice) return [];
  const found: (Scenario | null)[] = [];

  // Windows open a varying number of days before the move, so "the fall always starts on
  // day 10" can't be learned. The offset depends only on the date, so it is reproducible.
  const offset = (at: number) => 8 + (Math.floor(candles[at].t / DAY_MS) % 9);

  const crash = biggestMove(candles, "fall");
  if (-crash.move >= S.minCrash) {
    const s = frame(candles, "crash", crash.start - offset(crash.start), crash.end + 18, crash.move);
    found.push(s && { ...s, move: -stretchFall(candles, s) });
  }

  const rally = biggestMove(candles, "rise");
  if (rally.move >= S.minRally)
    found.push(frame(candles, "rally", rally.start - offset(rally.start), rally.end + 18, rally.move));

  const rec = deepestRecovery(candles);
  if (rec) found.push(frameRecovery(candles, rec));

  const vol = mostVolatile(candles);
  if (vol) found.push(frame(candles, "volatile", vol.start, vol.start + S.volatileDays - 1, vol.vol));

  const start = Math.max(S.minLead, n - S.recentDays);
  found.push(frame(candles, "recent", start, n - 1, candles[n - 1].c / candles[start - 1].c - 1, S.recentDays));

  return found.filter((s): s is Scenario => s !== null);
}

/**
 * A surprise: either one of the detected scenarios or an ordinary stretch, so a fall is never
 * guaranteed. `roll` values are in [0, 1) and come from the caller, which keeps this pure.
 */
export function randomScenario(candles: Candle[], roll: [number, number]): Scenario | null {
  const detected = detectScenarios(candles);
  if (!detected.length) return null;
  const pick = Math.floor(roll[0] * detected.length * 2);
  if (pick < detected.length) return { ...detected[pick], kind: "random" };
  const practice = Math.min(60, candles.length - S.minLead);
  const choices = candles.length - practice - S.minLead + 1;
  const start = S.minLead + Math.floor(roll[1] * choices);
  const end = start + practice - 1;
  return frame(candles, "random", start, end, candles[end].c / candles[start - 1].c - 1);
}
