import { lineLength } from './geometry.js';
import { stats } from './stats.js';

/**
 * Spore descriptions, species matching and export names. Pure functions,
 * unit-tested in test/describe.test.js.
 */

/**
 * Spore shape terms by Q (length / width), after Bas (1969), as used in most
 * field guides.
 */
export const Q_CLASSES = Object.freeze([
    { max: 1.05, name: 'globose' },
    { max: 1.15, name: 'subglobose' },
    { max: 1.3, name: 'broadly ellipsoid' },
    { max: 1.6, name: 'ellipsoid' },
    { max: 2.0, name: 'oblong' },
    { max: 3.0, name: 'elongate' },
    { max: Infinity, name: 'cylindrical' },
]);

/** The shape term for a Q value. */
export function qClass(q) {
    return Q_CLASSES.find(c => q < c.max).name;
}

/**
 * The p-th percentile (0-100) of sorted values, interpolating linearly.
 * @param {number[]} sorted - Values in ascending order.
 */
export function percentile(sorted, p) {
    if (sorted.length === 0) return NaN;
    const i = (p / 100) * (sorted.length - 1);
    const lo = Math.floor(i);
    const hi = Math.ceil(i);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
}

/** Statistics plus 5th/95th percentiles of a list of numbers. */
function describeValues(values) {
    const sorted = [...values].sort((a, b) => a - b);
    return { ...stats(values), p5: percentile(sorted, 5), p95: percentile(sorted, 95) };
}

/**
 * Summarizes measured spores. Length is each blob's line1, width its line2.
 * @param {Array<{line1: object, line2: object}>} blobs
 * @param {number|null} pxPerMicron - Active calibration, or null for pixels.
 * @returns {object|null} {unit, n, spores: [{length, width, q}], length, width, q}
 *   where length/width/q hold count, mean, min, max, stdDev, p5 and p95;
 *   null if there are no spores.
 */
export function summarize(blobs, pxPerMicron = null) {
    if (blobs.length === 0) return null;
    const scale = pxPerMicron || 1;
    const spores = blobs.map(blob => {
        const length = lineLength(blob.line1) / scale;
        const width = lineLength(blob.line2) / scale;
        return { length, width, q: width > 0 ? length / width : NaN };
    });
    return {
        unit: pxPerMicron ? 'µm' : 'px',
        n: spores.length,
        spores,
        length: describeValues(spores.map(s => s.length)),
        width: describeValues(spores.map(s => s.width)),
        q: describeValues(spores.map(s => s.q)),
    };
}

/** Formats a number with at most the given decimals, dropping trailing zeros. */
const fmt = (n, digits = 1) => n.toFixed(digits).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');

/**
 * Formats a measured range the usual way: "(min) p5–p95 (max)", leaving out
 * the extremes when they equal the percentiles or there are fewer than 5 values.
 */
function formatRange(v, digits = 1) {
    const main = fmt(v.p5, digits) === fmt(v.p95, digits)
        ? fmt(v.p5, digits)
        : `${fmt(v.p5, digits)}–${fmt(v.p95, digits)}`;
    if (v.count < 5) return main;
    const low = fmt(v.min, digits) !== fmt(v.p5, digits) ? `(${fmt(v.min, digits)}) ` : '';
    const high = fmt(v.max, digits) !== fmt(v.p95, digits) ? ` (${fmt(v.max, digits)})` : '';
    return `${low}${main}${high}`;
}

/**
 * The conventional one-line spore description, e.g.
 * "(7.9) 8.4–9.6 (10.1) × 5–6.3 µm, Q = 1.45–1.7, Qm = 1.58, ellipsoid, n = 12; spore print brown".
 * The shape term is only given for calibrated (µm) measurements.
 * @param {object|null} summary - From summarize().
 * @param {{color?: string}} [options] - Spore print colour, if known.
 * @returns {string}
 */
export function describe(summary, { color = '' } = {}) {
    if (!summary) return '';
    const parts = [
        `${formatRange(summary.length)} × ${formatRange(summary.width)} ${summary.unit}`,
        `Q = ${formatRange(summary.q, 2)}`,
        `Qm = ${fmt(summary.q.mean, 2)}`,
    ];
    if (summary.unit === 'µm') parts.push(qClass(summary.q.mean));
    parts.push(`n = ${summary.n}`);
    return parts.join(', ') + (color ? `; spore print ${color}` : '');
}

/**
 * How well a measured mean fits a reference range: 1 inside the range,
 * falling linearly to 0 at 25% of the range's midpoint outside it.
 */
export function rangeFit(value, min, max) {
    if (value >= min && value <= max) return 1;
    const tolerance = 0.25 * ((min + max) / 2);
    const distance = value < min ? min - value : value - max;
    return Math.max(0, 1 - distance / tolerance);
}

/**
 * Ranks database species by how well they fit the measured spores.
 * Only works with calibrated (µm) measurements.
 * @param {object|null} summary - From summarize().
 * @param {object[]} species - Database entries (see speciesDb.js).
 * @param {{color?: string, limit?: number, minScore?: number}} [options]
 *   A spore print colour lowers the score of species with other colours.
 * @returns {{species: object, score: number}[]} Best first.
 */
export function matchSpecies(summary, species, { color = '', limit = 10, minScore = 0.5 } = {}) {
    if (!summary || summary.unit !== 'µm') return [];
    const L = summary.length.mean;
    const W = summary.width.mean;
    const Q = summary.q.mean;
    return species
        .map(entry => {
            let score = rangeFit(L, entry.lengthMin, entry.lengthMax) * rangeFit(W, entry.widthMin, entry.widthMax);
            const qMin = entry.qMin ?? entry.lengthMin / entry.widthMax;
            const qMax = entry.qMax ?? entry.lengthMax / entry.widthMin;
            score *= rangeFit(Q, qMin, qMax);
            if (color && entry.printColor?.length && !entry.printColor.includes(color)) {
                score *= 0.3;
            }
            // Relative distance from the middle of the species' ranges, to rank
            // species that fit equally well
            const midL = (entry.lengthMin + entry.lengthMax) / 2;
            const midW = (entry.widthMin + entry.widthMax) / 2;
            const offset = Math.abs(L - midL) / midL + Math.abs(W - midW) / midW;
            return { species: entry, score, offset };
        })
        .filter(m => m.score >= minScore)
        .sort((a, b) => b.score - a.score || a.offset - b.offset || a.species.name.localeCompare(b.species.name))
        .slice(0, limit)
        .map(({ species: entry, score }) => ({ species: entry, score }));
}

/**
 * A file name (without extension) for exports, from the image name and the
 * mean spore size, e.g. "sample_9x5.6um_Q1.6".
 * @param {string} imageName - The opened file's name (any extension is dropped).
 * @param {object|null} summary - From summarize().
 */
export function exportFilename(imageName, summary) {
    const base = (imageName || 'spores')
        .replace(/\.[^.]+$/, '')
        .replace(/[^A-Za-z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '') || 'spores';
    if (!summary) return base;
    const unit = summary.unit === 'µm' ? 'um' : 'px';
    return `${base}_${fmt(summary.length.mean)}x${fmt(summary.width.mean)}${unit}_Q${fmt(summary.q.mean, 2)}`;
}

/** Where contributions to the species database are proposed. */
export const ISSUES_URL = 'https://github.com/bradmartin333/spore_viewer/issues/new';

/**
 * A database entry for the measured spores: the 5th-95th percentile ranges,
 * rounded to 0.1 µm.
 * @param {string} name - Species name.
 * @param {object} summary - From summarize(), in µm.
 * @param {string} [color] - Spore print colour.
 */
export function contributionEntry(name, summary, color = '') {
    const round = (n) => Math.round(n * 10) / 10;
    const round2 = (n) => Math.round(n * 100) / 100;
    return {
        name,
        lengthMin: round(summary.length.p5),
        lengthMax: round(summary.length.p95),
        widthMin: round(summary.width.p5),
        widthMax: round(summary.width.p95),
        qMin: round2(summary.q.p5),
        qMax: round2(summary.q.p95),
        printColor: color ? [color] : [],
    };
}

/**
 * A link that opens a prefilled GitHub issue proposing a database entry.
 * Only a summary is sent (no image), which keeps the URL short.
 * @param {string} name - Species name.
 * @param {object} summary - From summarize(), in µm.
 * @param {{color?: string, calibration?: string}} [options]
 * @returns {string}
 */
export function contributionUrl(name, summary, { color = '', calibration = '' } = {}) {
    const entry = contributionEntry(name, summary, color);
    const body = [
        `Proposed species database entry for *${name}*, measured in spore viewer.`,
        '',
        '```json',
        JSON.stringify(entry, null, 2),
        '```',
        '',
        `Description: ${describe(summary, { color })}`,
        calibration ? `Calibration: ${calibration}` : '',
        '',
        'Source / identification notes (how was the species identified? collection details?):',
        '',
    ].join('\n');
    const params = new URLSearchParams({ title: `Species data: ${name}`, labels: 'species-data', body });
    return `${ISSUES_URL}?${params}`;
}

/**
 * One CSV row per spore, with a header.
 * @param {object|null} summary - From summarize().
 */
export function sporesCsv(summary) {
    const unit = summary?.unit ?? 'px';
    const rows = [`spore,length_${unit},width_${unit},q`];
    summary?.spores.forEach((s, i) => rows.push(`${i + 1},${s.length.toFixed(3)},${s.width.toFixed(3)},${s.q.toFixed(3)}`));
    return rows.join('\n') + '\n';
}
