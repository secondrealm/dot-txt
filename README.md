# dotTXT

The dead-simple text editor. One document. Plain text. No BS.

[Open dotTXT](https://dottxt.app) and start typing. Delete the welcome text, jot down a thought, paste a link, or draft a letter. Come back in the same browser and pick up where you left off.

## Where your writing lives

dotTXT saves as you type. The check mark means your changes are saved in this browser. Once the app has loaded and cached its files, you can close it and reopen it offline.

**Clearing browser data can erase your document.** For a backup, open **•••** and choose **Export .txt** or **Export .md**. Keep the file somewhere you trust.

Your writing stays on your device. There’s no account, sync, server copy, or version history. Each browser profile and web address has its own document. To move your writing to another browser or device, export it first.

## Working with files

- **Import file** opens a UTF-8 `.txt` or `.md` file. You can export a backup before confirming. Import replaces the entire document.
- **Export .txt** and **Export .md** download the text in the editor, including unsaved edits. Markdown stays plain text.
- **Install dotTXT** puts the app on your device for quick access. On iPhone or iPad, use **Share → Add to Home Screen** in Safari.

If a save fails, **export before reloading**. Another tab may have saved a newer copy. Reload to see it, then bring over any edits you want to keep.

## Run locally

Use Node.js 22 or later. The browser tests also need Google Chrome.

```sh
npm ci
npm run dev
```

Open [localhost:4173](http://localhost:4173). Run `npm test` in a second terminal.

See the [maintenance guide](MAINTAINING.md) for storage, offline caching, tests, and deployment.

dotTXT is open source under the [MIT License](LICENSE). Created by [Eric Rhodes](https://secondrealm.github.io/).
