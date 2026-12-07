import { NextResponse } from "next/server";
import { userClient } from "@/lib/supabase/server";

/** Where the emailed sign-in link lands. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const supabase = await userClient();
  const failed = !code || !supabase || (await supabase.auth.exchangeCodeForSession(code)).error;
  return NextResponse.redirect(new URL(failed ? "/progress?signin=failed" : "/progress", url.origin));
}
