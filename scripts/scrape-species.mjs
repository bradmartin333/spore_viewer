#!/usr/bin/env node
/**
 * Builds public/species.json from English Wikipedia: every article that uses
 * the {{Mycomorphbox}} template ("mycological characteristics" box) and states
 * a spore size in its text. Spore print colours come from the box.
 *
 * Wikipedia text is CC BY-SA 4.0; each entry links its source article.
 *
 * Usage: node scripts/scrape-species.mjs [--limit N]
 * Run by hand (not in CI). Takes a few minutes; requests are batched and spaced.
 */
import { writeFileSync } from 'node:fs';
import { wikitextToPlain, parseSporeDimensions, parseMycomorphbox } from './lib/parseSpores.js';

const API = 'https://en.wikipedia.org/w/api.php';
const USER_AGENT = 'spore-viewer-data-script/1.0 (static species reference builder)';
const BATCH = 50;
const DELAY_MS = 1000;
const OUTPUT = new URL('../public/species.json', import.meta.url);

const limitArg = process.argv.indexOf('--limit');
const limit = limitArg > 0 ? Number(process.argv[limitArg + 1]) : Infinity;
// A missing or bad limit would scrape nothing and overwrite species.json with an empty list
if (limit !== Infinity && !(Number.isInteger(limit) && limit > 0)) {
    console.error('--limit needs a positive whole number, e.g. --limit 100');
    process.exit(1);
}

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function api(params) {
    const url = `${API}?${new URLSearchParams({ format: 'json', formatversion: '2', maxlag: '5', ...params })}`;
    for (let attempt = 1; ; attempt++) {
        const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
        if (response.ok) {
            const data = await response.json();
            if (!data.error) return data;
            if (data.error.code !== 'maxlag' || attempt >= 5) throw new Error(`${data.error.code}: ${data.error.info}`);
        } else if (attempt >= 5) {
            throw new Error(`HTTP ${response.status} for ${url}`);
        }
        await sleep(DELAY_MS * 5 * attempt); // back off and retry
    }
}

/** Every article title that transcludes the template. */
async function listTitles() {
    const titles = [];
    let cont = {};
    do {
        const data = await api({
            action: 'query', list: 'embeddedin', eititle: 'Template:Mycomorphbox',
            einamespace: '0', eilimit: '500', ...cont,
        });
        titles.push(...data.query.embeddedin.map(p => p.title));
        cont = data.continue ?? null;
        process.stderr.write(`\rlisted ${titles.length} articles`);
        await sleep(DELAY_MS);
    } while (cont && titles.length < limit);
    process.stderr.write('\n');
    return titles.slice(0, limit);
}

/** Wikitext of up to 50 articles. */
async function fetchWikitext(titles) {
    const data = await api({
        action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main',
        titles: titles.join('|'),
    });
    return (data.query.pages ?? [])
        .filter(p => p.revisions?.length)
        .map(p => ({ title: p.title, wikitext: p.revisions[0].slots.main.content }));
}

const titles = await listTitles();
const species = [];
for (let i = 0; i < titles.length; i += BATCH) {
    for (const { title, wikitext } of await fetchWikitext(titles.slice(i, i + BATCH))) {
        const dims = parseSporeDimensions(wikitextToPlain(wikitext));
        if (!dims) continue;
        species.push({
            name: title,
            ...dims,
            printColor: parseMycomorphbox(wikitext) ?? [],
            source: `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`,
        });
    }
    process.stderr.write(`\rread ${Math.min(i + BATCH, titles.length)}/${titles.length}, ${species.length} with spore sizes`);
    await sleep(DELAY_MS);
}
process.stderr.write('\n');

species.sort((a, b) => a.name.localeCompare(b.name));
const output = {
    schemaVersion: 1,
    generated: new Date().toISOString().slice(0, 10),
    source: 'English Wikipedia articles with a mycological characteristics box',
    license: 'CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/); see each entry\'s source',
    species,
};
writeFileSync(OUTPUT, JSON.stringify(output, null, 1) + '\n');
console.log(`wrote ${species.length} species to ${OUTPUT.pathname}`);
