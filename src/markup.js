/**
 * Geometry for markup items: overlay images and drawn shapes. Pure functions
 * on plain objects, so they can be unit-tested without a canvas.
 *
 * An overlay image is {kind: 'image', img, x, y, w, h}.
 * A text label is {kind: 'text', text, color, x, y, w, h}: its box, with h the
 * font size and w the text's width at that size.
 * A shape is {kind: 'shape', type: 'line'|'arrow'|'rect'|'circle', x1, y1, x2, y2, color}.
 * An arrow points from (x1, y1) to (x2, y2).
 * For a circle, (x1, y1) is the centre and (x2, y2) a point on the rim.
 * All coordinates are in base-image pixels.
 */

/** Whether the item is a box (x, y, w, h) that keeps its aspect ratio: an image or text. */
const isBoxItem = (item) => item.kind === 'image' || item.kind === 'text';

/** Whether the item is a straight line or arrow, defined by its two ends. */
const isSegment = (item) => item.kind === 'shape' && (item.type === 'line' || item.type === 'arrow');

/** Distance from point p to the segment a-b. */
export function distanceToSegment(p, a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
    return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** The radius of a circle shape. */
export const circleRadius = (s) => Math.hypot(s.x2 - s.x1, s.y2 - s.y1);

/**
 * The axis-aligned bounding box of an item.
 * @returns {{x: number, y: number, w: number, h: number}}
 */
export function bounds(item) {
    if (isBoxItem(item)) {
        return { x: item.x, y: item.y, w: item.w, h: item.h };
    }
    if (item.type === 'circle') {
        const r = circleRadius(item);
        return { x: item.x1 - r, y: item.y1 - r, w: 2 * r, h: 2 * r };
    }
    const x = Math.min(item.x1, item.x2);
    const y = Math.min(item.y1, item.y2);
    return { x, y, w: Math.abs(item.x2 - item.x1), h: Math.abs(item.y2 - item.y1) };
}

/**
 * Whether the point is on (within `tol` of) an item. Images and shapes are
 * hit anywhere inside them; lines only near the line itself.
 */
export function hitsItem(item, pt, tol) {
    if (isBoxItem(item) || item.type === 'rect') {
        const b = bounds(item);
        return pt.x >= b.x - tol && pt.x <= b.x + b.w + tol && pt.y >= b.y - tol && pt.y <= b.y + b.h + tol;
    }
    if (item.type === 'circle') {
        return Math.hypot(pt.x - item.x1, pt.y - item.y1) <= circleRadius(item) + tol;
    }
    return distanceToSegment(pt, { x: item.x1, y: item.y1 }, { x: item.x2, y: item.y2 }) <= tol;
}

/**
 * The topmost item under the point (later items are drawn on top).
 * @param {object[]} items
 * @returns {object|null}
 */
export function hitTest(items, pt, tol) {
    for (let i = items.length - 1; i >= 0; i--) {
        if (hitsItem(items[i], pt, tol)) return items[i];
    }
    return null;
}

/**
 * The resize handles of an item: the corners of its box for images and
 * rectangles and text, the two ends for a line or arrow, the rim point for a circle.
 * @returns {{name: string, x: number, y: number}[]}
 */
export function handles(item) {
    if (isSegment(item)) {
        return [{ name: 'p1', x: item.x1, y: item.y1 }, { name: 'p2', x: item.x2, y: item.y2 }];
    }
    if (item.kind === 'shape' && item.type === 'circle') {
        return [{ name: 'p2', x: item.x2, y: item.y2 }];
    }
    const b = bounds(item);
    return [
        { name: 'nw', x: b.x, y: b.y },
        { name: 'ne', x: b.x + b.w, y: b.y },
        { name: 'se', x: b.x + b.w, y: b.y + b.h },
        { name: 'sw', x: b.x, y: b.y + b.h },
    ];
}

/** The name of the handle within `tol` of the point, or null. */
export function handleAt(item, pt, tol) {
    const hit = handles(item).find(h => Math.hypot(pt.x - h.x, pt.y - h.y) <= tol);
    return hit ? hit.name : null;
}

/** Moves an item by (dx, dy), in place. */
export function moveItem(item, dx, dy) {
    if (isBoxItem(item)) {
        item.x += dx;
        item.y += dy;
    } else {
        item.x1 += dx;
        item.y1 += dy;
        item.x2 += dx;
        item.y2 += dy;
    }
}

/** The corner opposite each box handle. */
const OPPOSITE = { nw: 'se', ne: 'sw', se: 'nw', sw: 'ne' };

/**
 * Drags a handle of an item to `pt`, in place. Box corners keep the opposite
 * corner fixed; images and text keep their aspect ratio.
 * @param {object} item
 * @param {string} handle - A name from handles(item).
 * @param {{x: number, y: number}} pt
 * @param {number} [minSize=1] - Smallest width/height a box can shrink to.
 */
export function resizeItem(item, handle, pt, minSize = 1) {
    if (handle === 'p1') {
        item.x1 = pt.x;
        item.y1 = pt.y;
        return;
    }
    if (handle === 'p2') {
        item.x2 = pt.x;
        item.y2 = pt.y;
        return;
    }
    const anchor = handles(item).find(h => h.name === OPPOSITE[handle]);
    let w = Math.max(minSize, Math.abs(pt.x - anchor.x));
    let h = Math.max(minSize, Math.abs(pt.y - anchor.y));
    if (isBoxItem(item)) {
        // Keep the aspect ratio, following whichever side was dragged further
        const aspect = item.w / item.h;
        if (w / h > aspect) h = w / aspect; else w = h * aspect;
    }
    const x = handle === 'nw' || handle === 'sw' ? anchor.x - w : anchor.x;
    const y = handle === 'nw' || handle === 'ne' ? anchor.y - h : anchor.y;
    if (isBoxItem(item)) {
        Object.assign(item, { x, y, w, h });
    } else {
        Object.assign(item, { x1: x, y1: y, x2: x + w, y2: y + h });
    }
}

/**
 * Makes a shape from a drag. A 'rect' drag with `square` set (shift held)
 * becomes a square on the side of the drag.
 * @param {'line'|'arrow'|'rect'|'circle'} tool
 * @param {{x: number, y: number}} start
 * @param {{x: number, y: number}} end
 * @param {{square?: boolean, color?: string}} [options]
 * @returns {object} A shape.
 */
export function shapeFromDrag(tool, start, end, { square = false, color = '#ff0000' } = {}) {
    let { x, y } = end;
    if (tool === 'rect' && square) {
        const side = Math.max(Math.abs(end.x - start.x), Math.abs(end.y - start.y));
        x = start.x + side * (end.x < start.x ? -1 : 1);
        y = start.y + side * (end.y < start.y ? -1 : 1);
    }
    return { kind: 'shape', type: tool, x1: start.x, y1: start.y, x2: x, y2: y, color };
}

/**
 * Makes a text label with its top-left corner at `pt`.
 * @param {{x: number, y: number}} pt
 * @param {string} text
 * @param {number} width - The text's width at font size `size`, in image px.
 * @param {number} size - The font size, in image px.
 * @param {string} color
 * @returns {object} A text item.
 */
export function makeText(pt, text, width, size, color) {
    return { kind: 'text', text, color, x: pt.x, y: pt.y, w: Math.max(width, 1), h: size };
}

/**
 * The box around the base image and every markup item, so that "fit to
 * contents" also shows overlays placed off the image.
 * @param {{width: number, height: number}} base - The base image size.
 * @param {object[]} items - Markup items.
 * @returns {{x: number, y: number, w: number, h: number}}
 */
export function contentBounds(base, items) {
    let minX = 0, minY = 0, maxX = base.width, maxY = base.height;
    items.forEach(item => {
        const b = bounds(item);
        minX = Math.min(minX, b.x);
        minY = Math.min(minY, b.y);
        maxX = Math.max(maxX, b.x + b.w);
        maxY = Math.max(maxY, b.y + b.h);
    });
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

/**
 * Where to put a newly added overlay image. The first goes where the single
 * "second image" always went (30% of the base width, near the bottom); each
 * later one is offset down and to the right so they do not stack exactly.
 * @param {{width: number, height: number}} base - The base image size.
 * @param {{width: number, height: number}} img - The overlay's natural size.
 * @param {number} index - How many overlays already exist.
 * @returns {{x: number, y: number, w: number, h: number}}
 */
export function defaultOverlayPlacement(base, img, index) {
    const w = 0.3 * base.width;
    const h = img.width > 0 ? img.height * (w / img.width) : w;
    const step = 0.05 * Math.min(base.width, base.height);
    const x = 0.3 * base.width + index * step;
    const y = 0.85 * base.height - index * step;
    return { x, y, w, h };
}
