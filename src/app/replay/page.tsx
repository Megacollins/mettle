import type { Metadata, Viewport } from "next";
import { PageMotion } from "@/components/motion";
import { Replay } from "@/components/replay";

export const metadata: Metadata = { title: "Replay" };
export const viewport: Viewport = { themeColor: "#13161d" };

export default function ReplayPage() {
  return (
    <PageMotion>
      <Replay />
    </PageMotion>
  );
}
