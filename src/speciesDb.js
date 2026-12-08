/**
 * The species reference database (public/species.json), built by
 * scripts/scrape-species.mjs. validateEntry is pure and unit-tested.
 */

/**
 * Checks and normalizes one database entry.
 * @param {object} entry
 * @returns {object|null} The entry with numeric fields and a printColor array,
 *   or null if it is unusable.
 */
export function validateEntry(entry) {
    if (!entry || typeof entry !== 'object') return null;
    const name = typeof entry.name === 'string' ? entry.name.trim() : '';
    if (!name) return null;
    const nums = {};
    for (const key of ['lengthMin', 'lengthMax', 'widthMin', 'widthMax']) {
        const value = Number(entry[key]);
        if (!Number.isFinite(value) || value <= 0) return null;
        nums[key] = value;
    }
    if (nums.lengthMin > nums.lengthMax || nums.widthMin > nums.widthMax) return null;
    const result = { name, ...nums };
    for (const key of ['qMin', 'qMax']) {
        const value = Number(entry[key]);
        if (entry[key] != null && Number.isFinite(value) && value > 0) result[key] = value;
    }
    result.printColor = Array.isArray(entry.printColor)
        ? entry.printColor.filter(c => typeof c === 'string' && c.trim()).map(c => c.trim().toLowerCase())
        : [];
    if (typeof entry.source === 'string' && /^https:\/\//.test(entry.source)) result.source = entry.source;
    return result;
}

/**
 * Reads a whole database file, dropping unusable entries.
 * @param {object} data - The parsed species.json.
 * @returns {object[]} Valid entries.
 */
export function readDatabase(data) {
    const species = Array.isArray(data?.species) ? data.species : [];
    return species.map(validateEntry).filter(Boolean);
}

/** All spore print colours in the database, sorted. */
export function databaseColors(species) {
    return [...new Set(species.flatMap(s => s.printColor))].sort();
}
