/** Diagram kit, shared parts: refusals, checked fields, text blocks. Widths come from the type kit, so no browser is needed. */
import { measureText, wrapText } from '../type/measure.mjs';

export class DiagramError extends TypeError {
  constructor(message) { super(message); this.name = 'DiagramError'; }
}
export const LIMITS = Object.freeze({ nodes: 60, edges: 120, lanes: 8, participants: 10, messages: 80, points: 40, text: 200 });
export const fail = (path, message) => { throw new DiagramError(`${path} ${message}`); };

const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export function fields(value, path, allowed) {
  if (!plain(value)) fail(path || 'input', 'must be an object');
  for (const k of Object.keys(value)) if (!allowed.includes(k)) fail(path ? `${path}.${k}` : k, `is not a field here; use ${allowed.join(', ')}`);
  return value;
}
export function text(v, path) {
  if (typeof v !== 'string' || !v.trim()) fail(path, 'must be a text');
  if (v.length > LIMITS.text) fail(path, `has ${v.length} characters; at most ${LIMITS.text} fit a diagram`);
  return v.trim();
}
export const maybe = (v, path) => (v === undefined ? null : text(v, path));
export function list(v, path, min, max) {
  if (!Array.isArray(v) || v.length < min) fail(path, `must be a list${min ? ` with at least ${min}` : ''}`);
  if (v.length > max) fail(path, `has ${v.length} entries; the limit is ${max}. Split the diagram`);
  return v;
}
export function choice(v, path, allowed, fallback) {
  if (v === undefined) return fallback;
  return allowed.includes(v) ? v : fail(path, `must be one of ${allowed.join(', ')}`);
}
/** Turns a list with ids into a map from id to place; refuses a missing or repeated id. */
export function ids(entries, path) {
  const map = new Map();
  entries.forEach((e, i) => {
    if (typeof e.id !== 'string' || !e.id.trim()) fail(`${path}[${i}].id`, 'must be a text');
    if (map.has(e.id)) fail(`${path}[${i}].id`, `"${e.id}" is used twice`);
    map.set(e.id, i);
  });
  return map;
}

/* A little air for the difference between the table and the browser (kerning, rounding of hinted text). */
const AIR = 1.03;
export const widthOf = (words, size, weight) => measureText(words, { size, weight }) * AIR;

/** Lines of one text: { lines, w, h, size, weight, muted, step }. */
export function block(words, { max, size = 14, weight = 400, muted = false }) {
  let lines = wrapText(words, max / AIR, { size, weight });
  // Lines of about the same length: the narrowest width that does not need one line more, and that cuts no word that fits.
  if (lines.length > 1) { const longest = Math.max(...words.split(/\s+/).map((w) => measureText(w, { size, weight }))); let [lo, hi] = [Math.min(max / AIR, Math.max(max / AIR / 2, longest)), max / AIR]; while (hi - lo > 2) { const mid = (lo + hi) / 2; if (wrapText(words, mid, { size, weight }).length > lines.length) lo = mid; else hi = mid; } lines = wrapText(words, hi, { size, weight }); }
  return { lines, size, weight, muted, step: Math.round(size * 1.35), w: Math.ceil(Math.max(...lines.map((l) => widthOf(l, size, weight)))), h: lines.length * Math.round(size * 1.35) };
}
/** Puts text blocks under each other from `top`, anchored at x. Returns drawable lines { text, x, y, w, size, weight, muted, anchor }. */
export function place(blocks, x, top, anchor = 'middle') {
  const out = []; let y = top;
  for (const b of blocks) for (const line of b.lines) { out.push({ text: line, x, y: y + (b.step + b.size * 0.727) / 2, w: widthOf(line, b.size, b.weight), size: b.size, weight: b.weight, muted: b.muted, anchor }); y += b.step; }
  return out;
}
