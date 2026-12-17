# .txt

One plain-text document for whatever’s on your mind. Writing something down creates no obligation to sort it, return to it, or do anything about it.

Open the app and type. The check means the document is saved on this device. The More (•••) button opens import, export, and installation.

## Storage and privacy

**Clearing browser data may delete the entire document. Export a .txt file for a portable backup.** Keep the downloaded file somewhere you trust. There is no server copy, account recovery, or version history.

- The document belongs to a browser profile and origin. Private browsing, low disk space, browser eviction, profile removal, and some app removals can erase data. A different browser, device, port, or domain may show a blank document. Export from localhost before moving to dottxt.app.
- Text stays in IndexedDB. There are no analytics, external fonts, remote APIs, or synchronization. The host receives ordinary requests for static files and updates. Browser extensions, keyboards, and device backups are outside the app’s control. Storage is not separately encrypted.
- Wait for the check before closing. A crash or forced quit can lose edits still in progress. If saving fails, export before leaving. If another tab saved first, export any unsaved text and reload to read the stored copy.
- **Import file** reads nonblank UTF-8 `.txt` and `.md` files locally and rejects NUL characters. Markdown stays plain text, with no rendering, formatting, or syntax highlighting. It normalizes line endings to LF. Cancel leaves the document intact. Confirming replaces the whole document, so export a backup first. **Export .txt** always downloads a UTF-8 `.txt` file containing the current editor contents, including any unsaved edits.

## Architecture

The static site lives in public/. A native textarea handles plain text and scrolling. CSS follows the system appearance. The More button uses a native popover and import uses a modal dialog. Use a recent browser with these features.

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

Keep [secondrealm/dot-txt](https://github.com/secondrealm/dot-txt) private. Wait for explicit prototype approval before connecting Vercel or publishing.

1. Import the private repository in Vercel. Choose Other, no build command, and public as the output directory. No environment variables or backend are needed.
2. Review the preview on desktop and mobile. Each preview origin has separate storage. Use sample text.
3. After production approval, use main as the production branch, add dottxt.app in Domains, apply the DNS records Vercel provides and verify HTTPS. Check installation and offline relaunch at [dottxt.app](https://dottxt.app).

## Icons

The green check means saved locally, gray lines mean saving, and a red exclamation mark indicates an error. The status region announces failures and longer saves. Run `node icons.js` to regenerate the standalone SVG, 16 and 32 px favicons, 180 px Apple touch icon, and 192 and 512 px standard and maskable icons from the header outline.
