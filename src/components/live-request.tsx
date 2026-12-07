"use client";

import { useState } from "react";
import type { LiveResult } from "@/app/api/live/route";
import { LIVE_CALLS, type LiveCallName } from "@/lib/cmc/live-calls";

const NAMES = Object.keys(LIVE_CALLS) as LiveCallName[];

export function LiveRequest() {
  const [name, setName] = useState<LiveCallName>("ohlcv");
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<(LiveResult & { at: string }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const call = LIVE_CALLS[name];
  const query = Object.entries(call.params).map(([k, v]) => `${k}=${v}`).join("&");

  const run = async () => {
    setRunning(true);
    setError(null);
    try {
      const res = await fetch(`/api/live?call=${name}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setResult({ ...data, at: new Date().toISOString() });
    } catch (e) {
      setResult(null);
      setError((e as Error).message);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="mt-10 grid gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
      <fieldset>
        <legend className="font-serif text-title font-medium">Choose a request</legend>
        <div className="mt-3">
          {NAMES.map((n) => (
            <label key={n} className="flex cursor-pointer gap-3 border-t border-rule py-3 last:border-b">
              <input
                type="radio"
                name="call"
                checked={n === name}
                onChange={() => {
                  setName(n);
                  setResult(null);
                  setError(null);
                }}
                className="mt-1 size-4 shrink-0 accent-ink"
              />
              <span className="min-w-0">
                <span className="block font-semibold break-words">{LIVE_CALLS[n].path}</span>
                <span className="text-note text-ink-soft">{LIVE_CALLS[n].powers}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="min-w-0">
        <div className="bg-night p-5 text-night-text sm:p-6">
          <h2 className="text-lede">Request</h2>
          <pre className="mt-2 text-note break-all whitespace-pre-wrap text-night-soft">
            {`GET https://pro-api.coinmarketcap.com${call.path}${query && `?${query}`}\nX-CMC_PRO_API_KEY: (kept on our server)\nAccept: application/json`}
          </pre>
          <button onClick={run} disabled={running} className="btn mt-4 bg-paper text-ink hover:bg-paper-deep">
            {running ? "Asking CoinMarketCap…" : "Run it live"}
          </button>

          <div aria-live="polite">
            {error && <p className="mt-5 font-semibold text-night-fall">{error}</p>}
            {result && (
              <>
                <h2 className="mt-7 text-lede">Response</h2>
                <p className="mt-1 text-note text-night-soft">
                  Status {result.status}, {result.ms} ms, {result.credits ?? "unknown"} {result.credits === 1 ? "credit" : "credits"}, received {result.at}
                </p>
                <pre tabIndex={0} className="mt-3 max-h-[28rem] overflow-auto border-t border-night-rule pt-3 text-note leading-relaxed">
                  {JSON.stringify(result.body, null, 2)}
                </pre>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
