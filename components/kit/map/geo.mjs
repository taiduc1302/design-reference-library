/** Map kit, the numbers: Web Mercator, GeoJSON, scale bar, view. No DOM. */
export class MapError extends TypeError {
  constructor(message) { super(message); this.name = 'MapError'; }
}
export const LIMITS = Object.freeze({ features: 500, points: 20000, minZoom: 0, maxZoom: 20, lat: 85.0511 });
export const fail = (path, message) => { throw new MapError(`${path} ${message}`); };
export const TONES = Object.freeze(['normal', 'strong', 'quiet']);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Longitude and latitude to a place on the world square, 0 to 1 from the north-west corner; and back. */
export const project = ([lon, lat]) => { const s = Math.sin((clamp(lat, -LIMITS.lat, LIMITS.lat) * Math.PI) / 180); return [(lon + 180) / 360, 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)]; };
export const unproject = ([x, y]) => [x * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI];

export function position(p, path) {
  if (!Array.isArray(p) || p.length < 2 || !p.slice(0, 2).every((v) => typeof v === 'number' && Number.isFinite(v))) fail(path, 'must be [longitude, latitude]');
  if (Math.abs(p[0]) > 180 || Math.abs(p[1]) > 90) fail(path, `is outside the world: [${p[0]}, ${p[1]}]; the order is longitude, latitude`);
  return [p[0], p[1]];
}

/** GeoJSON → [{ name, text, kind, tone, type: 'point'|'line'|'area', parts: [[ [x, y] … ]] }] on the world square. */
export function readFeatures(geo) {
  if (geo === undefined) return [];
  if (geo?.type !== 'FeatureCollection' || !Array.isArray(geo.features)) fail('features', 'must be a GeoJSON FeatureCollection');
  if (geo.features.length > LIMITS.features) fail('features', `has ${geo.features.length} features; the limit is ${LIMITS.features}`);
  let count = 0;
  return geo.features.map((f, i) => {
    const at = `features[${i}]`; const g = f?.geometry; const p = f?.properties ?? {};
    const words = (k, must) => (typeof p[k] === 'string' && p[k].trim() ? p[k].trim() : p[k] === undefined && !must ? null : fail(`${at}.properties.${k}`, 'must be a text'));
    if (p.tone !== undefined && !TONES.includes(p.tone)) fail(`${at}.properties.tone`, `must be one of ${TONES.join(', ')}`);
    const row = (list, path, least) => { if (!Array.isArray(list) || list.length < least) fail(path, `must hold at least ${least} positions`); count += list.length; if (count > LIMITS.points) fail('features', `have more than ${LIMITS.points} positions; simplify the shapes`); return list.map((q, k) => project(position(q, `${path}[${k}]`))); };
    const c = g?.coordinates; const here = `${at}.geometry.coordinates`; const many = (v) => (Array.isArray(v) && v.length ? v : fail(here, 'must be a list'));
    const read = {
      Point: () => ['point', [row([c], here, 1)]], MultiPoint: () => ['point', many(c).map((q) => row([q], here, 1))],
      LineString: () => ['line', [row(c, here, 2)]], MultiLineString: () => ['line', many(c).map((l, k) => row(l, `${here}[${k}]`, 2))],
      Polygon: () => ['area', many(c).map((l, k) => row(l, `${here}[${k}]`, 4))], MultiPolygon: () => ['area', many(c).flatMap((a, k) => many(a).map((l, n) => row(l, `${here}[${k}][${n}]`, 4)))],
    }[g?.type]; if (!read || !Object.hasOwn({ Point: 1, MultiPoint: 1, LineString: 1, MultiLineString: 1, Polygon: 1, MultiPolygon: 1 }, g.type)) fail(`${at}.geometry.type`, 'must be Point, LineString, Polygon or a Multi form of them');
    const [type, parts] = read();
    return { name: words('name', true), text: words('text'), kind: words('kind'), tone: p.tone ?? 'normal', type, parts };
  });
}

export function extent(features) {
  const all = features.flatMap((f) => f.parts.flat()); if (!all.length) return null;
  const e = [Infinity, Infinity, -Infinity, -Infinity]; for (const [x, y] of all) { e[0] = Math.min(e[0], x); e[1] = Math.min(e[1], y); e[2] = Math.max(e[2], x); e[3] = Math.max(e[3], y); }
  return e;
}

/** The view that shows a part of the world square with `pad` pixels around it. */
export function fit([x0, y0, x1, y1], { width, height }, { pad = 48, maxZoom = 16 } = {}) {
  const w = Math.max(40, width - 2 * pad); const h = Math.max(40, height - 2 * pad);
  const zoom = Math.min(Math.log2(w / (256 * Math.max(x1 - x0, 1e-9))), Math.log2(h / (256 * Math.max(y1 - y0, 1e-9))), maxZoom);
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, zoom: clamp(Math.floor(zoom * 4) / 4, LIMITS.minZoom, LIMITS.maxZoom) };
}

/** The parts of a row that lie inside an area, 14 pixels high around y: [[from, to] …], the widest first. */
export function inside(rings, y, width) {
  const cuts = (at) => { const xs = []; for (const l of rings) l.forEach((b, i) => { const a = l.at(i - 1); if (a[1] > at !== b[1] > at) xs.push(a[0] + ((at - a[1]) / (b[1] - a[1])) * (b[0] - a[0])); }); xs.sort((a, b) => a - b); return xs.flatMap((x, i) => (i % 2 ? [[Math.max(0, xs[i - 1]), Math.min(width, x)]] : [])); };
  const low = cuts(y + 7); return cuts(y - 7).flatMap(([a, b]) => low.map(([c, d]) => [Math.max(a, c), Math.min(b, d)])).filter(([a, b]) => b > a).sort((p, q) => q[1] - q[0] - (p[1] - p[0]));
}

/** World square → pixels of the frame. */
export const placer = (view, { width, height }) => { const size = 256 * 2 ** view.zoom; return ([x, y]) => [(x - view.x) * size + width / 2, (y - view.y) * size + height / 2]; };
/** A zoom that keeps the place under `at` (pixels of the frame) where it is. */
export function zoomAt(view, by, at, { width, height }, max = LIMITS.maxZoom, min = LIMITS.minZoom) {
  const zoom = clamp(view.zoom + by, Math.min(min, view.zoom), max); const [a, b] = [256 * 2 ** view.zoom, 256 * 2 ** zoom]; const [dx, dy] = [at[0] - width / 2, at[1] - height / 2];
  return { x: clamp(view.x + dx / a - dx / b, 0, 1), y: clamp(view.y + dy / a - dy / b, 0, 1), zoom };
}

/** A round length for the scale bar: { metres, pixels, label }. The scale holds for the middle of the frame. */
export function scaleBar(view, widest = 120) {
  const metresPerPixel = (Math.cos((unproject([view.x, view.y])[1] * Math.PI) / 180) * 40075016.686) / (256 * 2 ** view.zoom);
  const most = metresPerPixel * widest; const ten = 10 ** Math.floor(Math.log10(most)); const metres = [5, 2, 1].map((n) => n * ten).find((m) => m <= most);
  return { metres, pixels: Math.round(metres / metresPerPixel), label: metres >= 1000 ? `${metres / 1000} km` : metres >= 1 ? `${metres} m` : `${Math.round(metres * 100)} cm` };
}

/** Tiles that cover the frame: [{ z, x, y, left, top, size }]. None further out than one level below minZoom, where they would be thousands. */
export function tilesFor(view, { width, height }, { minZoom = 0, maxZoom = 19 } = {}) {
  if (view.zoom < minZoom - 1) return [];
  const z = clamp(Math.round(view.zoom), minZoom, maxZoom); const n = 2 ** z; const size = 256 * 2 ** (view.zoom - z); const [ox, oy] = [view.x * n * size - width / 2, view.y * n * size - height / 2]; const out = [];
  for (let y = Math.max(0, Math.floor(oy / size)); y < Math.min(n, (oy + height) / size); y += 1) for (let x = Math.max(0, Math.floor(ox / size)); x < Math.min(n, (ox + width) / size); x += 1) out.push({ z, x, y, left: x * size - ox, top: y * size - oy, size });
  return out;
}
