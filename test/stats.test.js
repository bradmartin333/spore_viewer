import { describe, it, expect } from 'vitest';
import { stats, calculateBlobData } from '../src/stats.js';

const blob = (len1, len2) => ({
    line1: { x1: 0, y1: 0, x2: len1, y2: 0 },
    line2: { x1: 0, y1: 0, x2: 0, y2: len2 },
});

describe('stats', () => {
    it('computes mean, min, max, range and population std dev', () => {
        const s = stats([2, 4, 4, 4, 5, 5, 7, 9]);
        expect(s.count).toBe(8);
        expect(s.mean).toBe(5);
        expect(s.min).toBe(2);
        expect(s.max).toBe(9);
        expect(s.range).toBe(7);
        expect(s.stdDev).toBe(2);
    });
    it('has zero spread for a single value', () => {
        const s = stats([3]);
        expect(s).toMatchObject({ count: 1, mean: 3, range: 0, stdDev: 0 });
    });
});

describe('calculateBlobData', () => {
    it('returns the empty defaults for no blobs', () => {
        const d = calculateBlobData([]);
        expect(d.count).toBe(0);
        expect(d.minX).toBe(Infinity);
    });
    it('reports pixel lengths as 2-decimal strings', () => {
        const d = calculateBlobData([blob(10, 4), blob(30, 8)]);
        expect(d).toEqual({
            averageX: '20.00', averageY: '6.00',
            minX: '10.00', maxX: '30.00', minY: '4.00', maxY: '8.00',
            rangeX: '20.00', rangeY: '4.00',
            standardDeviationX: '10.00', standardDeviationY: '2.00',
            count: 2,
        });
    });
    it('converts to µm using px/µm', () => {
        const d = calculateBlobData([blob(10, 4), blob(30, 8)], 2);
        expect(d.averageX).toBe('10.00');
        expect(d.maxX).toBe('15.00');
        expect(d.averageY).toBe('3.00');
    });
    it('treats a null calibration as pixels', () => {
        expect(calculateBlobData([blob(10, 4)], null).averageX).toBe('10.00');
    });
});
