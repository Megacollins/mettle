import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { SCENARIO } from "./engine/rules";
import type { Order, ScenarioKind } from "./engine/types";

/**
 * A replay's whole state, carried by the browser in an encrypted, tamper-proof token.
 * Encrypted because the window's dates would spoil a blind replay; stateless so guests need
 * no account and any server instance can take the next step. Holds decisions, never balances:
 * every number is recomputed from candles and orders.
 */
export interface Session {
  /** Random id, so one finished run can't be saved twice. */
  id: string;
  coin: number;
  kind: ScenarioKind;
  /** UTC day number of the window's first candle. */
  start: number;
  length: number;
  lead: number;
  /** Last candle the user has been shown (window index). */
  cursor: number;
  blind: boolean;
  orders: Order[];
}

const KINDS: ScenarioKind[] = ["crash", "rally", "volatile", "recovery", "recent", "random"];
const PCTS = [25, 50, 100] as const;
const MAX_LENGTH = SCENARIO.lead + SCENARIO.maxRecoveryPractice;

const packed = z.tuple([
  z.literal(1),
  z.string(),
  z.number().int(),
  z.number().int().min(0).max(KINDS.length - 1),
  z.number().int(),
  z.number().int().min(2).max(MAX_LENGTH),
  z.number().int().min(1),
  z.number().int().min(0),
  z.union([z.literal(0), z.literal(1)]),
  z.array(z.number().int()),
]);

function secret(): Buffer {
  const value = process.env.SESSION_SECRET;
  if (!value && process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET is not set");
  return createHash("sha256").update(value || "mettle-local-development").digest();
}

// An order packs into one integer: day * 6 + side * 3 + size index.
const packOrder = (o: Order) => o.day * 6 + (o.side === "sell" ? 3 : 0) + PCTS.indexOf(o.pct);
const unpackOrder = (n: number): Order => ({
  day: Math.floor(n / 6),
  side: n % 6 >= 3 ? "sell" : "buy",
  pct: PCTS[n % 3],
});

export const newId = () => randomBytes(9).toString("base64url");

export function seal(s: Session): string {
  const body = [1, s.id, s.coin, KINDS.indexOf(s.kind), s.start, s.length, s.lead, s.cursor, s.blind ? 1 : 0, s.orders.map(packOrder)];
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", secret(), iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(body), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64url");
}

/** Returns null for anything we didn't issue. */
export function unseal(token: string): Session | null {
  try {
    const raw = Buffer.from(token, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", secret(), raw.subarray(0, 12), { authTagLength: 16 });
    decipher.setAuthTag(raw.subarray(12, 28));
    const text = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
    const [, id, coin, kind, start, length, lead, cursor, blind, orders] = packed.parse(JSON.parse(text));
    return { id, coin, kind: KINDS[kind], start, length, lead, cursor, blind: blind === 1, orders: orders.map(unpackOrder) };
  } catch {
    return null;
  }
}

export const isFinished = (s: Session) => s.cursor >= s.length - 1;
