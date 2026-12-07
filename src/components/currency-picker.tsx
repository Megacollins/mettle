"use client";

import { useRouter } from "next/navigation";
import { CURRENCIES, type Currency } from "@/lib/format";

export function CurrencyPicker({ current }: { current: Currency }) {
  const router = useRouter();
  return (
    <select
      aria-label="Show prices in"
      defaultValue={current}
      onChange={(e) => {
        document.cookie = `currency=${e.target.value}; path=/; max-age=31536000; samesite=lax`;
        router.refresh();
      }}
      className="border-b border-rule bg-transparent py-2 font-semibold"
    >
      {Object.entries(CURRENCIES).map(([code, name]) => (
        <option key={code} value={code} title={name}>
          {code}
        </option>
      ))}
    </select>
  );
}
