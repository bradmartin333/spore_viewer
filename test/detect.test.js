import { describe, it, expect } from 'vitest';
import {
    DETECT_DEFAULTS, normalizeDetectParams, classifyContour, summarizeContours,
    findLongestChord, contourToBlob, isImageBoundary,
} from '../src/detectCore.js';
import { lineLength } from '../src/geometry.js';

describe('normalizeDetectParams', () => {
    it('returns the defaults for missing or invalid input', () => {
        expect(normalizeDetectParams()).toEqual(DETECT_DEFAULTS);
        expect(normalizeDetectParams(null)).toEqual(DETECT_DEFAULTS);
        expect(normalizeDetectParams({ threshold: 'abc', blurKernel: null })).toEqual(DETECT_DEFAULTS);
    });
    it('keeps valid values and accepts numeric strings', () => {
        const p = normalizeDetectParams({ threshold: '90', minCircularity: 0.5 });
        expect(p.threshold).toBe(90);
        expect(p.minCircularity).toBe(0.5);
    });
    it('clamps values to their limits', () => {
        const p = normalizeDetectParams({ threshold: 999, minCircularity: -1, dilateIterations: 50 });
        expect(p.threshold).toBe(255);
        expect(p.minCircularity).toBe(0);
        expect(p.dilateIterations).toBe(10);
    });
    it('makes the blur kernel an odd whole number', () => {
        expect(normalizeDetectParams({ blurKernel: 4 }).blurKernel).toBe(5);
        expect(normalizeDetectParams({ blurKernel: 6.6 }).blurKernel).toBe(7);
        expect(normalizeDetectParams({ blurKernel: 0 }).blurKernel).toBe(1);
        expect(normalizeDetectParams({ blurKernel: 100 }).blurKernel % 2).toBe(1);
    });
    it('never lets the minimum area exceed the maximum', () => {
        const p = normalizeDetectParams({ minAreaFraction: 0.04, maxAreaFraction: 0.01 });
        expect(p.minAreaFraction).toBeLessThanOrEqual(p.maxAreaFraction);
    });
});

describe('classifyContour', () => {
    const params = DETECT_DEFAULTS;
    const imageArea = 1000 * 1000;
    const circle = (r) => ({ area: Math.PI * r * r, perimeter: 2 * Math.PI * r });

    it('accepts a circle of reasonable size', () => {
        expect(classifyContour(circle(20), imageArea, params)).toBeNull();
    });
    it('rejects contours that are too small or too large', () => {
        expect(classifyContour(circle(2), imageArea, params)).toBe('too small');
        expect(classifyContour(circle(600), imageArea, params)).toBe('too large');
    });
    it('rejects thin shapes as not round', () => {
        // A 200 x 4 rectangle: circularity ≈ 0.06
        expect(classifyContour({ area: 800, perimeter: 408 }, imageArea, params)).toBe('not round');
    });
    it('treats a zero perimeter as not round', () => {
        expect(classifyContour({ area: 500, perimeter: 0 }, imageArea, params)).toBe('not round');
    });
});

describe('summarizeContours', () => {
    it('counts accepted contours and each rejection reason', () => {
        const contours = [
            { accepted: true, reason: null },
            { accepted: true, reason: null },
            { accepted: false, reason: 'too small' },
            { accepted: false, reason: 'not round' },
            { accepted: false, reason: 'too small' },
        ];
        expect(summarizeContours(contours)).toBe('2 found · rejected: 2 too small, 1 not round');
    });
    it('omits the rejected part when nothing was rejected', () => {
        expect(summarizeContours([])).toBe('0 found');
    });
});

/** Flat points around an axis-aligned ellipse centred at (cx, cy). */
function ellipse(cx, cy, a, b, n = 72) {
    const pts = [];
    for (let i = 0; i < n; i++) {
        const t = (2 * Math.PI * i) / n;
        pts.push(Math.round(cx + a * Math.cos(t)), Math.round(cy + b * Math.sin(t)));
    }
    return pts;
}

describe('findLongestChord', () => {
    it('finds the diagonal of a rectangle', () => {
        const { p1, p2 } = findLongestChord([0, 0, 40, 0, 40, 30, 0, 30]);
        expect(Math.hypot(p2[0] - p1[0], p2[1] - p1[1])).toBe(50);
    });
    it('returns nulls for fewer than two points', () => {
        expect(findLongestChord([5, 5])).toEqual({ p1: null, p2: null });
    });
});

describe('contourToBlob', () => {
    it('measures the axes of an ellipse', () => {
        const blob = contourToBlob(ellipse(100, 100, 40, 20), DETECT_DEFAULTS);
        expect(blob).not.toBeNull();
        expect(lineLength(blob.line1)).toBeCloseTo(80, 0);
        // The width line is shortened by perpendicularLengthFactor
        expect(lineLength(blob.line2)).toBeGreaterThan(20 * 2 * 0.85);
        // (points are rounded to whole pixels, hence the slack)
        expect(lineLength(blob.line2)).toBeLessThanOrEqual(40 * DETECT_DEFAULTS.perpendicularLengthFactor + 2);
    });
    it('returns null without enough points', () => {
        expect(contourToBlob([1, 1], DETECT_DEFAULTS)).toBeNull();
    });
});

describe('isImageBoundary', () => {
    const box = (x0, y0, x1, y1) => [x0, y0, x1, y0, x1, y1, x0, y1];
    it('recognises the frame of the whole image', () => {
        expect(isImageBoundary(box(0, 0, 99, 49), 100, 50)).toBe(true);
        expect(isImageBoundary(box(1, 1, 98, 48), 100, 50)).toBe(true);
    });
    it('keeps small contours and ones touching only some edges', () => {
        expect(isImageBoundary(box(10, 10, 20, 20), 100, 50)).toBe(false);
        expect(isImageBoundary(box(0, 10, 20, 20), 100, 50)).toBe(false);
        expect(isImageBoundary(box(0, 0, 99, 30), 100, 50)).toBe(false);
        expect(isImageBoundary([], 100, 50)).toBe(false);
    });
});
