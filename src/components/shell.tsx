import Link from "next/link";
import { getCurrency } from "@/lib/currency";
import { CurrencyPicker } from "./currency-picker";

/** Masthead and footer for every page except the replay, which needs the whole screen. */
export async function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header style={{ viewTransitionName: "masthead" }} className="page flex items-baseline gap-x-5 pt-4 pb-3 sm:gap-x-7">
        <Link href="/" className="mr-auto font-serif text-[1.75rem] leading-none font-semibold tracking-tight">
          Mettle
        </Link>
        <nav className="flex gap-x-4 sm:gap-x-6" aria-label="Main">
          <Link href="/progress" className="py-2 hover:underline">Progress</Link>
          <Link href="/method" className="py-2 hover:underline">Method</Link>
          <Link href="/cmc" className="py-2 hover:underline">API</Link>
        </nav>
        <CurrencyPicker current={await getCurrency()} />
      </header>
      <main className="flex-1">{children}</main>
      <footer className="page mt-20 pb-8">
        <div className="flex flex-wrap justify-between gap-x-8 gap-y-2 border-t border-rule pt-4 text-note text-ink-faint">
          <p>Practice with pretend money. Mettle never holds funds and never tells you what to buy.</p>
          <p>
            Data provided by{" "}
            <a href="https://coinmarketcap.com" className="link">
              CoinMarketCap.com
            </a>
          </p>
        </div>
      </footer>
    </div>
  );
}
