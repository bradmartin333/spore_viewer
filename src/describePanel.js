import { blobs, redrawListeners } from './state.js';
import { getActiveCalibration } from './storage.js';
import { summarize, matchSpecies, contributionUrl } from './describe.js';
import { readDatabase, databaseColors } from './speciesDb.js';

/**
 * The "spore description" panel: the spore print color, possible species
 * from the reference database, and a link to propose a database entry.
 */

const $ = (id) => document.getElementById(id);

/** The species database once loaded (null before, [] if it failed). */
let species = null;
let loading = null;

/** Loads public/species.json the first time the panel is opened. */
function loadSpecies() {
    if (!loading) {
        loading = fetch(`${import.meta.env.BASE_URL}species.json`)
            .then(response => {
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                return response.json();
            })
            .then(data => {
                species = readDatabase(data);
                fillColorSelect();
            })
            .catch(error => {
                console.error('Could not load the species database:', error);
                species = [];
            })
            .finally(update);
    }
    return loading;
}

/** Adds the database's spore print colors to the color dropdown. */
function fillColorSelect() {
    const select = $('printColor');
    const current = select.value;
    select.innerHTML = '<option value="">print color unknown</option>';
    databaseColors(species).forEach(color => {
        const option = document.createElement('option');
        option.value = color;
        option.textContent = color;
        select.appendChild(option);
    });
    select.value = current;
}

/** The current measurements, in µm if a calibration is active. */
function currentSummary() {
    return summarize(blobs, getActiveCalibration()?.value ?? null);
}

/** What the candidate list was last built from (see inputsKey). */
let lastKey = null;

/**
 * Everything the candidate list depends on, as a string: the spores, the
 * calibration, the print color and whether the database has loaded. Redraws
 * happen on every pan, zoom and hover, and most change none of these.
 */
function inputsKey() {
    const coords = blobs.map(({ line1: a, line2: b }) => [a.x1, a.y1, a.x2, a.y2, b.x1, b.y1, b.x2, b.y2].join(','));
    return [
        $('printColor').value,
        species === null ? 'loading' : species.length,
        getActiveCalibration()?.value ?? '',
        coords.join(';'),
    ].join('|');
}

/** Refreshes the candidate list (only while the panel is open, and only if its inputs changed). */
function update() {
    if (!$('describePanel').open) return;
    const key = inputsKey();
    if (key === lastKey) return;
    lastKey = key;
    const summary = currentSummary();
    const color = $('printColor').value;
    $('contribute').disabled = !summary || summary.unit !== 'µm';

    const list = $('candidateList');
    list.innerHTML = '';
    let note = '';
    if (!summary) {
        note = 'Measure some spores (spore mode or detect blobs) to see possible matches.';
    } else if (summary.unit !== 'µm') {
        note = 'Choose a calibration to compare with known species.';
    } else if (species === null) {
        note = 'Loading species data…';
    } else {
        const matches = matchSpecies(summary, species, { color });
        matches.forEach(({ species: entry, score }) => {
            const li = document.createElement('li');
            const name = document.createElement(entry.source ? 'a' : 'span');
            name.textContent = entry.name;
            if (entry.source) {
                name.href = entry.source;
                name.target = '_blank';
                name.rel = 'noopener';
            }
            li.append(name, ` ${Math.round(score * 100)}%`);
            list.appendChild(li);
        });
        if (!matches.length) note = 'No close matches in the species data.';
    }
    $('candidateNote').textContent = note;
}

/** Opens a prefilled GitHub issue proposing these measurements for the database. */
function contribute() {
    const summary = currentSummary();
    if (!summary || summary.unit !== 'µm') return;
    const name = prompt("Which species are these spores from? (scientific name)", "");
    if (!name || !name.trim()) return;
    const url = contributionUrl(name.trim(), summary, {
        color: $('printColor').value,
        calibration: getActiveCalibration()?.name ?? '',
    });
    window.open(url, '_blank', 'noopener');
}

/** Wires up the panel. */
export function initDescribePanel() {
    $('describePanel').addEventListener('toggle', () => {
        if ($('describePanel').open) {
            loadSpecies();
            update();
        }
    });
    $('printColor').addEventListener('change', update);
    $('contribute').addEventListener('click', contribute);
    redrawListeners.push(update);
}
