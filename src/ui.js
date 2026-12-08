import { canvas, baseImage, pinnedImage, points, lines, blobs, calibrations, state, INITIAL_IMAGE } from './state.js';
import {
    loadCalibrations, saveCalibrations, replaceStoredCalibrations, getActiveCalibrationName, setActiveCalibrationName,
    getCanvasColor, getBarColor, setCanvasColor, setBarColor, addNote, clearNotes, clearAllStoredData
} from './storage.js';
import { normalizeCalibration } from './calibration.js';
import { redraw } from './render.js';
import { initDetectPanel, resetDetectDebug } from './detectPanel.js';

const $ = (id) => document.getElementById(id);

/**
 * Rebuilds the calibration dropdown from the calibrations array.
 * The first option is always the "no calibration" placeholder (value "").
 * Keeps the active calibration selected.
 */
export function populateCalibrationSelect() {
    const select = $('calibrationSelect');
    select.innerHTML = '';
    const defaultOption = document.createElement('option');
    defaultOption.value = '';
    defaultOption.textContent = 'no calibration';
    select.appendChild(defaultOption);
    calibrations.forEach(calibration => {
        const option = document.createElement('option');
        option.value = calibration.name;
        option.textContent = `${calibration.name} (${calibration.value} px/µm)`;
        select.appendChild(option);
    });
    const active = getActiveCalibrationName();
    if (active && calibrations.some(c => c.name === active)) {
        select.value = active;
    }
}

/**
 * Adds a calibration (replacing any with the same name), saves it, makes it
 * the active calibration and refreshes the dropdown.
 * @param {string} name
 * @param {number} pxPerMicron
 */
export function addCalibration(name, pxPerMicron) {
    const index = calibrations.findIndex(cal => cal.name === name);
    if (index !== -1) {
        calibrations.splice(index, 1);
    }
    calibrations.push({ name, value: pxPerMicron });
    saveCalibrations();
    setActiveCalibrationName(name);
    populateCalibrationSelect();
}

/**
 * Replaces all calibrations (used by upload). Keeps the active calibration if
 * it still exists, otherwise clears it.
 * @param {{name: string, value: number}[]} items
 */
function replaceCalibrations(items) {
    replaceStoredCalibrations(items);
    if (!calibrations.some(c => c.name === getActiveCalibrationName())) {
        setActiveCalibrationName(null);
    }
    populateCalibrationSelect();
    redraw();
}

/** Switches between spore mode (measuring) and scale mode (calibrating). */
export function setCalibrationMode(on) {
    const sporeMode = $('sporeMode');
    const scaleMode = $('scaleMode');
    state.calibrationMode = on;
    sporeMode.classList.toggle('spore-mode-on', !on);
    sporeMode.classList.toggle('spore-mode-off', on);
    scaleMode.classList.toggle('scale-mode-on', on);
    scaleMode.classList.toggle('scale-mode-off', !on);
}

/** Wires up the mode buttons. */
function initModeButtons() {
    $('sporeMode').addEventListener('click', () => setCalibrationMode(false));
    $('scaleMode').addEventListener('click', () => {
        setCalibrationMode(true);
        // Clear points and lines when switching to scale mode
        points.length = 0;
        lines.length = 0;
        redraw();
    });
}

/** Wires up the calibration dropdown and the download/upload/reset buttons. */
function initCalibrationControls() {
    loadCalibrations();
    populateCalibrationSelect();

    $('calibrationSelect').addEventListener('change', () => {
        // The placeholder ("no calibration", value "") clears the active calibration.
        setActiveCalibrationName($('calibrationSelect').value);
        redraw();
    });

    $('upload').addEventListener('click', () => $('uploadInput').click());
    $('uploadInput').addEventListener('change', (event) => {
        const file = event.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const data = JSON.parse(e.target.result);
                const items = Array.isArray(data) ? data.map(normalizeCalibration) : null;
                if (!items || items.includes(null)) {
                    alert("Invalid calibration file. Expected a JSON array of {\"name\": string, \"value\": number} entries.");
                    return;
                }
                // An empty file (downloaded with no calibrations) clears them all
                if (items.length === 0 && calibrations.length > 0 &&
                    !confirm("This file has no calibrations. Uploading it removes all of your calibrations. Continue?")) {
                    return;
                }
                replaceCalibrations(items);
                alert("Calibrations uploaded successfully.");
            } catch (error) {
                alert("Error reading file: " + error.message);
            }
        };
        reader.readAsText(file);
    });

    $('download').addEventListener('click', () => {
        const dataStr = JSON.stringify(calibrations, null, 2);
        const url = URL.createObjectURL(new Blob([dataStr], { type: 'application/json' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = 'calibrations.json';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    });

    $('reset').addEventListener('click', () => {
        if (confirm("Are you sure you want to clear all calibrations and drawing elements? This action cannot be undone.")) {
            clearAllStoredData();
            location.reload();
        }
    });
}

/** Wires up the colour pickers. */
function initColorControls() {
    $('canvasColor').value = getCanvasColor();
    $('barColor').value = getBarColor();

    $('canvasColor').addEventListener('input', (event) => {
        setCanvasColor(event.target.value);
        canvas.style.backgroundColor = event.target.value;
        redraw();
    });
    $('barColor').addEventListener('input', (event) => {
        setBarColor(event.target.value);
        redraw();
    });
}

/** Wires up image loading (main and secondary) and image load events. */
function initImageControls() {
    $('openImage').addEventListener('click', () => $('imageInput').click());
    $('imageInput').addEventListener('change', (event) => {
        const file = event.target.files[0];
        if (!file) return;
        document.title = file.name;
        const reader = new FileReader();
        reader.onload = (e) => { baseImage.src = e.target.result; };
        reader.readAsDataURL(file);
    });

    $('addImage').addEventListener('click', () => $('secondaryImageInput').click());
    $('secondaryImageInput').addEventListener('change', (event) => {
        const file = event.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (e) => { pinnedImage.src = e.target.result; };
            reader.readAsDataURL(file);
        } else {
            pinnedImage.src = ""; // Clear the image source if no file is selected
            redraw();
        }
    });

    baseImage.onload = () => {
        const ctx = canvas.getContext('2d');
        const scale = Math.min(canvas.width / baseImage.width, canvas.height / baseImage.height);
        const offsetX = (canvas.width - baseImage.width * scale) / 2;
        const offsetY = (canvas.height - baseImage.height * scale) / 2;
        ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);

        // If this is a user-uploaded image, clear the measurements and redraw
        if (!baseImage.src.endsWith(INITIAL_IMAGE)) {
            points.length = 0;
            lines.length = 0;
            blobs.length = 0;
            resetDetectDebug();
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            redraw();
        }
    };
    pinnedImage.onload = () => redraw();
    baseImage.onerror = () => {
        console.error("Failed to load image.");
        alert("Failed to load the image. Please try a different file.");
    };
    pinnedImage.onerror = () => {
        console.error("Failed to load image.");
        alert("Failed to load the second image. Please try a different file.");
    };
}

/** Wires up blob detection and notes. */
function initToolbar() {
    initDetectPanel();

    $('addNote').addEventListener('click', () => {
        const note = prompt("Enter note:", "");
        if (note) {
            addNote(note);
            redraw();
        }
    });
    $('clearNotes').addEventListener('click', () => {
        clearNotes();
        redraw();
    });
}

/**
 * Wires up all toolbar controls. Safe to call before the canvas transform
 * tracking is installed: nothing here draws until the user acts.
 */
export function initUI() {
    initModeButtons();
    initCalibrationControls();
    initColorControls();
    initImageControls();
    initToolbar();
}
