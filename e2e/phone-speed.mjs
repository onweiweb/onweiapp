// How long a page takes on a mid-range Android phone before it answers taps
// (2026-12-16: shoppers on phones saw taps "freeze" because, until the page's
// scripts arrive, every tap reloads the whole page). A tap before this point
// is a full page load, so keep it low: aim for under 3s on the "4g" profile.
//
//   npm run speed:phone -- https://www.onwei.in /collection/all
//   npm run speed:phone -- http://localhost:3000 / slow
//
// Profiles: "4g" (5 Mbps, default) and "slow" (1.6 Mbps). Both use 150ms
// latency and a 4x slower processor. Meta and PostHog are blocked so tests
// never reach the marketing numbers. Prints each run and the median.
import { chromium, devices } from "playwright";

const [base = "http://localhost:3000", path = "/", profile = "4g", runs = "3"] =
  process.argv.slice(2);
const kbps = profile === "slow" ? 1600 : 5000;

const browser = await chromium.launch();
const results = [];
for (let i = 0; i < Number(runs); i++) {
  const ctx = await browser.newContext({ ...devices["Pixel 7"] });
  await ctx.route(/facebook\.(net|com)|\/ingest\//, (r) => r.abort());
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 150,
    downloadThroughput: (kbps * 1024) / 8,
    uploadThroughput: (750 * 1024) / 8,
  });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  let bytes = 0;
  let scripts = 0;
  const types = new Map();
  cdp.on("Network.responseReceived", (e) => types.set(e.requestId, e.type));
  cdp.on("Network.loadingFinished", (e) => {
    bytes += e.encodedDataLength;
    if (types.get(e.requestId) === "Script") scripts += e.encodedDataLength;
  });
  const started = Date.now();
  await page.goto(base + path, { waitUntil: "commit" });
  // Ready = React has taken over the header links (taps change pages in place).
  await page.waitForFunction(
    () => {
      const link = document.querySelector('header a[href^="/"]');
      return (
        !!link && Object.keys(link).some((k) => k.startsWith("__reactProps"))
      );
    },
    null,
    { timeout: 60000, polling: 50 },
  );
  const ms = Date.now() - started;
  results.push(ms);
  console.log(
    `run ${i + 1}: ready in ${(ms / 1000).toFixed(1)}s, ${Math.round(bytes / 1024)}KB downloaded (${Math.round(scripts / 1024)}KB scripts)`,
  );
  await ctx.close();
}
await browser.close();
results.sort((a, b) => a - b);
const median = results[Math.floor(results.length / 2)];
console.log(
  `${base}${path} on ${profile}: median ${(median / 1000).toFixed(1)}s`,
);
