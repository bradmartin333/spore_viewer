import { describe, it, expect } from 'vitest';
import {
    distanceToSegment, bounds, hitTest, handleAt, moveItem, resizeItem,
    shapeFromDrag, defaultOverlayPlacement, handles, makeText, contentBounds,
} from '../src/markup.js';

const image = () => ({ kind: 'image', img: null, x: 10, y: 10, w: 100, h: 50 });
const rect = () => ({ kind: 'shape', type: 'rect', x1: 0, y1: 0, x2: 20, y2: 10, color: 'red' });
const line = () => ({ kind: 'shape', type: 'line', x1: 0, y1: 0, x2: 100, y2: 0, color: 'red' });
const circle = () => ({ kind: 'shape', type: 'circle', x1: 50, y1: 50, x2: 60, y2: 50, color: 'red' });

describe('distanceToSegment', () => {
    it('measures to the nearest point on the segment, not the infinite line', () => {
        expect(distanceToSegment({ x: 50, y: 5 }, { x: 0, y: 0 }, { x: 100, y: 0 })).toBe(5);
        expect(distanceToSegment({ x: 103, y: 4 }, { x: 0, y: 0 }, { x: 100, y: 0 })).toBe(5);
    });
    it('handles a zero-length segment', () => {
        expect(distanceToSegment({ x: 3, y: 4 }, { x: 0, y: 0 }, { x: 0, y: 0 })).toBe(5);
    });
});

describe('bounds', () => {
    it('normalizes a rectangle drawn right-to-left', () => {
        expect(bounds({ kind: 'shape', type: 'rect', x1: 20, y1: 10, x2: 0, y2: 0 })).toEqual({ x: 0, y: 0, w: 20, h: 10 });
    });
    it('boxes a circle around its centre', () => {
        expect(bounds(circle())).toEqual({ x: 40, y: 40, w: 20, h: 20 });
    });
});

describe('hitTest', () => {
    it('returns the topmost item under the point', () => {
        const a = rect();
        const b = rect();
        expect(hitTest([a, b], { x: 5, y: 5 }, 0)).toBe(b);
    });
    it('hits lines only near the line', () => {
        expect(hitTest([line()], { x: 50, y: 2 }, 3)).not.toBeNull();
        expect(hitTest([line()], { x: 50, y: 10 }, 3)).toBeNull();
    });
    it('hits inside circles and images, and misses outside', () => {
        expect(hitTest([circle()], { x: 55, y: 55 }, 0)).not.toBeNull();
        expect(hitTest([circle()], { x: 70, y: 70 }, 0)).toBeNull();
        expect(hitTest([image()], { x: 60, y: 30 }, 0)).not.toBeNull();
        expect(hitTest([image()], { x: 5, y: 5 }, 0)).toBeNull();
    });
});

describe('handleAt', () => {
    it('finds box corners, line ends and the circle rim point', () => {
        expect(handleAt(image(), { x: 110, y: 60 }, 2)).toBe('se');
        expect(handleAt(line(), { x: 0, y: 1 }, 2)).toBe('p1');
        expect(handleAt(circle(), { x: 60, y: 50 }, 2)).toBe('p2');
        expect(handleAt(image(), { x: 60, y: 30 }, 2)).toBeNull();
    });
});

describe('moveItem', () => {
    it('moves images and shapes', () => {
        const i = image();
        moveItem(i, 5, -5);
        expect([i.x, i.y, i.w, i.h]).toEqual([15, 5, 100, 50]);
        const l = line();
        moveItem(l, 1, 2);
        expect([l.x1, l.y1, l.x2, l.y2]).toEqual([1, 2, 101, 2]);
    });
});

describe('resizeItem', () => {
    it('keeps the opposite corner of a rectangle fixed', () => {
        const r = rect();
        resizeItem(r, 'se', { x: 40, y: 30 });
        expect(bounds(r)).toEqual({ x: 0, y: 0, w: 40, h: 30 });
        resizeItem(r, 'nw', { x: 10, y: 20 });
        expect(bounds(r)).toEqual({ x: 10, y: 20, w: 30, h: 10 });
    });
    it('keeps the aspect ratio of an image', () => {
        const i = image(); // 100 x 50 at (10, 10)
        resizeItem(i, 'se', { x: 210, y: 20 });
        expect(i.w / i.h).toBeCloseTo(2);
        expect([i.x, i.y, i.w]).toEqual([10, 10, 200]);
    });
    it('does not shrink below the minimum size', () => {
        const r = rect();
        resizeItem(r, 'se', { x: 0, y: 0 }, 2);
        expect(bounds(r)).toEqual({ x: 0, y: 0, w: 2, h: 2 });
    });
    it('moves a line end or a circle rim', () => {
        const l = line();
        resizeItem(l, 'p2', { x: 5, y: 5 });
        expect([l.x2, l.y2]).toEqual([5, 5]);
    });
});

describe('shapeFromDrag', () => {
    it('makes lines, rectangles and circles', () => {
        expect(shapeFromDrag('line', { x: 0, y: 0 }, { x: 3, y: 4 }, { color: 'blue' }))
            .toEqual({ kind: 'shape', type: 'line', x1: 0, y1: 0, x2: 3, y2: 4, color: 'blue' });
        expect(shapeFromDrag('circle', { x: 0, y: 0 }, { x: 3, y: 4 }).type).toBe('circle');
    });
    it('makes a square on the side of the drag when shift is held', () => {
        const s = shapeFromDrag('rect', { x: 10, y: 10 }, { x: 0, y: 30 }, { square: true });
        expect(s.type).toBe('rect');
        expect(bounds(s)).toEqual({ x: -10, y: 10, w: 20, h: 20 });
        expect(bounds(shapeFromDrag('rect', { x: 0, y: 0 }, { x: 5, y: 8 }))).toEqual({ x: 0, y: 0, w: 5, h: 8 });
    });
    it('makes arrows that behave like lines', () => {
        const a = shapeFromDrag('arrow', { x: 0, y: 0 }, { x: 100, y: 0 });
        expect(a.type).toBe('arrow');
        expect(handles(a).map(h => h.name)).toEqual(['p1', 'p2']);
        expect(hitTest([a], { x: 50, y: 2 }, 3)).toBe(a);
        expect(hitTest([a], { x: 50, y: 20 }, 3)).toBe(null);
    });
});

describe('text labels', () => {
    const text = () => makeText({ x: 10, y: 20 }, 'spore', 50, 10, 'red');
    it('is a box at the point', () => {
        expect(bounds(text())).toEqual({ x: 10, y: 20, w: 50, h: 10 });
        expect(hitTest([text()], { x: 30, y: 25 }, 0)).not.toBe(null);
    });
    it('moves', () => {
        const t = text();
        moveItem(t, 5, -5);
        expect([t.x, t.y]).toEqual([15, 15]);
    });
    it('keeps its proportions when resized', () => {
        const t = text();
        resizeItem(t, 'se', { x: 110, y: 22 });
        expect(t.w / t.h).toBeCloseTo(5);
        expect(t.w).toBeCloseTo(100);
        expect([t.x, t.y]).toEqual([10, 20]);
    });
});

describe('contentBounds', () => {
    const base = { width: 100, height: 50 };
    it('is the base image when there is no markup', () => {
        expect(contentBounds(base, [])).toEqual({ x: 0, y: 0, w: 100, h: 50 });
    });
    it('grows to include items off the image', () => {
        const overlay = { kind: 'image', img: null, x: 80, y: -20, w: 50, h: 30 };
        expect(contentBounds(base, [overlay, line()])).toEqual({ x: 0, y: -20, w: 130, h: 70 });
    });
});

describe('defaultOverlayPlacement', () => {
    const base = { width: 1000, height: 800 };
    it('puts the first overlay where the second image used to go', () => {
        expect(defaultOverlayPlacement(base, { width: 200, height: 100 }, 0)).toEqual({ x: 300, y: 680, w: 300, h: 150 });
    });
    it('offsets later overlays', () => {
        const a = defaultOverlayPlacement(base, { width: 200, height: 100 }, 0);
        const b = defaultOverlayPlacement(base, { width: 200, height: 100 }, 1);
        expect(b.x).toBeGreaterThan(a.x);
        expect(b.y).not.toBe(a.y);
    });
});
