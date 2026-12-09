import { describe, it, expect } from 'vitest';
import { wikitextToPlain, parseSporeDimensions, parseMycomorphbox } from '../scripts/lib/parseSpores.js';

describe('parseSporeDimensions', () => {
    const dims = (lengthMin, lengthMax, widthMin, widthMax) => ({ lengthMin, lengthMax, widthMin, widthMax });

    it('does not treat abbreviations such as "ca." as sentence ends', () => {
        expect(parseSporeDimensions('Spores measure ca. 7–9 × 4–5 µm.')).toEqual(dims(7, 9, 4, 5));
        expect(parseSporeDimensions('The spores are approx. 10 by 6 µm')).toEqual(dims(10, 10, 6, 6));
        // A real sentence end still separates the spores from another structure
        expect(parseSporeDimensions('Spores are smooth. Basidia are 20–30 × 5–7 µm.')).toBeNull();
    });

    it('reads "by" and "×" forms with either micro sign', () => {
        expect(parseSporeDimensions('The spores measure 7–9 by 4–5 µm.')).toEqual(dims(7, 9, 4, 5));
        expect(parseSporeDimensions('Spores are 7.5–9.2 × 4–5.5 μm, smooth.')).toEqual(dims(7.5, 9.2, 4, 5.5));
        expect(parseSporeDimensions('Spores 10-12 x 6-7 micrometres')).toEqual(dims(10, 12, 6, 7));
    });
    it('ignores parenthesized extremes', () => {
        expect(parseSporeDimensions('Basidiospores (6–)7–9(–11) × 4–5 µm')).toEqual(dims(7, 9, 4, 5));
    });
    it('accepts single values', () => {
        expect(parseSporeDimensions('The spores are 8 by 5 µm')).toEqual(dims(8, 8, 5, 5));
    });
    it('swaps width-first measurements', () => {
        expect(parseSporeDimensions('spores 4–5 by 7–9 µm')).toEqual(dims(7, 9, 4, 5));
    });
    it('skips measurements of other structures', () => {
        const text = 'The spores are smooth. The basidia are 25–30 by 7–9 µm. Spores measure 8–10 by 5–6 µm.';
        expect(parseSporeDimensions(text)).toEqual(dims(8, 10, 5, 6));
        expect(parseSporeDimensions('Spores are smooth, and the cystidia measure 40–60 by 10–15 µm.')).toBeNull();
    });
    it('needs spores mentioned in the same sentence', () => {
        expect(parseSporeDimensions('The cap is 3–5 by 2–3 µm thick. Spores are white.')).toBeNull();
    });
    it('returns null when there is no measurement', () => {
        expect(parseSporeDimensions('The spores are white.')).toBeNull();
    });
});

describe('wikitextToPlain', () => {
    it('keeps link labels and measurement text, drops references', () => {
        const wikitext = "The [[spore]]s measure {{nowrap|7–9 by 4–5}}&nbsp;[[micrometre|µm]].<ref>Smith 2001</ref>";
        expect(wikitextToPlain(wikitext)).toBe('The spores measure 7–9 by 4–5 µm.');
    });
    it('turns dash and times templates into characters', () => {
        expect(wikitextToPlain('spores 7{{ndash}}9{{times}}4{{snd}}5 µm')).toBe('spores 7–9×4–5 µm');
    });
    it('removes other templates, including nested ones', () => {
        expect(wikitextToPlain('a {{cite|x={{y}}}} b')).toBe('a b');
    });
    it('parses end to end', () => {
        const wikitext = "Its spores are {{nowrap|8–11&nbsp;by 5–7&nbsp;[[micrometre|μm]]}}.";
        expect(parseSporeDimensions(wikitextToPlain(wikitext))).toEqual({ lengthMin: 8, lengthMax: 11, widthMin: 5, widthMax: 7 });
    });
});

describe('parseMycomorphbox', () => {
    it('reads spore print colours', () => {
        const wikitext = `{{Mycomorphbox
| name = Agaricus campestris
| capShape = convex
| sporePrintColor = brown
| sporePrintColor2 = Purple-brown
| howEdible = choice
}}
Text`;
        expect(parseMycomorphbox(wikitext)).toEqual(['brown', 'purple-brown']);
    });
    it('returns null without a mycomorphbox', () => {
        expect(parseMycomorphbox('{{Taxobox}} no box here')).toBeNull();
    });
});
