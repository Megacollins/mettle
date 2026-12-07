"use client";

import { useEffect, useRef, ViewTransition } from "react";
import { reducedMotion } from "@/lib/motion";

/** Wraps a page so that moving between pages fades one out and the next one in. */
export function PageMotion({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter="page" exit="page" default="none">
      {children}
    </ViewTransition>
  );
}

/**
 * Marks an element that is still below the screen with `data-waiting`, and unmarks it once when
 * it arrives. The stylesheet does the rest. Without script, nothing is ever hidden.
 */
export function useArrival<T extends Element>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion()) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        const below = !entry.isIntersecting && entry.boundingClientRect.top > 0;
        el.toggleAttribute("data-waiting", below);
        if (!below) observer.disconnect();
      },
      { rootMargin: "0px 0px -6% 0px" },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      el.removeAttribute("data-waiting");
    };
  }, []);
  return ref;
}

/** A section that rises gently into place the first time it is scrolled to. */
export function Reveal({ className = "", children }: { className?: string; children: React.ReactNode }) {
  const ref = useArrival<HTMLElement>();
  return (
    <section ref={ref} className={`reveal ${className}`}>
      {children}
    </section>
  );
}

/** Plays the drawing animations inside it (`draw`, `grow`, `count`) when it is scrolled to. */
export function Arrive({ className, children }: { className?: string; children: React.ReactNode }) {
  const ref = useArrival<HTMLDivElement>();
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}

/** A whole number that counts up once. Drawn by the stylesheet, so the final value is there from the start. */
export function Count({ value }: { value: number }) {
  return (
    <span className="relative inline-block">
      <span className="count-value">{value}</span>
      <span aria-hidden className="count" style={{ "--count-to": value } as React.CSSProperties} />
    </span>
  );
}
