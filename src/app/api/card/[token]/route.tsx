import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { headline, scoreWord } from "@/lib/copy";
import { computeDebrief, type Debrief } from "@/lib/debrief";
import { formatUsd } from "@/lib/format";

const font = (file: string) => readFile(path.join(process.cwd(), "src/assets", file));
const PAPER = "#f3ecdf";
const INK = "#1a1d26";
const FAINT = "#67625a";
const FALL = "#a93420";

const W = 1072;
const H = 170;

function paths(d: Debrief) {
  const all = [...d.curves.you, ...d.curves.hold];
  const min = Math.min(...all);
  const span = Math.max(...all) - min || 1;
  const line = (v: number[]) =>
    v.map((p, i) => `${i ? "L" : "M"}${((i / (v.length - 1)) * W).toFixed(1)},${(6 + (1 - (p - min) / span) * (H - 12)).toFixed(1)}`).join("");
  return { you: line(d.curves.you), hold: line(d.curves.hold) };
}

export async function GET(_: Request, { params }: RouteContext<"/api/card/[token]">) {
  const d = await computeDebrief((await params).token).catch(() => null);
  if (!d) return new Response("Not found", { status: 404 });
  const [serif, sans, bold] = await Promise.all([
    font("newsreader-latin-500-normal.woff"),
    font("schibsted-grotesk-latin-400-normal.woff"),
    font("schibsted-grotesk-latin-600-normal.woff"),
  ]);
  const line = paths(d);

  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: PAPER, color: INK, padding: "48px 64px 44px", fontFamily: "Sans", fontSize: 26 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <span style={{ fontFamily: "Serif", fontSize: 40 }}>Mettle</span>
        <span style={{ color: FAINT }}>{`${d.coin.name}, ${d.days} days${d.blind ? ", blind" : ""}`}</span>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginTop: 26, height: 210 }}>
        <div style={{ display: "flex", fontFamily: "Serif", fontSize: 66, lineHeight: 1.04, letterSpacing: "-0.02em", maxWidth: 720, textWrap: "balance", alignSelf: "flex-start" }}>
          {headline(d)}
        </div>
        {d.score && (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
            <span style={{ fontFamily: "Serif", fontSize: 176, lineHeight: 0.85, letterSpacing: "-0.04em" }}>{d.score.total}</span>
            <span style={{ color: FAINT, marginTop: 14 }}>{`of 100, ${scoreWord(d.score.total).toLowerCase()}`}</span>
          </div>
        )}
      </div>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ marginTop: 30 }}>
        <path d={line.hold} fill="none" stroke="#9a9080" strokeWidth="4" strokeLinejoin="round" />
        <path d={line.you} fill="none" stroke={FALL} strokeWidth="5" strokeLinejoin="round" />
      </svg>
      <div style={{ display: "flex", marginTop: "auto", alignItems: "center" }}>
        <div style={{ width: 30, height: 5, background: FALL, marginRight: 12 }} />
        <span style={{ fontFamily: "Bold" }}>{`My $100 became ${formatUsd(d.value)}`}</span>
        <div style={{ width: 30, height: 5, background: "#9a9080", marginLeft: 36, marginRight: 12 }} />
        <span>{`Just holding: ${formatUsd(d.holdValue)}`}</span>
        <span style={{ marginLeft: "auto", color: FAINT, fontSize: 20 }}>Pretend money, real prices</span>
      </div>
    </div>,
    {
      width: 1200,
      height: 630,
      fonts: [
        { name: "Serif", data: serif, weight: 500 },
        { name: "Sans", data: sans, weight: 400 },
        { name: "Bold", data: bold, weight: 600 },
      ],
      headers: { "Cache-Control": "public, max-age=86400" },
    },
  );
}
