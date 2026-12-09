/**
 * Parsers for building public/species.json from Wikipedia article wikitext.
 * Pure functions, unit-tested in test/parseSpores.test.js.
 */

const NUM = String.raw`\d+(?:\.\d+)?`;
const DASH = String.raw`\s*[–—-]\s*`;
// A range such as "7–9", "(6–)7–9(–11)" or a single "8"; group 1/2 are the main range
const RANGE = String.raw`(?:\(\s*${NUM}${DASH}\)\s*)?(${NUM})(?:${DASH}(${NUM}))?(?:\s*\(${DASH}${NUM}\s*\))?`;
const UNIT = String.raw`(?:µm|μm|um\b|micrometres?|micrometers?|microns?|µ|μ)`;
const DIMENSIONS = new RegExp(String.raw`${RANGE}\s*(?:×|x|X|by)\s*${RANGE}\s*${UNIT}`, 'g');

/** Words that, when they are the nearest subject before a measurement, mean it is not a spore. */
const OTHER_STRUCTURES = /\b(basidi(?:a|um|oles?)|cystidi(?:a|um)|cheilocystidia|pleurocystidia|hyph(?:a|ae)|asci|ascus|cells?|paraphyses|setae|caulocystidia|pileocystidia|sterigmata|conidia)\b/gi;
const SPORE = /\b(?:basidio|asco)?spores?\b/gi;

/**
 * Turns wikitext into plain text: drops references, comments, files and
 * most templates, and keeps link labels and the text inside formatting
 * templates such as {{nowrap}} and {{val}}.
 * @param {string} wikitext
 * @returns {string}
 */
export function wikitextToPlain(wikitext) {
    let text = wikitext
        .replace(/<!--[\s\S]*?-->/g, '')
        .replace(/<ref[^>]*\/>/gi, '')
        .replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '')
        .replace(/\{\{\s*(?:nowrap|nobr|small)\s*\|([^{}]*)\}\}/gi, '$1')
        .replace(/\{\{\s*(?:frac|sfrac)\s*\|[^{}]*\}\}/gi, '')
        .replace(/\{\{\s*(?:snd|ndash)\s*\}\}/gi, '–')
        .replace(/\{\{\s*(?:mdash)\s*\}\}/gi, '—')
        .replace(/\{\{\s*(?:times|x)\s*\}\}/gi, '×')
        .replace(/\{\{\s*(?:micro|mu)\s*\}\}/gi, 'µ')
        .replace(/\[\[(?:File|Image):[^\]]*(?:\[\[[^\]]*\]\][^\]]*)*\]\]/gi, '')
        .replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, '$1')
        .replace(/'{2,}/g, '')
        .replace(/&nbsp;|&#160;/g, ' ')
        .replace(/&ndash;|&#8211;/g, '–')
        .replace(/&times;|&#215;/g, '×')
        .replace(/&micro;|&mu;/g, 'µ')
        .replace(/<[^>]+>/g, '');
    // Remove the remaining templates, innermost first
    let previous;
    do {
        previous = text;
        text = text.replace(/\{\{[^{}]*\}\}/g, '');
    } while (text !== previous);
    return text.replace(/[ \t]+/g, ' ');
}

/** The position just after the last match of `re` in `text`, or -1. */
function lastMatchEnd(re, text) {
    let end = -1;
    for (const m of text.matchAll(re)) end = m.index + m[0].length;
    return end;
}

/**
 * A sentence end: a line break, or a full stop followed by a capital letter,
 * unless the stop closes an abbreviation such as "ca." or "e.g.".
 */
const SENTENCE_END = /\n|(?<!\b(?:ca|c|approx|cf|e\.g|i\.e|var|sp|spp|subsp))\.\s+(?=[A-Z])/g;

/** Where the sentence containing position `index` starts. */
function sentenceStart(text, index) {
    let start = 0;
    for (const m of text.slice(0, index).matchAll(SENTENCE_END)) start = m.index + m[0].length;
    return start;
}

/**
 * Finds the first spore measurement in plain text, such as
 * "spores measure 7–9 by 4–5 µm" or "(6–)7–9 × 4–5 μm". Measurements whose
 * nearest preceding subject (within the same sentence) is another structure,
 * such as basidia or cystidia, are skipped. Parenthesized extremes are
 * ignored; the main range is returned.
 * @param {string} text
 * @returns {{lengthMin: number, lengthMax: number, widthMin: number, widthMax: number}|null}
 */
export function parseSporeDimensions(text) {
    for (const m of text.matchAll(DIMENSIONS)) {
        const before = text.slice(sentenceStart(text, m.index), m.index);
        const sporeAt = lastMatchEnd(SPORE, before);
        if (sporeAt < 0 || lastMatchEnd(OTHER_STRUCTURES, before) > sporeAt) continue;

        let [lengthMin, lengthMax, widthMin, widthMax] = [m[1], m[2] ?? m[1], m[3], m[4] ?? m[3]].map(Number);
        // Some articles give width first
        if (lengthMax < widthMax) {
            [lengthMin, lengthMax, widthMin, widthMax] = [widthMin, widthMax, lengthMin, lengthMax];
        }
        if (lengthMin > lengthMax || widthMin > widthMax) continue;
        if (widthMin <= 0 || lengthMax > 200) continue; // not a plausible spore size
        return { lengthMin, lengthMax, widthMin, widthMax };
    }
    return null;
}

/**
 * Reads the spore print colours from a {{mycomorphbox}} in wikitext.
 * @param {string} wikitext
 * @returns {string[]|null} Lower-case colour names, or null if there is no box.
 */
export function parseMycomorphbox(wikitext) {
    const start = wikitext.search(/\{\{\s*mycomorphbox/i);
    if (start < 0) return null;
    // Find the end of the template, allowing nested templates
    let depth = 0;
    let end = start;
    for (let i = start; i < wikitext.length - 1; i++) {
        if (wikitext[i] === '{' && wikitext[i + 1] === '{') { depth++; i++; }
        else if (wikitext[i] === '}' && wikitext[i + 1] === '}') {
            depth--; i++;
            if (depth === 0) { end = i + 1; break; }
        }
    }
    const box = wikitext.slice(start, end);
    const colors = [];
    for (const m of box.matchAll(/\|\s*sporePrintColou?r\d*\s*=\s*([^|}\n]*)/gi)) {
        const value = m[1].trim().toLowerCase();
        if (value && !colors.includes(value)) colors.push(value);
    }
    return colors;
}
