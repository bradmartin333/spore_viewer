import { lineLength } from './geometry.js';

/**
 * Descriptive statistics for a list of numbers (population standard deviation).
 * @param {number[]} values
 * @returns {{count: number, mean: number, min: number, max: number, range: number, stdDev: number}}
 */
export function stats(values) {
    const count = values.length;
    const mean = values.reduce((a, b) => a + b, 0) / count;
    const min = Math.min(...values);
    const max = Math.max(...values);
    const variance = values.reduce((acc, val) => acc + Math.pow(val - mean, 2), 0) / count;
    return { count, mean, min, max, range: max - min, stdDev: Math.sqrt(variance) };
}

/**
 * Calculates statistics for the lengths of each blob's two lines
 * (line1 = "X", line2 = "Y"). Values are formatted to 2 decimals as strings,
 * except `count`, which is a number.
 * @param {Array<{line1: object, line2: object}>} blobs
 * @param {number|null} [pxPerMicron] - If given, lengths are converted from px to µm.
 * @returns {object} averageX/Y, minX/Y, maxX/Y, rangeX/Y, standardDeviationX/Y, count.
 */
export function calculateBlobData(blobs, pxPerMicron = null) {
    if (blobs.length === 0) {
        return {
            averageX: 0,
            averageY: 0,
            minX: Infinity,
            maxX: -Infinity,
            minY: Infinity,
            maxY: -Infinity,
            rangeX: 0,
            rangeY: 0,
            standardDeviationX: 0,
            standardDeviationY: 0,
            count: 0
        };
    }

    const scale = pxPerMicron || 1;
    const x = stats(blobs.map(blob => lineLength(blob.line1) / scale));
    const y = stats(blobs.map(blob => lineLength(blob.line2) / scale));
    const fmt = (n) => n.toFixed(2);

    return {
        averageX: fmt(x.mean),
        averageY: fmt(y.mean),
        minX: fmt(x.min),
        maxX: fmt(x.max),
        minY: fmt(y.min),
        maxY: fmt(y.max),
        rangeX: fmt(x.range),
        rangeY: fmt(y.range),
        standardDeviationX: fmt(x.stdDev),
        standardDeviationY: fmt(y.stdDev),
        count: x.count
    };
}
