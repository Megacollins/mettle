/**
 * The rules as the README and Method page describe them, written separately from src/lib/engine
 * on purpose: if the app and this file disagree, one of them doesn't do what we say it does.
 */
export interface Day {
  /** Practice day; zero or less before the first decision. */
  day: number;
  o: number;
  h: number;
  l: number;
  c: number;
  date?: string;
}
export interface Decision {
  /** Practice day the decision was made on; 0 is the opening decision. */
  day: number;
  side: "buy" | "sell";
  pct: 25 | 50 | 100;
}

export const worstFall = (values: number[]) => {
  let peak = -Infinity;
  let worst = 0;
  for (const v of values) {
    peak = Math.max(peak, v);
    worst = Math.max(worst, 1 - v / peak);
  }
  return worst;
};

/** `days` runs from the lead-in to the last practice day. */
export function replay(days: Day[], decisions: Decision[]) {
  const at = (day: number) => days.find((d) => d.day === day)!;
  const last = days.at(-1)!.day;
  let cash = 100;
  let coins = 0;
  const values = [100];
  const trades: { side: string; day: number; price: number; amount: number }[] = [];
  let sharpSold = 0;
  let spent = 0;
  let chased = 0;
  let biggest = 0;
  /** Closes seen during each unbroken spell of holding coins. */
  const spells: number[][] = [];
  let holding = false;

  for (let day = 1; day <= last; day++) {
    const d = decisions.find((x) => x.day === day - 1);
    if (d?.side === "buy" && cash >= 0.005) {
      const amount = (cash * d.pct) / 100;
      const price = at(day).o * 1.001;
      coins += (amount * 0.999) / price;
      cash -= amount;
      trades.push({ side: "buy", day: d.day, price, amount });
      spent += amount;
      biggest = Math.max(biggest, amount);
      const weekAgo = at(Math.max(days[0].day, d.day - 7));
      if (at(d.day).c / weekAgo.c - 1 >= 0.3) chased += amount;
    } else if (d?.side === "sell" && coins > 0) {
      const sold = (coins * d.pct) / 100;
      const price = at(day).o * 0.999;
      const amount = sold * price * 0.999;
      coins = d.pct === 100 ? 0 : coins - sold;
      cash += amount;
      trades.push({ side: "sell", day: d.day, price, amount });
      const recent = days.filter((x) => x.day >= Math.max(0, d.day - 10) && x.day <= d.day);
      if (1 - at(d.day).c / Math.max(...recent.map((x) => x.c)) >= 0.2) sharpSold += d.pct / 100;
    }
    values.push(cash + coins * at(day).c);
    if (coins > 0) {
      if (!holding) spells.push([]);
      spells.at(-1)!.push(at(day).c);
    }
    holding = coins > 0;
  }

  const tested = sharpSold > 0 || spells.some((s) => worstFall(s) >= 0.2);
  const allowed = Math.max(4, Math.ceil(last / 15));
  const part = (max: number, share: number) => Math.round(max * Math.min(1, Math.max(0, share)));
  const score = spent
    ? {
        calm: tested ? part(40, 1 - sharpSold) : 25,
        patience: part(25, 1 - chased / spent),
        restraint: part(20, 1 - (trades.length - allowed) / (2 * allowed)),
        sizing: part(15, 1 - (biggest / 100 - 0.5) / 0.5),
      }
    : null;
  return {
    value: values.at(-1)!,
    trades,
    accountFall: worstFall(values),
    coinFall: worstFall(days.filter((d) => d.day >= 0).map((d) => d.c)),
    score,
    total: score && score.calm + score.patience + score.restraint + score.sizing,
  };
}

/** Buying everything on the opening decision and never touching it. */
export const hold = (days: Day[]) => replay(days, [{ day: 0, side: "buy", pct: 100 }]);

export const usd = (v: number) => v.toLocaleString("en", { style: "currency", currency: "USD" });
export const pct = (v: number) => (v === 0 ? "0%" : v * 100 >= 9.95 ? `${Math.round(v * 100)}%` : `${(v * 100).toFixed(1)}%`);
