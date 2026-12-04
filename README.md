# Untangle — website files

This repo is the master copy of untangleyouradhd.com. Netlify publishes the repo root as it is whenever `main` changes. Netlify doesn't run a build: the compiled files are committed.

## What's where

- `index.html` is the cover. Every other page is its own file (see `page-list.md`), so Netlify Analytics shows views per page. Each page file contains a pre-rendered copy of its content, which shows straight away while the script loads.
- `src/` holds the editable source (JSX). `playbook.bundle.js` is compiled from it. Don't edit the bundle by hand.
- `playbook.css` and `playbook-pages.css` hold the styles.
- `assets/` holds the photos and fonts. `vendor/` holds React.
- `tools/` holds the build, snapshot and preview scripts. They aren't part of the live site's code.
- `netlify.toml` sets caching, redirects and security headers.

## How pages load

The first page a visitor opens comes from its own file. It shows a ready-made copy of the page (the snapshot inside `<div id="app">`) straight away, then the scripts start. After that, Next, Previous, the contents list and links between pages switch pages in place, without loading a new file:

- The address, tab title and description update.
- The photos of the next and previous pages load in advance.
- Each page file is requested quietly in the background, so Netlify Analytics still counts a view per page.

## After changing anything in `src/`, `playbook.css`, `playbook-pages.css` or a page's head

```
cd tools
npm install      # first time only
npm run build
```

`npm run build` does three things:

1. It compiles `src/` into `playbook.bundle.js`, minified, with each source file in its own scope, in this order: `playbook-numbered.jsx`, `playbook-content-1.jsx` to the highest number, `playbook-content-feedback.jsx`, `playbook-app.jsx`. It also adds each page's title, description and photos for in-place switching.
2. It updates every page file's head and scripts:
   - Versioned links (`?v=<content hash>`), so browsers can cache the shared files for a year.
   - The colour theme and saved text size, applied before the first paint.
   - Font and script preloads.
3. It renders every page in a headless browser (`prerender.mjs`) and saves the result as that page's snapshot. This needs Chromium for Playwright; if it's missing, run `npx playwright-core install chromium`.

To preview the site locally, the way Netlify serves it, run `npm run serve` and open http://127.0.0.1:8080/.

Commit the source changes, the rebuilt bundle and the updated HTML pages together. To add a page, copy an existing page file, edit its head (title, description, canonical and so on), add the page to `src/`, and run the build.

## Fonts

Body text uses Outfit and headings use Nunito. Both are served from `assets/fonts/` under the SIL Open Font Licence (`assets/fonts/OFL-Outfit.txt` and `OFL-Nunito.txt`). They're set in `playbook.css` (`--font` and `--heading`).
