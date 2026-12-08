# Phase 2: blob detection tuning, image markup, spore naming/metadata

## Status (2026-12-08)

- [x] PR 1: detection tuning (`2732976`, fixes `5e9b3b4`, `a8f5bf3`)
- [x] PR 2: markup (`7f67743`)
- [x] PR 3: description, species data, contributions (`bcc3873`, `44572da`)
- [ ] Release 1.2.0 (rename `## [Unreleased]`, bump package.json)
- [ ] Update the wiki

## Context
README "phase 2" lists three goals that are still open: (a) image markup (any number of overlay images anywhere, circle/square/line shapes), (b) letting users tune and debug blob detection, and (c) automatic naming/metadata from a database of spore colors, sizes and shapes, with user contributions. v1.1.0 split the app into ES modules with Vitest and CI, so each goal can now ship as its own PR from `develop`, with pure logic in testable modules.

Decisions made with the user:
- Do all three.
- Always generate a description and metadata. Species matching is an optional panel that shows only when there are candidates.
- Contributions go through a prefilled GitHub issue. There is no backend.
- Markup lasts for the session only, like blobs today.
- The reference database is seeded by scraping online sources. The plan uses Wikipedia because its CC BY-SA license allows reuse with attribution.

This plan is tracked in the repo as `PHASE2_PLAN.md`. Its items are checked off as each PR lands.

Order: **PR 1 detection tuning → PR 2 markup → PR 3 naming/database.** The order runs from smallest to largest. Each PR adds an `## [Unreleased]` changelog section, and the last one cuts **1.2.0**. That release bumps `package.json`, which `test/version.test.js` checks.

---

## PR 1: Blob detection tuning and debugging (`src/detect.js`)

**Refactor detect.js** so the OpenCV pipeline returns its results instead of writing `blobs` directly:
- Add a pure `normalizeDetectParams(p)` that merges the input with `DETECT_DEFAULTS` and clamps each value to a range. It forces `blurKernel` to be odd and ≥1, keeps the area fractions in 0–1 with min ≤ max, and so on.
- Add a pure `classifyContour({area, circularity}, imageArea, params)`. It returns `null` when the contour is accepted, or a reason: `'too small' | 'too large' | 'not round'`.
- `runDetection(params)` returns `{ blobs, contours: [{pts, accepted, reason}], mask }`. `mask` is a canvas holding the thresholded and dilated image, made with `cv.imshow` before contours are found. `detectBlobs(params)` keeps its current signature: it calls `runDetection`, replaces `blobs` and stores the debug data.
- Move `findLongestChord` and `contourToBlob` unchanged, except to export them for tests. They already work on plain arrays.

**State/storage**
- In `state.js`, add `detectDebug = { mask: null, contours: [], view: 'none' }`.
- In `storage.js`, add a new `KEYS.detectParams` entry and `getDetectParams()`/`setDetectParams()`, read through `readStoredJSON` and `normalizeDetectParams`. Leave the existing keys unchanged.

**UI** (`index.html`, a new `src/detectPanel.js`, `main.css`)
- Add a `<details id="detectPanel">` "detection settings" panel under the bottom toolbar. It has one labelled `range` + `number` input per parameter (perpendicular tolerance is shown in degrees), plus "reset to defaults" and "auto re-run" (checked by default).
- With auto re-run on, any change re-runs detection after a ~250 ms debounce once OpenCV is loaded.
- A "debug view" select offers `none` / `threshold mask` / `contours`. With `contours`, accepted contours are drawn green and rejected ones red.
- A summary line shows the counts, e.g. "12 found · rejected: 40 too small, 3 not round".
- `render.js` gains `drawDetectDebug()`, called right after the base image is drawn. The mask is drawn at `globalAlpha 0.5`, and contours are drawn as polylines with the screen-constant stroke helper `strokeLine` (generalize it to take a polyline).
- Clear the debug data whenever a new base image loads (`ui.js` `baseImage.onload`).

**Tests**: add `test/detect.test.js` covering `normalizeDetectParams`, `classifyContour`, `findLongestChord` and `contourToBlob` on synthetic contours (a rectangle and an ellipse). `detect.js` reads `state.js`, which touches `document`, so the pure functions move to `src/detectCore.js` and the tests import from there.

---

## PR 2: Image markup

**State** (`src/state.js`)
- Replace `pinnedImage` with `overlays = []`, where each item is `{ img, x, y, w, h }` in base-image coordinates.
- Add `shapes = []`, where each item is `{ type: 'line'|'rect'|'circle', x1, y1, x2, y2, color }`. For a circle, (x1,y1) is the center and (x2,y2) is a point on the rim.
- Generalize `state.calibrationMode` to `state.mode: 'spore'|'scale'|'markup'`, plus `state.markupTool: 'select'|'line'|'rect'|'circle'` and `state.selected` (the selected item or null). `calibrationMode` is read in render.js, interaction.js and ui.js; change it in all three.

**Pure module `src/markup.js`** (unit-tested):
- `hitTest(items, pt, tolerance)` returns the topmost item under the point. It checks distance to the line for lines, distance to the edge or inside for rects and circles, and inside the bounds for images.
- `handleAt(item, pt, tol)` finds the resize handle at the corners. `moveItem(item, dx, dy)` moves an item. `resizeItem(item, handle, pt, {keepAspect})` resizes it, with images always keeping their aspect ratio.
- `shapeFromDrag(tool, start, end, {square})`: holding Shift (or the "square" tool) constrains a rect to a square.
- `defaultOverlayPlacement(base, img, index)` keeps today's placement for the first overlay (30% of the base width, at x = 0.3·W and y = 0.85·H) and cascades later ones by an offset.

**UI**
- Add a third mode button, "markup mode", next to spore and scale mode in `index.html` and `setMode()` in `ui.js`.
- A markup tool group (select / line / square / circle, a color input, delete) is visible only in markup mode. Its buttons get aria-labels and Font Awesome icons, matching the existing buttons.
- "add image" adds overlays instead of replacing one: `secondaryImageInput` gets `multiple`, and each file is appended. Cancelling the picker no longer clears anything; images are removed with delete.
- Loading a new base image clears `overlays` and `shapes` along with the blobs.

**Interaction** (`src/interaction.js`)
- In markup mode with a drawing tool, a one-pointer drag creates the shape, with a live preview, instead of panning. A pinch still zooms, and a two-finger move pans. A tiny drag (below 4 px) is ignored.
- With the select tool, pointerdown on an item selects it. Dragging moves the item, dragging a corner handle resizes it, and dragging empty space pans as today.
- Delete/Backspace or a right-click removes the selected or clicked item. The spore-mode click and right-click logic stays as it is, gated by `state.mode`.

**Render** (`src/render.js`): draw in this order: base image, detect debug, overlays, shapes, blobs, pending lines, points, selection handles, scale bar, data panel. Shapes use screen-constant 2 px strokes.

**Tests**: add `test/markup.test.js` for hit testing, move, resize with aspect lock, the square constraint and overlay placement.

---

## PR 3: Spore description, species database, metadata export, contributions

**Pure module `src/describe.js`** (unit-tested):
- `qClass(q)` returns the standard Bas (1969) shape terms: globose <1.05, subglobose 1.05–1.15, broadly ellipsoid 1.15–1.3, ellipsoid 1.3–1.6, oblong 1.6–2.0, cylindrical ≥2.0.
- `summarize(blobs, pxPerMicron)` returns per-spore L, W and Q, the min/max/mean of each, and n. It reuses `stats()` from `src/stats.js`.
- `describe(summary, {color})` returns the conventional string, e.g. `"(7.9) 8.4–9.6 (10.1) × 5.0–6.3 µm, Q = 1.45–1.70 (Qm = 1.58), ellipsoid, n = 12; print brown"`. Without a calibration it uses px and leaves out the shape class.
- `matchSpecies(summary, db, {color})` scores each species by how much the measured mean L/W/Q falls within its ranges (partial credit by normalized distance outside the range), with a color filter or penalty. It returns the top 10 with scores.
- `exportFilename(imageName, summary)` returns something like `mysample_9.0x5.6um_Q1.6`.

**Database**
- Store it in `public/species.json`. The app fetches it lazily the first time the description panel opens, so it stays out of the bundle; this follows the OpenCV lazy-load pattern.
- Schema: `{ schemaVersion, generated, license: "CC BY-SA 4.0", species: [{ name, lengthMin, lengthMax, widthMin, widthMax, qMin?, qMax?, printColor: [...], shape?, source, license }] }`.
- `src/speciesDb.js` provides `validateEntry()`, used by both the loader and the tests. A test validates every shipped entry.
- **Scraper**: `scripts/scrape-species.mjs` runs on Node 20 with global `fetch`. It is run by hand and not in CI. It uses the MediaWiki API:
  1. `list=embeddedin&eititle=Template:Mycomorphbox` lists fungus articles that have the mycological characteristics box. Page through all of them.
  2. For each batch, `prop=revisions&rvprop=content` reads `sporePrintColor` (and `capShape` and similar) from the mycomorphbox wikitext, and `prop=extracts&explaintext` gets the article text.
  3. `parseSporeDimensions(text)` lives in `scripts/lib/parseSpores.js` and is unit-tested on real sentence forms: "7–9 by 4–5 µm", "7–9 × 4–5 μm", "(6–)7–9 x 4–5 micrometres", and µ/μ variants. It keeps only the sentence that mentions spores and skips text about basidia or cystidia.
  4. Write `public/species.json`, keeping only entries that have dimensions, each with its article URL as `source`.
  - The script uses a generic User-Agent (`spore-viewer-data-script`), batches of 50 titles, and a polite delay between requests.
  - The README gets a "species data" section on attribution, the license and how to re-run the script.

**UI** (a new `src/describePanel.js` and `index.html`)
- Add a `<details id="describePanel">` "description" panel. It holds a spore print color select, filled from the colors found in the database plus "unknown".
- The live description text updates whenever blobs or the calibration change (on redraw).
- The "candidates" list is shown only when the image is calibrated and there are matches. Each candidate is a species name linking to its source, with a score.
- Buttons:
  - **copy description** (`navigator.clipboard`).
  - **export metadata**: downloads `<name>.json`, with the image name, calibration, per-spore measurements, summary, description, color and timestamp, and `<name>.csv` with one row per spore. It reuses the Blob/anchor download in `ui.js`, moved into a small `downloadFile()` helper.
  - **save image**: `canvas.toBlob` to PNG, named with `exportFilename`. It replaces "save screenshot" by right-click.
  - **contribute**: prompts for a species name, then opens `https://github.com/bradmartin333/spore_viewer/issues/new?labels=species-data&title=…&body=…`. The body holds a fenced JSON entry in the database schema plus the description. The URL is kept under ~6 KB; there is a summary only and no image.
- Add a `.github/ISSUE_TEMPLATE/species-data.md` so issues opened by hand use the same format.

**Tests**: add `test/describe.test.js` (qClass boundaries, summarize, the describe string, match ranking, filename sanitizing), `test/parseSpores.test.js` and `test/speciesDb.test.js` (validates `public/species.json`).

---

## Docs / release (in each PR, plus the final one)
- Check off the README phase 2 items. Update "using the app" for markup mode, detection settings and the description panel, and update the module list in "development".
- Add a CHANGELOG entry per PR under `## [Unreleased]`. The last PR renames it to `## [1.2.0] - <date>`, bumps `package.json` to 1.2.0 and updates the compare links.
- Note that the wiki needs updating; it is out of repo.

## Verification
- `npm test` must pass after each PR, including the new unit tests and the version test.
- `npm run build` must succeed. `dist/` must contain `species.json` and still load `opencv.js` lazily.
- Manual check in `npm run dev` with the `test/spores/*.png` images and `calibrations/elp.json`:
  - **PR 1**: move the threshold and min-circularity sliders and confirm the blob count and the mask/contour overlays update. Reload and confirm the parameters persisted. Reset to defaults and confirm detection matches the current output.
  - **PR 2**: add three images and confirm they cascade. Move, resize and delete each one. Draw a line, a square and a circle at different zoom levels; strokes should keep the same width on screen. Confirm pinch and pan still work on touch, that spore mode measuring and calibration are unchanged, and that opening a new image clears the markup.
  - **PR 3**: calibrate, measure about 5 spores and confirm the description string and Q class. Pick a print color and confirm the candidates update. Export JSON/CSV and PNG and check the filenames. Confirm "contribute" opens a prefilled issue, but don't submit it.
- Run `node scripts/scrape-species.mjs` once, check a sample of entries against their Wikipedia articles, and commit the output.

---

## Handoff notes (2026-12-08)

Everything from phase 2 is pushed to `develop` (up to `98bdec5`). All 119 tests pass, `npm run build` succeeds, and each feature was checked in headless Edge with simulated clicks.

### What shipped

- **Detection settings:** a panel with a slider and number box for each detection setting, saved in the browser. Detection re-runs automatically (250 ms after the last change). The debug view shows either the threshold mask or every outline found, green if kept and red if rejected, with a count of rejections by reason. Pure logic is in `src/detectCore.js`; the panel is `src/detectPanel.js`.
- **Markup mode:** "add image" adds any number of overlay images (you can pick several at once). You can draw lines, rectangles (Shift for a square), squares and circles. With the select tool you can move or resize items; Delete/Backspace or right-click removes them. Images keep their proportions when resized. Geometry is in `src/markup.js`. `state.calibrationMode` became `state.mode` (`'spore' | 'scale' | 'markup'`).
- **Spore description panel:**
  - **Description:** the standard description that updates as you measure, e.g. `10.5–10.9 × 6.6 µm, Q = 1.59–1.66, Qm = 1.63, oblong, n = 4`. You can add the spore print color from a dropdown.
  - **Possible species:** with a calibration selected, it lists the closest species, each linking to its Wikipedia article. Equal fits are ordered by closeness to the middle of each species' range.
  - **Exports:** "export data" downloads JSON and CSV, and "save image" downloads a PNG, both named after the image and the average spore size.
  - **Contribute:** opens a prefilled GitHub issue with the `species-data` label. There is also `.github/ISSUE_TEMPLATE/species-data.md` for adding entries by hand.
  - Code: `src/describe.js`, `src/describePanel.js`, `src/speciesDb.js`, `src/download.js`.
- **Species data:** `public/species.json` holds 535 species taken from 1,871 English Wikipedia articles that have a "mycological characteristics" box (CC BY-SA, each entry links its source article). Rebuild it with `node scripts/scrape-species.mjs`, or add `--limit 100` for a quick trial. The parsers are in `scripts/lib/parseSpores.js`.

### Things to check

- **Species data accuracy:** the spore sizes are read automatically from article text and are mostly right, but some look wrong. For example, *Psilocybe aztecorum* came out at 6–7.5 × 6–7 µm, which looks too round. Spot-check entries against their articles. Matches are suggestions, not an identification; the README says the same.
- **Departures from the plan:**
  - Overlay images and shapes share one list (`markupItems`), so they stack in the order they were added. There are not separate lists for images and shapes.
  - Each added overlay is offset up and to the right of the last one rather than downward, so it stays on the image.
- **Not tested on real hardware:** pinch-zooming and panning in markup mode on a touch screen, and the actual file downloads (JSON/CSV/PNG) in a desktop browser.
- **Contribute label:** the `species-data` label must exist in the GitHub repo, or GitHub drops it from prefilled issues.

### Still open

- [ ] Release 1.2.0: rename `## [Unreleased]` in CHANGELOG.md to `## [1.2.0] - <date>`, bump `package.json`, and update the compare links at the bottom.
- [ ] Update the wiki for markup mode, detection settings and the description panel.
- [ ] Open a pull request from `develop` to `main` (merging deploys to GitHub Pages).
- [ ] Create the `species-data` label on GitHub.
