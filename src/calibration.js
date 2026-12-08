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
 * Converts a saved or uploaded entry to a calibration, accepting the looser
 * shapes older versions stored (e.g. the value as a numeric string "2.5").
 * @param {*} c - The entry to convert.
 * @returns {{name: string, value: number}|null} The calibration, or null if
 * the entry cannot be read as one.
 */
export function normalizeCalibration(c) {
    if (c === null || typeof c !== 'object') return null;
    const name = typeof c.name === 'number' ? String(c.name) : c.name;
    const value = typeof c.value === 'string' && c.value.trim() !== '' ? Number(c.value) : c.value;
    const calibration = { name, value };
    return isValidCalibration(calibration) ? calibration : null;
}
