import { canvas, ctx, baseImage, markupItems, points, lines, blobs, state, detectDebug, redrawListeners } from './state.js';
import { bounds, circleRadius, handles } from './markup.js';
import { getCanvasColor, getBarColor, getMeasureColor, getNotes, getActiveCalibration } from './storage.js';
import { lineLength } from './geometry.js';
import { calculateBlobData } from './stats.js';

/**
 * Strokes a line, with the width given in screen pixels (compensated for zoom).
 * @param {{x1: number, y1: number, x2: number, y2: number}} line
 * @param {string} color - Stroke colour.
 * @param {number} screenWidth - Line width in screen pixels.
 */
function strokeLine(line, color, screenWidth) {
    ctx.beginPath();
    ctx.moveTo(line.x1, line.y1);
    ctx.lineTo(line.x2, line.y2);
    ctx.strokeStyle = color;
    ctx.lineWidth = screenWidth / ctx.getTransform().a;
    ctx.stroke();
    ctx.closePath();
}

/**
 * Adjusts the label position to prevent overlap with line endpoints.
 * @param {number} x - The initial x-coordinate of the label.
 * @param {number} y - The initial y-coordinate of the label.
 * @param {object} line - The line object {x1, y1, x2, y2}.
 * @param {number} labelWidth - The width of the label text.
 * @returns {object} - The adjusted x and y coordinates of the label.
 */
function adjustLabelPosition(x, y, line, labelWidth) {
    const zoom = ctx.getTransform().a; // Get the current zoom level
    const buffer = 10 / zoom; // Adjust the buffer based on zoom level

    let newX = x;
    let newY = y;

    // Check if label overlaps with line endpoints, adjust if necessary
    if (Math.abs(x - line.x1) < buffer && Math.abs(y - line.y1) < buffer) {
        newX = line.x1 + (line.x1 > line.x2 ? -labelWidth - buffer : buffer);
        newY = line.y1 + (line.y1 > line.y2 ? -buffer : buffer);
    } else if (Math.abs(x - line.x2) < buffer && Math.abs(y - line.y2) < buffer) {
        newX = line.x2 + (line.x2 > line.x1 ? buffer : -labelWidth - buffer);
        newY = line.y2 + (line.y2 > line.y1 ? buffer : -buffer);
    }

    return { x: newX, y: newY };
}

/**
 * Strokes a closed polygon given as flat [x0, y0, x1, y1, ...] coordinates,
 * with the width in screen pixels.
 * @param {ArrayLike<number>} pts
 * @param {string} color
 * @param {number} screenWidth
 */
function strokePolygon(pts, color, screenWidth) {
    if (pts.length < 4) return;
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) {
        ctx.lineTo(pts[i], pts[i + 1]);
    }
    ctx.closePath();
    ctx.strokeStyle = color;
    ctx.lineWidth = screenWidth / ctx.getTransform().a;
    ctx.stroke();
}

/** Draws the blob-detection debug view (threshold mask or contours), if one is chosen. */
function drawDetectDebug() {
    if (detectDebug.view === 'mask' && detectDebug.mask) {
        ctx.globalAlpha = 0.5;
        ctx.drawImage(detectDebug.mask, 0, 0);
        ctx.globalAlpha = 1.0;
    } else if (detectDebug.view === 'contours') {
        detectDebug.contours.forEach(c => strokePolygon(c.pts, c.accepted ? 'limegreen' : 'red', 1));
    }
}

/** Arrowhead length, in screen pixels. */
const ARROWHEAD_SIZE = 12;

/** Fills an arrowhead at the (x2, y2) end of a line. */
function fillArrowhead(item) {
    const size = ARROWHEAD_SIZE / ctx.getTransform().a;
    const angle = Math.atan2(item.y2 - item.y1, item.x2 - item.x1);
    const spread = Math.PI / 7;
    ctx.beginPath();
    ctx.moveTo(item.x2, item.y2);
    ctx.lineTo(item.x2 - size * Math.cos(angle - spread), item.y2 - size * Math.sin(angle - spread));
    ctx.lineTo(item.x2 - size * Math.cos(angle + spread), item.y2 - size * Math.sin(angle + spread));
    ctx.closePath();
    ctx.fillStyle = item.color;
    ctx.fill();
}

/** Draws one markup item: an overlay image, a text label or a shape (2 px on screen). */
function drawMarkupItem(item) {
    if (item.kind === 'image') {
        ctx.drawImage(item.img, item.x, item.y, item.w, item.h);
        return;
    }
    if (item.kind === 'text') {
        ctx.save();
        ctx.font = `${item.h}px Arial`;
        ctx.textBaseline = 'top';
        ctx.fillStyle = item.color;
        // Scale to the stored width so a resized label stays in its box
        const natural = ctx.measureText(item.text).width || 1;
        ctx.translate(item.x, item.y);
        ctx.scale(item.w / natural, 1);
        ctx.fillText(item.text, 0, 0);
        ctx.restore();
        return;
    }
    if (item.type === 'line' || item.type === 'arrow') {
        strokeLine(item, item.color, 2);
        if (item.type === 'arrow') fillArrowhead(item);
        return;
    }
    ctx.beginPath();
    if (item.type === 'circle') {
        ctx.arc(item.x1, item.y1, circleRadius(item), 0, 2 * Math.PI);
    } else {
        const b = bounds(item);
        ctx.rect(b.x, b.y, b.w, b.h);
    }
    ctx.strokeStyle = item.color;
    ctx.lineWidth = 2 / ctx.getTransform().a;
    ctx.stroke();
}

/** Outlines the selected markup item and draws its resize handles. */
function drawSelection() {
    const item = state.selectedItem;
    if (!item || state.mode !== 'markup') return;
    const zoom = ctx.getTransform().a;
    const b = bounds(item);
    ctx.save();
    ctx.setLineDash([4 / zoom, 4 / zoom]);
    ctx.strokeStyle = '#007BFF';
    ctx.lineWidth = 1 / zoom;
    ctx.strokeRect(b.x, b.y, b.w, b.h);
    ctx.restore();
    const size = 8 / zoom;
    ctx.fillStyle = 'white';
    ctx.strokeStyle = '#007BFF';
    ctx.lineWidth = 1 / zoom;
    handles(item).forEach(h => {
        ctx.fillRect(h.x - size / 2, h.y - size / 2, size, size);
        ctx.strokeRect(h.x - size / 2, h.y - size / 2, size, size);
    });
}

/** Tints the help icon green on the first visit and black afterwards. */
function updateHelpIcon(firstVisit) {
    const questionIcon = document.querySelector('.fa-circle-question');
    if (questionIcon) {
        questionIcon.style.color = firstVisit ? 'green' : 'black';
    }
}

/** Draws the measured blobs (pairs of lines) with their length labels. */
function drawBlobs(calibration) {
    const color = getMeasureColor();
    blobs.forEach(blob => {
        strokeLine(blob.line1, color, 2);
        strokeLine(blob.line2, color, 2);

        let line1Length = lineLength(blob.line1);
        let line2Length = lineLength(blob.line2);
        let units = 'px';
        ctx.font = `${12 / ctx.getTransform().a}px Arial`; // Adjust font size based on zoom
        ctx.fillStyle = 'black';

        // If an active calibration is selected, convert the lengths to micrometers
        if (calibration) {
            line1Length /= calibration.value;
            line2Length /= calibration.value;
            units = 'µm';
        }

        const textLine1 = `${line1Length.toFixed(2)} ${units}`;
        const textLine2 = `${line2Length.toFixed(2)} ${units}`;
        const labelWidthLine1 = ctx.measureText(textLine1).width;
        const labelWidthLine2 = ctx.measureText(textLine2).width;

        // Draw text near the second endpoint of each line
        const label1Pos = adjustLabelPosition(blob.line1.x2, blob.line1.y2, blob.line1, labelWidthLine1);
        ctx.fillText(textLine1, label1Pos.x, label1Pos.y);
        const label2Pos = adjustLabelPosition(blob.line2.x2, blob.line2.y2, blob.line2, labelWidthLine2);
        ctx.fillText(textLine2, label2Pos.x, label2Pos.y);
    });
}

/** Draws the scale bar and its label in the bottom-left corner. */
function drawScaleBar(calibration, barColor, inset) {
    const bottomLeft = ctx.transformedPoint(inset, canvas.height - inset);
    let scaleBarLength = 100.0 / ctx.getTransform().a;
    // If the scale bar length is greater than 10, round it to the nearest multiple of 10.
    if (scaleBarLength > 10) {
        scaleBarLength = Math.round(scaleBarLength / 10) * 10;
    } else {
        scaleBarLength = Math.round(scaleBarLength);
    }
    let scaleBarValue = scaleBarLength; // Default value in pixels
    if (calibration) {
        scaleBarValue /= calibration.value; // Convert to micrometers
        scaleBarValue = scaleBarValue > 1 ? scaleBarValue.toFixed(0) : scaleBarValue.toFixed(2);
    }
    if (scaleBarLength >= 1) {
        strokeLine({ x1: bottomLeft.x, y1: bottomLeft.y, x2: bottomLeft.x + scaleBarLength, y2: bottomLeft.y }, barColor, 5);

        // Draw scale bar text aligned in the center of the scale bar horizontally
        ctx.font = `bold ${12 / ctx.getTransform().a}px Arial`;
        ctx.fillStyle = barColor;
        const scaleText = `${scaleBarValue} ${calibration ? 'µm' : 'px'}`;
        const labelWidth = ctx.measureText(scaleText).width;
        ctx.fillText(
            scaleText,
            bottomLeft.x + scaleBarLength / 2 - labelWidth / 2,
            bottomLeft.y - 7 / ctx.getTransform().a);
    }
}

/** Builds the text shown in the bottom-right data panel. */
function buildDataString(calibration) {
    const notes = getNotes();
    let dataString = notes.map(note => note + "\n").join('');

    // On a first visit the welcome stays up until the user measures a spore
    // or adds a note
    if (blobs.length > 0 || notes.length > 0) {
        state.firstVisit = false;
    }
    updateHelpIcon(state.firstVisit);
    if (state.firstVisit) {
        dataString = "welcome to spore viewer!\n" +
            "click the ? below to learn how to use this tool";
    } else if (blobs.length > 0) {
        if (dataString.length > 0) {
            dataString += "\n";
        }
        const data = calculateBlobData(blobs, calibration?.value ?? null);
        const unit = calibration ? 'µm' : 'px';
        dataString += `range = (${data.minX} - ${data.maxX}) x (${data.minY} - ${data.maxY}) ${unit}\n` +
            `avg = ${data.averageX} x ${data.averageY} ${unit}, n = ${data.count}, Q = ${(data.averageX / data.averageY).toFixed(2)}\n` +
            `stddev = ${data.standardDeviationX} x ${data.standardDeviationY} ${unit}${calibration ? `, ${calibration.name} (${calibration.value} px/µm)` : ''}\n`;
    }
    return dataString;
}

/** Draws the data panel in the bottom-right corner. */
function drawDataPanel(dataString, canvasColor, barColor, inset) {
    const bottomRight = ctx.transformedPoint(canvas.width - inset, canvas.height - inset);
    const zoom = ctx.getTransform().a;
    ctx.font = `bold ${12 / zoom}px Arial`;
    ctx.fillStyle = 'black';
    const dataLines = dataString.split('\n');
    dataLines.reverse();
    const longestLine = dataLines.reduce((a, b) => a.length > b.length ? a : b, '');
    const labelWidth = ctx.measureText(longestLine).width;
    const labelPos = {
        x: bottomRight.x - labelWidth - 10 / zoom,
        y: bottomRight.y - 10 / zoom
    };
    ctx.fillStyle = canvasColor;
    ctx.globalAlpha = 0.75;
    ctx.fillRect(labelPos.x - 5 / zoom,
        labelPos.y - 15 / zoom * dataLines.length,
        labelWidth + 10 / zoom,
        16 / zoom * dataLines.length);
    ctx.globalAlpha = 1.0;
    ctx.fillStyle = barColor;
    dataLines.forEach((line, index) => {
        ctx.fillText(line, labelPos.x, labelPos.y - index * 15 / zoom);
    });
}

/**
 * Redraws the canvas with the current image, transformations, and drawn elements.
 */
export function redraw() {
    // Nothing can be drawn until trackTransforms has run (on window load);
    // initInteraction redraws once it has
    if (!ctx.transformedPoint) return;

    // Clear the canvas based on the current transformation
    const p1 = ctx.transformedPoint(0, 0);
    const p2 = ctx.transformedPoint(canvas.width, canvas.height);
    ctx.clearRect(p1.x, p1.y, p2.x - p1.x, p2.y - p1.y);

    // Save the current context state
    ctx.save();

    // Scale and center the image
    const scaleX = canvas.width / baseImage.width;
    const scaleY = canvas.height / baseImage.height;
    const scale = Math.min(scaleX, scaleY);
    const offsetX = (canvas.width - baseImage.width * scale) / 2;
    const offsetY = (canvas.height - baseImage.height * scale) / 2;
    ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Fill the entire canvas with the selected color
    const canvasColor = getCanvasColor();
    ctx.fillStyle = canvasColor;
    ctx.fillRect(-canvas.width * 10, -canvas.height * 10, canvas.width * 30, canvas.height * 30);
    ctx.restore();

    // Draw the image
    ctx.drawImage(baseImage, 0, 0);
    drawDetectDebug();

    markupItems.forEach(drawMarkupItem);
    if (state.draftShape) drawMarkupItem(state.draftShape);

    ctx.save(); // Save again for drawing elements with zoom/pan

    const calibration = getActiveCalibration();

    drawBlobs(calibration);

    // Draw individual lines
    lines.forEach(line => strokeLine(line, 'blue', 3));

    // Draw points
    points.forEach(point => {
        ctx.beginPath();
        ctx.arc(point.x, point.y, 5 / ctx.getTransform().a, 0, 2 * Math.PI); // Adjust radius based on zoom
        ctx.fillStyle = state.mode === 'scale' ? 'yellow' : point.idx > 1 ? 'green' : 'red';
        ctx.fill();
        ctx.closePath();
    });

    drawSelection();

    const barColor = getBarColor();
    const inset = 10;
    drawScaleBar(calibration, barColor, inset);

    const dataString = buildDataString(calibration);
    if (dataString.length > 0) {
        drawDataPanel(dataString, canvasColor, barColor, inset);
    }

    // Restore the context state
    ctx.restore();

    redrawListeners.forEach(listener => listener());
}
