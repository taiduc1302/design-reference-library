/**
 * Skeleton kit: loading states with the geometry of the real thing, measured instead of drawn by hand.
 *   measureShape(element) → shape: the text lines, pictures and controls of an element as rectangles
 *   renderSkeleton(shape, options) → HTML string, for a page that is sent before its data (keep the shape as JSON)
 *   showSkeleton(target, options) → done(html?): covers a target while it loads. With options.like, an example of the content is
 *     laid out unseen and measured; without it, what the target shows now is measured (a reload). Loads may overlap.
 * Original code.
 */
export const LABEL = 'Loading';
export const LIMITS = Object.freeze({ blocks: 400, size: 100000 });
export class SkeletonError extends TypeError {
  constructor(message) { super(message); this.name = 'SkeletonError'; }
}
const fail = (message) => { throw new SkeletonError(message); };
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);
const r1 = (v) => Math.round(v * 10) / 10;
const SOLID = 'img, picture, video, canvas, svg, input, select, textarea, button, progress, meter, iframe, [data-skeleton=block]';

/**
 * { width, height, blocks: [[x, y, w, h, radius]] } in pixels, from border to border: its skeleton stands in the place of the element,
 * not in it. Leaves out what is not visible and [data-skeleton=skip].
 */
export function measureShape(element) {
  if (element?.nodeType !== 1) fail('element must be a DOM element');
  return shapeIn(element, element.getBoundingClientRect());
}

/** The inside of an element, without its border and padding: a skeleton that stands in the element has only this place. */
function insideOf(element) {
  const r = element.getBoundingClientRect(); const s = element.ownerDocument.defaultView.getComputedStyle(element); const n = (side) => (parseFloat(s[`padding${side}`]) || 0) + (parseFloat(s[`border${side}Width`]) || 0);
  const [left, top, right, bottom] = [r.left + n('Left'), r.top + n('Top'), r.right - n('Right'), r.bottom - n('Bottom')]; return { left, top, right, bottom, width: right - left, height: bottom - top };
}

function shapeIn(element, box) {
  const doc = element.ownerDocument; const blocks = [];
  if (!(box.width > 0 && box.height > 0)) fail('element has no size: it must be laid out in the page to be measured');
  if (Math.max(box.width, box.height) > LIMITS.size) fail(`element is ${Math.round(box.width)} px wide and ${Math.round(box.height)} px high; the limit is ${LIMITS.size}. Measure a shorter example`);
  const add = (r, radius) => {
    const x = Math.max(0, r.left - box.left); const y = Math.max(0, r.top - box.top); const w = Math.min(box.width, r.right - box.left) - x; const h = Math.min(box.height, r.bottom - box.top) - y;
    if (w >= 2 && h >= 2) blocks.push([r1(x), r1(y), r1(w), r1(h), radius]);
  };
  const walk = (node) => {
    for (const child of node.childNodes) {
      if (child.nodeType === 3 && child.data.trim()) {
        // One block per line of text, as high as the letters and not as the line.
        const range = doc.createRange(); range.selectNodeContents(child); const size = parseFloat(doc.defaultView.getComputedStyle(node).fontSize) || 16; const rows = [];
        for (const r of range.getClientRects()) { const row = rows.find((q) => Math.abs(q.top - r.top) < 2); if (row) { row.left = Math.min(row.left, r.left); row.right = Math.max(row.right, r.right); } else rows.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom }); }
        for (const r of rows) { const mid = (r.top + r.bottom) / 2; const h = Math.min(r.bottom - r.top, size * 0.75); add({ left: r.left, right: r.right, top: mid - h / 2, bottom: mid + h / 2 }, 3); }
      } else if (child.nodeType === 1) {
        if (child.dataset?.skeleton === 'skip' || (typeof child.checkVisibility === 'function' && !child.checkVisibility())) continue;
        if (child.matches(SOLID)) { const r = child.getBoundingClientRect(); const radius = parseFloat(doc.defaultView.getComputedStyle(child).borderTopLeftRadius) || 0; const round = radius >= Math.min(r.width, r.height) / 2 - 0.5; add(r, round ? 999 : Math.max(4, Math.round(radius))); } else walk(child);
      }
    }
  };
  if (element.matches(SOLID)) add(box, 4); else walk(element);
  return { width: r1(box.width), height: r1(box.height), blocks: coarse(blocks) };
}

/** Too many blocks for one picture: all that stands in one line becomes one, and if need be several lines do. The height stays filled. */
function coarse(blocks) {
  if (blocks.length <= LIMITS.blocks) return blocks;
  const join = (a, b) => ({ left: Math.min(a.left, b.left), top: Math.min(a.top, b.top), right: Math.max(a.right, b.right), bottom: Math.max(a.bottom, b.bottom) }); const lines = [];
  for (const [x, y, w, h] of [...blocks].sort((a, b) => a[1] - b[1])) {
    const b = { left: x, top: y, right: x + w, bottom: y + h }; const line = lines[lines.length - 1];
    if (line && y + h / 2 < line.bottom) lines[lines.length - 1] = join(line, b); else lines.push(b);
  }
  const some = Math.ceil(lines.length / LIMITS.blocks); const out = [];
  for (let i = 0; i < lines.length; i += some) { const b = lines.slice(i, i + some).reduce(join); out.push([b.left, b.top, r1(b.right - b.left), r1(b.bottom - b.top), 3]); }
  return out;
}

function checked(shape) {
  const ok = (v, max) => typeof v === 'number' && v >= 0 && v <= max;
  if (!shape || !ok(shape.width, LIMITS.size) || !ok(shape.height, LIMITS.size) || !shape.width || !shape.height || !Array.isArray(shape.blocks)) fail('shape must be { width, height, blocks }, as measureShape returns it');
  if (shape.blocks.length > LIMITS.blocks) fail(`shape has ${shape.blocks.length} blocks; the limit is ${LIMITS.blocks}`);
  shape.blocks.forEach((b, i) => { if (!Array.isArray(b) || b.length !== 5 || !b.every((v) => ok(v, LIMITS.size))) fail(`shape.blocks[${i}] must hold five numbers: x, y, width, height, radius`); });
  return shape;
}
const label = (v) => (v === undefined ? LABEL : typeof v === 'string' && v.trim() ? v : fail('options.label must be a text'));

/** The blocks follow the width of the place in per cent and keep their heights. */
export function renderSkeleton(shape, options) {
  const { width, height, blocks } = checked(shape); const pc = (v) => `${r1((v / width) * 1000) / 10}%`;
  return `<div class="kl" role="status" style="height:${height}px"><span class="kl-label">${esc(label(options?.label))}</span>${blocks.map(([x, y, w, h, r]) => `<i style="left:${pc(x)};top:${y}px;width:${pc(w)};height:${h}px;border-radius:${r}px"></i>`).join('')}</div>`;
}

const TABLE = 'table, thead, tbody, tfoot, tr';
const rowsOf = (target) => (target.matches('tr') ? [target] : [...target.rows]);
/** Rows and their columns, for a target that can hold only rows: the box around them, and the width of each column. */
function tableOf(target) {
  const rows = rowsOf(target); if (!rows.length) return { box: { width: 0, height: 0 } };
  const rects = rows.map((r) => r.getBoundingClientRect()); const [left, top, right, bottom] = [Math.min(...rects.map((r) => r.left)), Math.min(...rects.map((r) => r.top)), Math.max(...rects.map((r) => r.right)), Math.max(...rects.map((r) => r.bottom))];
  const count = Math.max(1, ...rowsOf(target.closest('table') ?? target).map((r) => [...r.cells].reduce((n, c) => n + c.colSpan, 0)));
  return { box: { left, top, right, bottom, width: right - left, height: bottom - top }, count, widths: [...(rows.find((r) => r.cells.length === count)?.cells ?? [])].map((c) => r1(c.getBoundingClientRect().width)) };
}

/** How far the margins of the content reach out of the target. They hold what stands around it away, so the skeleton needs them too. */
function marginsOf(target) {
  const first = [...target.children].find((e) => e.getClientRects().length); if (!first) return [0, 0];
  const read = () => { const r = target.getBoundingClientRect(); return [r.width, r.height, first.getBoundingClientRect().top - r.top]; };
  const style = target.getAttribute('style'); const [w0, h0, t0] = read(); target.style.contain = 'layout'; const [w1, h1, t1] = read(); // now they stay inside
  if (style === null) target.removeAttribute('style'); else target.setAttribute('style', style);
  return w0 === w1 ? [r1(Math.max(0, t1 - t0)), r1(Math.max(0, h1 - h0 - (t1 - t0)))] : [0, 0];
}

/** Measures what the target holds, or the example, and puts a skeleton of the same size in its place. Returns its element. */
function cover(target, like, words) {
  const doc = target.ownerDocument;
  // The example is laid out for a moment, unseen and out of reach, and taken away before the browser paints.
  if (like !== undefined) { target.innerHTML = like; for (const e of target.children) { e.inert = true; e.style.visibility = 'hidden'; } }
  const table = target.matches(TABLE) ? tableOf(target) : null; const size = target.getBoundingClientRect(); const [above, below] = marginsOf(target);
  // checkVisibility without options does not look at "visibility", so the unseen example is measured like a seen one.
  const shape = shapeIn(target, table ? table.box : insideOf(target)); const html = renderSkeleton(shape, { label: words });
  const flat = 'height:0;padding:0;border:0'; const cell = `<td colspan="${table?.count}" style="${flat}">${html}</td>`;
  if (!table) target.innerHTML = html;
  else if (target.matches('tr')) target.innerHTML = cell;
  else { const rows = `${table.widths.length ? `<tr aria-hidden="true">${table.widths.map((w) => `<td style="width:${w}px;${flat}"></td>`).join('')}</tr>` : ''}<tr>${cell}</tr>`; target.innerHTML = target.matches('table') ? `<tbody>${rows}</tbody>` : rows; }
  const box = target.querySelector('.kl'); if (above || below) box.style.margin = `${above}px 0 ${below}px`;
  if (doc.defaultView.getComputedStyle(target).display === 'inline') { box.style.display = 'inline-block'; box.style.verticalAlign = 'top'; }
  // The target keeps its size: one that is as wide as its content needs the width in pixels, one with rows has the gap between them.
  if (Math.abs(target.getBoundingClientRect().width - size.width) >= 1) box.style.width = `${shape.width}px`;
  const over = target.getBoundingClientRect().height - size.height; if (Math.abs(over) >= 0.1) box.style.height = `${r1(Math.max(0, shape.height - over))}px`;
  return box;
}

const loads = new WeakMap(); // target → what it held before and the loads that are still open, oldest first
export function showSkeleton(target, options) {
  if (target?.nodeType !== 1) fail('target must be a DOM element');
  const { like } = options ?? {}; const words = label(options?.label);
  if (like !== undefined && typeof like !== 'string') fail('options.like must be HTML of an example');
  const doc = target.ownerDocument; const now = [...target.childNodes]; const active = doc.activeElement; const load = {};
  let state = loads.get(target); const joins = Boolean(state && target.contains(state.box));
  if (!joins) state = { content: now, busy: state ? state.busy : target.getAttribute('aria-busy'), focus: active !== target && target.contains(active) ? active : null, open: [], box: null };
  // A second load over the first keeps the skeleton that stands, unless it brings an example of its own.
  if (!joins || like !== undefined) { try { state.box = cover(target, like, words); } catch (error) { target.replaceChildren(...now); throw error; } }
  state.open.push(load); loads.set(target, state); target.setAttribute('aria-busy', 'true');
  /** Ends this load: with new content (HTML or a node), or without any: then what the target held before returns. The target is shown when no newer load is open. */
  return function done(content) {
    const at = state.open.indexOf(load); if (at < 0 || loads.get(target) !== state) return;
    const given = typeof content === 'string' || Boolean(content?.nodeType);
    // New content makes the older loads void: a late answer must not replace a newer one.
    if (given) { state.content = content; state.open.splice(0, at + 1); } else state.open.splice(at, 1);
    if (!state.open.length) {
      loads.delete(target); if (state.busy === null) target.removeAttribute('aria-busy'); else target.setAttribute('aria-busy', state.busy);
      if (typeof state.content === 'string') target.innerHTML = state.content; else target.replaceChildren(...[state.content].flat());
      // The focus was on a control in the target and the reader has not moved it since: it returns to that control, or to the new one with its id.
      const { focus } = state; if (focus && (!doc.activeElement || doc.activeElement === doc.body)) (target.contains(focus) ? focus : focus.id && [...target.querySelectorAll('[id]')].find((e) => e.id === focus.id))?.focus?.({ preventScroll: true });
    }
    if (!given && content !== undefined) fail(`done takes HTML, a DOM node or nothing, not ${content === null ? 'null' : typeof content}; what the target held before has returned`);
  };
}

/** Shape of a small card, for the export's example page. */
export const EXAMPLE_SHAPE = Object.freeze({ width: 320, height: 132, blocks: [[16, 18, 120, 11, 3], [16, 40, 168, 27, 3], [16, 78, 280, 10, 3], [16, 98, 212, 10, 3], [272, 16, 32, 32, 999]] });
