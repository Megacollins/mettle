import { PageMotion } from "@/components/motion";

export default function Loading() {
  return (
    <PageMotion>
      <p role="status" className="page min-h-dvh pt-16 font-serif text-title text-ink-soft">
        Looking up its history…
      </p>
    </PageMotion>
  );
}
