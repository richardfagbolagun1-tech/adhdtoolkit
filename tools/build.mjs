// Builds playbook.bundle.js from src/ and updates the head and scripts of every page file.
// Run it through `npm run build`, which also refreshes the page snapshots (prerender.mjs).
//
// Netlify doesn't run this: the built files are committed and published as they are.
import { transform } from "esbuild";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = (f) => join(root, "src", f);
const htmlFiles = readdirSync(root).filter((f) => f.endsWith(".html"));
const unescape = (s) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

// 1. Page details the app needs when it switches pages in place: the tab title, description
//    and canonical link from each page's head, and the photos in its snapshot (to preload them).
const meta = {};
for (const f of htmlFiles) {
  const html = readFileSync(join(root, f), "utf8");
  const app = html.match(/<div id="app">([\s\S]*?)<\/div>\s*<script (?:id="pb-boot"|src="vendor\/react)/);
  if (!app) continue;
  const pick = (re) => { const m = html.match(re); return m ? unescape(m[1]) : undefined; };
  meta[f] = {
    title: pick(/<title>([^<]*)<\/title>/),
    description: pick(/<meta name="description" content="([^"]*)"/),
    canonical: pick(/<link rel="canonical" href="([^"]*)"/),
    ogTitle: pick(/<meta property="og:title" content="([^"]*)"/),
    imgs: [...new Set(app[1].match(/assets\/[A-Za-z0-9._-]+\.(?:webp|jpg|jpeg|png)/g) || [])],
  };
}

// 2. Compile src/. Order matters: later files read globals (window.PB_*) set by earlier ones,
//    and the app comes last. Each file runs in its own function scope, as the files declare
//    clashing top-level names.
const contentFiles = readdirSync(join(root, "src"))
  .filter((f) => /^playbook-content-\d+\.jsx$/.test(f))
  .sort((a, b) => parseInt(a.match(/\d+/)[0]) - parseInt(b.match(/\d+/)[0]));
const order = ["playbook-numbered.jsx", ...contentFiles, "playbook-content-feedback.jsx", "playbook-app.jsx"];
let joined = `window.PB_META=${JSON.stringify(meta)};\n`;
for (const f of order) {
  const { code } = await transform(readFileSync(src(f), "utf8"), {
    loader: "jsx", jsx: "transform", jsxFactory: "React.createElement", jsxFragment: "React.Fragment", sourcefile: f,
  });
  joined += `;(function(){\n${code}\n})();\n`;
}
const { code: bundle } = await transform(joined, { loader: "js", minify: true, target: "es2018", legalComments: "none" });
writeFileSync(join(root, "playbook.bundle.js"),
  "/* Untangle Playbook, compiled from src/ by tools/build.mjs. Edit src/ and rebuild; don't edit this file. */\n" + bundle);
console.log(`playbook.bundle.js: ${order.length} source files, ${Object.keys(meta).length} pages, ${(bundle.length / 1024).toFixed(0)} KB`);

// 3. Update every page file.
// Each shared file gets a version from its contents, so browsers can cache it for a year and
// still fetch the new copy straight after a deploy.
const version = (f) => createHash("sha256").update(readFileSync(join(root, f))).digest("hex").slice(0, 10);
const v = Object.fromEntries(["playbook.bundle.js", "playbook.css", "playbook-pages.css"].map((f) => [f, version(f)]));
const scripts = ["vendor/react.production.min.js", "vendor/react-dom.production.min.js", `playbook.bundle.js?v=${v["playbook.bundle.js"]}`];
// Apply the reader's saved text size before the first paint (the app keeps it in localStorage)
const early = '<script id="pb-early">try{var t=localStorage.getItem("untangle-textsize");if(t)document.documentElement.setAttribute("data-textsize",t)}catch(e){}</script>';
// Start the scripts just after the snapshot has painted, so the page shows straight away instead
// of waiting for React. The head preloads them, so they're already downloading by then.
const boot = `<script id="pb-boot">(function(){var done=0;function go(){if(done++)return;${JSON.stringify(scripts)}.forEach(function(u){var s=document.createElement("script");s.src=u;s.async=false;document.body.appendChild(s)})}requestAnimationFrame(function(){setTimeout(go,0)});setTimeout(go,1000)})()</script>`;
const preloads = scripts.map((u) => `<link rel="preload" as="script" href="${u}">`).join("\n");
// The two fonts used above the fold: body text (Outfit) and headings (Nunito)
const fontPreloads = ["outfit-latin.woff2", "nunito-latin.woff2"].map((f) => `<link rel="preload" as="font" type="font/woff2" href="assets/fonts/${f}" crossorigin>`).join("\n");

let changed = 0;
for (const f of htmlFiles) {
  const path = join(root, f);
  const before = readFileSync(path, "utf8");
  let html = before;
  for (const name of ["playbook.css", "playbook-pages.css"]) {
    html = html.replace(new RegExp(`(href="/?)${name.replace(/\./g, "\\.")}(?:\\?v=[0-9a-f]+)?(")`, "g"), `$1${name}?v=${v[name]}$2`);
  }
  // Set the colour theme in the HTML itself, so the first paint already uses it
  html = html.replace(/<html lang="en-GB"(?: data-theme="[a-z]+")?>/, '<html lang="en-GB" data-theme="cool">');
  if (meta[f]) {
    html = html.includes('id="pb-early"')
      ? html.replace(/<script id="pb-early">.*?<\/script>/, early)
      : html.replace(/(<meta name="viewport"[^>]*>)/, `$1\n${early}`);
    html = html.replace(/(?:<link rel="preload" as="script" href="(?:vendor\/react[a-z.-]*|playbook\.bundle\.js[^"]*)">\n?)+/, preloads + "\n");
    html = html.replace(/(?:<link rel="preload" as="font"[^>]*>\n?)+/, fontPreloads + "\n");
    html = html.replace(/<script id="pb-boot">.*?<\/script>|<script src="vendor\/react\.production\.min\.js" defer><\/script>\n<script src="vendor\/react-dom\.production\.min\.js" defer><\/script>\n<script src="playbook\.bundle\.js[^"]*" defer><\/script>/, boot);
  }
  if (html !== before) { writeFileSync(path, html); changed++; }
}
console.log(`Updated ${changed} of ${htmlFiles.length} HTML files (bundle ?v=${v["playbook.bundle.js"]})`);
