import type { Metadata } from "next";
import { PageMotion } from "@/components/motion";
import { Progress } from "@/components/progress";
import { userClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Progress" };

export default async function ProgressPage({ searchParams }: PageProps<"/progress">) {
  const supabase = await userClient();
  const email = supabase ? ((await supabase.auth.getUser()).data.user?.email ?? null) : null;
  return (
    <PageMotion>
      <Progress accounts={!!supabase} email={email} signInFailed={(await searchParams).signin === "failed"} />
    </PageMotion>
  );
}
