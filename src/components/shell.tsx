import Link from "next/link";
import { getCurrency } from "@/lib/currency";
import { CurrencyPicker } from "./currency-picker";

/** Masthead and footer for every page except the replay, which needs the whole screen. */
export async function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header style={{ viewTransitionName: "masthead" }} className="page flex items-baseline gap-x-5 pt-6 pb-4 sm:pt-7 sm:gap-x-7">
        <Link href="/" className="relative mr-auto font-serif text-[1.375rem] leading-none font-semibold tracking-tight sm:text-[1.75rem]">
          Mettle
          <PenRing />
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

/** The name, circled in red pen. Sized in em so it follows the text; it hangs into the page margin. */
function PenRing() {
  return (
    <svg aria-hidden viewBox="-450 -230 904 432" className="pointer-events-none absolute top-[43%] left-1/2 w-[4.26em] max-w-none -translate-x-1/2 -translate-y-1/2 overflow-visible fill-fall stroke-fall" strokeWidth="7" strokeLinejoin="round">
      <path d="M-158,-152L-128,-157L-96,-159L-62,-158L-26,-159L10,-158L46,-155L83,-151L119,-146L155,-140L190,-132L224,-123L256,-112L287,-101L316,-88L342,-74L366,-59L386,-43L403,-27L416,-10L424,6L429,22L430,38L427,54L420,69L409,85L394,100L376,114L353,128L328,140L299,151L268,161L234,169L199,176L162,181L123,184L84,186L44,186L3,184L-37,180L-78,174L-117,167L-155,158L-192,148L-227,137L-260,125L-290,111L-318,97L-342,82L-364,66L-383,50L-398,33L-411,17L-419,0L-425,-17L-427,-33L-425,-49L-420,-64L-412,-80L-401,-95L-387,-110L-370,-125L-350,-139L-326,-152L-298,-166L-267,-179L-233,-190L-195,-200L-155,-208L-112,-215L-67,-219L-20,-222L28,-223L28,-225L-20,-226L-67,-225L-113,-223L-156,-219L-198,-213L-237,-206L-273,-197L-307,-186L-337,-174L-363,-160L-385,-144L-404,-127L-419,-109L-431,-91L-440,-72L-445,-52L-446,-32L-443,-12L-437,7L-427,27L-413,45L-396,63L-376,81L-353,98L-327,113L-298,128L-267,142L-233,154L-197,165L-159,174L-120,182L-80,188L-39,193L3,195L44,197L84,196L124,194L163,191L201,186L237,180L271,172L303,163L333,153L360,141L384,128L405,113L423,97L436,79L445,60L449,40L448,19L442,-1L432,-21L417,-39L399,-57L377,-74L352,-90L325,-105L295,-119L264,-132L230,-143L196,-154L160,-162L123,-170L86,-176L48,-180L11,-182L-27,-183L-63,-181L-98,-175L-130,-167L-160,-158Z" />
    </svg>
  );
}
