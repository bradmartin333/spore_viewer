import { describe, it, expect } from 'vitest';
import { wheelSteps, clampZoomFactor, MIN_SCALE, MAX_SCALE } from '../src/zoom.js';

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
