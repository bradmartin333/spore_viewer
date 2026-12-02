/**
 * Calculates the Euclidean distance between two points.
 * @param {number} x1 - The x-coordinate of the first point.
 * @param {number} y1 - The y-coordinate of the first point.
 * @param {number} x2 - The x-coordinate of the second point.
 * @param {number} y2 - The y-coordinate of the second point.
 * @returns {number} - The distance between the two points.
 */
export const distance = (x1, y1, x2, y2) => {
    return Math.sqrt(Math.pow(x2 - x1, 2) + Math.pow(y2 - y1, 2));
};

/**
 * Length of a line object.
 * @param {{x1: number, y1: number, x2: number, y2: number}} line
 * @returns {number}
 */
export const lineLength = (line) => distance(line.x1, line.y1, line.x2, line.y2);

/**
 * Checks if two line segments intersect.
 * @param {object} p1 - The starting point of the first line segment {x, y}.
 * @param {object} q1 - The ending point of the first line segment {x, y}.
 * @param {object} p2 - The starting point of the second line segment {x, y}.
 * @param {object} q2 - The ending point of the second line segment {x, y}.
 * @returns {object} - An object indicating if the segments intersect
 * (intersect: boolean) and the intersection point (point: {x, y} | null).
 */
export function lineSegmentIntersection(p1, q1, p2, q2) {
    /**
     * Calculates the orientation of three points (p, q, r).
     * Returns:
     * 0 if the points are collinear.
     * 1 if the points are clockwise.
     * -1 if the points are counterclockwise.
     */
    function orientation(p, q, r) {
        const val = (q.y - p.y) * (r.x - q.x) - (q.x - p.x) * (r.y - q.y);
        if (val === 0) return 0; // Collinear
        return (val > 0) ? 1 : -1; // Clockwise or counterclockwise
    }

    /** Checks if a point 'p' lies within the bounding box of segment 'p1q1'. */
    function onSegment(p, p1, q1) {
        return (
            p.x <= Math.max(p1.x, q1.x) &&
            p.x >= Math.min(p1.x, q1.x) &&
            p.y <= Math.max(p1.y, q1.y) &&
            p.y >= Math.min(p1.y, q1.y)
        );
    }

    // Calculate orientations
    const orient1 = orientation(p1, q1, p2);
    const orient2 = orientation(p1, q1, q2);
    const orient3 = orientation(p2, q2, p1);
    const orient4 = orientation(p2, q2, q1);

    // General case: Segments intersect if orientations are different
    if (orient1 !== orient2 && orient3 !== orient4) {
        // Calculate intersection point using parametric equations
        const denominator = ((p1.x - q1.x) * (p2.y - q2.y) - (p1.y - q1.y) * (p2.x - q2.x));
        if (denominator === 0) {
            return { intersect: false, point: null }; // Parallel lines
        }
        const t = ((p1.x - p2.x) * (p2.y - q2.y) - (p1.y - p2.y) * (p2.x - q2.x)) / denominator;
        const u = -((p1.x - q1.x) * (p1.y - p2.y) - (p1.y - q1.y) * (p1.x - p2.x)) / denominator;

        if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
            const intersectionX = p1.x + t * (q1.x - p1.x);
            const intersectionY = p1.y + t * (q1.y - p1.y);
            return { intersect: true, point: { x: intersectionX, y: intersectionY } };
        } else {
            return { intersect: false, point: null }; // Intersection outside segments
        }
    }

    // Special cases: Collinear points
    if (orient1 === 0 && onSegment(p2, p1, q1)) return { intersect: true, point: p2 };
    if (orient2 === 0 && onSegment(q2, p1, q1)) return { intersect: true, point: q2 };
    if (orient3 === 0 && onSegment(p1, p2, q2)) return { intersect: true, point: p1 };
    if (orient4 === 0 && onSegment(q1, p2, q2)) return { intersect: true, point: q1 };

    // No intersection
    return { intersect: false, point: null };
}

/**
 * Checks if a point lies between the perpendicular lines passing through the
 * endpoints of a line segment.
 * @param {number[]} point - The point to check [x, y].
 * @param {number[]} segmentStart - The starting point of the segment [x, y].
 * @param {number[]} segmentEnd - The ending point of the segment [x, y].
 * @returns {boolean} - True if the point is between the perpendiculars, false otherwise.
 */
export function isPointBetweenPerpendiculars(point, segmentStart, segmentEnd) {
    // Handle the case where the segment is a single point
    if (segmentStart[0] === segmentEnd[0] && segmentStart[1] === segmentEnd[1]) {
        return true; // Consider the point to be "between"
    }

    const segmentVector = [segmentEnd[0] - segmentStart[0], segmentEnd[1] - segmentStart[1]];
    const pointToStartVector = [point[0] - segmentStart[0], point[1] - segmentStart[1]];
    const dot1 = segmentVector[0] * pointToStartVector[0] + segmentVector[1] * pointToStartVector[1];
    const pointToEndVector = [point[0] - segmentEnd[0], point[1] - segmentEnd[1]];
    const dot2 = segmentVector[0] * pointToEndVector[0] + segmentVector[1] * pointToEndVector[1];

    // The point is between the perpendiculars if the dot products have opposite signs or one is zero
    return (dot1 <= 0 && dot2 >= 0) || (dot1 >= 0 && dot2 <= 0);
}
