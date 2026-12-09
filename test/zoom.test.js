import { describe, it, expect } from 'vitest';
import { wheelSteps, clampZoomFactor, fitTransform, MIN_SCALE, MAX_SCALE } from '../src/zoom.js';

describe('wheelSteps', () => {
    it('zooms about 3 steps per mouse notch', () => {
        expect(wheelSteps(-100, 0)).toBeCloseTo(3);
        expect(wheelSteps(100, 0)).toBeCloseTo(-3);
        expect(wheelSteps(-3, 1)).toBe(3); // Firefox line mode
    });
    it('zooms trackpad deltas proportionally', () => {
        expect(wheelSteps(-2, 0)).toBeCloseTo(0.06);
    });
    it('limits a single event to 6 steps', () => {
        expect(wheelSteps(-10000, 0)).toBe(6);
        expect(wheelSteps(1, 2)).toBe(-6);
    });
});

describe('clampZoomFactor', () => {
    it('passes factors within range through', () => {
        expect(clampZoomFactor(1, 1.5)).toBeCloseTo(1.5);
    });
    it('stops at MAX_SCALE', () => {
        expect(9 * clampZoomFactor(9, 1.331)).toBeCloseTo(MAX_SCALE);
        expect(clampZoomFactor(MAX_SCALE, 2)).toBe(1);
    });
    it('stops at MIN_SCALE', () => {
        expect(0.15 * clampZoomFactor(0.15, 0.5)).toBeCloseTo(MIN_SCALE);
        expect(clampZoomFactor(MIN_SCALE, 0.5)).toBe(1);
    });
});

describe('fitTransform', () => {
    it('fits a wide box to the canvas width, centred vertically', () => {
        const t = fitTransform(800, 600, { x: 0, y: 0, w: 1600, h: 400 });
        expect(t.scale).toBe(0.5);
        expect(t.offsetX).toBe(0);
        expect(t.offsetY).toBe(200);
    });
    it('fits a tall box to the canvas height, centred horizontally', () => {
        const t = fitTransform(800, 600, { x: 0, y: 0, w: 300, h: 1200 });
        expect(t.scale).toBe(0.5);
        expect(t.offsetX).toBe(325);
        expect(t.offsetY).toBe(0);
    });
    it('accounts for the box origin and padding', () => {
        const t = fitTransform(800, 600, { x: -100, y: -50, w: 780, h: 290 }, 10);
        expect(t.scale).toBe(1);
        // The box's corners land inside the padded canvas
        expect(-100 * t.scale + t.offsetX).toBe(10);
        expect(-50 * t.scale + t.offsetY).toBe(155);
    });
});
