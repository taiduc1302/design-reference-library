/**
 * Skeleton kit: loading states with the geometry of the real thing, measured instead of drawn by hand.
 *   measureShape(element) → shape: the text lines, pictures and controls of an element as rectangles
 *   renderSkeleton(shape, options) → HTML string, for a page that is sent before its data (keep the shape as JSON)
 *   showSkeleton(target, options) → done(html?): covers a target while it loads. With options.like, an example of the content is
 *     laid out unseen and measured; without it, what the target shows now is measured (a reload).
 * Original code.
 */
export const LABEL = 'Loading';
export const LIMITS = Object.freeze({ blocks: 400, size: 20000 });
export class SkeletonError extends TypeError {
  constructor(message) { super(message); this.name = 'SkeletonError'; }
}
const fail = (message) => { throw new SkeletonError(message); };
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);
const r1 = (v) => Math.round(v * 10) / 10;
const SOLID = 'img, picture, video, canvas, svg, input, select, textarea, button, progress, meter, iframe, [data-skeleton=block]';

/** { width, height, blocks: [[x, y, w, h, radius]] } in pixels. Leaves out what is not visible and [data-skeleton=skip]. */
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
  const add = (r, radius) => {
    const x = Math.max(0, r.left - box.left); const y = Math.max(0, r.top - box.top); const w = Math.min(box.width, r.right - box.left) - x; const h = Math.min(box.height, r.bottom - box.top) - y;
    if (w >= 2 && h >= 2 && blocks.length < LIMITS.blocks) blocks.push([r1(x), r1(y), r1(w), r1(h), radius]);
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
  return { width: r1(box.width), height: r1(box.height), blocks };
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

export function showSkeleton(target, options) {
  if (target?.nodeType !== 1) fail('target must be a DOM element');
  const { like } = options ?? {}; const words = label(options?.label);
  if (like !== undefined && typeof like !== 'string') fail('options.like must be HTML of an example');
  const doc = target.ownerDocument; const kept = [...target.childNodes]; const busy = target.getAttribute('aria-busy');
  // The example is laid out for a moment, unseen and out of reach, and taken away before the browser paints.
  if (like !== undefined) { target.innerHTML = like; for (const e of target.children) { e.inert = true; e.style.visibility = 'hidden'; } }
  let shape;
  // checkVisibility without options does not look at "visibility", so the unseen example is measured like a seen one.
  try { shape = shapeIn(target, insideOf(target)); } catch (error) { if (like !== undefined) target.replaceChildren(...kept); throw error; }
  const host = doc.createElement('div'); host.innerHTML = renderSkeleton(shape, { label: words });
  target.setAttribute('aria-busy', 'true'); target.replaceChildren(host.firstChild);
  let open = true;
  /** Ends the loading state: with new HTML, or with what the target held before. */
  return function done(html) {
    if (!open) return; open = false;
    if (busy === null) target.removeAttribute('aria-busy'); else target.setAttribute('aria-busy', busy);
    if (typeof html === 'string') target.innerHTML = html; else target.replaceChildren(...kept);
  };
}

/** Shape of a small card, for the export's example page. */
export const EXAMPLE_SHAPE = Object.freeze({ width: 320, height: 132, blocks: [[16, 18, 120, 11, 3], [16, 40, 168, 27, 3], [16, 78, 280, 10, 3], [16, 98, 212, 10, 3], [272, 16, 32, 32, 999]] });
