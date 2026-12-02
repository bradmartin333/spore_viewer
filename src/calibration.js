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
