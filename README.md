# Untangle — website files

This repo is the master copy of untangleyouradhd.com. Netlify publishes the repo root as it is whenever `main` changes. Netlify doesn't run a build: the compiled files are committed.

## What's where

- `index.html` is the cover. Every other page is its own file (see `page-list.md`), so Netlify Analytics shows views per page. Each page file contains a pre-rendered copy of its content, which shows straight away while the script loads.
- `src/` holds the editable source (JSX). `playbook.bundle.js` is compiled from it. Don't edit the bundle by hand.
- `playbook.css` and `playbook-pages.css` hold the styles.
- `assets/` holds the photos and fonts. `vendor/` holds React.
- `tools/` holds the build script. It isn't part of the live site's code.
- `netlify.toml` sets caching, redirects and security headers.

## After changing anything in `src/`, `playbook.css` or `playbook-pages.css`

```
cd tools
npm install      # first time only
npm run build
```

The build does two things:

1. It compiles `src/` into `playbook.bundle.js`, minified, with each source file in its own scope, in this order: `playbook-numbered.jsx`, `playbook-content-1.jsx` to the highest number, `playbook-content-feedback.jsx`, `playbook-app.jsx`.
2. It updates every HTML page's head:
   - It links the bundle and both stylesheets with `?v=<content hash>`. Browsers cache those files for a year, so each change needs its new hash.
   - It sets the colour theme and the reader's saved text size before the first paint.
   - It preloads the self-hosted font.

Commit the source changes, the rebuilt bundle and the updated HTML pages together.

## Fonts

Atkinson Hyperlegible Next is served from `assets/fonts/` under the SIL Open Font Licence (`assets/fonts/OFL.txt`). `untangle-digits.woff2` supplies the numerals.
