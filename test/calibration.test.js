import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { isValidCalibration, normalizeCalibration } from '../src/calibration.js';

describe('isValidCalibration', () => {
    it('accepts {name, value} with a positive number', () => {
        expect(isValidCalibration({ name: '40x', value: 2.475 })).toBe(true);
    });
    it.each([
        ['null', null],
        ['a string', 'x'],
        ['missing name', { value: 1 }],
        ['empty name', { name: '', value: 1 }],
        ['string value', { name: 'a', value: '1' }],
        ['zero', { name: 'a', value: 0 }],
        ['negative', { name: 'a', value: -2 }],
        ['NaN', { name: 'a', value: NaN }],
        ['Infinity', { name: 'a', value: Infinity }],
    ])('rejects %s', (_label, value) => {
        expect(isValidCalibration(value)).toBe(false);
    });
});

describe('ELP calibration fixture', () => {
    const path = new URL('../calibrations/elp.json', import.meta.url);
    const data = JSON.parse(readFileSync(path, 'utf8'));

    it('is an array of valid calibrations in the saved-data format', () => {
        expect(Array.isArray(data)).toBe(true);
        expect(data.length).toBeGreaterThan(0);
        expect(data.every(isValidCalibration)).toBe(true);
    });
    it('has unique names and magnification-ordered px/µm values', () => {
        const names = data.map(c => c.name);
        expect(new Set(names).size).toBe(names.length);
        const values = data.map(c => c.value);
        expect(values).toEqual([...values].sort((a, b) => a - b));
    });
    it('round-trips through JSON unchanged', () => {
        expect(JSON.parse(JSON.stringify(data))).toEqual(data);
    });
});

describe('normalizeCalibration', () => {
    it('keeps a valid calibration as it is', () => {
        expect(normalizeCalibration({ name: '40x', value: 2.475 })).toEqual({ name: '40x', value: 2.475 });
    });
    it('converts values saved as numeric strings by older versions', () => {
        expect(normalizeCalibration({ name: '40x', value: '2.5' })).toEqual({ name: '40x', value: 2.5 });
        expect(normalizeCalibration({ name: '40x', value: ' 2.5 ' })).toEqual({ name: '40x', value: 2.5 });
    });
    it('converts numeric names to strings', () => {
        expect(normalizeCalibration({ name: 40, value: 1 })).toEqual({ name: '40', value: 1 });
    });
    it('drops extra properties', () => {
        expect(normalizeCalibration({ name: 'a', value: 1, extra: true })).toEqual({ name: 'a', value: 1 });
    });
    it.each([
        ['null', null],
        ['a string', 'x'],
        ['an empty string value', { name: 'a', value: '' }],
        ['a non-numeric string value', { name: 'a', value: 'abc' }],
        ['a zero string value', { name: 'a', value: '0' }],
        ['a missing name', { value: 1 }],
    ])('rejects %s', (_label, value) => {
        expect(normalizeCalibration(value)).toBe(null);
    });
});
