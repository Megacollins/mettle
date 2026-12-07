"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ScenarioKind } from "@/lib/engine/types";
import { callReplay, storeToken } from "@/lib/replay-client";

export interface Choice {
  kind: ScenarioKind;
  figure: string;
  name: string;
  blurb: string;
  days: number;
}

export function ScenarioPicker({ slug, choices }: { slug: string; choices: Choice[] }) {
  const router = useRouter();
  const [blind, setBlind] = useState(true);
  const [starting, setStarting] = useState<ScenarioKind | null>(null);
  const [error, setError] = useState<string | null>(null);

  const start = async (kind: ScenarioKind) => {
    setStarting(kind);
    setError(null);
    try {
      const view = await callReplay({ do: "start", slug, kind, blind });
      storeToken(view.token);
      router.push("/replay");
    } catch (e) {
      setError((e as Error).message);
      setStarting(null);
    }
  };

  // A real form, so a tap that lands before the page's script has loaded still starts the
  // replay: the browser opens /replay with the choice in the address.
  return (
    <form
      action="/replay"
      onSubmit={(e) => {
        e.preventDefault();
        const button = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement;
        if (!starting) start(button.value as ScenarioKind);
      }}
    >
      <input type="hidden" name="coin" value={slug} />
      <label className="mt-8 flex max-w-[62ch] cursor-pointer items-start gap-3">
        <input type="checkbox" name="blind" checked={blind} onChange={(e) => setBlind(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-ink" />
        <span>
          <strong className="font-semibold">Blind replay.</strong>{" "}
          <span className="text-ink-soft">
            Dates are hidden and the price is shown as an index starting at 100, so you can’t recognize the moment. Both are
            revealed at the end.
          </span>
        </span>
      </label>

      <button
        name="kind"
        value="random"
        disabled={starting !== null}
        className="press-wide group mt-8 block w-full bg-ink px-5 py-7 text-left text-paper sm:px-8 sm:py-9"
      >
        <span className="block font-serif text-figure font-medium tracking-tight group-hover:underline">
          {starting === "random" ? "Choosing…" : "Surprise me"}
        </span>
        <span className="mt-3 block max-w-[56ch] text-body text-night-soft">
          The honest test. Naming a scenario tells you what’s coming. This doesn’t. It might crash, it might climb, it
          might do nothing.
        </span>
      </button>

      <p className="mt-12 font-serif text-title font-medium">Or pick one you know the shape of</p>
      <ul className="mt-3">
        {choices.map((c) => (
          <li key={c.kind} className="border-t border-rule last:border-b">
            <button
              name="kind"
              value={c.kind}
              disabled={starting !== null}
              className="press-wide group grid w-full gap-x-8 gap-y-1 py-5 text-left sm:grid-cols-[9.5rem_minmax(0,1fr)_auto] sm:items-baseline"
            >
              <span className={`figures text-figure ${c.figure.startsWith("−") ? "text-fall" : c.figure.startsWith("+") ? "text-rise" : ""}`}>
                {c.figure}
              </span>
              <span>
                <span className="block font-serif text-title group-hover:underline">{starting === c.kind ? "Starting…" : c.name}</span>
                <span className="mt-1 block max-w-[56ch] text-ink-soft">{c.blurb}</span>
              </span>
              <span className="text-note text-ink-faint">{c.days} days</span>
            </button>
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="mt-5 font-semibold text-fall">
          {error}
        </p>
      )}
    </form>
  );
}
