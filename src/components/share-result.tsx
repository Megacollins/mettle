"use client";

import { useState } from "react";

/** Shares the card image where the device allows it; otherwise copies the link and offers the image. */
export function ShareResult({ token, name, score }: { token: string; name: string; score: number | null }) {
  const [note, setNote] = useState<string | null>(null);
  const card = `/api/card/${token}`;

  const share = async () => {
    const url = location.href.split("#")[0];
    const text = score === null ? `I practiced on ${name} with Mettle.` : `My Mettle score on ${name}: ${score} out of 100.`;
    try {
      const image = await fetch(card).then((r) => r.blob());
      const files = [new File([image], "mettle.png", { type: "image/png" })];
      if (navigator.canShare?.({ files })) return void (await navigator.share({ files, text, url }));
      await navigator.clipboard.writeText(`${text} ${url}`);
      setNote("Link copied.");
    } catch (e) {
      if ((e as Error).name !== "AbortError") setNote("Couldn’t share from here. Save the card and post it yourself.");
    }
  };

  return (
    <>
      <button onClick={share} className="btn btn-quiet">
        Share result
      </button>
      <a href={card} download="mettle.png" className="link self-center px-2 py-3">
        Save the card
      </a>
      {note && (
        <p role="status" className="self-center text-ink-soft">
          {note}
        </p>
      )}
    </>
  );
}
