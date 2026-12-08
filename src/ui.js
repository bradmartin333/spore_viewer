import { canvas, baseImage, markupItems, points, lines, blobs, calibrations, state, INITIAL_IMAGE } from './state.js';
import { defaultOverlayPlacement } from './markup.js';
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

/**
 * Switches between spore mode (measuring), scale mode (calibrating) and
 * markup mode (overlay images and shapes). Unfinished measurements are
 * dropped when leaving spore mode.
 * @param {'spore'|'scale'|'markup'} mode
 */
export function setMode(mode) {
    if (mode !== state.mode) {
        points.length = 0;
        lines.length = 0;
    }
    state.mode = mode;
    state.draftShape = null;
    if (mode !== 'markup') state.selectedItem = null;
    for (const name of ['spore', 'scale', 'markup']) {
        const button = $(`${name}Mode`);
        button.classList.toggle(`${name}-mode-on`, mode === name);
        button.classList.toggle(`${name}-mode-off`, mode !== name);
        button.setAttribute('aria-pressed', String(mode === name));
    }
    $('markupTools').hidden = mode !== 'markup';
    redraw();
}

/** Selects a markup tool and highlights its button. */
function setMarkupTool(tool) {
    state.markupTool = tool;
    document.querySelectorAll('#markupTools [data-tool]').forEach(button => {
        const on = button.dataset.tool === tool;
        button.classList.toggle('tool-on', on);
        button.setAttribute('aria-pressed', String(on));
    });
}

/** Removes the selected markup item, if any. */
export function deleteSelectedItem() {
    const index = markupItems.indexOf(state.selectedItem);
    if (index !== -1) markupItems.splice(index, 1);
    state.selectedItem = null;
    redraw();
}

/** Wires up the mode buttons and the markup tools. */
function initModeButtons() {
    $('sporeMode').addEventListener('click', () => setMode('spore'));
    $('scaleMode').addEventListener('click', () => setMode('scale'));
    $('markupMode').addEventListener('click', () => setMode('markup'));

    document.querySelectorAll('#markupTools [data-tool]').forEach(button => {
        button.addEventListener('click', () => setMarkupTool(button.dataset.tool));
    });
    setMarkupTool(state.markupTool);
    $('markupColor').value = state.markupColor;
    $('markupColor').addEventListener('input', (event) => {
        state.markupColor = event.target.value;
        // Recolour the selected shape too
        if (state.selectedItem?.kind === 'shape') {
            state.selectedItem.color = event.target.value;
            redraw();
        }
    });
    $('markupDelete').addEventListener('click', deleteSelectedItem);
    $('markupClear').addEventListener('click', () => {
        if (markupItems.length && confirm("Remove all overlay images and shapes?")) {
            markupItems.length = 0;
            state.selectedItem = null;
            redraw();
        }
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
        [...event.target.files].forEach(addOverlayImage);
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
            markupItems.length = 0;
            state.selectedItem = null;
            resetDetectDebug();
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            redraw();
        }
    };
    baseImage.onerror = () => {
        console.error("Failed to load image.");
        alert("Failed to load the image. Please try a different file.");
    };
}

/**
 * Loads an image file and adds it as a markup overlay, selected and ready to
 * move in markup mode.
 * @param {File} file
 */
function addOverlayImage(file) {
    const reader = new FileReader();
    reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
            const overlayCount = markupItems.filter(item => item.kind === 'image').length;
            const item = { kind: 'image', img, ...defaultOverlayPlacement(baseImage, img, overlayCount) };
            markupItems.push(item);
            state.selectedItem = item;
            setMode('markup');
            setMarkupTool('select');
        };
        img.onerror = () => {
            console.error(`Failed to load ${file.name}.`);
            alert(`Failed to load ${file.name}. Please try a different file.`);
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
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
