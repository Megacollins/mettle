"use client";

import { createBrowserClient } from "@supabase/ssr";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LABEL_NAMES, SCENARIO_NAMES } from "@/lib/copy";
import { formatUsd, plural } from "@/lib/format";
import { achievements, type RunSummary } from "@/lib/progress";
import { localRuns } from "@/lib/replay-client";

interface Props {
  accounts: boolean;
  email: string | null;
  signInFailed: boolean;
}

const browserClient = () =>
  createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);

export function Progress({ accounts, email, signInFailed }: Props) {
  const [runs, setRuns] = useState<RunSummary[] | null>(null);
  const [saved, setSaved] = useState(false);
  const [failed, setFailed] = useState(false);
  const [gone, setGone] = useState(0);

  useEffect(() => {
    fetch("/api/runs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tokens: localRuns() }),
    })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
      .then((d) => {
        setRuns(d.runs);
        setSaved(d.saved);
        setGone(d.gone ?? 0);
      })
      .catch(() => setFailed(true));
  }, [email]);

  const scored = (runs ?? []).filter((r) => r.score !== null);

  return (
    <div className="page pt-8 sm:pt-12">
      <h1 className="max-w-[16ch] text-headline">{title(scored)}</h1>
      {failed && <p className="mt-6 text-ink-soft">Your runs couldn’t be loaded. Refresh to try again.</p>}
      {!runs && !failed && <p className="mt-6 text-ink-soft">Loading your runs…</p>}

      {gone > 0 && (
        <p className="mt-6 text-ink-soft">
          {plural(gone, "older run")} can’t be shown, because the price history is no longer available.
        </p>
      )}

      {runs && !runs.length && (
        <>
          <p className="mt-5 max-w-[50ch] font-serif text-lede text-ink-soft">
            Finish a replay and it will show up here, with your score and what you did under pressure.
          </p>
          <Link href="/" className="btn mt-8">
            Find a coin to practice on
          </Link>
        </>
      )}

      {scored.length > 1 && <Trend runs={[...scored].reverse()} />}

      <div className="mt-14 grid gap-x-16 gap-y-14 lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
        {runs && runs.length > 0 && (
          <section>
            <h2 className="appear text-title">{plural(runs.length, "run")}</h2>
            <ul className="mt-3">
              {runs.map((r) => (
                <li key={r.id} className="border-t border-rule last:border-b">
                  <Link href={`/debrief/${r.token}`} className="group grid grid-cols-[4rem_minmax(0,1fr)] items-baseline gap-x-4 py-4">
                    <span className="figures text-figure">{r.score ?? "–"}</span>
                    <span>
                      <span className="font-serif text-lede group-hover:underline">
                        {r.coin.name}, {SCENARIO_NAMES[r.kind].toLowerCase()}
                      </span>
                      <span className="block text-ink-soft">
                        $100 became {formatUsd(r.value)}; holding gave {formatUsd(r.holdValue)}.
                        {r.labels.length > 0 && ` ${r.labels.map((l) => LABEL_NAMES[l]).join(". ")}.`}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        <aside className="space-y-12">
          {runs && runs.length > 0 && (
            <section>
              <h2 className="text-title">Earned by behavior</h2>
              <ul className="mt-3">
                {achievements(runs).map((a) => (
                  <li key={a.name} className={`border-t border-rule py-3 last:border-b ${a.earned ? "" : "text-ink-faint"}`}>
                    <p className="font-serif text-lede">
                      {a.earned && <span aria-hidden>✓ </span>}
                      {a.name}
                      <span className="sr-only">{a.earned ? ", earned" : ", not earned yet"}</span>
                    </p>
                    {!a.earned && <p className="text-note">{a.how}</p>}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {accounts && <Account email={email} saved={saved} signInFailed={signInFailed} />}
          {!accounts && runs && runs.length > 0 && (
            <p className="text-note text-ink-faint">Your runs are kept in this browser. Clearing its data removes them.</p>
          )}
        </aside>
      </div>
    </div>
  );
}

function title(scored: RunSummary[]): string {
  if (!scored.length) return "Your nerve, over time";
  if (scored.length < 4) return `Your latest score is ${scored[0].score}`;
  const mean = (list: RunSummary[]) => list.reduce((s, r) => s + r.score!, 0) / list.length;
  const half = Math.min(5, Math.floor(scored.length / 2));
  const change = mean(scored.slice(0, half)) - mean(scored.slice(-half));
  return change >= 5 ? "Your nerve is getting steadier" : change <= -5 ? "Your nerve has been slipping" : "Your nerve is holding level";
}

/** Score per run, oldest on the left. One column each, so a single run is never hidden by a line. */
function Trend({ runs }: { runs: RunSummary[] }) {
  const shown = runs.slice(-30);
  return (
    <figure className="mt-10">
      <figcaption className="text-note text-ink-faint">Mettle score, oldest run to newest, out of 100</figcaption>
      <ol className="mt-3 flex h-44 items-end gap-1 border-b border-ink">
        {shown.map((r, i) => (
          <li key={r.id} className="flex h-full max-w-10 flex-1 flex-col justify-end" title={`${r.coin.name}: ${r.score}`}>
            {(i === 0 || i === shown.length - 1) && <span className="figures text-center text-body">{r.score}</span>}
            <span className="sr-only">{`${r.coin.name}: ${r.score}`}</span>
            <span aria-hidden className={`grow mx-auto w-full max-w-6 ${i === shown.length - 1 ? "bg-fall" : "bg-ink"}`} style={{ height: `${r.score! * 0.82}%`, "--grow-from": "1 0" } as React.CSSProperties} />
          </li>
        ))}
      </ol>
    </figure>
  );
}

function Account({ email, saved, signInFailed }: { email: string | null; saved: boolean; signInFailed: boolean }) {
  const router = useRouter();
  const [address, setAddress] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed">("idle");

  if (email)
    return (
      <section>
        <h2 className="text-title">{saved ? "Saved to your account" : "Signed in"}</h2>
        <p className="mt-2 break-words text-ink-soft">{email}</p>
        <button
          className="link mt-2 py-2"
          onClick={async () => {
            await browserClient().auth.signOut();
            router.refresh();
          }}
        >
          Sign out
        </button>
      </section>
    );

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setState("sending");
    const { error } = await browserClient().auth.signInWithOtp({
      email: address,
      options: { emailRedirectTo: `${location.origin}/auth/callback` },
    });
    setState(error ? "failed" : "sent");
  };

  return (
    <section>
      <h2 className="text-title">Keep your progress</h2>
      {state === "sent" ? (
        <p role="status" className="mt-2 text-ink-soft">
          We sent a sign-in link to {address}. Open it in this browser.
        </p>
      ) : (
        <form onSubmit={send} className="mt-2">
          <p className="text-ink-soft">Your runs live in this browser. Sign in to see them on any device. There’s no password.</p>
          <label className="mt-4 block font-semibold">
            Email
            <input type="email" required autoComplete="email" value={address} onChange={(e) => setAddress(e.target.value)} className="mt-1 block w-full border-b-2 border-ink bg-transparent py-2 font-normal outline-none focus:border-fall" />
          </label>
          <button disabled={state === "sending"} className="btn mt-4">
            {state === "sending" ? "Sending…" : "Email me a link"}
          </button>
          {(state === "failed" || signInFailed) && (
            <p role="alert" className="mt-3 font-semibold text-fall">
              {state === "failed" ? "The link couldn’t be sent. Check the address and try again." : "That link didn’t work. It may have expired, so send a new one."}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
