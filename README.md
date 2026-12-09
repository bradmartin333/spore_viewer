# Spore Viewer

Tooling for fungal microscopy.

## Using the app

Open the page, then:

- **Open image** (image icon) to load a micrograph. Scroll or pinch to zoom, drag to pan, and double-click to fit the image and all markup into view.
- **Spore mode**: click four points per spore (long axis, then the width) to measure it; right-click removes a spore.
- **Scale mode**: click the two ends of a known distance (e.g. a USAF target), then enter its true length in µm and a name to save a calibration.
- Pick a calibration from the dropdown to see measurements in µm.
- **Markup** (button below the canvas) toggles the markup tools: draw lines, arrows, rectangles (hold Shift for a square) and circles, and add text (double-click text to edit it). With the move tool, drag items to move them, drag their handles to resize, and press Delete or right-click to remove them. The image button places extra images (e.g. a photo of the fruiting body) that you can move and resize the same way, and the note buttons add notes to the data panel or clear them.
- The **canvas**, **bar** and **lines** swatches set the background, scale bar/text and measurement line colors.
- **Detect blobs** measures spores automatically. Open **detection settings** below the toolbar to tune it, and use its debug view to see the threshold mask or which outlines were kept and why others were rejected.
- **Spore description** (panel below the toolbar): with a calibration it lists species whose published spore size fits your measurements, with how well each fits. Pick the spore *print* color (the color of a spore deposit on paper, not of spores under the microscope) to narrow the matches. **Contribute** opens a prefilled GitHub issue proposing your measurements for the species data.

See the [wiki](https://github.com/bradmartin333/spore_viewer/wiki) for details. Calibrations, notes and colors are stored in your browser's local storage.

### Calibrations

Calibrations are JSON arrays of `{ "name": string, "value": number }`, where `value` is pixels per micrometer. Use the download/upload buttons to move them between browsers.

`calibrations/elp.json` holds calibrations for the ELP camera (4x–60x objectives, i.e. 40x–600x total magnification). Upload it to start from those. The USAF target images they were measured from are in `test/elp_usaf_target/`.

## Development

Requires Node.js 20 or newer.

```sh
npm install
npm run dev      # dev server with hot reload
npm test         # unit tests (Vitest)
npm run build    # production build into dist/
npm run preview  # serve dist/ locally
```

Source is in `src/` as ES modules (`state`, `storage`, `geometry`, `stats`, `render`, `interaction`, `detect`, `detectCore`, `detectPanel`, `markup`, `describe`, `describePanel`, `speciesDb`, `download`, `ui`). OpenCV (`public/opencv.js`) is only loaded the first time "detect blobs" is clicked.

### Species data

`public/species.json` lists spore sizes and spore print colors taken from English Wikipedia articles that have a "Mycological characteristics" box. It is loaded the first time the spore description panel is opened. Wikipedia text is licensed [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), and each entry links the article it came from. To rebuild it (takes a few minutes, not run in CI):

```sh
node scripts/scrape-species.mjs            # or --limit 100 for a quick trial
```

Matches are a starting point, not an identification: they use only spore size, Q and print color, and the sizes are parsed automatically from article text.

Contributions arrive as `species-data` issues (from the app's **contribute** button or the issue template); merge an accepted entry by adding it to `species.json` with a `source`.

### Deployment

`.github/workflows/deploy.yml` runs the tests and build on every push and pull request, and deploys `dist/` to GitHub Pages when `main` is updated. In the repository settings, Pages > Source must be set to **GitHub Actions**.

Changes are recorded in [CHANGELOG.md](CHANGELOG.md). To release, add a `## [x.y.z] - date` section there and set the same `version` in `package.json` (a test checks they match); the footer shows that version.
