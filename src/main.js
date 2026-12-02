import { baseImage, INITIAL_IMAGE } from './state.js';
import { initUI } from './ui.js';
import { initInteraction } from './interaction.js';

// Module scripts run after the document has been parsed, so the DOM is ready.
initUI();

// Zoom/pan tracking fits the transform to the loaded image, so wait for the
// window load event, which also waits for the initial image.
window.addEventListener('load', initInteraction);

baseImage.src = INITIAL_IMAGE; // Set the initial image source (after handlers are attached)
