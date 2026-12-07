import type { CoinInfo } from "./cmc/coins";
import type { Debrief } from "./debrief";
import type { Label, LabelKind } from "./engine/behaviour";
import type { Pressure } from "./engine/pressure";
import { BEHAVIOUR } from "./engine/rules";
import type { ScorePart } from "./engine/score";
import type { Risk, RiskLevel } from "./engine/stats";
import type { Scenario, ScenarioKind } from "./engine/types";
import { formatShare, formatUsd, listOf, plural } from "./format";

export const DISCLAIMER = "Not financial advice. Past performance does not predict future results.";

// ---------------------------------------------------------------- coin page

const KNOWN: Record<string, string> = {
  bitcoin: "The first cryptocurrency. There will only ever be 21 million, and most of the market still moves when it moves.",
  ethereum: "A network that runs apps and other people's tokens. ETH is what you pay to use it.",
  solana: "A network built to be fast and cheap to use, popular for trading and meme coins. SOL pays its fees.",
  pepe: "A meme coin based on a cartoon frog. It has no product or earnings behind it. Its price runs on attention.",
  dogecoin: "The original meme coin, started as a joke in 2013. New coins are created every year, with no upper limit.",
  xrp: "A coin for moving money between banks and currencies, closely tied to the company Ripple.",
  bnb: "The coin of the Binance exchange and its network. Its fortunes follow Binance's.",
  "terra-luna": "What is left of Terra, whose stablecoin collapsed in May 2022 and wiped out almost all of this coin's value.",
  "shiba-inu": "A meme coin made in the image of Dogecoin. Its price runs on attention.",
  avalanche: "A network for running apps, and a rival to Ethereum. AVAX pays its fees.",
  dogwifhat: "A meme coin on Solana: a dog in a knitted hat. It has no product. Its price runs on attention.",
  "official-trump": "A meme coin launched by Donald Trump in January 2025. Its price runs on attention and politics.",
  "starknet-token": "A network that makes Ethereum cheaper to use by bundling transactions. STRK pays its fees.",
};

const TAGS: [string[], string][] = [
  [["stablecoin"], "a stablecoin, designed to hold one steady price rather than grow"],
  [["memes", "meme"], "a meme coin. Its price runs on attention, not on a product or earnings"],
  [["liquid-staking-derivatives", "wrapped-tokens"], "a token that stands in for another coin and follows its price"],
  [["layer-2", "rollups"], "a network that makes a bigger blockchain cheaper to use"],
  [["layer-1", "smart-contracts"], "a blockchain of its own that other apps can be built on"],
  [["ai-big-data", "ai-agents"], "a token for a project that says it works on AI"],
  [["defi", "decentralized-exchange-dex-token"], "a token for a service that lets people trade, lend or borrow without a bank"],
  [["gaming", "metaverse"], "a token for a game or virtual world"],
  [["centralized-exchange"], "a coin issued by a crypto exchange, so it depends on that company"],
  [["payments", "medium-of-exchange"], "a coin meant for payments"],
];

export function describeCoin(name: string, slug: string, info: CoinInfo | null): string {
  if (KNOWN[slug]) return KNOWN[slug];
  if (!info) return `${name} is a cryptocurrency.`;
  const kind = TAGS.find(([tags]) => tags.some((t) => info.tags.includes(t)))?.[1];
  const home = info.platform && info.category === "token" ? ` It runs on ${info.platform}, not on a blockchain of its own.` : "";
  return `${name} is ${kind ?? (info.category === "token" ? "a token issued by a project" : "a coin with its own network")}.${home}`;
}

export const isStablecoin = (info: CoinInfo | null) => !!info?.tags.includes("stablecoin");

/** Size bands on USD market cap. */
export function sizeLabel(cap: number): string {
  if (cap >= 100e9) return "Giant";
  if (cap >= 10e9) return "Large";
  if (cap >= 1e9) return "Medium-sized";
  if (cap >= 100e6) return "Small";
  return "Tiny";
}

export const RISK_NAMES: Record<RiskLevel, string> = {
  steady: "Steady",
  lower: "Lower, for crypto",
  medium: "Medium",
  high: "High",
  extreme: "Extreme",
};

export function riskSentence(risk: Risk): string {
  if (risk.level === "steady") return "It has barely moved from day to day.";
  return `On an ordinary day it moves about ${formatShare(risk.dailyMove)} up or down. On $100, that is ${formatUsd(risk.dailyMove * 100)} a day.`;
}

// ---------------------------------------------------------------- scenarios

export const SCENARIO_NAMES: Record<ScenarioKind, string> = {
  crash: "The worst crash",
  rally: "The biggest rally",
  recovery: "Down, then back",
  volatile: "The wildest stretch",
  recent: "The last few months",
  random: "Surprise me",
};

/** Describes what happened without saying when, so a blind replay stays blind. */
export function scenarioBlurb(s: Scenario, dailyMove = s.move): string {
  const days = s.to - s.from + 1 - s.lead;
  switch (s.kind) {
    case "crash":
      return `It fell ${formatShare(s.move)}. Find out what you do while it falls.`;
    case "rally":
      return `It rose ${formatShare(s.move)}. The hard part is when to get in, and whether you get out.`;
    case "recovery":
      return `It fell ${formatShare(s.move)}, then climbed back. Only people who were still in got the second half.`;
    case "volatile":
      return `Ordinary days swung by ${formatShare(dailyMove)}. A test of how often you feel you must act.`;
    case "recent":
      return `The most recent ${days} days, up to yesterday.`;
    case "random":
      return "It might crash, it might climb, it might do nothing.";
  }
}

// ---------------------------------------------------------------- replay

export function pressureLine(p: Pressure): { title: string; ask: string } {
  const size = formatShare(p.size);
  if (p.kind === "surge") return { title: `Up ${size} in a week.`, ask: "It’s climbing fast. What do you do?" };
  if (p.kind === "day_drop") return { title: `Down ${size} in one day.`, ask: "What do you do?" };
  return { title: `Down ${size} from the peak.`, ask: p.size >= 0.5 ? "More than half is gone. What do you do?" : "What do you do?" };
}

// ---------------------------------------------------------------- debrief

const on = (days: number[]) =>
  days.length === 1 && days[0] === 0 ? "your opening move" : `day${days.length > 1 ? "s" : ""} ${listOf(days)}`;
const has = (d: Debrief, kind: LabelKind) => d.labels.find((l) => l.kind === kind);

export function headline(d: Debrief): string {
  const panic = has(d, "panic_sold");
  const held = has(d, "held_through");
  if (has(d, "sat_out")) return "You kept your money and watched";
  if (panic && has(d, "sold_before_recovery")) return "You sold the fall and missed the rebound";
  if (panic) return d.value > d.holdValue ? "You sold in the fall. This time, it beat staying" : "You held until it hurt, then you sold";
  if (has(d, "overtraded")) return "You couldn’t leave it alone";
  if (has(d, "chased_rally")) return "You bought what had already gone up";
  // Only quote the fall when they were in for all of it, so it matches the scenario card.
  if (held) return held.size >= d.coinFall.depth - 1e-9 ? `You sat through a ${formatShare(held.size)} fall` : "You sat through the fall";
  if (has(d, "sold_before_recovery")) return "You left just before it climbed";
  return d.gain >= 0 ? "You kept a steady hand" : "A calm run, and a loss anyway";
}

/** The sentence under the headline. Always compares with doing nothing. */
export function standfirst(d: Debrief): string {
  // Subtract the amounts as shown, so the sentence adds up for anyone who checks it.
  const cents = (v: number) => Math.round(v * 100);
  const gap = (cents(d.value) - cents(d.holdValue)) / 100;
  if (!d.trades.length) return `Your $100 is still $100. Buying ${d.coin.name} on day 1 and holding would have left ${formatUsd(d.holdValue)}.`;
  const end = `Your $100 became ${formatUsd(d.value)} in ${d.days} days.`;
  if (Math.abs(gap) < 0.5) return `${end} Buying on day 1 and holding would have ended in almost the same place.`;
  return `${end} Buying on day 1 and holding would have left ${formatUsd(d.holdValue)}, so your decisions left you ${formatUsd(Math.abs(gap))} ${gap > 0 ? "better" : "worse"} off.`;
}

export const LABEL_NAMES: Record<LabelKind, string> = {
  panic_sold: "Sold into a fall",
  sold_before_recovery: "Sold before a rebound",
  chased_rally: "Bought after a run-up",
  held_through: "Held through a fall",
  overtraded: "Traded too often",
  sat_out: "Stayed out",
};

export function labelStory(l: Label, d: Debrief): string {
  const size = formatShare(l.size);
  switch (l.kind) {
    case "panic_sold":
      return `You sold on ${on(l.days)}, when the price was already ${size} below its peak. ${
        d.value > d.holdValue
          ? "You ended better off than if you had held. The question is whether you had decided on that exit beforehand, or the fall decided for you."
          : "By then most of the damage was done, and selling made it permanent."
      }`;
    case "sold_before_recovery":
      return `After you sold on ${on(l.days)}, the price climbed as much as ${size} above what you got, within ${BEHAVIOUR.recoveryLookahead} days. Getting out is one decision. Getting back in is another, and it is usually harder.`;
    case "chased_rally":
      return `You bought on ${on(l.days)}, after a rise of ${size} in a week. Buying something because it has just gone up is what FOMO looks like from the inside.`;
    case "held_through":
      return `From day ${l.days[0]} to day ${l.days[1]} the price fell ${size} and you didn’t sell. That takes nerve. It isn’t always right, because some coins never come back, so know beforehand what would make you leave.`;
    case "overtraded":
      return `You made ${l.size} trades in ${d.days} days. Each one paid a fee and a little slippage, ${formatUsd(d.fees)} in fees alone, and each was another chance to be wrong.`;
    case "sat_out":
      return "You never bought, so there was nothing to test. Staying out is a real choice, and often a good one. Run it again with some money in to see how you behave when it moves.";
  }
}

export const SCORE_NAMES: Record<ScorePart["key"], string> = {
  calm: "Calm",
  patience: "Patience",
  restraint: "Restraint",
  sizing: "Sizing",
};

export function scoreReason(p: ScorePart): string {
  const full = p.points === p.max;
  switch (p.key) {
    case "calm":
      if (p.untested) return "Never tested: no big fall hit while you were holding.";
      return full ? "You didn’t sell into a sharp fall." : "You sold into a sharp fall.";
    case "patience":
      return full ? "You didn’t buy after a spike." : "Money went in after a spike.";
    case "restraint":
      return full ? "You traded sparingly." : "You traded more than you needed to.";
    case "sizing":
      return full ? "No single buy used more than half your money." : "One buy used most of your money.";
  }
}

export function scoreWord(total: number): string {
  if (total >= 85) return "Steel";
  if (total >= 70) return "Steady";
  if (total >= 50) return "Shaken";
  return "Rattled";
}

/** Two to four sentences from rules alone. Shown when no AI explanation is available. */
export function plainExplanation(d: Debrief): string {
  if (!d.score) return "You stayed in cash for the whole replay, so there were no decisions under pressure to look at.";
  const weakest = [...d.score.parts].sort((a, b) => a.points / a.max - b.points / b.max)[0];
  const strongest = [...d.score.parts].filter((p) => !p.untested).sort((a, b) => b.points / b.max - a.points / a.max)[0];
  const lines = [`You made ${plural(d.trades.length, "trade")} and your account fell ${formatShare(d.worstFall)} at its worst, while ${d.coin.name} itself fell ${formatShare(d.coinFall.depth)}.`];
  if (strongest && strongest.points === strongest.max) lines.push(`Your strongest point was ${SCORE_NAMES[strongest.key].toLowerCase()}. ${scoreReason(strongest)}`);
  if (weakest.points < weakest.max && !weakest.untested) lines.push(`The weakest was ${SCORE_NAMES[weakest.key].toLowerCase()}. ${scoreReason(weakest)}`);
  return lines.join(" ");
}
