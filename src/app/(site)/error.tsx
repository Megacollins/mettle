"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="page pt-16">
      <h1 className="max-w-[18ch] text-headline">We couldn’t load this.</h1>
      <p className="mt-5 max-w-[48ch] font-serif text-lede text-ink-soft">
        CoinMarketCap didn’t answer in time. This usually passes within a minute.
      </p>
      <button onClick={reset} className="btn mt-8">
        Try again
      </button>
    </div>
  );
}
