import { baseImage, blobs, state } from './state.js';
import { redraw } from './render.js';
import { distance } from './geometry.js';

/**
 * Tunable blob-detection parameters (defaults match the original behaviour).
 */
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
 * How long OpenCV may take to start after opencv.js has downloaded. The
 * download itself is not timed, since it can be slow on a poor connection.
 */
const OPENCV_INIT_TIMEOUT_MS = 30000;

/**
 * Lazily loads the (large) OpenCV build the first time it is needed.
 * Resolves true once OpenCV is ready; alerts and resolves false on failure.
 * @returns {Promise<boolean>}
 */
let opencvPromise = null;
export function ensureOpenCV() {
    if (state.opencvInitialized) return Promise.resolve(true);
    if (!opencvPromise) {
        opencvPromise = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            let timer = null;
            const fail = (error) => {
                clearTimeout(timer);
                if (state.opencvInitialized) return; // already started
                script.remove(); // a retry adds a fresh script
                reject(error);
            };
            // https://emscripten.org/docs/api_reference/module.html
            window.Module = {
                onRuntimeInitialized() {
                    clearTimeout(timer);
                    state.opencvInitialized = true;
                    resolve();
                },
                onAbort: (reason) => fail(new Error(`OpenCV aborted: ${reason}`)),
            };
            script.src = `${import.meta.env.BASE_URL}opencv.js`;
            script.onload = () => {
                if (state.opencvInitialized) return;
                timer = setTimeout(() => fail(new Error('OpenCV did not start in time')), OPENCV_INIT_TIMEOUT_MS);
            };
            script.onerror = () => fail(new Error('Failed to load opencv.js'));
            document.head.appendChild(script);
        });
    }
    const button = document.getElementById('detectBlobs');
    const label = button.textContent;
    button.disabled = true;
    button.textContent = 'loading opencv…';
    return opencvPromise.then(() => true).catch((error) => {
        console.error(error);
        opencvPromise = null; // allow a retry
        alert("Could not load OpenCV. Check your connection and try again.");
        return false;
    }).finally(() => {
        button.disabled = false;
        button.textContent = label;
    });
}

/**
 * Finds the pair of contour points that are furthest apart.
 * @param {Int32Array} pts - Flat [x0, y0, x1, y1, ...] contour coordinates.
 * @returns {{p1: number[], p2: number[]}}
 */
function findLongestChord(pts) {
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
 * @param {Int32Array} pts - Flat contour coordinates.
 * @param {object} params - Detection parameters.
 * @returns {{line1: object, line2: object}|null}
 */
function contourToBlob(pts, params) {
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

/**
 * Detects blobs in the base image with OpenCV and replaces the current blobs.
 * Loads OpenCV first if necessary.
 * @param {object} [params] - Detection parameters (see DETECT_DEFAULTS).
 */
export async function detectBlobs(params = DETECT_DEFAULTS) {
    if (!(await ensureOpenCV())) return;

    // Clear existing blobs
    blobs.length = 0;

    // Create temporary canvas to process the image with OpenCV
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = baseImage.width;
    tempCanvas.height = baseImage.height;
    tempCanvas.getContext('2d').drawImage(baseImage, 0, 0);

    const src = cv.imread(tempCanvas);
    const dst = new cv.Mat();
    const contours = new cv.MatVector();
    const hierarchy = new cv.Mat();
    const dilateKernel = new cv.Mat(); // empty: the default 3x3 kernel
    try {
        const imageArea = baseImage.width * baseImage.height;
        cv.cvtColor(src, dst, cv.COLOR_RGBA2GRAY, 0); // Convert the image to grayscale
        cv.GaussianBlur(dst, dst, new cv.Size(params.blurKernel, params.blurKernel), 0, 0, cv.BORDER_DEFAULT);
        cv.threshold(dst, dst, params.threshold, 255, cv.THRESH_BINARY);
        cv.dilate(dst, dst, dilateKernel,new cv.Point(-1, -1), params.dilateIterations, 1, new cv.Scalar(0));
        cv.findContours(dst, contours, hierarchy, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);

        for (let i = 0; i < contours.size(); ++i) {
            const contour = contours.get(i);
            try {
                // Filter contours based on area
                const area = cv.contourArea(contour);
                if (area < params.minAreaFraction * imageArea || area > params.maxAreaFraction * imageArea) continue;
                // Filter contours based on circularity
                const perimeter = cv.arcLength(contour, true);
                const circularity = (4 * Math.PI * area) / (perimeter * perimeter);
                if (circularity < params.minCircularity) continue;

                const blob = contourToBlob(contour.data32S, params);
                if (blob) blobs.push(blob);
            } finally {
                contour.delete();
            }
        }
    } finally {
        // Free resources
        src.delete();
        dst.delete();
        contours.delete();
        hierarchy.delete();
        dilateKernel.delete();
        tempCanvas.remove();
    }

    redraw();
}
