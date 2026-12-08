/**
 * Shared application state. Everything that more than one module reads or
 * mutates lives here; the arrays are mutated in place (never reassigned) so
 * importers always see the current contents.
 */

/**
 * Reads a pixel dimension from a CSS custom property on :root.
 * @param {string} name - The custom property name, e.g. '--canvas-width'.
 * @param {number} fallback - Value used if the property is missing or not in px.
 * @returns {number}
 */
function cssPixels(name, fallback) {
    const raw = getComputedStyle(document.documentElement).getPropertyValue(name);
    const value = parseFloat(raw);
    return Number.isFinite(value) ? value : fallback;
}

/** The drawing canvas, sized from the --canvas-width/--canvas-height CSS variables. */
export const canvas = document.getElementById('image-canvas');
canvas.width = cssPixels('--canvas-width', 800);
canvas.height = cssPixels('--canvas-height', 600);

/** The canvas 2D context (patched by trackTransforms in interaction.js). */
export const ctx = canvas.getContext('2d');

/** The file shown on first load (served from public/). */
export const INITIAL_IMAGE = 'start.png';

/** The main image being measured. */
export const baseImage = new Image();

/** The optional secondary image drawn on top of the main image. */
export const pinnedImage = new Image();

/** Clicked points; each is {x, y, idx}. */
export const points = [];

/** Lines under construction; each is {x1, y1, x2, y2}. */
export const lines = [];

/** Measured blobs; each is {line1, line2} (a pair of perpendicular lines). */
export const blobs = [];

/** User calibrations, each {name, value} where value is px per µm. */
export const calibrations = [];

/**
 * Results of the last blob detection, for the debug view. `contours` holds
 * every traced contour as {pts, accepted, reason}; `mask` is a canvas with the
 * thresholded image; `view` is 'none', 'mask' or 'contours'.
 */
export const detectDebug = { mask: null, contours: [], view: 'none' };

/** Small mutable flags. */
export const state = {
    /** True once opencv.js has finished initialising. */
    opencvInitialized: false,
    /** True while "scale mode" (calibration) is active rather than "spore mode". */
    calibrationMode: false,
    /** True on a first visit until the user measures a spore or adds a note (shows the welcome). */
    firstVisit: false,
};
