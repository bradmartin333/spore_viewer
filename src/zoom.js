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
