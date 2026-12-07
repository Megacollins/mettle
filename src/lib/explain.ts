import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { LABEL_NAMES, labelStory, plainExplanation, SCORE_NAMES, scoreReason } from "./copy";
import type { Debrief } from "./debrief";
import { formatShare, formatUsd } from "./format";
import { passesChecks } from "./explain-check";
import { cached } from "./store";

export interface Explanation {
  text: string;
  by: "claude" | "rules";
}

const SYSTEM = `You write the closing note of a debrief in Mettle, an app where crypto beginners replay real price history with pretend money. The reader has just finished one replay.

You receive facts that were already computed. Explain what the reader's decisions show about how they behave under pressure, speaking to them as "you", in plain, warm, direct English.

- Write 2 to 4 sentences of plain text, with no heading, list or markdown.
- Use only the facts given. Every number you write must appear in the facts exactly as written there. Do not calculate, round, combine or estimate numbers. Using few numbers is fine.
- Describe past behaviour and, if useful, a question they could ask themselves. Never say or hint whether to buy, sell or hold any coin, and never predict prices.
- A result can be lucky. Do not treat profit as proof of a good decision, or loss as proof of a bad one.`;

/** Everything the model is allowed to know, already formatted. */
function factSheet(d: Debrief): string {
  const facts = [
    `Coin: ${d.coin.name}`,
    `Length of replay: ${d.days} days`,
    `Starting money: $100`,
    `Final balance: ${formatUsd(d.value)}`,
    `If they had bought on day 1 and held: ${formatUsd(d.holdValue)}`,
    d.btcValue !== null && `If they had held Bitcoin instead: ${formatUsd(d.btcValue)}`,
    `Worst fall in their account: ${formatShare(d.worstFall)}`,
    `Worst fall in the coin: ${formatShare(d.coinFall.depth)}`,
    `Number of trades: ${d.trades.length}`,
    `Fees paid: ${formatUsd(d.fees)}`,
    ...d.trades.slice(0, 12).map((t) => `Trade: ${t.side === "buy" ? "bought with" : "sold"} ${t.pct}% of ${t.side === "buy" ? "cash" : "coins"} on day ${t.decided}${t.mood ? `; market mood that day: ${t.mood.label}` : ""}`),
    ...d.labels.map((l) => `Behaviour: ${LABEL_NAMES[l.kind]}. ${labelStory(l, d)}`),
    ...(d.score
      ? [`Mettle score: ${d.score.total} out of 100`, ...d.score.parts.map((p) => `${SCORE_NAMES[p.key]}: ${p.points} of ${p.max}. ${scoreReason(p)}`)]
      : ["No Mettle score: they never bought"]),
  ];
  return facts.filter(Boolean).join("\n");
}

async function askClaude(facts: string): Promise<string> {
  const client = new Anthropic({ timeout: 20_000, maxRetries: 1 });
  const response = await client.beta.messages.create({
    model: "claude-opus-5-5",
    max_tokens: 4000,
    output_config: { effort: "low" },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: SYSTEM,
    messages: [{ role: "user", content: facts }],
  });
  if (response.stop_reason !== "end_turn") throw new Error(`Stopped early: ${response.stop_reason}`);
  return response.content.map((b) => (b.type === "text" ? b.text : "")).join("").trim();
}

/**
 * Claude explains, it never computes: the note is thrown away if it contains a number that
 * isn't in the facts or reads like advice, and the rule-written version is shown instead.
 */
export async function explain(d: Debrief): Promise<Explanation> {
  const fallback: Explanation = { text: plainExplanation(d), by: "rules" };
  if (!process.env.ANTHROPIC_API_KEY || !d.score) return fallback;
  try {
    const facts = factSheet(d);
    const text = await cached(`note:${d.id}`, Infinity, async () => {
      const draft = await askClaude(facts);
      if (!passesChecks(draft, facts)) throw new Error("Note failed the number or advice check");
      return draft;
    });
    return { text, by: "claude" };
  } catch (error) {
    if (error instanceof Anthropic.APIError) console.error(`Claude API error ${error.status}:`, error.message);
    else console.error("Explanation fell back to rules:", (error as Error).message);
    return fallback;
  }
}
