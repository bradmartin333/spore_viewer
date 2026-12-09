# Changelog

All notable changes to spore viewer are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
The app uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html) from 1.1.0 on. Earlier changes predate version numbers, so they are headed by the date they went live and the pull request that shipped them.

## [Unreleased]

### Added

- A "detection settings" panel for blob detection: change the threshold, blur, dilation, size and roundness limits, and the width-line settings. Detection re-runs as you change them, and the settings are saved in the browser.
- A debug view for blob detection that shows the threshold mask or every outline found, with kept outlines in green and rejected ones in red, and a count of how many were rejected and why.
- A "spore description" panel listing possible species matches by spore size, Q and spore print color (shown as name and fit, e.g. "Peziza domiciliana 100%"), from a database of 535 species built from Wikipedia (`public/species.json`, CC BY-SA). It is loaded only when the panel is opened, and updates as you measure. The print color selector says clearly that it means the color of a spore deposit, not of spores under the microscope.
- A "contribute" button that opens a prefilled GitHub issue proposing your measurements for the species data, and a matching issue template.
- Markup: a "markup" button below the canvas toggles the markup tools. Draw lines, arrows, rectangles (Shift for a square) and circles, and add text, in any color; select, move, resize or delete them (Delete key or right-click); double-click text to edit it. The add image, add note and clear notes buttons are in the markup tools.
- A "lines" color picker for the spore measurement lines, saved in the browser.
- Double-click the canvas to fit the image and all markup into view.

### Changed

- "add image" adds any number of images (several can be picked at once) instead of a single second image. Each can be moved and resized (keeping its proportions) in markup mode. Markup is cleared when a new main image is opened.
- Toolbar items wrap instead of shrinking when the toolbar is full; the top toolbar always stays on one line. The color pickers are smaller.
- The blob detection debug view no longer shows (or counts) the outline of the whole image.

## [1.1.0] - 2026-12-08

### Added

- Unit tests (Vitest) for geometry, statistics and calibration files.
- GitHub Actions workflow that runs the tests and build on every push and pull request, and deploys to GitHub Pages from `main`.
- Touch support: one-finger drag pans, two-finger pinch zooms, tap places points.
- Labels and tooltips on all icon buttons and footer links, and an accessible label on the canvas.
- This changelog, and a version number in the footer that links to it.

### Changed

- The app is built with Vite and the code is split into ES modules under `src/`.
- OpenCV is loaded the first time "detect blobs" is clicked instead of at page load, so the page opens faster.
- The canvas size comes from the CSS variables instead of being hard-coded.
- The ELP camera calibrations moved from `test/elp_usaf_target/calibrations.json` to `calibrations/elp.json`.
- The README documents how to use the app, the calibration format, development and deployment.

### Removed

- The mobile-device warning, now that touch input works.
- The `tinyurl.com/sporeviewer` line from the data panel, debug logging and commented-out code.

### Fixed

- Choosing "no calibration" in the dropdown did not clear the active calibration.
- Uploading calibrations added duplicate entries to the dropdown and accepted entries without a valid `name` and `value`. Values written as numbers in quotes (e.g. `"2.5"`) are still accepted, and an empty file now clears all calibrations after asking.
- Corrupt saved calibrations or notes could stop the app from loading.
- Zooming used the deprecated `mousewheel`/`DOMMouseScroll` events instead of `wheel`; zoom now follows the scroll amount, so trackpads zoom smoothly, and stays within the 0.1x-10x limits.
- Images that fail to load now show a message.
- A spore could be saved with a width line that did not cross its length line.
- The first-visit welcome message disappeared on the first mouse move.
- Using the toolbar before the page finished loading caused an error.
- "detect blobs" could stay stuck on "loading opencv…" if OpenCV failed to start, and each run leaked a little memory.
- A hovering pen now previews the line being drawn, like a mouse.
- Stray `</i>` tags in the toolbar markup and a typo in the README.

### Security

- Vitest upgraded to 5.1.2 ([#19](https://github.com/bradmartin333/spore_viewer/pull/19), [#20](https://github.com/bradmartin333/spore_viewer/pull/20)), fixing advisories in Vitest, `@vitest/mocker` and `tinypool`. These are test-only tools and are not part of the deployed app.

Saved calibrations, notes and color settings from earlier versions carry over unchanged. Saved calibrations the app can't read are kept in storage rather than deleted.

## 2026-05-13

### Added

- GoatCounter page-view analytics.

## 2025-05-26 ([#16](https://github.com/bradmartin333/spore_viewer/pull/16))

### Added

- Calibrations for the ELP camera, measured from USAF target images.

### Changed

- README phases updated: phase 1 complete, phase 2 goals listed.

## 2025-05-11 ([#15](https://github.com/bradmartin333/spore_viewer/pull/15))

### Changed

- The page title shows the name of the open image.

### Fixed

- Opening the same image again now reloads it.

## 2025-04-22 ([#11](https://github.com/bradmartin333/spore_viewer/pull/11)-[#14](https://github.com/bradmartin333/spore_viewer/pull/14))

### Changed

- Layout and styling cleanup: consistent spacing and shadows, toolbar button sizing, canvas size from CSS variables, more transparent canvas labels.
- The help icon is highlighted on a first visit.

### Fixed

- Cancelling the second-image file picker now clears the second image.

## 2025-04-21 ([#5](https://github.com/bradmartin333/spore_viewer/pull/5)-[#10](https://github.com/bradmartin333/spore_viewer/pull/10))

### Added

- User notes, saved in the browser.
- A second, fixed image in the foreground of the canvas.
- Blob detection (OpenCV) that finds spores and measures them automatically ([#9](https://github.com/bradmartin333/spore_viewer/pull/9)).

### Changed

- Measurements and blob statistics use the active calibration.
- Zoom is limited to a sensible range.

## 2025-04-20 ([#2](https://github.com/bradmartin333/spore_viewer/pull/2)-[#4](https://github.com/bradmartin333/spore_viewer/pull/4))

### Added

- Scale mode: create calibrations from two points and a known distance, save them in the browser, pick the active one, and download/upload them as JSON.
- Dynamic scale bar, with its color and the canvas background color saved in the browser.
- Data panel with spore length, width and Q statistics ([#3](https://github.com/bradmartin333/spore_viewer/pull/3)).
- "Sticky orthogonal" spore measuring, measurement labels next to each spore, right-click actions to clear drawings, footer links and the start image.

## 2025-04-04 ([#1](https://github.com/bradmartin333/spore_viewer/pull/1))

### Added

- First web version: open an image in a pan/zoom canvas, draw points, and switch between spore and scale modes.

[Unreleased]: https://github.com/bradmartin333/spore_viewer/compare/v1.1.0...HEAD
[1.1.0]: https://github.com/bradmartin333/spore_viewer/releases/tag/v1.1.0
