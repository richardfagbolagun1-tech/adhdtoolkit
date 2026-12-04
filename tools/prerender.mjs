// Refreshes the ready-made copy of each page that's saved inside its HTML file (the snapshot in
// <div id="app">). Visitors see it the moment the page arrives, and search engines read it.
// It renders every page in a headless browser with the current bundle and saves the result.
//
// Needs Chromium for Playwright: if it isn't installed, run `npx playwright-core install chromium`.
import { chromium } from "playwright-core";
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { serve, root } from "./serve.mjs";

const server = serve();
await new Promise((r) => server.on("listening", r));
const base = `http://127.0.0.1:${server.address().port}/`;

const pages = readdirSync(root).filter((f) => f.endsWith(".html") && readFileSync(join(root, f), "utf8").includes('<script id="pb-boot">'));
const browser = await chromium.launch();
// A first-time visitor on a laptop: nothing saved, default text size
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
// Each page starts as if it were the first visit, so reading progress doesn't build up
await ctx.addInitScript(() => { try { localStorage.clear(); } catch (e) {} });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(`${page.url()}: ${e.message}`));

let changed = 0;
for (const f of pages) {
  await page.goto(base + f, { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.React && document.querySelector("#app .pb-app"));
  await page.waitForTimeout(150);
  const inner = await page.evaluate(() => document.getElementById("app").innerHTML);
  const path = join(root, f);
  const html = readFileSync(path, "utf8");
  const next = html.replace(/(<div id="app">)[\s\S]*?(<\/div>\s*<script id="pb-boot">)/, (_, a, b) => a + inner + b);
  if (next !== html) { writeFileSync(path, next); changed++; }
}
await browser.close();
server.close();
console.log(`Snapshots: ${changed} of ${pages.length} pages changed`);
if (errors.length) { console.error("Script errors:\n" + errors.join("\n")); process.exit(1); }
