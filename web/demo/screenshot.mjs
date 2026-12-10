// Regenerates the README screenshots from the demo console: `npm run screenshots`.
// Drives the installed Google Chrome through playwright-core, so no browser is downloaded.
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { createServer } from "vite";

const web = fileURLToPath(new URL("..", import.meta.url));
const images = fileURLToPath(new URL("../../docs/images/", import.meta.url));

const shots = [
  { file: "dashboard.png", path: "/", fullPage: false },
  { file: "service-detail.png", path: "/services/prod-aws/web/api", fullPage: true },
];

const server = await createServer({ root: web, mode: "demo", logLevel: "error", server: { port: 0 } });
await server.listen();
const url = server.resolvedUrls?.local[0];
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  if (!url) throw new Error("the demo server did not report a URL");
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  page.on("pageerror", (err) => {
    throw err;
  });
  for (const shot of shots) {
    await page.goto(new URL(shot.path, url).href, { waitUntil: "networkidle" });
    // Wait for the data, not just the shell: every page renders an h1 once its queries resolve.
    await page.locator("h1").first().waitFor();
    await page.waitForLoadState("networkidle");
    await page.screenshot({ path: images + shot.file, fullPage: shot.fullPage });
    console.log(`wrote docs/images/${shot.file}`);
  }
} finally {
  await browser.close();
  await server.close();
}
