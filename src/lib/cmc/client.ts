import "server-only";

export const CMC_BASE = "https://pro-api.coinmarketcap.com";

/** CMC error code for "your plan doesn't include this endpoint, or this much history". */
export const PLAN_LIMIT = 1006;

export class CmcError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: number,
  ) {
    super(message);
    this.name = "CmcError";
  }
}

interface CmcBody<T> {
  data?: T;
  status?: { error_code?: number | string; error_message?: string | null; credit_count?: number };
}

export type Params = Record<string, string | number>;

export function cmcPath(path: string, params: Params = {}): string {
  const query = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
  return query.size ? `${path}?${query}` : path;
}

/** One raw request. Only server code can reach this, so the key never leaves the server. */
export async function cmcRequest(path: string, params: Params = {}) {
  const key = process.env.CMC_API_KEY?.trim();
  if (!key) throw new CmcError("CMC_API_KEY is not set", 500, 0);
  const started = Date.now();
  const res = await fetch(CMC_BASE + cmcPath(path, params), {
    headers: { "X-CMC_PRO_API_KEY": key, Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(12_000),
  });
  const body = (await res.json()) as CmcBody<unknown>;
  return { status: res.status, body, ms: Date.now() - started };
}

/** A request that returns `data` or throws. Retries once when rate limited. */
export async function cmcGet<T>(path: string, params: Params = {}, retry = true): Promise<T> {
  const { status, body } = await cmcRequest(path, params);
  // Some endpoints send error_code as a string ("0"), others as a number.
  const code = Number(body.status?.error_code ?? 0);
  if (status === 429 && retry) {
    await new Promise((r) => setTimeout(r, 1500));
    return cmcGet<T>(path, params, false);
  }
  if (status !== 200 || code !== 0 || body.data === undefined)
    throw new CmcError(body.status?.error_message ?? `CMC answered ${status}`, status, code);
  return body.data as T;
}
