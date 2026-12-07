import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
  // Browsers ask for this address by themselves, whatever the page says.
  rewrites: async () => [{ source: "/favicon.ico", destination: "/icon.svg" }],
  images: { remotePatterns: [{ protocol: "https", hostname: "s2.coinmarketcap.com" }] },
  // Ship the demo-coin snapshot and the card fonts with every server function.
  outputFileTracingIncludes: { "/**": ["./.cache/**", "./src/assets/*.woff"] },
};

export default nextConfig;
