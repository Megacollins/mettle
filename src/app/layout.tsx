import type { Metadata, Viewport } from "next";
import { Newsreader, Schibsted_Grotesk } from "next/font/google";
import "./globals.css";

// `subsets` only says what to load up front. Other characters are fetched when a page uses them.
const newsreader = Newsreader({ variable: "--font-newsreader", subsets: ["latin"], axes: ["opsz"] });
const schibsted = Schibsted_Grotesk({ variable: "--font-schibsted", subsets: ["latin"] });
// Only the debrief's note is set in italics.
const italic = Newsreader({ variable: "--font-newsreader-italic", style: "italic", axes: ["opsz"], preload: false });

const site = process.env.VERCEL_PROJECT_PRODUCTION_URL;

export const metadata: Metadata = {
  metadataBase: new URL(site ? `https://${site}` : "http://localhost:3230"),
  title: { default: "Mettle: test your nerve before you risk your money", template: "%s · Mettle" },
  description:
    "Thinking of buying a coin? Replay what really happened to it with $100 of pretend money, and see what you do when it falls.",
};

export const viewport: Viewport = { themeColor: "#f3ecdf" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${newsreader.variable} ${schibsted.variable} ${italic.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
