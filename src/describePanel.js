import { canvas, blobs, state, redrawListeners } from './state.js';
import { getActiveCalibration } from './storage.js';
import { summarize, describe, matchSpecies, exportFilename, sporesCsv, contributionUrl } from './describe.js';
import { readDatabase, databaseColors } from './speciesDb.js';
import { downloadFile } from './download.js';

/**
 * The "spore description" panel: a live description of the measured spores,
 * possible species from the reference database, exports, and a link to
 * propose a database entry.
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

/** Adds the database's spore print colours to the colour dropdown. */
function fillColorSelect() {
    const select = $('printColor');
    const current = select.value;
    select.innerHTML = '<option value="">unknown</option>';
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

/** Refreshes the description and the candidate list (only while the panel is open). */
function update() {
    if (!$('describePanel').open) return;
    const summary = currentSummary();
    const color = $('printColor').value;
    const text = describe(summary, { color });
    $('describeText').textContent = text ||
        'Measure some spores (spore mode or detect blobs) to see their description here.';
    ['copyDescription', 'exportMetadata', 'contribute'].forEach(id => { $(id).disabled = !summary; });
    $('contribute').disabled = !summary || summary.unit !== 'µm';

    const list = $('candidateList');
    list.innerHTML = '';
    let note = '';
    if (summary && summary.unit !== 'µm') {
        note = 'Choose a calibration to compare with known species.';
    } else if (summary && species === null) {
        note = 'Loading species data…';
    } else if (summary) {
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
            const detail = document.createElement('span');
            detail.className = 'candidate-detail';
            const colors = entry.printColor.length ? `, print ${entry.printColor.join('/')}` : '';
            detail.textContent = ` ${entry.lengthMin}–${entry.lengthMax} × ${entry.widthMin}–${entry.widthMax} µm${colors} (fit ${Math.round(score * 100)}%)`;
            li.append(name, detail);
            list.appendChild(li);
        });
        if (!matches.length) note = 'No close matches in the species data.';
    }
    $('candidateNote').textContent = note;
    $('candidates').hidden = !summary;
}

/** Downloads the measurements as JSON and CSV. */
function exportMetadata() {
    const summary = currentSummary();
    if (!summary) return;
    const calibration = getActiveCalibration();
    const color = $('printColor').value;
    const name = exportFilename(state.imageName, summary);
    const metadata = {
        image: state.imageName,
        exported: new Date().toISOString(),
        calibration: calibration ? { name: calibration.name, pxPerMicron: calibration.value } : null,
        unit: summary.unit,
        sporePrintColor: color || null,
        description: describe(summary, { color }),
        summary: { n: summary.n, length: summary.length, width: summary.width, q: summary.q },
        spores: summary.spores,
    };
    downloadFile(JSON.stringify(metadata, null, 2), `${name}.json`, 'application/json');
    downloadFile(sporesCsv(summary), `${name}.csv`, 'text/csv');
}

/** Downloads the canvas as a PNG named after the image and measurements. */
function saveImage() {
    const name = exportFilename(state.imageName, currentSummary());
    canvas.toBlob(blob => {
        if (blob) downloadFile(blob, `${name}.png`);
    }, 'image/png');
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
    $('copyDescription').addEventListener('click', () => {
        const text = describe(currentSummary(), { color: $('printColor').value });
        navigator.clipboard?.writeText(text).catch(() => prompt("Copy the description:", text));
    });
    $('exportMetadata').addEventListener('click', exportMetadata);
    $('saveImage').addEventListener('click', saveImage);
    $('contribute').addEventListener('click', contribute);
    redrawListeners.push(update);
}
