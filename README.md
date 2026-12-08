# spore viewer

tooling for fungal microscopy

## using the app

Open the page, then:

- **open image** (image icon) to load a micrograph, scroll or pinch to zoom, drag to pan
- **spore mode**: click four points per spore (long axis, then the width) to measure it; right-click removes a spore
- **scale mode**: click the two ends of a known distance (e.g. a USAF target), enter its true length in µm and a name to save a calibration
- pick a calibration from the dropdown to see measurements in µm
- **markup mode**: draw lines, rectangles (hold Shift for a square), squares and circles; with the arrow tool, drag items to move them, drag their handles to resize, and press Delete or right-click to remove them. **add image** places extra images (e.g. a photo of the fruiting body) that you can move and resize the same way
- **detect blobs** measures spores automatically; open **detection settings** below the toolbar to tune it, and use its debug view to see the threshold mask or which outlines were kept and why others were rejected

See the [wiki](https://github.com/bradmartin333/spore_viewer/wiki) for details. Calibrations, notes and colors are stored in your browser's local storage.

### calibrations

Calibrations are JSON arrays of `{ "name": string, "value": number }`, where `value` is pixels per micrometer. Use the download/upload buttons to move them between browsers.

`calibrations/elp.json` holds calibrations for the ELP camera (4x-60x objectives, i.e. the 40x-600x total magnifications); upload it to start from those. The USAF target images they were measured from are in `test/elp_usaf_target/`.

## development

Requires Node.js 20 or newer.

```sh
npm install
npm run dev      # dev server with hot reload
npm test         # unit tests (Vitest)
npm run build    # production build into dist/
npm run preview  # serve dist/ locally
```

Source is in `src/` as ES modules (`state`, `storage`, `geometry`, `stats`, `render`, `interaction`, `detect`, `detectCore`, `detectPanel`, `markup`, `ui`). OpenCV (`public/opencv.js`) is only loaded the first time "detect blobs" is clicked.

### deployment

`.github/workflows/deploy.yml` runs the tests and build on every push and pull request, and deploys `dist/` to GitHub Pages when `main` is updated. In the repository settings, Pages > Source must be set to **GitHub Actions**.

Changes are recorded in [CHANGELOG.md](CHANGELOG.md). To release, add a `## [x.y.z] - date` section there and set the same `version` in `package.json` (a test checks they match); the footer shows that version.

## phase 1

- [x] open images in pan/zoom canvas
- [x] draw on canvas
- [x] allow for user to set canvas background color
- [x] spore mode
    - [x] save screenshot of canvas
    - [x] allow for "sticky orthogonal" measuring of spores
    - [x] scale bar
    - [x] show spore measurements near the blob
    - [x] populate data table with standard measurements
    - [x] custom text entry area
- [x] scale mode
    - [x] USAF target calibration (UI for AB point with calibrated distance)
    - [x] select from loaded calibrations
    - [x] save/load calibrations to/from local storage
    - [x] allow save/load of calibrations as JSON to local disk
- [x] allow user to add a second, fixed image to the foreground
- [x] add development button for detecting blobs
- [x] write wiki documentation

## maintenance

- [x] fix calibration dropdown, upload and storage bugs
- [x] build with Vite, split the code into ES modules
- [x] unit tests and CI with automatic GitHub Pages deploys
- [x] load OpenCV only when blob detection is used
- [x] touch input and accessible labels
- [x] changelog

## phase 2

- [x] image markup
    - [x] any number of additional images with any placement
    - [x] basic drawing elements (circle, square, line)
- [x] allow user fine tuning and debugging of blob detection
- [ ] automatic naming and metadata generation
    - [ ] add database of colors, sizes and shapes
    - [ ] allow for user contributions
