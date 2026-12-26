// Plain measuring in the survey frame. Knows nothing about the reference or about any file format.

export const METRES = {mm: 0.001, cm: 0.01, m: 1, in: 0.0254, ft: 0.3048};
const DIRECTION = {east: [0, 1], west: [0, -1], north: [1, 1], south: [1, -1], up: [2, 1], down: [2, -1]};

/**
 * Turns a source's own numbers into metres east, north, up.
 * `frame`: {unit: 'mm', axes: ['east', 'south'], origin: [0, 15]}. `axes` says where each axis of the source
 * points; `origin` is the survey position, in metres, of the source's zero point. Nothing is guessed.
 */
export function toSurvey(geometry, {unit, axes, origin = []}) {
  const scale = METRES[unit];
  if (!scale) throw new TypeError(`Unknown unit: ${unit}`);
  const to = axes.map(a => DIRECTION[a] ?? (() => { throw new TypeError(`Unknown direction: ${a}`); })());
  if (new Set(to.map(t => t[0])).size !== axes.length) throw new TypeError(`Two axes point the same way: ${axes}`);
  const point = p => {
    if (p.length > axes.length) throw new TypeError(`A point has ${p.length} numbers, the frame names ${axes.length} axes`);
    if (p.length === 2 && to[0][0] + to[1][0] !== 1) throw new TypeError('A plan needs two level axes');
    const out = p.map((_, i) => origin[i] ?? 0);
    p.forEach((v, i) => { out[to[i][0]] += v * scale * to[i][1]; });
    return out;
  };
  const {line, outline, solid} = geometry;
  if (line?.length < 2 || outline?.length < 3) throw new TypeError('A line needs two points, an outline three');
  return {line: line?.map(point), outline: outline?.map(point),
    solid: solid && {points: solid.points.map(point), triangles: solid.triangles}};
}

export const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));

/** Along every point of the line, there and back included. */
export const lengthOf = points => points.slice(1).reduce((sum, p, i) => sum + distance(points[i], p), 0);

/** Area of a simple polygon in plan (shoelace). */
export function areaOf(points) {
  let twice = 0;
  points.forEach(([x, y], i) => { const [u, v] = points[(i + 1) % points.length]; twice += x * v - u * y; });
  return Math.abs(twice) / 2;
}

/** The same corners, each listed once: 3D files repeat a corner for every face that touches it. */
export function weld({points, triangles}) {
  const index = new Map(), corners = [];
  const to = points.map(p => {
    const key = p.map(v => Math.round(v * 1e4)).join(); // 0.1 mm
    if (!index.has(key)) { index.set(key, corners.length); corners.push(p); }
    return index.get(key);
  });
  return {points: corners, triangles: triangles.map(t => t.map(i => to[i]))};
}

/**
 * Volume of a closed body, from the tetrahedra between its triangles and one of its corners. In a closed body every
 * edge is used as often in one direction as in the other; a hole or a face turned inside out breaks this, and the
 * function throws. Several closed bodies that touch are measured together; bodies that overlap are counted twice.
 */
export function volumeOf(solid) {
  const {points, triangles} = weld(solid), balance = new Map();
  for (const [a, b, c] of triangles) for (const [from, to] of [[a, b], [b, c], [c, a]]) {
    const edge = from < to ? `${from} ${to}` : `${to} ${from}`;
    balance.set(edge, (balance.get(edge) ?? 0) + (from < to ? 1 : -1));
  }
  if ([...balance.values()].some(n => n !== 0)) throw new Error('the body is not closed, or a face is turned inside out');
  const [ox, oy, oz] = points[0];
  const six = triangles.reduce((sum, t) => {
    const [[ax, ay, az], [bx, by, bz], [cx, cy, cz]] = t.map(i => [points[i][0] - ox, points[i][1] - oy, points[i][2] - oz]);
    return sum + ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
  }, 0);
  return Math.abs(six) / 6;
}
