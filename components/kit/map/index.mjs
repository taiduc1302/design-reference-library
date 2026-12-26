/**
 * Map kit: a frame for places, lines and areas from GeoJSON, with zoom, scale bar and attribution.
 *   renderMap(input, options) → HTML string, a still map without tiles (page sent by a server, report, print)
 *   mountMap(target, input, options) → { update, destroy, fit, goTo, view }: drag, two fingers, Ctrl and wheel, buttons, keys
 * Without `tiles` nothing is loaded from anywhere. With them the browser asks the tile server the caller names, and
 * `attribution` is required. Original code.
 */
import { MapError, LIMITS, fail, position, project, unproject, readFeatures, extent, fit, placer, inside, zoomAt, scaleBar, tilesFor } from './geo.mjs';
import { measureText } from '../type/measure.mjs';

export { MapError, LIMITS, TONES, project, unproject, scaleBar, tilesFor } from './geo.mjs';
export { EXAMPLE_MAP } from './examples.mjs';

export const LABELS = Object.freeze({ zoomIn: 'Zoom in', zoomOut: 'Zoom out', fit: 'Show everything', frame: 'Map: {title}. Arrow keys move it, plus and minus zoom, 0 shows everything.', list: 'Places as a list', hint: 'Hold Ctrl and scroll to zoom', still: 'Map: {title}' });
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);
const num = (v) => String(Math.round(v * 10) / 10);
const words = (v, path) => (typeof v === 'string' && v.trim() ? v.trim() : fail(path, 'must be a text'));

const level = (z) => (typeof z === 'number' && z >= LIMITS.minZoom && z <= LIMITS.maxZoom ? z : fail('zoom', `must be a number from ${LIMITS.minZoom} to ${LIMITS.maxZoom}`));

function read(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail('input', 'must be an object');
  const allowed = ['title', 'features', 'center', 'zoom', 'tiles', 'attribution'];
  for (const k of Object.keys(input)) if (!allowed.includes(k)) fail(k, `is not a field here; use ${allowed.join(', ')}`);
  const features = readFeatures(input.features); const { zoom, tiles } = input;
  if (zoom !== undefined) level(zoom);
  if (!features.length && input.center === undefined) fail('center', 'is needed when there are no features');
  const attribution = (input.attribution === undefined ? [] : Array.isArray(input.attribution) ? input.attribution : fail('attribution', 'must be a list')).map((a, i) => { const at = `attribution[${i}]`; if (a?.href !== undefined && !/^https?:\/\//i.test(a.href)) fail(`${at}.href`, 'must be an http(s) address'); return { text: words(a?.text, `${at}.text`), href: a.href }; });
  if (tiles !== undefined) {
    if (typeof tiles?.url !== 'string' || !['{z}', '{x}', '{y}'].every((k) => tiles.url.includes(k)) || !/^(https?:\/\/[^\s/]+\/|\.{0,2}\/(?!\/))\S+$/i.test(tiles.url)) fail('tiles.url', 'must be an address with {z}, {x} and {y} that begins with https:// or http://, or with / or ./ on the same site');
    const other = /\{(?![zxy]\})[^}]*\}?/.exec(tiles.url); if (other) fail('tiles.url', `holds ${other[0]}; only {z}, {x} and {y} are filled in, so write one server name and one size`);
    for (const k of Object.keys(tiles)) if (!['url', 'minZoom', 'maxZoom'].includes(k)) fail(`tiles.${k}`, 'is not a field here; use url, minZoom, maxZoom');
    if (!attribution.length) fail('attribution', 'is required with tiles: name whose map it is');
    for (const k of ['minZoom', 'maxZoom']) if (tiles[k] !== undefined && !(Number.isInteger(tiles[k]) && tiles[k] >= 0 && tiles[k] <= 22)) fail(`tiles.${k}`, 'must be a whole number from 0 to 22');
    if (tiles.minZoom > (tiles.maxZoom ?? 22)) fail('tiles.minZoom', 'is above tiles.maxZoom');
  }
  return { title: words(input.title, 'title'), features, center: input.center === undefined ? null : project(position(input.center, 'center')), zoom, tiles, attribution };
}

function options(value) {
  const o = value ?? {}; const allowed = ['width', 'height', 'theme', 'labels', 'className', 'list'];
  for (const k of Object.keys(o)) if (!allowed.includes(k)) fail(`options.${k}`, `is not an option; use ${allowed.join(', ')}`);
  const { width = 720, height = 420, theme = 'light', className = '', list = true } = o;
  for (const [k, v] of [['width', width], ['height', height]]) if (typeof v !== 'number' || !(v >= 120 && v <= 4000)) fail(`options.${k}`, 'must be a number of pixels from 120 to 4000');
  if (!['light', 'dark', 'auto'].includes(theme)) fail('options.theme', 'must be "light", "dark" or "auto"');
  if (typeof className !== 'string' || !/^[\w\- ]*$/.test(className)) fail('options.className', 'may hold letters, digits, - and _ only');
  const labels = { ...LABELS }; for (const [k, v] of Object.entries(o.labels ?? {})) { if (!Object.hasOwn(LABELS, k) || typeof v !== 'string') fail(`options.labels.${k}`, 'is not a label'); labels[k] = v; }
  return { width, height, theme, className, list, labels };
}

/** The closest view: that of the tiles, where there are some. */
const closest = (map) => Math.min(map.tiles?.maxZoom ?? LIMITS.maxZoom, LIMITS.maxZoom);
const startView = (map, size) => { const most = closest(map); const e = extent(map.features); const all = e ? fit(e, size, { maxZoom: Math.min(16, most) }) : { zoom: 12 }; return { x: map.center?.[0] ?? all.x, y: map.center?.[1] ?? all.y, zoom: Math.min(most, map.zoom ?? all.zoom) }; };

const over = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** The drawing with its scale bar. Names are set beside their place where there is room, not on `covered`; the others wait for a closer view and stand in the list. */
function draw(map, view, size, covered = []) {
  const at = placer(view, size); const { width, height } = size; const out = { area: [], line: [], point: [], names: [] }; const scale = scaleBar(view); const taken = [...covered, { x: 8, y: height - 26, w: scale.pixels, h: 18 }]; const strokes = []; const later = []; const RANK = { strong: 0, normal: 1, quiet: 2 };
  const near = ([x, y]) => x > -40 && y > -40 && x < width + 40 && y < height + 40;
  map.features.forEach((f) => {
    const cls = `kx-${f.type} kx-${f.tone}`;
    if (f.type === 'point') { for (const [p] of f.parts) { const [x, y] = at(p); if (!near([x, y])) continue; out.point.push(`<circle class="${cls}" cx="${num(x)}" cy="${num(y)}" r="${f.tone === 'strong' ? 8 : 6}"/>`); taken.push({ x: x - 9, y: y - 9, w: 18, h: 18 }); later.push({ f, x, y }); } return; }
    const parts = f.parts.map((l) => l.map(at)); const flat = parts.flat(); const box = [Math.min(...flat.map((q) => q[0])), Math.min(...flat.map((q) => q[1])), Math.max(...flat.map((q) => q[0])), Math.max(...flat.map((q) => q[1]))];
    if (box[2] < 0 || box[3] < 0 || box[0] > width || box[1] > height) return;
    out[f.type].push(`<path class="${cls}" d="${parts.map((l) => `M${l.map((q) => `${num(q[0])} ${num(q[1])}`).join('L')}${f.type === 'area' ? 'Z' : ''}`).join('')}"/>`);
    // A name of an area stands inside of it, as near as it can to the middle of what is seen; one of a line above its middle.
    if (f.type === 'area') { const [x0, y0, x1, y1] = [Math.max(0, box[0]), Math.max(0, box[1]), Math.min(width, box[2]), Math.min(height, box[3])]; later.push({ f, rings: parts, rows: x1 > x0 ? [5, 4, 6, 3, 7, 2, 8, 1, 9].map((k) => y0 + ((y1 - y0) * k) / 10) : [] }); } else { for (const l of parts) for (let k = 1; k < l.length; k += 1) { const [a, b] = [l[k - 1], l[k]]; const n = Math.min(200, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 8)); for (let s = 0; s <= n; s += 1) strokes.push({ x: a[0] + ((b[0] - a[0]) * s) / (n || 1) - 2, y: a[1] + ((b[1] - a[1]) * s) / (n || 1) - 2, w: 4, h: 4 }); } const [a, b] = [parts[0][Math.floor((parts[0].length - 1) / 2)], parts[0][Math.floor((parts[0].length - 1) / 2) + 1]]; later.push({ f, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, line: true }); }
  });
  later.sort((a, b) => RANK[a.f.tone] - RANK[b.f.tone] || (a.f.type === 'point' ? 0 : 1) - (b.f.type === 'point' ? 0 : 1));
  for (const { f, x, y, rings, rows, line } of later) {
    const weight = f.tone === 'strong' ? 600 : 400; const w = measureText(f.name, { size: 13, weight }) * 1.03 + 8; const h = 18;
    const spots = rings ? rows.flatMap((at) => inside(rings, at, width).filter(([a, b]) => b - a > w).map(([a, b]) => [(a + b - w) / 2, at - h / 2])) : line ? [[x - w / 2, y - h - 6], [x - w / 2, y + 6], [x + 8, y - h / 2]] : [[x + 11, y - h / 2], [x - 11 - w, y - h / 2], [x - w / 2, y - 11 - h], [x - w / 2, y + 11], [x + 8, y - 8 - h], [x + 8, y + 8], [x - 8 - w, y - 8 - h], [x - 8 - w, y + 8]];
    const free = spots.map(([a, b]) => ({ x: a, y: b, w, h })).filter((r) => r.x >= 4 && r.y >= 4 && r.x + r.w <= width - 4 && r.y + r.h <= height - 4 && !taken.some((t) => over(r, t)));
    // Beside the lines where that is possible, on them where it is not.
    const spot = free.find((r) => !strokes.some((t) => over(r, t))) ?? free[0];
    if (spot) { taken.push(spot); out.names.push(`<text class="kx-name" x="${num(spot.x + 4)}" y="${num(spot.y + 13.5)}"${weight === 600 ? ' font-weight="600"' : ''}>${esc(f.name)}</text>`); }
  }
  // The bar is a part of the drawing, so it keeps its length when the drawing is made larger or smaller.
  const [low, wide] = [height - 26, scale.pixels];
  return `${[...out.area, ...out.line, ...out.point, ...out.names].join('')}<g class="kx-scale"><rect x="8" y="${low}" width="${wide}" height="18"/><path d="M8.75 ${low}v17.25h${wide - 1.5}v-17.25"/><text x="${8 + wide / 2}" y="${low + 13}" text-anchor="middle">${scale.label}</text></g>`;
}

const thanks = (map) => (map.attribution.length ? `<span class="kx-thanks">${map.attribution.map((a) => (a.href ? `<a href="${esc(a.href)}">${esc(a.text)}</a>` : esc(a.text))).join(' · ')}</span>` : '');
const list = (map, o, live) => (o.list && map.features.length ? `<details class="kx-list"><summary>${esc(o.labels.list)}</summary><ul>${map.features.map((f, i) => `<li>${live ? `<button type="button" data-go="${i}">${esc(f.name)}</button>` : `<span>${esc(f.name)}</span>`}${f.text ? ` <span class="kx-more">${esc(f.text)}</span>` : ''}</li>`).join('')}</ul></details>` : '');

export function renderMap(input, opts) {
  const o = options(opts); const map = read(input); const size = { width: o.width, height: o.height }; const view = startView(map, size);
  return `<figure class="kx${o.className ? ` ${o.className}` : ''}" data-theme="${o.theme}"><div class="kx-still"><svg class="kx-draw" viewBox="0 0 ${o.width} ${o.height}" role="img" aria-label="${esc(o.labels.still.replace('{title}', () => map.title))}">${draw(map, view, size)}</svg></div>${thanks(map)}${list(map, o, false)}</figure>`;
}

const ICON = { in: 'M8 3v10M3 8h10', out: 'M3 8h10', fit: 'M3 6V3h3M10 3h3v3M13 10v3h-3M6 13H3v-3' };
const button = (what, label) => `<button type="button" data-do="${what}" aria-label="${esc(label)}" title="${esc(label)}"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="${ICON[what]}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/></svg></button>`;

export function mountMap(target, input, opts) {
  if (target?.nodeType !== 1) throw new MapError('target must be a DOM element');
  let o = options(opts); let map = read(input); const doc = target.ownerDocument; const win = doc.defaultView; let view; let size; let frame = 0; let touched = false; const tiles = new Map(); let parts = {}; let off = () => {}; let covered = [];
  const furthest = () => map.tiles?.minZoom ?? LIMITS.minZoom;
  const name = (el) => el.dataset.do ?? (el.className || (el.tagName === 'SUMMARY' ? 'summary' : el.textContent));

  const paint = () => {
    frame = 0; parts.svg.setAttribute('viewBox', `0 0 ${size.width} ${size.height}`); parts.svg.innerHTML = draw(map, view, size, covered);
    // aria-disabled, because a button that is disabled under the keyboard loses the focus.
    for (const [what, end] of [['in', view.zoom >= closest(map)], ['out', view.zoom <= furthest()]]) parts.root.querySelector(`[data-do=${what}]`).setAttribute('aria-disabled', String(end));
    if (!map.tiles) return;
    const wanted = new Set();
    for (const t of tilesFor(view, size, map.tiles)) {
      const key = `${t.z}/${t.x}/${t.y}`; wanted.add(key); let img = tiles.get(key);
      if (!img) { img = doc.createElement('img'); img.alt = ''; img.draggable = false; img.decoding = 'async'; img.addEventListener('error', () => { img.style.visibility = 'hidden'; }); img.src = map.tiles.url.replace(/\{([zxy])\}/g, (_, k) => t[k]); tiles.set(key, img); parts.tiles.append(img); }
      Object.assign(img.style, { left: `${t.left}px`, top: `${t.top}px`, width: `${t.size + 0.5}px`, height: `${t.size + 0.5}px` });
    }
    for (const [key, img] of tiles) if (!wanted.has(key)) { img.remove(); tiles.delete(key); }
  };
  const later = () => { if (!frame) frame = win.requestAnimationFrame(paint); };
  const move = (dx, dy) => { const s = 256 * 2 ** view.zoom; view = { ...view, x: Math.max(0, Math.min(1, view.x - dx / s)), y: Math.max(0, Math.min(1, view.y - dy / s)) }; touched = true; later(); };
  const zoom = (by, at = [size.width / 2, size.height / 2]) => { view = zoomAt(view, by, at, size, closest(map), furthest()); touched = true; later(); };
  const fitAll = () => { const e = extent(map.features); view = e ? fit(e, size, { maxZoom: Math.min(16, closest(map)) }) : startView(map, size); touched = false; later(); };
  const goTo = (place, z) => { const p = project(position(place, 'place')); view = { x: p[0], y: p[1], zoom: z === undefined ? view.zoom : Math.max(furthest(), Math.min(closest(map), level(z))) }; touched = true; later(); };

  const build = () => {
    const held = doc.activeElement !== target && target.contains(doc.activeElement) ? name(doc.activeElement) : null; const open = target.querySelector('.kx-list')?.open;
    off(); tiles.clear();
    target.innerHTML = `<figure class="kx${o.className ? ` ${o.className}` : ''}" data-theme="${o.theme}"><div class="kx-frame" style="height:${o.height}px"><div class="kx-place" tabindex="0" role="application" aria-label="${esc(o.labels.frame.replace('{title}', () => map.title))}"><div class="kx-tiles" aria-hidden="true"></div><svg class="kx-draw" aria-hidden="true"></svg></div><div class="kx-buttons">${button('in', o.labels.zoomIn)}${button('out', o.labels.zoomOut)}${button('fit', o.labels.fit)}</div><p class="kx-hint" hidden>${esc(o.labels.hint)}</p></div>${thanks(map)}${list(map, o, true)}</figure>`;
    const q = (s) => target.querySelector(s); parts = { root: q('.kx'), frame: q('.kx-frame'), place: q('.kx-place'), tiles: q('.kx-tiles'), svg: q('.kx-draw'), buttons: q('.kx-buttons'), hint: q('.kx-hint') };
    // What the reader had open and stood on stays so when the content is replaced.
    if (open && q('.kx-list')) q('.kx-list').open = true;
    if (held !== null) [...target.querySelectorAll('.kx-place, button, summary, a')].find((el) => name(el) === held)?.focus({ preventScroll: true });
    const measure = () => { const b = parts.buttons; size = { width: Math.max(120, parts.frame.clientWidth || o.width), height: o.height }; covered = [{ x: b.offsetLeft, y: b.offsetTop, w: b.offsetWidth, h: b.offsetHeight }]; };
    measure();
    const fingers = new Map(); let hint = 0; let dragging = false; const spot = (e) => { const r = parts.place.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const middle = () => { const f = [...fingers.values()]; return { at: [f.reduce((s, p) => s + p[0], 0) / f.length, f.reduce((s, p) => s + p[1], 0) / f.length], wide: f.length > 1 ? Math.hypot(f[0][0] - f[1][0], f[0][1] - f[1][1]) : 0 }; };
    const on = [
      [parts.place, 'pointerdown', (e) => { if (e.button) return; fingers.set(e.pointerId, spot(e)); dragging = e.pointerType !== 'touch' || fingers.size > 1; try { parts.place.setPointerCapture(e.pointerId); } catch { /* the pointer is gone already */ } }],
      // One finger that goes up or down scrolls the page and leaves the map alone. A pointer without a pressed button was let go elsewhere.
      [parts.place, 'pointermove', (e) => { if (!e.buttons) fingers.delete(e.pointerId); if (!fingers.has(e.pointerId)) return; if (!dragging) { const [p, n] = [fingers.get(e.pointerId), spot(e)]; if (Math.abs(n[0] - p[0]) <= Math.max(6, Math.abs(n[1] - p[1]))) return; dragging = true; } const a = middle(); fingers.set(e.pointerId, spot(e)); const b = middle(); move(b.at[0] - a.at[0], b.at[1] - a.at[1]); if (a.wide > 10 && b.wide > 10) zoom(Math.log2(b.wide / a.wide), b.at); }],
      ...['pointerup', 'pointercancel'].map((n) => [parts.place, n, (e) => fingers.delete(e.pointerId)]),
      [parts.place, 'dblclick', (e) => zoom(e.shiftKey ? -1 : 1, spot(e))],
      // The page keeps its wheel: only with Ctrl (or a pinch on a touchpad, which says the same) does the map zoom.
      [parts.place, 'wheel', (e) => { if (!e.ctrlKey && !e.metaKey) { parts.hint.hidden = false; win.clearTimeout(hint); hint = win.setTimeout(() => { parts.hint.hidden = true; }, 1200); return; } e.preventDefault(); zoom(Math.max(-1, Math.min(1, -e.deltaY / (e.deltaMode ? 3 : 100) / 2)), spot(e)); }, { passive: false }],
      [parts.place, 'keydown', (e) => { if (e.ctrlKey || e.metaKey || e.altKey) return; const step = { ArrowLeft: [64, 0], ArrowRight: [-64, 0], ArrowUp: [0, 64], ArrowDown: [0, -64] }[e.key]; if (step) move(...step); else if (e.key === '+' || e.key === '=') zoom(0.5); else if (e.key === '-') zoom(-0.5); else if (e.key === '0') fitAll(); else return; e.preventDefault(); }],
      [parts.root, 'click', (e) => { const b = e.target.closest('button'); if (!b || b.getAttribute('aria-disabled') === 'true') return; if (b.dataset.go) { const f = map.features[b.dataset.go]; const x = extent([f]); view = fit(x, size, { maxZoom: Math.min(closest(map), Math.max(view.zoom, 13)) }); touched = true; later(); parts.frame.scrollIntoView({ block: 'nearest' }); } else if (b.dataset.do === 'fit') fitAll(); else zoom(b.dataset.do === 'in' ? 1 : -1); }],
    ];
    for (const [el, name, run, how] of on) el.addEventListener(name, run, how);
    const watch = typeof win.ResizeObserver === 'function' ? new win.ResizeObserver(() => { const width = parts.frame.clientWidth; if (!width || width === size.width) return; measure(); if (!touched) view = startView(map, size); later(); }) : null; watch?.observe(parts.frame);
    off = () => { watch?.disconnect(); win.clearTimeout(hint); win.cancelAnimationFrame(frame); frame = 0; for (const [el, name, run, how] of on) el.removeEventListener(name, run, how); };
    if (!view || !touched) view = startView(map, size);
    paint();
  };
  build();
  return {
    fit: fitAll, goTo,
    get view() { return { center: unproject([view.x, view.y]), zoom: view.zoom }; },
    /** New content; a view the reader has chosen stays. */
    update(next, more) { const m = read(next ?? input); const all = { ...opts, ...more }; o = options(all); opts = all; map = m; input = next ?? input; build(); },
    destroy() { off(); target.replaceChildren(); },
  };
}
