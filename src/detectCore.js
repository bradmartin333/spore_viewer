import { distance } from './geometry.js';

/**
 * Blob-detection logic that does not need OpenCV or the DOM, so it can be
 * unit-tested. detect.js runs the OpenCV pipeline and uses these helpers.
 */

/** Tunable blob-detection parameters (defaults match the original behaviour). */
export const DETECT_DEFAULTS = Object.freeze({
    /** Gaussian blur kernel size (odd, px). */
    blurKernel: 5,
    /** Grey level (0-255) above which a pixel counts as foreground. */
    threshold: 150,
    /** Number of dilation iterations applied after thresholding. */
    dilateIterations: 2,
    /** Smallest accepted contour area, as a fraction of the image area. */
    minAreaFraction: 0.0001,
    /** Largest accepted contour area, as a fraction of the image area. */
    maxAreaFraction: 0.8,
    /** Minimum circularity (4πA/P²) of an accepted contour. */
    minCircularity: 0.75,
    /** How far (radians, ~15°) a segment may deviate from perpendicular. */
    perpendicularTolerance: 0.2618,
    /** Fraction of the perpendicular chord length used for the second line. */
    perpendicularLengthFactor: 0.95,
});

/**
 * Allowed range and step for each parameter, used both to clamp values and to
 * build the settings panel.
 */
export const DETECT_LIMITS = Object.freeze({
    blurKernel: { min: 1, max: 31, step: 2 },
    threshold: { min: 0, max: 255, step: 1 },
    dilateIterations: { min: 0, max: 10, step: 1 },
    minAreaFraction: { min: 0, max: 0.05, step: 0.00001 },
    maxAreaFraction: { min: 0.001, max: 1, step: 0.001 },
    minCircularity: { min: 0, max: 1, step: 0.01 },
    perpendicularTolerance: { min: 0, max: Math.PI / 4, step: Math.PI / 180 },
    perpendicularLengthFactor: { min: 0.5, max: 1, step: 0.01 },
});

/**
 * Fills in missing or invalid parameters from DETECT_DEFAULTS and clamps
 * every value to DETECT_LIMITS. The blur kernel is made odd, the counts are
 * whole numbers, and the minimum area never exceeds the maximum.
 * @param {object} [params]
 * @returns {object} A complete, valid parameter set.
 */
export function normalizeDetectParams(params = {}) {
    const result = {};
    for (const [key, fallback] of Object.entries(DETECT_DEFAULTS)) {
        const value = params?.[key];
        // Number(null) and Number('') are 0, so treat them as missing
        const raw = value === null || value === '' ? NaN : Number(value);
        const { min, max } = DETECT_LIMITS[key];
        result[key] = Number.isFinite(raw) ? Math.min(max, Math.max(min, raw)) : fallback;
    }
    result.blurKernel = Math.round(result.blurKernel);
    if (result.blurKernel % 2 === 0) result.blurKernel += 1;
    result.blurKernel = Math.min(DETECT_LIMITS.blurKernel.max, result.blurKernel);
    result.threshold = Math.round(result.threshold);
    result.dilateIterations = Math.round(result.dilateIterations);
    if (result.minAreaFraction > result.maxAreaFraction) {
        result.minAreaFraction = result.maxAreaFraction;
    }
    return result;
}

/** Reasons a contour can be rejected, in the order they are checked. */
export const REJECT_REASONS = Object.freeze(['too small', 'too large', 'not round']);

/**
 * Decides whether a contour becomes a blob.
 * @param {{area: number, perimeter: number}} contour
 * @param {number} imageArea - Width × height of the image, in px².
 * @param {object} params - Detection parameters.
 * @returns {string|null} null if accepted, otherwise one of REJECT_REASONS.
 */
export function classifyContour({ area, perimeter }, imageArea, params) {
    if (area < params.minAreaFraction * imageArea) return 'too small';
    if (area > params.maxAreaFraction * imageArea) return 'too large';
    const circularity = perimeter > 0 ? (4 * Math.PI * area) / (perimeter * perimeter) : 0;
    if (circularity < params.minCircularity) return 'not round';
    return null;
}

/**
 * Whether a contour is the frame of the whole image (its bounding box reaches
 * all four edges), which thresholding often traces and which is never a spore.
 * @param {ArrayLike<number>} pts - Flat [x0, y0, x1, y1, ...] contour coordinates.
 * @param {number} width - Image width, in px.
 * @param {number} height - Image height, in px.
 * @param {number} [margin=2] - How close to an edge (px) counts as reaching it.
 * @returns {boolean}
 */
export function isImageBoundary(pts, width, height, margin = 2) {
    if (pts.length < 2) return false;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i < pts.length; i += 2) {
        minX = Math.min(minX, pts[i]);
        maxX = Math.max(maxX, pts[i]);
        minY = Math.min(minY, pts[i + 1]);
        maxY = Math.max(maxY, pts[i + 1]);
    }
    return minX <= margin && minY <= margin && maxX >= width - 1 - margin && maxY >= height - 1 - margin;
}

/**
 * Builds the one-line summary shown under the detection settings.
 * @param {{accepted: boolean, reason: string|null}[]} contours
 * @returns {string} e.g. "12 found · rejected: 40 too small, 3 not round"
 */
export function summarizeContours(contours) {
    const found = contours.filter(c => c.accepted).length;
    const counts = REJECT_REASONS
        .map(reason => [reason, contours.filter(c => c.reason === reason).length])
        .filter(([, n]) => n > 0)
        .map(([reason, n]) => `${n} ${reason}`);
    return `${found} found` + (counts.length ? ` · rejected: ${counts.join(', ')}` : '');
}

/**
 * Finds the pair of contour points that are furthest apart.
 * @param {ArrayLike<number>} pts - Flat [x0, y0, x1, y1, ...] contour coordinates.
 * @returns {{p1: number[]|null, p2: number[]|null}}
 */
export function findLongestChord(pts) {
    let maxDistance = 0;
    let p1 = null;
    let p2 = null;
    for (let j = 0; j < pts.length; j += 2) {
        for (let k = j + 2; k < pts.length; k += 2) {
            const d = distance(pts[j], pts[j + 1], pts[k], pts[k + 1]);
            if (d > maxDistance) {
                maxDistance = d;
                p1 = [pts[j], pts[j + 1]];
                p2 = [pts[k], pts[k + 1]];
            }
        }
    }
    return { p1, p2 };
}

/**
 * Converts one contour into a blob: the longest chord (line1) and the longest
 * roughly-perpendicular chord (line2, shortened by perpendicularLengthFactor).
 * @param {ArrayLike<number>} pts - Flat contour coordinates.
 * @param {object} params - Detection parameters.
 * @returns {{line1: object, line2: object}|null}
 */
export function contourToBlob(pts, params) {
    let { p1, p2 } = findLongestChord(pts);
    if (!p1 || !p2) return null;

    // Ensure p1 has the lower y-value for consistent calculations
    if (p1[1] > p2[1] || (p1[1] === p2[1] && p1[0] > p2[0])) {
        [p1, p2] = [p2, p1];
    }
    const dx = p2[0] - p1[0];
    const dy = p2[1] - p1[1];
    const lineAngle = Math.atan2(dy, dx);

    // Find the longest line segment approximately perpendicular to p1-p2
    let maxPerpendicularLength = 0;
    let perpendicularP1 = null;
    let perpendicularP2 = null;

    for (let j = 0; j < pts.length; j += 2) {
        const point1 = { x: pts[j], y: pts[j + 1] };
        for (let k = j + 2; k < pts.length; k += 2) {
            const point2 = { x: pts[k], y: pts[k + 1] };
            const segmentAngle = Math.atan2(point2.y - point1.y, point2.x - point1.x);
            // Angle difference, normalised to [0, π/2]
            let angleDifference = Math.abs(lineAngle - segmentAngle);
            angleDifference = Math.min(angleDifference, Math.abs(Math.PI - angleDifference));
            if (Math.abs(angleDifference - Math.PI / 2) > params.perpendicularTolerance) continue;

            const segmentLength = distance(point1.x, point1.y, point2.x, point2.y);
            if (segmentLength > maxPerpendicularLength) {
                maxPerpendicularLength = segmentLength;
                perpendicularP1 = [point1.x, point1.y];
                const angle = lineAngle + Math.PI / 2; // Perpendicular angle
                const offsetX = Math.cos(angle) * segmentLength * params.perpendicularLengthFactor;
                const offsetY = Math.sin(angle) * segmentLength * params.perpendicularLengthFactor;
                // Pick the side of the line the second endpoint falls on
                const side = (dy * point1.x - dx * point1.y + p1[1] * p2[0] - p1[0] * p2[1]);
                perpendicularP2 = side > 0
                    ? [point1.x + offsetX, point1.y + offsetY]
                    : [point1.x - offsetX, point1.y - offsetY];
            }
        }
    }
    if (!perpendicularP1 || !perpendicularP2) return null;

    return {
        line1: { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1] },
        line2: { x1: perpendicularP1[0], y1: perpendicularP1[1], x2: perpendicularP2[0], y2: perpendicularP2[1] }
    };
}
