import { describe, it, expect } from 'vitest';
import { distance, lineLength, lineSegmentIntersection, isPointBetweenPerpendiculars } from '../src/geometry.js';

describe('distance / lineLength', () => {
    it('computes a 3-4-5 triangle', () => {
        expect(distance(0, 0, 3, 4)).toBe(5);
        expect(lineLength({ x1: 1, y1: 1, x2: 4, y2: 5 })).toBe(5);
    });
    it('is zero for identical points and symmetric', () => {
        expect(distance(2, 2, 2, 2)).toBe(0);
        expect(distance(0, 0, -3, -4)).toBe(distance(-3, -4, 0, 0));
    });
});

describe('lineSegmentIntersection', () => {
    const P = (x, y) => ({ x, y });

    it('finds the crossing point of two crossing segments', () => {
        const r = lineSegmentIntersection(P(0, 0), P(10, 10), P(0, 10), P(10, 0));
        expect(r.intersect).toBe(true);
        expect(r.point.x).toBeCloseTo(5);
        expect(r.point.y).toBeCloseTo(5);
    });
    it('detects a T junction', () => {
        const r = lineSegmentIntersection(P(0, 0), P(10, 0), P(5, 5), P(5, 0));
        expect(r.intersect).toBe(true);
        expect(r.point).toEqual({ x: 5, y: 0 });
    });
    it('rejects lines that would cross only if extended', () => {
        expect(lineSegmentIntersection(P(0, 0), P(1, 1), P(5, 0), P(5, 10)).intersect).toBe(false);
    });
    it('rejects parallel segments', () => {
        expect(lineSegmentIntersection(P(0, 0), P(10, 0), P(0, 1), P(10, 1)).intersect).toBe(false);
    });
    it('handles overlapping collinear segments', () => {
        expect(lineSegmentIntersection(P(0, 0), P(10, 0), P(5, 0), P(15, 0)).intersect).toBe(true);
    });
    it('rejects disjoint collinear segments', () => {
        expect(lineSegmentIntersection(P(0, 0), P(1, 0), P(5, 0), P(6, 0)).intersect).toBe(false);
    });
});

describe('isPointBetweenPerpendiculars', () => {
    const start = [0, 0];
    const end = [10, 0];

    it('accepts points in the band between the endpoints', () => {
        expect(isPointBetweenPerpendiculars([5, 7], start, end)).toBe(true);
        expect(isPointBetweenPerpendiculars([5, -7], start, end)).toBe(true);
    });
    it('accepts points exactly on a perpendicular', () => {
        expect(isPointBetweenPerpendiculars([0, 3], start, end)).toBe(true);
        expect(isPointBetweenPerpendiculars([10, 3], start, end)).toBe(true);
    });
    it('rejects points beyond either end', () => {
        expect(isPointBetweenPerpendiculars([-1, 0], start, end)).toBe(false);
        expect(isPointBetweenPerpendiculars([11, 0], start, end)).toBe(false);
    });
    it('works for diagonal segments', () => {
        expect(isPointBetweenPerpendiculars([5, 5], [0, 0], [10, 10])).toBe(true);
        expect(isPointBetweenPerpendiculars([12, 12], [0, 0], [10, 10])).toBe(false);
    });
    it('treats a zero-length segment as always between', () => {
        expect(isPointBetweenPerpendiculars([99, 99], [1, 1], [1, 1])).toBe(true);
    });
});
