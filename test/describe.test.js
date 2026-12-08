import { describe as group, it, expect } from 'vitest';
import {
    qClass, percentile, summarize, describe, rangeFit, matchSpecies, exportFilename, sporesCsv, contributionUrl,
} from '../src/describe.js';
import { validateEntry, readDatabase, databaseColors } from '../src/speciesDb.js';

/** A blob with the given length and width, in px. */
const blob = (length, width) => ({
    line1: { x1: 0, y1: 0, x2: length, y2: 0 },
    line2: { x1: 0, y1: 0, x2: 0, y2: width },
});

group('qClass', () => {
    it('uses the standard shape terms', () => {
        expect(qClass(1.0)).toBe('globose');
        expect(qClass(1.1)).toBe('subglobose');
        expect(qClass(1.2)).toBe('broadly ellipsoid');
        expect(qClass(1.5)).toBe('ellipsoid');
        expect(qClass(1.8)).toBe('oblong');
        expect(qClass(2.5)).toBe('elongate');
        expect(qClass(4)).toBe('cylindrical');
    });
    it('puts boundary values in the higher class', () => {
        expect(qClass(1.3)).toBe('ellipsoid');
        expect(qClass(1.6)).toBe('oblong');
    });
});

group('percentile', () => {
    it('interpolates between values', () => {
        expect(percentile([1, 2, 3, 4, 5], 50)).toBe(3);
        expect(percentile([0, 10], 25)).toBe(2.5);
        expect(percentile([7], 95)).toBe(7);
    });
});

group('summarize', () => {
    it('returns null with no spores', () => {
        expect(summarize([])).toBeNull();
    });
    it('converts to µm with a calibration', () => {
        const s = summarize([blob(20, 10), blob(30, 10)], 2);
        expect(s.unit).toBe('µm');
        expect(s.n).toBe(2);
        expect(s.length.mean).toBe(12.5);
        expect(s.width.mean).toBe(5);
        expect(s.q.mean).toBe(2.5);
        expect(s.spores[0]).toEqual({ length: 10, width: 5, q: 2 });
    });
    it('stays in px without one', () => {
        expect(summarize([blob(20, 10)]).unit).toBe('px');
    });
});

group('describe', () => {
    it('writes a short description for a few spores', () => {
        const s = summarize([blob(8, 5), blob(10, 6)], 1);
        expect(describe(s)).toBe('8.1–9.9 × 5–6 µm, Q = 1.6–1.66, Qm = 1.63, oblong, n = 2');
    });
    it('adds extremes in parentheses for five or more spores', () => {
        const s = summarize([7, 8, 9, 10, 11, 12, 20].map(l => blob(l, 5)), 1);
        expect(describe(s)).toMatch(/^\(7\) 7\.3–\d+(\.\d)? \(20\) × 5 µm/);
    });
    it('adds the spore print colour and leaves out the shape in px', () => {
        const s = summarize([blob(8, 5)]);
        expect(describe(s, { color: 'brown' })).toBe('8 × 5 px, Q = 1.6, Qm = 1.6, n = 1; spore print brown');
    });
    it('is empty without spores', () => {
        expect(describe(null)).toBe('');
    });
});

group('rangeFit', () => {
    it('is 1 inside the range and falls off outside', () => {
        expect(rangeFit(8, 7, 9)).toBe(1);
        expect(rangeFit(10, 7, 9)).toBeCloseTo(0.5);
        expect(rangeFit(20, 7, 9)).toBe(0);
    });
});

group('matchSpecies', () => {
    const db = readDatabase({
        species: [
            { name: 'Exact match', lengthMin: 8, lengthMax: 10, widthMin: 5, widthMax: 6, printColor: ['brown'] },
            { name: 'Near miss', lengthMin: 10, lengthMax: 12, widthMin: 5, widthMax: 6, printColor: ['white'] },
            { name: 'Far away', lengthMin: 20, lengthMax: 25, widthMin: 10, widthMax: 12, printColor: ['brown'] },
        ],
    });
    const summary = summarize([blob(9, 5.5)], 1);

    it('ranks closer species first and drops poor fits', () => {
        const names = matchSpecies(summary, db).map(m => m.species.name);
        expect(names).toEqual(['Exact match', 'Near miss']);
    });
    it('penalizes a different spore print colour', () => {
        expect(matchSpecies(summary, db, { color: 'brown' }).map(m => m.species.name)).toEqual(['Exact match']);
    });
    it('ranks equally fitting species by closeness to the middle of their ranges', () => {
        const ties = readDatabase({
            species: [
                { name: 'A edge', lengthMin: 9, lengthMax: 13, widthMin: 5.5, widthMax: 8 },
                { name: 'B centred', lengthMin: 8, lengthMax: 10, widthMin: 5, widthMax: 6 },
            ],
        });
        expect(matchSpecies(summary, ties).map(m => m.species.name)).toEqual(['B centred', 'A edge']);
    });
    it('needs calibrated measurements', () => {
        expect(matchSpecies(summarize([blob(9, 5.5)]), db)).toEqual([]);
    });
});

group('exportFilename', () => {
    it('combines a cleaned image name with the mean size', () => {
        const s = summarize([blob(9, 5.6)], 1);
        expect(exportFilename('my sample (1).png', s)).toBe('my_sample_1_9x5.6um_Q1.61');
    });
    it('falls back to "spores"', () => {
        expect(exportFilename('', null)).toBe('spores');
        expect(exportFilename('###.jpg', null)).toBe('spores');
    });
});

group('contributionUrl', () => {
    it('prefills an issue with a valid database entry', () => {
        const s = summarize([blob(8, 5), blob(10, 6)], 1);
        const url = new URL(contributionUrl('Agaricus testus', s, { color: 'brown', calibration: '40x' }));
        expect(url.origin + url.pathname).toBe('https://github.com/bradmartin333/spore_viewer/issues/new');
        expect(url.searchParams.get('title')).toBe('Species data: Agaricus testus');
        expect(url.searchParams.get('labels')).toBe('species-data');
        const json = url.searchParams.get('body').match(/```json\n([\s\S]*?)\n```/)[1];
        const entry = validateEntry(JSON.parse(json));
        expect(entry).toMatchObject({ name: 'Agaricus testus', lengthMin: 8.1, lengthMax: 9.9, printColor: ['brown'] });
        expect(url.searchParams.get('body')).toContain('Calibration: 40x');
        expect(url.href.length).toBeLessThan(6000);
    });
});

group('sporesCsv', () => {
    it('writes one row per spore', () => {
        expect(sporesCsv(summarize([blob(8, 4)], 1))).toBe('spore,length_µm,width_µm,q\n1,8.000,4.000,2.000\n');
    });
});

group('speciesDb', () => {
    it('validates and normalizes entries', () => {
        expect(validateEntry({ name: ' A b ', lengthMin: '7', lengthMax: 9, widthMin: 4, widthMax: 5, printColor: ['Brown', 3], source: 'https://en.wikipedia.org/wiki/A_b' }))
            .toEqual({ name: 'A b', lengthMin: 7, lengthMax: 9, widthMin: 4, widthMax: 5, printColor: ['brown'], source: 'https://en.wikipedia.org/wiki/A_b' });
        expect(validateEntry({ name: 'x', lengthMin: 9, lengthMax: 7, widthMin: 4, widthMax: 5 })).toBeNull();
        expect(validateEntry({ name: '', lengthMin: 7, lengthMax: 9, widthMin: 4, widthMax: 5 })).toBeNull();
        expect(validateEntry({ name: 'x', lengthMin: 7, lengthMax: 9, widthMin: 4, widthMax: 5, source: 'javascript:alert(1)' }).source).toBeUndefined();
    });
    it('lists the colours in a database', () => {
        expect(databaseColors([{ printColor: ['white', 'cream'] }, { printColor: ['white'] }])).toEqual(['cream', 'white']);
    });
});
