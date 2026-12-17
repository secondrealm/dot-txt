# dotTXT

One plain-text document for whatever’s on your mind. Writing something down creates no obligation to sort it, return to it, or do anything about it.

Open the app and type. The check means the document is saved on this device. The More (•••) button opens import, export, installation, and About.

## Storage and privacy

**Clearing browser data may delete the entire document. Export a .txt or .md file for a portable backup.** Keep the downloaded file somewhere you trust. There is no server copy, account recovery, or version history.

- The document belongs to a browser profile and origin. Private browsing, low disk space, browser eviction, profile removal, and some app removals can erase data. A different browser, device, port, or domain may show a blank document. Export from localhost before moving to dottxt.app.
- Text stays in IndexedDB. There are no analytics, external fonts, remote APIs, or synchronization. The host receives ordinary requests for static files and updates. Browser extensions, keyboards, and device backups are outside the app’s control. Storage is not separately encrypted.
- Wait for the check before closing. A crash or forced quit can lose edits still in progress. If saving fails, export before leaving. If another tab saved first, export any unsaved text and reload to read the stored copy.
- **Import file** reads nonblank UTF-8 `.txt` and `.md` files locally and rejects NUL characters. Markdown stays plain text, with no rendering, formatting, or syntax highlighting. It normalizes line endings to LF. Cancel leaves the document intact. Confirming replaces the whole document, so export a backup first.
- **Export .txt** downloads `document.txt` as `text/plain`. **Export .md** downloads `document.md` as `text/markdown`. Both save the current editor text as UTF-8, preserving whitespace, line breaks, and unsaved edits. The backup option before import still uses `.txt`.

## Architecture

The static site lives in public/. A native textarea handles plain text and scrolling. CSS follows the system appearance. The More button opens a floating dropdown on desktop and expands a full-width menu below the header on narrow screens. Close it with × or Escape. Import uses a modal dialog. Use a recent browser with these features.

app.js starts a write on input and coalesces edits while a write is pending. store.js compares the loaded revision and replaces one record inside a single IndexedDB read/write transaction. Only transaction completion signals success. A failed initial read leaves editing disabled to protect the previous document.

app.webmanifest describes the standalone app. After the first successful online load, sw.js serves the cached shell offline. It never caches document text. **Increment the cache version in sw.js whenever a shell file changes** and keep its asset list current. Close all open app windows to allow a waiting worker to activate.

## Local development

Use Node.js 22+ and Google Chrome for tests. There is no frontend build or runtime package dependency.

```sh
npm ci
npm run dev
```

Open [localhost](http://localhost:4173). Run `npm test` in another terminal. Playwright uses a separate port and temporary Chrome profile. Tests cover typing, browser restart offline, offline edits, safe replacement, export, stale tabs, responsive widths, appearance changes and Chrome PWA installation and launch.

For device review, use a secure origin. On iPhone or iPad use Safari’s Share menu and Add to Home Screen. On Android use Chrome’s install option. Reopen from the icon while offline, type, close and reopen, then export and compare the file. Check the keyboard, scrolling, and system light and dark settings.

## Deployment

Keep [secondrealm/dot-txt](https://github.com/secondrealm/dot-txt) private. Run `npm test` before releasing. Vercel serves the static files in `public` with the Other preset, no build step and no environment variables. The production branch is `main`. Verify HTTPS, installation and offline relaunch at [dottxt.app](https://dottxt.app). Localhost and preview origins have separate storage.

## Icons

Run `node icons.js` to regenerate the raster icons from `public/favicon.svg`. The SVG favicon is a single green dot on transparency, using `#237940` in light mode and `#78bd8b` in dark mode. Raster icons use the darker green. Apple touch and maskable icons have an opaque off-white background. PNG and ICO favicons cover 16, 32 and 48 px, Apple touch icons cover 152, 167 and 180 px, and standard and maskable installation icons cover 192 and 512 px. The header retains its separate notepad save indicator.

New documents start with editable dotTXT welcome text. Existing documents, including empty ones and previous welcome messages, are never rewritten during an update.
