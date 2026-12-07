/** Display currencies. Every code was checked against CMC's fiat map. */
export const CURRENCIES = {
  USD: "US dollar",
  NGN: "Nigerian naira",
  GHS: "Ghanaian cedi",
  KES: "Kenyan shilling",
  ZAR: "South African rand",
  INR: "Indian rupee",
  PHP: "Philippine peso",
  IDR: "Indonesian rupiah",
  BRL: "Brazilian real",
  EUR: "Euro",
  GBP: "British pound",
} as const;
export type Currency = keyof typeof CURRENCIES;
export const isCurrency = (v: unknown): v is Currency => typeof v === "string" && v in CURRENCIES;

/** A coin price: two decimals for normal sizes, four significant digits for tiny ones. */
export function formatPrice(value: number, currency: Currency = "USD"): string {
  const small = value < 1;
  return new Intl.NumberFormat("en", {
    style: "currency",
    currency,
    currencyDisplay: "narrowSymbol",
    ...(small ? { maximumSignificantDigits: 4 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  }).format(value);
}

/** An everyday amount where cents would be noise: ₦135,780. */
export const formatRound = (value: number, currency: Currency) =>
  new Intl.NumberFormat("en", { style: "currency", currency, currencyDisplay: "narrowSymbol", maximumFractionDigits: 0 }).format(value);

// Built once: the replay formats four amounts on every frame.
const usd = new Intl.NumberFormat("en", { style: "currency", currency: "USD" });
export const formatUsd = (value: number) => usd.format(value);

/** Gain or loss with an explicit sign: +$4.20, −$31.05. */
export const formatGain = (value: number) =>
  `${Math.abs(value) < 0.005 ? "" : value > 0 ? "+" : "−"}${formatUsd(Math.abs(value))}`;

const SCALES: [number, string][] = [
  [1e15, "quadrillion"],
  [1e12, "trillion"],
  [1e9, "billion"],
  [1e6, "million"],
];

/** Big money in words: $1.2 trillion. */
export function formatLarge(value: number, currency: Currency = "USD"): string {
  const [size, word] = SCALES.find(([s]) => value >= s) ?? [1, ""];
  const short = new Intl.NumberFormat("en", {
    style: "currency",
    currency,
    currencyDisplay: "narrowSymbol",
    maximumSignificantDigits: 3,
  }).format(value / size);
  return word ? `${short} ${word}` : short;
}

/** 0.1234 -> "12%". Whole numbers from 10 up, one decimal below. */
export function formatShare(share: number): string {
  const pct = Math.abs(share * 100);
  return `${pct >= 9.95 || pct === 0 ? Math.round(pct).toLocaleString("en") : pct.toFixed(1)}%`;
}

export const formatChange = (share: number) =>
  `${Math.abs(share) < 0.0005 ? "" : share > 0 ? "+" : "−"}${formatShare(share)}`;

const date = (options: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...options });
  return (t: number) => f.format(t);
};
export const formatDate = date({ day: "numeric", month: "long", year: "numeric" });
export const formatShortDate = date({ day: "numeric", month: "short" });
export const formatMonth = date({ month: "long", year: "numeric" });

export const formatTime = date({ day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZoneName: "short" });

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en")} ${n === 1 ? one : many}`;
export const times = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);

/** "a, b and c" */
export const listOf = (items: (string | number)[]) =>
  items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
