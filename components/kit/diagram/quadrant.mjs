/**
 * Diagram kit, quadrant: points on two scales from 0 to 1, with a name for each quarter. layoutQuadrant(input, { width }) → scene.
 * A name stands beside its point where there is room; where there is none, the point gets a number and the name goes below.
 */
import { fail, fields, text, maybe, list, ids, block, place, LIMITS } from './shared.mjs';

const CORNERS = ['topLeft', 'topRight', 'bottomLeft', 'bottomRight'];

export function readQuadrant(input) {
  fields(input, '', ['type', 'title', 'description', 'x', 'y', 'quadrants', 'points']);
  const axis = (key) => { fields(input[key], key, ['label', 'low', 'high']); const label = maybe(input[key].label, `${key}.label`); if (!label && !(input[key].low && input[key].high)) fail(key, 'needs a label, or both low and high');
    const end = (k) => { const own = maybe(input[key][k], `${key}.${k}`); return label ? `${label}: ${own ?? k}` : own; }; return { label, low: end('low'), high: end('high') }; };
  const names = input.quadrants === undefined ? {} : fields(input.quadrants, 'quadrants', CORNERS);
  const points = list(input.points, 'points', 1, LIMITS.points).map((p, i) => {
    const at = `points[${i}]`; fields(p, at, ['id', 'label', 'x', 'y', 'strong']);
    for (const k of ['x', 'y']) if (typeof p[k] !== 'number' || !(p[k] >= 0 && p[k] <= 1)) fail(`${at}.${k}`, 'must be a number from 0 to 1');
    if (p.strong !== undefined && typeof p.strong !== 'boolean') fail(`${at}.strong`, 'must be true or false');
    return { id: p.id ?? `p${i + 1}`, label: text(p.label, `${at}.label`), x: p.x, y: p.y, strong: p.strong === true };
  });
  ids(points, 'points');
  return { x: axis('x'), y: axis('y'), names: Object.fromEntries(CORNERS.filter((c) => names[c] !== undefined).map((c) => [c, text(names[c], `quadrants.${c}`)])), points };
}

const over = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

export function layoutQuadrant(input, { width = 720 } = {}) {
  const q = readQuadrant(input); const W = Math.round(Math.max(240, Math.min(width, 760)));
  // The names of the quarters stand outside the plot, above and below their half: inside, a point could cover them.
  const quarter = { max: W / 2 - 16, size: 13, weight: 600 }; const tall = (cs) => Math.max(0, ...cs.filter((c) => q.names[c]).map((c) => block(q.names[c], quarter).h + 4)); const [above, under] = [tall(['topLeft', 'topRight']), tall(['bottomLeft', 'bottomRight'])];
  const high = { max: W - 2, size: 12, muted: true }; const top = block(`↑ ${q.y.high}`, high).h + 8 + above; const left = 1; const w = W - 2; const h = Math.round(Math.max(260, Math.min(w * 0.66, 440)));
  const plot = { x: left, y: top, w, h }; const texts = []; const taken = [];
  const say = (words, x, y, anchor, o) => { const b = block(words, o); const t = place([b], x, y, anchor); texts.push(...t); for (const l of t) taken.push({ x: anchor === 'end' ? x - l.w : anchor === 'middle' ? x - l.w / 2 : x, y: l.y - l.size, w: l.w, h: l.size * 1.3 }); return b.h; };
  // The scales: words at the ends, so nobody has to know which way is more.
  say(`↑ ${q.y.high}`, left, 2, 'start', high);
  const small = { max: w / 2 - 8, size: 12, muted: true };
  const ends = [say(`${q.y.low} · ${q.x.low}`, left, top + h + under + 6, 'start', small),
    say(`${q.x.high} →`, left + w, top + h + under + 6, 'end', small)];
  for (const [c, name] of Object.entries(q.names)) say(name, left + (c.endsWith('Right') ? 0.75 : 0.25) * w, c.startsWith('top') ? top - 2 - block(name, quarter).h : top + h + 4, 'middle', quarter);

  const [midX, midY] = [left + w / 2, top + h / 2];
  const draw = (R) => {
    // Every point stays on its side of the middle lines, also when it is moved: the quarter is what it says.
    const span = (side, mid, from, to) => [side > 0 ? mid + 1 : from + R + 2, side < 0 ? mid - 1 : to - R - 2]; const into = (v, [lo, hi]) => Math.max(lo, Math.min(hi, v));
    const dots = q.points.map((p) => { const [sx, sy] = [span(p.x - 0.5, midX, left, left + w), span(0.5 - p.y, midY, top, top + h)]; return { id: p.id, x: into(Math.round(left + 10 + p.x * (w - 20)), sx), y: into(Math.round(top + h - 10 - p.y * (h - 20)), sy), r: R, strong: p.strong, label: p.label, sx, sy }; });
    // Points that lie on each other are moved apart, step by step, so that each can be seen.
    const home = dots.map((d) => [d.x, d.y]); let moved = true;
    for (let pass = 0; pass < 100 && moved; pass += 1) {
      moved = false;
      for (let i = 0; i < dots.length; i += 1) for (let j = i + 1; j < dots.length; j += 1) {
        const [a, b] = [dots[i], dots[j]]; const d = Math.hypot(b.x - a.x, b.y - a.y); if (d >= 2 * R + 2) continue;
        const angle = d ? Math.atan2(b.y - a.y, b.x - a.x) : (i * 7 + j) * 2.4; const push = (2 * R + 2 - d) / 2 + 0.5; moved = true;
        for (const [p, s] of [[a, -1], [b, 1]]) { p.x = into(p.x + s * push * Math.cos(angle), p.sx); p.y = into(p.y + s * push * Math.sin(angle), p.sy); }
      }
    }
    // In a crowd that carries them far; there each point takes the free place nearest to its own, one after the other.
    if (moved || dots.some((d, i) => Math.hypot(d.x - home[i][0], d.y - home[i][1]) > 3 * R)) dots.forEach((d, i) => {
      const free = (x, y) => { for (let j = 0; j < i; j += 1) if (Math.hypot(dots[j].x - x, dots[j].y - y) < 2 * R + 1) return false; return x === into(x, d.sx) && y === into(y, d.sy); };
      [d.x, d.y] = home[i];
      for (let r = 2; r < w && !free(d.x, d.y); r += 2) for (let k = 0, n = Math.ceil(r * 1.6) + 6; k < n; k += 1) { const [x, y] = [home[i][0] + r * Math.cos((k / n) * 2 * Math.PI), home[i][1] + r * Math.sin((k / n) * 2 * Math.PI)]; if (free(x, y)) { d.x = x; d.y = y; break; } }
    });
    const marks = dots.map((d) => ({ x: d.x - R - 1, y: d.y - R - 1, w: 2 * R + 2, h: 2 * R + 2 }));
    const below = []; const names = []; const full = [...taken];
    for (const d of dots) {
      const o = { max: Math.min(170, w * 0.42), size: 13, weight: d.strong ? 600 : 400 }; const b = block(d.label, o);
      const spots = [['start', d.x + R + 5, d.y - b.h / 2], ['end', d.x - R - 5, d.y - b.h / 2], ['middle', d.x, d.y - R - 3 - b.h], ['middle', d.x, d.y + R + 3], ['start', d.x + R + 2, d.y - R - 1 - b.h], ['start', d.x + R + 2, d.y + R + 1], ['end', d.x - R - 2, d.y - R - 1 - b.h], ['end', d.x - R - 2, d.y + R + 1]];
      const areaOf = ([anchor, x, y]) => ({ x: (anchor === 'end' ? x - b.w : anchor === 'middle' ? x - b.w / 2 : x) - 2, y: y - 1, w: b.w + 4, h: b.h + 2 });
      const spot = spots.find((s) => { const r = areaOf(s); return r.x >= left + 3 && r.x + r.w <= left + w - 3 && r.y >= top + 3 && r.y + r.h <= top + h - 3 && !full.some((t) => over(r, t)) && !marks.some((m) => over(r, m)); });
      // "ground": the drawing puts a patch under the words, so that a middle line does not strike them through.
      if (spot) { full.push(areaOf(spot)); names.push(...place([b], spot[1], spot[2], spot[0]).map((t) => ({ ...t, ground: true }))); } else { d.no = below.length + 1; below.push(d); }
      delete d.sx; delete d.sy;
    }
    return { dots, below, names };
  };
  // With numbers in them the points are larger, so that two digits can be read; the numbers explain themselves under the plot.
  let { dots, below, names } = draw(6); if (below.length) ({ dots, below, names } = draw(8));
  texts.push(...names);
  let y = top + h + under + 6 + Math.max(...ends) + 6;
  for (const d of below) { y += say(`${d.no}  ${d.label}`, left, y, 'start', { max: w - 8, size: 13, weight: d.strong ? 600 : 400 }) + 2; }
  return { type: 'quadrant', width: W, height: Math.ceil(y + 2), plot, boxes: [], lines: [], labels: [], bands: [], dots, texts };
}
