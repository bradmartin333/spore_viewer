/** Zoom factor of one step. */
export const ZOOM_STEP = 1.1;
export const MIN_SCALE = 0.1;
export const MAX_SCALE = 10;
/** Most steps a single wheel event may zoom by. */
const MAX_WHEEL_STEPS = 6;

/**
 * Converts a wheel event's deltaY to zoom steps (positive zooms in). A mouse
 * notch gives about 3 steps, as the old `wheelDelta / 40` did; trackpads send
 * many small deltas, which give proportionally small steps.
 * @param {number} deltaY - WheelEvent.deltaY.
 * @param {number} [deltaMode=0] - WheelEvent.deltaMode: 0 pixels, 1 lines, 2 pages.
 * @returns {number}
 */
export function wheelSteps(deltaY, deltaMode = 0) {
    let steps;
    if (deltaMode === 1) {
        steps = -deltaY; // a notch is usually 3 lines
    } else if (deltaMode === 2) {
        steps = -deltaY * MAX_WHEEL_STEPS;
    } else {
        steps = -deltaY * 0.03; // a notch is usually 100 px (wheelDelta 120)
    }
    return Math.max(-MAX_WHEEL_STEPS, Math.min(MAX_WHEEL_STEPS, steps));
}

/**
 * Limits a zoom factor so the resulting scale stays within MIN_SCALE..MAX_SCALE.
 * @param {number} scale - The current scale.
 * @param {number} factor - The requested zoom factor.
 * @returns {number} The factor to apply (1 when already at the limit).
 */
export function clampZoomFactor(scale, factor) {
    const target = Math.max(MIN_SCALE, Math.min(MAX_SCALE, scale * factor));
    return target / scale;
}

/**
 * The transform that shows the whole box, centred, as large as fits on the
 * canvas with `padding` canvas pixels to spare on each side.
 * @param {number} canvasWidth
 * @param {number} canvasHeight
 * @param {{x: number, y: number, w: number, h: number}} box - In image pixels.
 * @param {number} [padding=0]
 * @returns {{scale: number, offsetX: number, offsetY: number}} For
 *   ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY).
 */
export function fitTransform(canvasWidth, canvasHeight, box, padding = 0) {
    const availableW = Math.max(1, canvasWidth - 2 * padding);
    const availableH = Math.max(1, canvasHeight - 2 * padding);
    const scale = Math.min(availableW / Math.max(box.w, 1), availableH / Math.max(box.h, 1));
    return {
        scale,
        offsetX: (canvasWidth - box.w * scale) / 2 - box.x * scale,
        offsetY: (canvasHeight - box.h * scale) / 2 - box.y * scale,
    };
}
