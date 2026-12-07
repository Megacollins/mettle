import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
  images: { remotePatterns: [{ protocol: "https", hostname: "s2.coinmarketcap.com" }] },
  // Ship the demo-coin snapshot and the card fonts with every server function.
  outputFileTracingIncludes: { "/**": ["./.cache/**", "./src/assets/*.woff"] },
};

export default nextConfig;
