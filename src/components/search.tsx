"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import type { Coin } from "@/lib/cmc/parse";

const lookUp = async (q: string, signal?: AbortSignal): Promise<Coin[]> => {
  const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal });
  if (!res.ok) throw new Error("Search failed");
  return res.json();
};

export function Search() {
  const router = useRouter();
  const listId = useId();
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<{ for: string; coins: Coin[]; failed?: boolean } | null>(null);
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const q = query.trim();

  useEffect(() => {
    if (!q) return;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        setResult({ for: q, coins: await lookUp(q, abort.signal) });
        setActive(0);
      } catch {
        if (!abort.signal.aborted) setResult({ for: q, coins: [], failed: true });
      }
    }, 140);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [q]);

  const coins = q && result ? result.coins : [];
  const go = (coin?: Coin) => coin && router.push(`/coin/${coin.slug}`);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (coins.length) setActive((a) => (a + (e.key === "ArrowDown" ? 1 : coins.length - 1)) % coins.length);
    } else if (e.key === "Escape") setOpen(false);
  };

  return (
    <form
      role="search"
      className="relative"
      onSubmit={async (e) => {
        e.preventDefault();
        // Enter can land before the list does.
        if (result?.for === q) go(coins[active]);
        else if (q) go((await lookUp(q).catch(() => []))[0]);
      }}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}
    >
      <label htmlFor={`${listId}-input`} className="text-ui font-semibold">
        Which coin are you thinking of buying?
      </label>
      <div className="mt-2 flex items-stretch border-b-2 border-ink focus-within:border-fall">
        <input
          id={`${listId}-input`}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder="Solana, $PEPE, btc"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          maxLength={40}
          role="combobox"
          aria-expanded={open && coins.length > 0}
          aria-controls={listId}
          aria-activedescendant={coins.length ? `${listId}-${active}` : undefined}
          className="min-w-0 flex-1 bg-transparent py-2 font-serif text-title outline-none placeholder:text-ink-faint/70"
        />
        <button type="submit" className="px-2 font-semibold hover:text-fall">
          Check it
        </button>
      </div>
      {open && q && result && (
        <ul id={listId} role="listbox" className="absolute inset-x-0 top-full z-20 bg-ink text-paper">
          {coins.map((coin, i) => (
            <li key={coin.id} id={`${listId}-${i}`} role="option" aria-selected={i === active}>
              <button
                type="button"
                tabIndex={-1}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => go(coin)}
                onMouseEnter={() => setActive(i)}
                className={`flex min-h-12 w-full items-baseline gap-3 px-4 py-3 text-left ${i === active ? "bg-night-rule" : ""}`}
              >
                <span className="font-serif text-lede">{coin.name}</span>
                <span className="text-note opacity-75">{coin.symbol}</span>
                <span className="ml-auto text-note opacity-75">{coin.rank ? `No. ${coin.rank.toLocaleString("en")}` : "Unranked"}</span>
              </button>
            </li>
          ))}
          {!coins.length && result.for === q && (
            <li className="px-4 py-4">
              {result.failed ? "Search isn’t answering right now. Try again in a moment." : `No coin called “${q}” on CoinMarketCap. Check the spelling, or try its ticker.`}
            </li>
          )}
        </ul>
      )}
    </form>
  );
}
