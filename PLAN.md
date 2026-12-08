# Working plan (temporary)

_Delete this file in the final commit once the work is merged._


## Context
Static vanilla-JS microscopy measuring app (main.js 1429 lines, no build, no tests, vendored 8.6MB opencv.js). One live user in Spain, so saved data must survive: keep localStorage keys (`visited`, `canvasColor`, `barColor`, `activeCalibration`, `calibrations`, `notes`) and the calibration JSON format `[{name, value}]` (px/µm). Scope chosen: bug fixes & cleanup, structure & tests, Phase 2 goals. Spanish localization is out of scope. Full refactor with a bundler (Vite), one commit per step, on `develop` (no worktrees; `git checkout develop`, merge to `main` via PR as before).

## Steps (each = its own commit)
- [x] 1. **Switch to `develop`**, sync with main. First commit: write this plan into the repo as `PLAN.md` (temporary working README; tick off steps as they land; delete it in the final commit once the work is merged).
- [x] 2. **Bug fixes** (main.js): calibration change handler compares to `'0'` but option value is `""` (:595); upload (:1112-1121) leaves stale dropdown options and doesn't validate `name`/`value`; guard `JSON.parse(localStorage…)` (:295, :566); `wheel` replaces `DOMMouseScroll`/`mousewheel` (:741); user-visible feedback in image `onerror` handlers (:1405-1417); stray `</i>` in index.html:29-35; README "cirlce" typo.
- [x] 3. **Dead code removal**: remove the `tinyurl.com/sporeviewer` branding line from the data panel string (main.js:319); console.logs (:761, :775, :887), commented debug block (:1292-1305), shadowed `distance`/`points` in detector.
- [x] 4. **Introduce Vite** (`package.json`, `vite.config.js` with `base` for GitHub Pages, Vitest). Move opencv.js to `public/` (lazy-load on first "detect blobs" click instead of at page load). Add GitHub Actions workflow: test + build + deploy Pages. Confirm current Pages source setting with user before enabling.
- [x] 5. **Split main.js into ES modules** under `src/`: `state.js` (globals; rename `gkhead`→`baseImage`, `gkhead2`→`pinnedImage`), `storage.js` (key constants + safe get/set; single `getActivePxPerMicron()` replacing repeated lookups at :182/:253/:502), `geometry.js` (`distance`, `lineSegmentIntersection`, `isPointBetweenPerpendiculars`), `stats.js` (generic `stats(array)`, `calculateBlobData`), `render.js` (`redraw`, shared line-draw helper for line1/line2), `interaction.js` (mouse/click state machine, `trackTransforms`, context menu), `detect.js` (OpenCV blob detection; named constants for threshold 150, blur, area bounds, circularity 0.75, etc.; hoist `lineAngle` out of inner loop), `ui.js` (toolbar wiring, notes, calibration dropdown helper used by load/upload/add). Canvas size from CSS vars rather than hardcoded 800x600 (:5-6). Behavior preserved; verify manually after each move.
- [x] 6. **Tests (Vitest)** for geometry and stats; fixture-based check using `test/elp_usaf_target/calibrations.json`.
- [x] 7. **Accessibility quick wins**: `aria-label`/`title` on icon buttons, canvas `role="img"`/label, pointer events for touch (replace mobile `alert`).
- [x] 8. **Move ELP calibrations** out of `test/` to `calibrations/elp.json` (keep format); document in README, plus run/deploy instructions.
- [~] 9. **Phase 2 features**: skipped for now, stays on the README roadmap. (separate commits each):
   a. Multiple pinned images with arbitrary placement (generalize `pinnedImage` to an array in state; drag to place/scale; keep legacy single-image behavior).
   b. Shapes: circle, square, line markup tools (new mode in interaction.js, drawn in render.js).
   c. Blob-detection tuning panel exposing the named constants from step 5 with live re-run.
   (Automatic naming/metadata database stays deferred; README unchecked.)
- [x] 10. **Changelog**: add `CHANGELOG.md` (Keep a Changelog format, seeded from git history/PRs #1-#16 plus this work, updated per step). Add a footer icon link (e.g. `fa-solid fa-clock-rotate-left`, with `aria-label`/`title`) in `index.html` `.footer-links` next to the wiki link, pointing to `https://github.com/bradmartin333/spore_viewer/blob/main/CHANGELOG.md`; add matching hover style in `main.css` following the existing `footer .fa-*:hover` pattern (:185-195).
11. Update README phase checklist.

## Critical files
`main.js`, `index.html`, `main.css`, `README.md`, `test/elp_usaf_target/calibrations.json`; new: `package.json`, `vite.config.js`, `src/*`, `.github/workflows/deploy.yml`.

## Verification
- `npm test` (Vitest) passes; `npm run build` succeeds; `npm run dev` and manually exercise: open start.png, spore mode measuring, scale mode calibration, upload/download calibrations (no duplicate options), notes, second image, screenshot, detect blobs on `test/spores/*`.
- Load app with pre-populated localStorage in old format (copy keys from current deployed app) and confirm calibrations/notes appear unchanged.
- Preview built `dist/` with correct base path before merging develop→main.
