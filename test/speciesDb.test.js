import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { validateEntry } from '../src/speciesDb.js';

describe('public/species.json', () => {
    const data = JSON.parse(readFileSync(new URL('../public/species.json', import.meta.url), 'utf-8'));

    it('has a schema version, licence and species', () => {
        expect(data.schemaVersion).toBe(1);
        expect(data.license).toMatch(/CC BY-SA/);
        expect(data.species.length).toBeGreaterThan(0);
    });
    it('contains only valid entries, each with a Wikipedia or GitHub source', () => {
        const invalid = data.species.filter(entry => {
            const valid = validateEntry(entry);
            return !valid || !/^https:\/\/(en\.wikipedia\.org|github\.com)\//.test(valid.source ?? '');
        });
        expect(invalid).toEqual([]);
    });
    it('has unique names', () => {
        const names = data.species.map(s => s.name);
        expect(new Set(names).size).toBe(names.length);
    });
    it('has plausible spore sizes (µm)', () => {
        const implausible = data.species.filter(s => s.widthMin < 0.5 || s.lengthMax > 200 || s.widthMax > s.lengthMax);
        expect(implausible).toEqual([]);
    });
});
