import { detectDebug, state } from './state.js';
import { getDetectParams, setDetectParams } from './storage.js';
import { DETECT_DEFAULTS, DETECT_LIMITS, normalizeDetectParams, summarizeContours } from './detectCore.js';
import { detectBlobs } from './detect.js';
import { redraw } from './render.js';

/**
 * The "detection settings" panel: a slider and number box per detection
 * parameter, a debug view selector, and a summary of the last run.
 */

/** How long to wait after the last change before re-running detection. */
const RERUN_DELAY_MS = 250;

/**
 * Labels and display scaling for each parameter. `scale` converts the stored
 * value to the value shown (e.g. radians to degrees, fractions to percent).
 */
const FIELDS = [
    { key: 'threshold', label: 'threshold (0-255)', scale: 1, digits: 0 },
    { key: 'blurKernel', label: 'blur kernel (px, odd)', scale: 1, digits: 0 },
    { key: 'dilateIterations', label: 'dilate iterations', scale: 1, digits: 0 },
    { key: 'minAreaFraction', label: 'min area (% of image)', scale: 100, digits: 3 },
    { key: 'maxAreaFraction', label: 'max area (% of image)', scale: 100, digits: 1 },
    { key: 'minCircularity', label: 'min circularity (0-1)', scale: 1, digits: 2 },
    { key: 'perpendicularTolerance', label: 'right-angle tolerance (°)', scale: 180 / Math.PI, digits: 0 },
    { key: 'perpendicularLengthFactor', label: 'width line factor', scale: 1, digits: 2 },
];

const $ = (id) => document.getElementById(id);

let params = { ...DETECT_DEFAULTS };
let rerunTimer = null;
let hasRun = false;
const inputs = {}; // key -> {range, number}

/** Shows `params` in every input. */
function showParams() {
    FIELDS.forEach(({ key, scale, digits }) => {
        const shown = Number((params[key] * scale).toFixed(digits));
        inputs[key].range.value = shown;
        inputs[key].number.value = shown;
    });
}

/** Shows the result of the last run under the settings. */
export function updateDetectSummary() {
    const summary = $('detectSummary');
    if (!summary) return;
    summary.textContent = hasRun ? summarizeContours(detectDebug.contours) : 'not run yet';
}

/** Runs detection with the current settings and updates the summary. */
async function run() {
    if (await detectBlobs(params)) {
        hasRun = true;
        updateDetectSummary();
    }
}

/** Saves a changed parameter and, if auto re-run is on, re-runs detection shortly. */
function onParamInput(key, shownValue, scale) {
    // An emptied or unreadable box keeps the current value instead of becoming 0
    if (String(shownValue).trim() === '' || !Number.isFinite(Number(shownValue))) {
        showParams();
        return;
    }
    params = normalizeDetectParams({ ...params, [key]: Number(shownValue) / scale });
    setDetectParams(params);
    clearTimeout(rerunTimer);
    if ($('detectAutoRun').checked && state.opencvInitialized && hasRun) {
        rerunTimer = setTimeout(() => {
            run();
            showParams(); // show the clamped value once the user pauses
        }, RERUN_DELAY_MS);
    }
}

/** Builds one labelled range + number pair for a parameter. */
function buildField({ key, label, scale, digits }) {
    const { min, max, step } = DETECT_LIMITS[key];
    const id = `detect-${key}`;
    const row = document.createElement('div');
    row.className = 'detect-field';

    const labelEl = document.createElement('label');
    labelEl.htmlFor = id;
    // Keep a trailing unit such as "(°)" on the same line as the word before it
    labelEl.textContent = label.replace(/ (\([^)]*\))$/, ' $1');

    const range = document.createElement('input');
    range.type = 'range';
    range.id = id;
    const number = document.createElement('input');
    number.type = 'number';
    number.setAttribute('aria-label', label);
    [range, number].forEach(el => {
        el.min = Number((min * scale).toFixed(digits));
        el.max = Number((max * scale).toFixed(digits));
        el.step = digits === 0 ? Math.max(1, Math.round(step * scale)) : (step * scale).toFixed(digits);
    });

    range.addEventListener('input', () => {
        number.value = range.value;
        onParamInput(key, range.value, scale);
    });
    number.addEventListener('change', () => {
        range.value = number.value;
        onParamInput(key, number.value, scale);
        showParams();
    });

    inputs[key] = { range, number };
    row.append(labelEl, range, number);
    return row;
}

/** Forgets the last run's debug data (e.g. when a new image is opened). */
export function resetDetectDebug() {
    detectDebug.contours = [];
    detectDebug.mask = null;
    hasRun = false;
    updateDetectSummary();
}

/** Builds the panel and wires up the detect button. */
export function initDetectPanel() {
    params = getDetectParams();
    const fields = $('detectFields');
    FIELDS.forEach(field => fields.appendChild(buildField(field)));
    showParams();
    updateDetectSummary();

    $('detectBlobs').addEventListener('click', run);

    $('detectReset').addEventListener('click', () => {
        params = { ...DETECT_DEFAULTS };
        setDetectParams(params);
        showParams();
        if (hasRun) run();
    });

    $('detectView').addEventListener('change', (event) => {
        detectDebug.view = event.target.value;
        redraw();
    });
}
