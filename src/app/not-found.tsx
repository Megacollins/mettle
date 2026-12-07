import Link from "next/link";
import { Shell } from "@/components/shell";

export default function NotFound() {
  return (
    <Shell>
      <div className="page pt-16">
        <h1 className="max-w-[16ch] text-headline">There’s nothing at this address.</h1>
        <p className="mt-5 max-w-[48ch] font-serif text-lede text-ink-soft">
          The coin may have been renamed, or the link to a debrief may be incomplete.
        </p>
        <Link href="/" className="btn mt-8">
          Search for a coin
        </Link>
      </div>
    </Shell>
  );
}
