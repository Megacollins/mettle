import type { ReplayView } from "./replay";
import type { Fraction, ScenarioKind, Side } from "./engine/types";

export type Decision = { side: Side; pct: Fraction } | null;

type Call =
  | { do: "start"; slug: string; kind: ScenarioKind; blind: boolean }
  | { do: "resume"; token: string }
  | { do: "step"; token: string; order: Decision };

async function post<T>(body: object): Promise<T> {
  const res = await fetch("/api/replay", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null);
  if (!res) throw new Error("You seem to be offline. Your replay is safe; try again.");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Something went wrong. Try again.");
  return data;
}

export const callReplay = (call: Call) => post<ReplayView>(call);
export const skipToEnd = (token: string) => post<{ token: string }>({ do: "finish", token });

// The replay in progress survives a refresh, but belongs to one tab.
const CURRENT = "mettle.replay";
export const storeToken = (token: string) => sessionStorage.setItem(CURRENT, token);
export const currentToken = () => sessionStorage.getItem(CURRENT);

// Finished runs stay on this device, newest first. Signing in copies them to the account.
const RUNS = "mettle.runs";
const MAX_RUNS = 30;

export function localRuns(): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(RUNS) ?? "[]");
    return Array.isArray(list) ? list.filter((t) => typeof t === "string") : [];
  } catch {
    return [];
  }
}

export function rememberRun(token: string) {
  const runs = localRuns();
  if (!runs.includes(token)) localStorage.setItem(RUNS, JSON.stringify([token, ...runs].slice(0, MAX_RUNS)));
}
