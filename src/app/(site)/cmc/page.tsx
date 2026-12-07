import type { Metadata } from "next";
import { PageMotion } from "@/components/motion";
import { LiveRequest } from "@/components/live-request";

export const metadata: Metadata = { title: "Live CoinMarketCap API" };

export default function ApiPage() {
  return (
    <PageMotion>
      <div className="page pt-8 sm:pt-12">
        <h1 className="max-w-[18ch] text-headline">Every price here is real. Check for yourself.</h1>
        <p className="mt-5 max-w-[58ch] font-serif text-lede text-ink-soft">
          Mettle runs on the CoinMarketCap API. Pick one of the requests it depends on and run it now. This page skips our
          cache, so what you see comes straight from CoinMarketCap.
        </p>
        <LiveRequest />
      </div>
    </PageMotion>
  );
}
