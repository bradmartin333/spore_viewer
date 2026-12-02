import { canvas, ctx, baseImage, points, lines, blobs, calibrations, state } from './state.js';
import { lineLength, lineSegmentIntersection, isPointBetweenPerpendiculars } from './geometry.js';
import { redraw } from './render.js';
import { addCalibration, setCalibrationMode } from './ui.js';

const ZOOM_STEP = 1.1;
const MIN_SCALE = 0.1;
const MAX_SCALE = 10;
/** One wheel notch zooms by this many steps. */
const WHEEL_STEPS = 3;

/**
 * Enables zooming and panning functionality on the canvas.
 * It overrides the canvas context's transformation methods to keep track
 * of the current transformation matrix, and adds ctx.transformedPoint().
 * @param {CanvasRenderingContext2D} ctx - The canvas rendering context.
 */
export function trackTransforms(ctx) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", 'svg');
    let xform = svg.createSVGMatrix();
    ctx.getTransform = () => xform;

    const savedTransforms = [];
    const save = ctx.save;
    ctx.save = function () {
        savedTransforms.push(xform.translate(0, 0));
        return save.call(ctx);
    };

    const restore = ctx.restore;
    ctx.restore = function () {
        xform = savedTransforms.pop();
        return restore.call(ctx);
    };

    const scale = ctx.scale;
    ctx.scale = function (sx, sy) {
        xform = xform.scaleNonUniform(sx, sy);
        return scale.call(ctx, sx, sy);
    };

    const rotate = ctx.rotate;
    ctx.rotate = function (radians) {
        xform = xform.rotate(radians * 180 / Math.PI);
        return rotate.call(ctx, radians);
    };

    const translate = ctx.translate;
    ctx.translate = function (dx, dy) {
        xform = xform.translate(dx, dy);
        return translate.call(ctx, dx, dy);
    };

    const transform = ctx.transform;
    ctx.transform = function (a, b, c, d, e, f) {
        const m2 = svg.createSVGMatrix();
        m2.a = a; m2.b = b; m2.c = c; m2.d = d; m2.e = e; m2.f = f;
        xform = xform.multiply(m2);
        return transform.call(ctx, a, b, c, d, e, f);
    };

    const setTransform = ctx.setTransform;
    ctx.setTransform = function (a, b, c, d, e, f) {
        xform.a = a;
        xform.b = b;
        xform.c = c;
        xform.d = d;
        xform.e = e;
        xform.f = f;
        return setTransform.call(ctx, a, b, c, d, e, f);
    };

    const pt = svg.createSVGPoint();
    const fit = Math.min(canvas.width / baseImage.width, canvas.height / baseImage.height);
    ctx.setTransform(fit, 0, 0, fit,
        (canvas.width - baseImage.width * fit) / 2,
        (canvas.height - baseImage.height * fit) / 2);
    ctx.transformedPoint = function (x, y) {
        pt.x = x; pt.y = y;
        return pt.matrixTransform(xform.inverse());
    };
}

/**
 * Converts a mouse event to image-space coordinates.
 * @param {MouseEvent} evt
 * @returns {{x: number, y: number}}
 */
function eventToImagePoint(evt) {
    const rect = canvas.getBoundingClientRect();
    return ctx.transformedPoint(evt.clientX - rect.left, evt.clientY - rect.top);
}

/**
 * Constrains the end of the second line to be perpendicular to the first.
 * Mutates and returns `pt`.
 */
function constrainPerpendicular(pt) {
    const line = lines[0];

    // Ensure p1 has the lower y-value for consistent perpendicular calculation
    const p1 = { x: line.x1, y: line.y1 };
    const p2 = { x: line.x2, y: line.y2 };
    if (p1.y > p2.y) {
        [p1.x, p2.x] = [p2.x, p1.x];
        [p1.y, p2.y] = [p2.y, p1.y];
    }
    lines[0].x1 = p1.x;
    lines[0].x2 = p2.x;
    lines[0].y1 = p1.y;
    lines[0].y2 = p2.y;

    const dy = line.y2 - line.y1;
    const dx = line.x2 - line.x1;
    const m = dy / dx; // slope of line 0
    const b = line.y1 - m * line.x1; // y-intercept of line 0
    const side = (dy * points[2].x) - (dx * points[2].y) + b;
    const angle = Math.atan2(dy, dx) + Math.PI / 2.0; // perpendicular angle
    const magnitude = Math.sqrt(Math.pow(pt.x - lines[1].x1, 2) + Math.pow(pt.y - lines[1].y1, 2));
    const offsetX = Math.cos(angle) * magnitude;
    const offsetY = Math.sin(angle) * magnitude;

    // Adjust the perpendicular line's end point based on the side of the third point
    if (side > 0) {
        if (pt.x > lines[1].x1) {
            pt.x = lines[1].x1 - offsetX;
            pt.y = lines[1].y1 - offsetY;
        } else {
            pt.x = lines[1].x1 + offsetX;
            pt.y = lines[1].y1 + offsetY;
        }
    } else {
        if (pt.y > lines[1].y1) {
            pt.x = lines[1].x1 + offsetX;
            pt.y = lines[1].y1 + offsetY;
        } else {
            pt.x = lines[1].x1 - offsetX;
            pt.y = lines[1].y1 - offsetY;
        }
    }
    return pt;
}

/**
 * Moves the end of the line being drawn to `pt` (constrained to be
 * perpendicular to the first line when drawing the second line).
 */
function updatePendingLine(pt) {
    if (lines.length === 2) {
        pt = constrainPerpendicular(pt);
    }
    lines[lines.length - 1].x2 = pt.x;
    lines[lines.length - 1].y2 = pt.y;
}

/**
 * Asks the user for a true length and a name for the segment just drawn,
 * then stores it as a calibration (px/µm) and switches back to spore mode.
 */
function promptForCalibration() {
    let measurement = 0;
    while (true) {
        measurement = prompt("Enter the true measurment for this segment (Units = µm)", "");
        if (measurement && !(Number(measurement) > 0)) {
            alert("Please enter a valid number for the measurement.");
        } else {
            break;
        }
    }
    if (!measurement) return;

    while (true) {
        const name = prompt("Enter the name for this calibration", "");
        if (!name) return; // Exit if no name is provided

        if (calibrations.some(cal => cal.name === name)) {
            const overwrite = confirm(`The calibration name "${name}" already exists. Do you want to overwrite it?`);
            if (!overwrite) continue; // Prompt for a new name
        }

        // Calculate the px/µm ratio, rounded to 3 decimal places
        const rawPxPerMicron = lineLength(lines[0]) / parseFloat(measurement);
        const pxPerMicron = Math.round(rawPxPerMicron * 1000) / 1000;
        addCalibration(name, pxPerMicron);
        alert(`${name} calibration added: ${pxPerMicron} px/µm`);
        setCalibrationMode(false); // Back to spore mode
        return;
    }
}

/**
 * Handles a (non-drag) click: adds points and lines, creating a blob on the
 * fourth point, or a calibration in scale mode after the second point.
 */
function handleClick(evt) {
    const pt = eventToImagePoint(evt);

    // The third point must lie between the perpendiculars of the first line
    if (points.length === 2) {
        const ok = isPointBetweenPerpendiculars([pt.x, pt.y], [lines[0].x1, lines[0].y1], [lines[0].x2, lines[0].y2]);
        if (!ok) return;
    }

    // The fourth point must make the second line intersect the first
    if (points.length === 3) {
        const intersection = lineSegmentIntersection(
            { x: lines[0].x1, y: lines[0].y1 },
            { x: lines[0].x2, y: lines[0].y2 },
            { x: lines[1].x1, y: lines[1].y1 },
            { x: pt.x, y: pt.y } // Use the current click as the end of the second line
        );
        if (!intersection.intersect) return;
    }

    // Touch has no hover, so the pending line end is set by the tap itself
    if (points.length % 2 === 1) {
        updatePendingLine({ x: pt.x, y: pt.y });
    }

    points.push({ x: pt.x, y: pt.y, idx: points.length });

    // Start a new line if it's the first point of a pair
    if (points.length % 2 === 1) {
        lines.push({ x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y });
    }

    // Create a blob when the fourth point is added
    if (points.length === 4) {
        // lines[0] should be longer than lines[1], swap them if this is not true
        if (lineLength(lines[1]) > lineLength(lines[0])) {
            lines.push(lines[0]);
            lines.shift();
        }
        blobs.push({ line1: lines[0], line2: lines[1] });
        lines.length = 0;
        points.length = 0;
    }

    // If in scale mode, prompt the user for text entry after the second point
    if (points.length === 2 && state.calibrationMode) {
        promptForCalibration();
        points.length = 0;
        lines.length = 0;
    }

    redraw();
}

/** Removes in-progress points and any blob under the cursor (right click). */
function handleContextMenu(evt) {
    const pt = eventToImagePoint(evt);

    // If points.length > 2 remove only the points beyond the first two and delete lines[1]
    if (points.length > 2) {
        evt.preventDefault();
        points.splice(2);
        lines.splice(1, 1);
    } else if (points.length > 0) { // Fewer than 3 points: clear all points and lines
        evt.preventDefault();
        points.length = 0;
        lines.length = 0;
    }

    // Remove any blob whose "diamond" contains the click
    for (let i = blobs.length - 1; i >= 0; i--) {
        const { line1, line2 } = blobs[i];
        if (isPointBetweenPerpendiculars([pt.x, pt.y], [line1.x1, line1.y1], [line1.x2, line1.y2]) &&
            isPointBetweenPerpendiculars([pt.x, pt.y], [line2.x1, line2.y1], [line2.x2, line2.y2])) {
            evt.preventDefault();
            blobs.splice(i, 1);
        }
    }

    redraw();
}

/**
 * Installs zoom/pan tracking on the canvas and wires up mouse interaction.
 * Must run after the base image has loaded (the initial transform fits it).
 */
export function initInteraction() {
    trackTransforms(ctx);
    redraw();

    let lastX = canvas.width / 2;
    let lastY = canvas.height / 2;
    let dragStart = null;
    let dragged = false;
    let downX = 0;
    let downY = 0;
    /** Active pointers (mouse button, fingers) by pointerId -> canvas position. */
    const pointers = new Map();
    let pinchDistance = 0;

    const updateLast = (evt) => {
        lastX = evt.offsetX || (evt.pageX - canvas.offsetLeft);
        lastY = evt.offsetY || (evt.pageY - canvas.offsetTop);
    };

    /** Zooms by `factor` around the canvas point (cx, cy). */
    const zoomAt = (factor, cx, cy) => {
        const pt = ctx.transformedPoint(cx, cy);
        ctx.translate(pt.x, pt.y);
        ctx.scale(factor, factor);
        ctx.translate(-pt.x, -pt.y);
        redraw();
    };

    const pinchState = () => {
        const [a, b] = [...pointers.values()];
        return { distance: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
    };

    // Start of a possible pan (or a pinch, with a second finger)
    canvas.addEventListener('pointerdown', (evt) => {
        document.body.style.userSelect = 'none';
        canvas.setPointerCapture(evt.pointerId);
        updateLast(evt);
        pointers.set(evt.pointerId, { x: lastX, y: lastY });
        if (pointers.size === 2) {
            dragStart = null;
            pinchDistance = pinchState().distance;
            dragged = true; // a pinch must never count as a click
        } else if (pointers.size === 1) {
            dragStart = ctx.transformedPoint(lastX, lastY);
            downX = evt.clientX;
            downY = evt.clientY;
            dragged = false;
        }
    }, false);

    // Pan or pinch while touching; stretch the line being drawn on mouse hover
    canvas.addEventListener('pointermove', (evt) => {
        updateLast(evt);
        if (pointers.has(evt.pointerId)) {
            pointers.set(evt.pointerId, { x: lastX, y: lastY });
        }
        if (pointers.size === 2) {
            const { distance: d, cx, cy } = pinchState();
            const factor = pinchDistance > 0 ? d / pinchDistance : 1;
            const newScale = ctx.getTransform().a * factor;
            if (newScale >= MIN_SCALE && newScale <= MAX_SCALE) zoomAt(factor, cx, cy);
            pinchDistance = d;
            return;
        }
        // Touch jitter must not turn a tap into a drag; a mouse moves freely
        const movedFar = Math.hypot(evt.clientX - downX, evt.clientY - downY) > 4;
        if (evt.pointerType === 'mouse' || !dragStart || movedFar) {
            dragged = true;
        }
        if (dragStart && dragged) {
            const pt = ctx.transformedPoint(lastX, lastY);
            ctx.translate(pt.x - dragStart.x, pt.y - dragStart.y);
            redraw();
        } else if (evt.pointerType === 'mouse' && !dragStart && points.length % 2 === 1) {
            // Drawing the second point of a line
            updatePendingLine(eventToImagePoint(evt));
            redraw();
        }
    }, false);

    const endPointer = (evt) => {
        pointers.delete(evt.pointerId);
        pinchDistance = 0;
        dragStart = null;
    };
    canvas.addEventListener('pointerup', endPointer, false);
    canvas.addEventListener('pointercancel', endPointer, false);

    // Zoom around the last mouse position, limited to MIN_SCALE..MAX_SCALE
    canvas.addEventListener('wheel', (evt) => {
        evt.preventDefault();
        if (evt.deltaY) {
            const steps = evt.deltaY < 0 ? WHEEL_STEPS : -WHEEL_STEPS;
            const zoomingIn = steps > 0;
            const newScale = ctx.getTransform().a * Math.pow(ZOOM_STEP, zoomingIn ? 1 : -1);
            if ((newScale < MIN_SCALE && !zoomingIn) || (newScale > MAX_SCALE && zoomingIn)) return;
            zoomAt(Math.pow(ZOOM_STEP, steps), lastX, lastY);
        }
    }, { passive: false });

    canvas.addEventListener('click', (evt) => {
        if (!dragged) {
            handleClick(evt);
        }
        dragged = false;
    }, false);

    canvas.addEventListener('contextmenu', handleContextMenu, false);
}
