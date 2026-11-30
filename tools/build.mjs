// Builds playbook.bundle.js from src/ and stamps cache-busting versions into every page.
//
//   cd tools && npm install && npm run build
//
// Netlify doesn't run this: the built files are committed and published as they are.
import { transform } from "esbuild";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = (f) => join(root, "src", f);

// Order matters: later files read globals (window.PB_*) set by earlier ones, and the app comes last.
const contentFiles = readdirSync(join(root, "src"))
  .filter((f) => /^playbook-content-\d+\.jsx$/.test(f))
  .sort((a, b) => parseInt(a.match(/\d+/)[0]) - parseInt(b.match(/\d+/)[0]));
const order = ["playbook-numbered.jsx", ...contentFiles, "playbook-content-feedback.jsx", "playbook-app.jsx"];

// Each file runs in its own function scope, as the files declare clashing top-level names.
let joined = "";
for (const f of order) {
  const { code } = await transform(readFileSync(src(f), "utf8"), {
    loader: "jsx",
    jsx: "transform",
    jsxFactory: "React.createElement",
    jsxFragment: "React.Fragment",
    sourcefile: f,
  });
  joined += `;(function(){\n${code}\n})();\n`;
}
const { code: bundle } = await transform(joined, { loader: "js", minify: true, target: "es2018", legalComments: "none" });
writeFileSync(join(root, "playbook.bundle.js"),
  "/* Untangle Playbook, compiled from src/ by tools/build.mjs. Edit src/ and rebuild; don't edit this file. */\n" + bundle);
console.log(`playbook.bundle.js: ${order.length} source files, ${(bundle.length / 1024).toFixed(0)} KB`);

// Give each shared file a version based on its contents, so browsers can cache it for a year
// and still fetch the new copy straight after a deploy.
const version = (f) => createHash("sha256").update(readFileSync(join(root, f))).digest("hex").slice(0, 10);
const assets = ["playbook.bundle.js", "playbook.css", "playbook-pages.css"].map((f) => [f, version(f)]);

let pages = 0;
for (const f of readdirSync(root).filter((f) => f.endsWith(".html"))) {
  const path = join(root, f);
  const before = readFileSync(path, "utf8");
  let html = before;
  for (const [name, v] of assets) {
    const re = new RegExp(`((?:href|src)="/?)${name.replace(/\./g, "\\.")}(?:\\?v=[0-9a-f]+)?(")`, "g");
    html = html.replace(re, `$1${name}?v=${v}$2`);
  }
  // The font is served from this site (see playbook.css), so drop the Google Fonts links and
  // preload the main font file instead
  html = html
    .replace(/<link rel="preconnect" href="https:\/\/fonts\.(googleapis|gstatic)\.com"[^>]*>\n/g, "")
    .replace(/<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com\/[^"]*">/,
      '<link rel="preload" as="font" type="font/woff2" href="assets/fonts/atkinson-next-latin.woff2" crossorigin>');
  // Set the colour theme in the HTML itself, so the first paint already uses it
  html = html.replace(/<html lang="en-GB"(?: data-theme="[a-z]+")?>/, '<html lang="en-GB" data-theme="cool">');
  // Apply the reader's saved text size before the first paint (the app keeps it in localStorage)
  const early = '<script id="pb-early">try{var t=localStorage.getItem("untangle-textsize");if(t)document.documentElement.setAttribute("data-textsize",t)}catch(e){}</script>';
  // Text size zoom now comes from playbook.css; an inline zoom left in a page snapshot would override it
  html = html.replace('<main class="pb-stage" id="pb-main" style="zoom: 1;">', '<main class="pb-stage" id="pb-main">');
  if (html.includes("playbook.bundle.js")) {
    html = html.includes('id="pb-early"')
      ? html.replace(/<script id="pb-early">.*?<\/script>/, early)
      : html.replace(/(<meta name="viewport"[^>]*>)/, `$1\n${early}`);
  }
  if (html !== before) { writeFileSync(path, html); pages++; }
}
console.log(`Stamped ${assets.map(([n, v]) => `${n}?v=${v}`).join(", ")} into ${pages} HTML files`);
