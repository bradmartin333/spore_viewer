import { calibrations } from './state.js';

/**
 * localStorage keys. These are persisted in users' browsers, so they must not
 * change: the saved calibrations, notes and colours depend on them.
 */
export const KEYS = {
    visited: 'visited',
    canvasColor: 'canvasColor',
    barColor: 'barColor',
    activeCalibration: 'activeCalibration',
    calibrations: 'calibrations',
    notes: 'notes',
};

/**
 * Reads and parses a JSON value from local storage.
 * Returns the fallback if the key is missing or the stored value is corrupt.
 * @param {string} key - The local storage key.
 * @param {*} fallback - The value to return on a missing or invalid entry.
 * @returns {*} The parsed value or the fallback.
 */
export function readStoredJSON(key, fallback) {
    try {
        const parsed = JSON.parse(localStorage.getItem(key));
        return parsed ?? fallback;
    } catch (error) {
        console.warn(`Ignoring invalid '${key}' in local storage:`, error);
        return fallback;
    }
}

/**
 * Checks that a value has the calibration shape {name, value} (px/µm).
 * @param {*} c - The value to check.
 * @returns {boolean} True if it is a usable calibration entry.
 */
export function isValidCalibration(c) {
    return c !== null && typeof c === 'object'
        && typeof c.name === 'string' && c.name.length > 0
        && typeof c.value === 'number' && Number.isFinite(c.value) && c.value > 0;
}

/**
 * Checks if this is the first visit. The first call ever sets the 'visited'
 * key and returns true; every later call returns false.
 * @returns {boolean}
 */
export function consumeFirstVisit() {
    if (localStorage.getItem(KEYS.visited) === null) {
        localStorage.setItem(KEYS.visited, 'true');
        return true;
    }
    return false;
}

export const getCanvasColor = () => localStorage.getItem(KEYS.canvasColor) || '#ffffff';
export const setCanvasColor = (color) => localStorage.setItem(KEYS.canvasColor, color);
export const getBarColor = () => localStorage.getItem(KEYS.barColor) || '#000000';
export const setBarColor = (color) => localStorage.setItem(KEYS.barColor, color);

export const getNotes = () => readStoredJSON(KEYS.notes, []);
export const addNote = (note) => localStorage.setItem(KEYS.notes, JSON.stringify([...getNotes(), note]));
export const clearNotes = () => localStorage.removeItem(KEYS.notes);

/**
 * Loads the saved calibrations into the shared calibrations array, skipping
 * invalid entries. Initialises the stored value if none exists.
 */
export function loadCalibrations() {
    const stored = readStoredJSON(KEYS.calibrations, null);
    if (Array.isArray(stored)) {
        calibrations.push(...stored.filter(isValidCalibration));
    } else {
        saveCalibrations();
    }
}

/** Persists the shared calibrations array. */
export function saveCalibrations() {
    localStorage.setItem(KEYS.calibrations, JSON.stringify(calibrations));
}

/** @returns {string|null} The name of the active calibration, if one is set. */
export const getActiveCalibrationName = () => localStorage.getItem(KEYS.activeCalibration) || null;

/** Sets (or, with a falsy name, clears) the active calibration. */
export function setActiveCalibrationName(name) {
    if (name) {
        localStorage.setItem(KEYS.activeCalibration, name);
    } else {
        localStorage.removeItem(KEYS.activeCalibration);
    }
}

/**
 * @returns {{name: string, value: number}|null} The active calibration, or null
 * if none is selected or the selected name no longer exists.
 */
export function getActiveCalibration() {
    const name = getActiveCalibrationName();
    return (name && calibrations.find(cal => cal.name === name)) || null;
}

/** @returns {number|null} The active calibration in px/µm, or null if none. */
export function getActivePxPerMicron() {
    return getActiveCalibration()?.value ?? null;
}

/** Removes every key this app stores. */
export function clearAllStoredData() {
    Object.values(KEYS).forEach(key => localStorage.removeItem(key));
}
