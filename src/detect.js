import { baseImage, blobs, state, detectDebug } from './state.js';
import { redraw } from './render.js';
import { DETECT_DEFAULTS, normalizeDetectParams, classifyContour, contourToBlob, isImageBoundary } from './detectCore.js';

export { DETECT_DEFAULTS };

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
 * Runs the OpenCV pipeline on the base image. OpenCV must already be loaded.
 * @param {object} params - Detection parameters (already normalized).
 * @returns {{blobs: object[], contours: {pts: Int32Array, accepted: boolean, reason: string|null}[], mask: HTMLCanvasElement}}
 *   The blobs found, every contour with whether it was kept (and why not),
 *   and the thresholded, dilated image the contours were traced from.
 */
export function runDetection(params) {
    // Draw the image on a temporary canvas for OpenCV to read
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = baseImage.width;
    tempCanvas.height = baseImage.height;
    tempCanvas.getContext('2d').drawImage(baseImage, 0, 0);

    const found = [];
    const contourInfo = [];
    const mask = document.createElement('canvas');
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
        cv.dilate(dst, dst, dilateKernel, new cv.Point(-1, -1), params.dilateIterations, 1, new cv.Scalar(0));
        cv.imshow(mask, dst); // capture the mask before findContours, which may modify dst
        cv.findContours(dst, contours, hierarchy, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);

        for (let i = 0; i < contours.size(); ++i) {
            const contour = contours.get(i);
            try {
                const pts = Int32Array.from(contour.data32S); // copy: the Mat is freed below
                // The frame of the whole image is never a spore: leave it out
                // of the blobs, the debug view and the rejected counts
                if (isImageBoundary(pts, baseImage.width, baseImage.height)) continue;
                const area = cv.contourArea(contour);
                const perimeter = cv.arcLength(contour, true);
                let reason = classifyContour({ area, perimeter }, imageArea, params);
                if (!reason) {
                    const blob = contourToBlob(pts, params);
                    if (blob) found.push(blob);
                    else reason = 'not round'; // no perpendicular chord within tolerance
                }
                contourInfo.push({ pts, accepted: !reason, reason });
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
    return { blobs: found, contours: contourInfo, mask };
}

/**
 * Detects blobs in the base image with OpenCV and replaces the current blobs.
 * Loads OpenCV first if necessary, and keeps the contours and mask for the
 * debug view.
 * @param {object} [params] - Detection parameters (see DETECT_DEFAULTS).
 * @returns {Promise<boolean>} false if OpenCV could not be loaded.
 */
export async function detectBlobs(params = DETECT_DEFAULTS) {
    if (!(await ensureOpenCV())) return false;
    const result = runDetection(normalizeDetectParams(params));
    blobs.length = 0;
    blobs.push(...result.blobs);
    detectDebug.contours = result.contours;
    detectDebug.mask = result.mask;
    redraw();
    return true;
}
