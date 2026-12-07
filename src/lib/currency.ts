import "server-only";
import { cookies } from "next/headers";
import { isCurrency, type Currency } from "./format";

export async function getCurrency(): Promise<Currency> {
  const value = (await cookies()).get("currency")?.value;
  return isCurrency(value) ? value : "USD";
}
