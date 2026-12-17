# Maintaining dotTXT

The app is a static site in `public/` with no build step or runtime dependencies. A native textarea handles editing and scrolling. CSS follows the system appearance.

## Protect the document

- `store.js` creates the welcome text only when it creates the IndexedDB database. Preserve existing documents, including empty ones, across updates.
- `app.js` starts a write on input and combines subsequent edits while a write is pending. A crash can lose pending edits. Only transaction completion signals success.
- `store.js` checks the revision and replaces the record in one read/write transaction. This prevents a stale tab from overwriting newer text. A failed initial read leaves the editor locked.
- Import rejects blank files and NUL characters and normalizes line endings to LF. Both exports preserve the editor’s whitespace and line breaks as UTF-8. The pre-import backup uses `.txt`.

Storage is scoped to the browser profile and origin, including the port. Private browsing, storage eviction, profile removal, and app removal can erase data. Export before switching between localhost, previews, and production.

The host receives requests for static files and updates. The app uses no analytics, external fonts, or remote APIs. It adds no separate encryption. Extensions, keyboards, and device backups are outside its control.

## Update the offline app

**Increment the cache version in `public/sw.js` whenever a cached file changes.** Keep the asset list current. The service worker caches the app shell only. Close all open app windows and tabs to let a waiting worker activate.

`public/app.webmanifest` defines the standalone app. After editing `public/favicon.svg`, run `node icons.js` to regenerate the raster icons. The SVG follows the system theme. Raster favicons use the darker green on transparency. Installed app icons, including Apple touch and maskable icons, use the same green dot (`#237940`) on an opaque dark background (`#191919`).

## Test and deploy

1. Follow the [local setup](README.md#run-locally) and run `npm test`. Playwright uses a temporary Chrome profile and a separate port. Tests cover offline restarts, editing, file transfers, conflicting tabs, responsive layouts, themes, installation, and launch.
2. Keep the repository private. Vercel publishes `public/` from `main` using the Other preset, with no build command or environment variables.
3. Check [dottxt.app](https://dottxt.app) over HTTPS in a fresh test profile. Install from Safari on iOS or Chrome on Android. Reopen offline, type, close, reopen, and compare an export with the original text. Check the keyboard, scrolling, and both system themes.
