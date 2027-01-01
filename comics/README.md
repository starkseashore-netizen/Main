# Longbox comic reader

A phone app for keeping and reading your own comics. It is a web app you install from
the browser, so it runs on iPhone and Android, opens without a connection, and needs no
app store.

- **Adds** `.cbz`, `.cbr`, `.pdf`, or a set of images picked together as one issue.
- **Stores** every issue on the device and groups them by series. Nothing is uploaded.
- **The box:** covers stand in a long box. Pull one toward you to flick to the next, or slide along the
  coloured spines. The app takes its colour from the comic in front. The grid button shows shop shelves with search.
- **Page view:** swipe or tap the sides, pinch to zoom, double tap a panel to zoom to it.
- **Panel view:** moves from panel to panel. Panels are found automatically, and the button
  at the top right of the reader lets you move, add, delete or reorder them.
- Remembers your place in each issue, offers the next issue at the end, and can read right to left.

## Installing it

Host this folder on any `https` address (GitHub Pages works), then open that address on the phone:

- **iPhone:** Safari, Share, Add to Home Screen. Add comics after installing, because the
  installed app keeps its own library.
- **Android:** Chrome menu, Install app.

Comics are not backed up, so keep the original files. Deleting the app deletes its library.

## Working on it

There is no build step. Run `npx serve comics` from the repository root and open the address it prints.

| File | What it does |
| --- | --- |
| `js/app.js` | Library, shelves, search, details, settings |
| `js/box.js` | The box of covers and the spines below it |
| `js/tint.js` | Takes a colour from a cover, draws the halftone |
| `js/reader.js` | Reading screen, touch, page and panel views |
| `js/panels.js` | Finds panels and their reading order |
| `js/editor.js` | Correcting panels by hand |
| `js/import.js`, `js/zip.js`, `js/rar-worker.js` | Opening comic files |
| `js/db.js` | On-device storage |
| `sw.js` | Offline copy of the app. **Raise `VERSION` whenever any app file changes.** |
| `tools/make-sample.mjs` | Draws the sample comics and the icons |

Third-party code and fonts are listed in `vendor/NOTICES.md`.
