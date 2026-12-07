import { defineConfig } from "@playwright/test";

/**
 * npm run e2e                                          builds and tests this copy
 * BASE_URL=https://trymettle.vercel.app npm run e2e    tests a running site
 *
 * Uses the Chrome already on this computer. One worker, because the whole app shares the CMC
 * key's 50 requests a minute.
 */
const PORT = 3247;
const live = process.env.BASE_URL;

export default defineConfig({
  testDir: "e2e",
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  use: { baseURL: live ?? `http://localhost:${PORT}`, channel: "chrome", trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { viewport: { width: 1280, height: 800 } } },
    { name: "mobile", use: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } },
  ],
  webServer: live ? undefined : { command: `npm run build && npx next start -p ${PORT}`, url: `http://localhost:${PORT}/icon.svg`, timeout: 240_000 },
});
