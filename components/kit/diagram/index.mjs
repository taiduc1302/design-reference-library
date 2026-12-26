/**
 * Diagram kit: flow and architecture, sequence, quadrant, as SVG that needs no browser to be laid out.
 *   renderDiagram(input, options) → HTML string: the drawing, and the same content as text
 *   mountDiagram(target, input, options) → { update, destroy, scene }: lays the diagram out for the width it has
 *   layoutDiagram(input, options) → scene, the numbers; scene.problems, checkScene(scene) → what covers what, normally nothing
 *   parseDiagram(text) → input, from the common part of Mermaid's flowchart, sequenceDiagram and quadrantChart
 * Original code; the widths of the words come from the type kit.
 */
import { DiagramError, fail } from './shared.mjs';
import { layoutFlow, readFlow } from './flow.mjs';
import { frameTitle, layoutSequence, readSequence } from './sequence.mjs';
import { layoutQuadrant, readQuadrant } from './quadrant.mjs';
import { checkScene } from './check.mjs';
import { parseDiagram } from './text.mjs';

export { DiagramError, LIMITS } from './shared.mjs';
export { NODE_KINDS, LINE_KINDS } from './flow.mjs';
export { checkScene, parseDiagram };
export { EXAMPLE_FLOW, EXAMPLE_ARCHITECTURE, EXAMPLE_SEQUENCE, EXAMPLE_QUADRANT } from './examples.mjs';

export const DIAGRAM_TYPES = Object.freeze(['flow', 'sequence', 'quadrant']);
/** Words around the drawing. Replace any with options.labels. */
export const LABELS = Object.freeze({ asText: 'Read as text', scroll: 'Diagram, scrolls sideways', if: 'If: {when}', not: 'If not: {when}', loop: 'Repeat: {when}', reply: '{from} answers {to}: {label}', call: '{from} to {to}: {label}', self: '{from}: {label}', leads: '{from} leads to {to}', leadsWith: '{from} leads to {to}: {label}', alone: '{from}', point: '{label}: {x} {xv}, {y} {yv} (0 to 1)', quarter: '{quarter} ({y}, {x})', lane: '{lane}: {names}' });

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);
const num = (v) => String(Math.round(v * 10) / 10);
const fill = (words, values) => words.replace(/\{(\w+)\}/g, (all, k) => (k in values ? values[k] : all));

function options(value) {
  const o = value ?? {}; const allowed = ['width', 'theme', 'headingLevel', 'labels', 'className', 'text'];
  if (typeof o !== 'object' || Array.isArray(o)) fail('options', 'must be an object');
  for (const k of Object.keys(o)) if (!allowed.includes(k)) fail(`options.${k}`, `is not an option; use ${allowed.join(', ')}`);
  if (o.labels !== undefined && (o.labels === null || typeof o.labels !== 'object' || Array.isArray(o.labels))) fail('options.labels', 'must be an object');
  const { width = 720, theme = 'light', headingLevel = 3, className = '', text = true } = o;
  if (typeof width !== 'number' || !(width > 0 && width < 1e5)) fail('options.width', 'must be a number of pixels');
  if (!['light', 'dark', 'auto'].includes(theme)) fail('options.theme', 'must be "light", "dark" or "auto"');
  if (!Number.isInteger(headingLevel) || headingLevel < 2 || headingLevel > 5) fail('options.headingLevel', 'must be a whole number from 2 to 5');
  if (typeof className !== 'string' || !/^[\w\- ]*$/.test(className)) fail('options.className', 'may hold letters, digits, - and _ only');
  if (typeof text !== 'boolean') fail('options.text', 'must be true or false');
  const labels = { ...LABELS };
  for (const [k, v] of Object.entries(o.labels ?? {})) { if (!Object.hasOwn(LABELS, k) || typeof v !== 'string') fail(`options.labels.${k}`, 'is not a label'); labels[k] = v; }
  return { width, theme, headingLevel, className, text, labels };
}

export const layoutDiagram = (input, opts) => layout(input, options(opts));

/** Every scene carries its own problems, so that whoever draws it can ask. */
function layout(input, o) { const scene = arrange(input, o); scene.problems ??= checkScene(scene); return scene; }

function arrange(input, { width, labels }) {
  const type = input?.type;
  if (!DIAGRAM_TYPES.includes(type)) fail('type', `must be one of ${DIAGRAM_TYPES.join(', ')}`);
  if (type === 'sequence') return layoutSequence(input, { width, labels });
  if (type === 'quadrant') return layoutQuadrant(input, { width });
  const asked = input.direction ?? 'auto';
  if (asked !== 'auto') return layoutFlow(input, { direction: asked });
  // "auto": to the right where that fits, else downwards; if neither fits, the one that needs less scrolling. A clean one goes first.
  const right = layoutFlow(input, { direction: 'right' }); const fits = right.width <= width; if (fits && !right.problems.length) return right;
  const down = layoutFlow(input, { direction: 'down' }); const more = right.problems.length - down.problems.length; return more > 0 || (!more && !fits && down.width < right.width) ? down : right;
}

const words = (t) => `<text x="${num(t.x)}" y="${num(t.y)}" font-size="${t.size}"${t.weight === 400 ? '' : ` font-weight="${t.weight}"`}${t.anchor === 'start' ? '' : ` text-anchor="${t.anchor}"`}${t.muted ? ' class="kd-muted"' : ''}>${esc(t.text)}</text>`;

/** A line with rounded corners. */
function path(points, radius = 6) {
  let d = `M${num(points[0][0])} ${num(points[0][1])}`;
  for (let i = 1; i < points.length - 1; i += 1) {
    const [a, b, c] = [points[i - 1], points[i], points[i + 1]]; const r = Math.min(radius, Math.hypot(b[0] - a[0], b[1] - a[1]) / 2, Math.hypot(c[0] - b[0], c[1] - b[1]) / 2);
    const to = (p) => { const l = Math.hypot(p[0] - b[0], p[1] - b[1]) || 1; return [b[0] + ((p[0] - b[0]) / l) * r, b[1] + ((p[1] - b[1]) / l) * r]; }; const [p, q] = [to(a), to(c)];
    d += `L${num(p[0])} ${num(p[1])}Q${num(b[0])} ${num(b[1])} ${num(q[0])} ${num(q[1])}`;
  }
  const z = points[points.length - 1]; return `${d}L${num(z[0])} ${num(z[1])}`;
}

function head(points) {
  const [a, b] = points.slice(-2); const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; const [ux, uy] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; const [bx, by] = [b[0] - ux * 9, b[1] - uy * 9];
  return `<path class="kd-head" d="M${num(b[0])} ${num(b[1])}L${num(bx - uy * 4.5)} ${num(by + ux * 4.5)}L${num(bx + uy * 4.5)} ${num(by - ux * 4.5)}Z"/>`;
}

function shape(b) {
  const { x, y, w, h } = b; const cls = `class="kd-box kd-box--${b.kind}"`;
  if (b.kind === 'store') return `<path ${cls} d="M${num(x)} ${num(y + 6)}a${num(w / 2)} 6 0 0 1 ${num(w)} 0v${num(h - 12)}a${num(w / 2)} 6 0 0 1 ${num(-w)} 0z"/><path class="kd-rim" d="M${num(x)} ${num(y + 6)}a${num(w / 2)} 6 0 0 0 ${num(w)} 0"/>`;
  if (b.kind === 'decision') { const c = 10; return `<path ${cls} d="M${num(x + c)} ${num(y)}h${num(w - 2 * c)}l${c} ${c}v${num(h - 2 * c)}l-${c} ${c}h${num(2 * c - w)}l-${c} -${c}v${num(2 * c - h)}z"/>`; }
  const r = b.kind === 'start' || b.kind === 'end' ? Math.min(14, h / 2) : 6;
  return `<rect ${cls} x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}" rx="${r}"/>`;
}

function draw(s) {
  const back = [
    ...s.bands.map((b, i) => `<rect class="${b.frame ? 'kd-frame' : `kd-lane${i % 2 ? ' kd-lane--odd' : ''}`}" x="${num(b.x)}" y="${num(b.y)}" width="${num(b.w)}" height="${num(b.h)}"${b.frame ? ' rx="6"' : ''}/>`),
    ...(s.lives ?? []).map((l) => `<path class="kd-life" d="M${num(l.x)} ${num(l.y1)}V${num(l.y2)}"/>`),
    ...(s.plot ? [`<rect class="kd-plot" x="${s.plot.x}" y="${s.plot.y}" width="${s.plot.w}" height="${s.plot.h}" rx="6"/><path class="kd-cross" d="M${num(s.plot.x + s.plot.w / 2)} ${s.plot.y}v${s.plot.h}M${s.plot.x} ${num(s.plot.y + s.plot.h / 2)}h${s.plot.w}"/>`] : []),
  ];
  const lines = s.lines.map((l) => `<g class="kd-line kd-line--${l.kind}"><path d="${path(l.points)}"/>${l.head ? head(l.points) : ''}</g>`);
  const labels = s.labels.map((l) => `<g><rect class="kd-gap${l.lane >= 0 ? ` kd-gap--lane${l.lane % 2 ? ' kd-gap--odd' : ''}` : ''}" x="${num(l.x)}" y="${num(l.y)}" width="${num(l.w)}" height="${num(l.h)}"/>${l.lines.map(words).join('')}</g>`);
  const boxes = s.boxes.map((b) => `<g>${shape(b)}${b.lines.map(words).join('')}</g>`);
  const dots = (s.dots ?? []).map((d) => `<circle class="kd-dot${d.strong ? ' kd-dot--strong' : ''}" cx="${num(d.x)}" cy="${num(d.y)}" r="${d.r}"/>${d.no ? `<text class="kd-no" x="${num(d.x)}" y="${num(d.y + 3.3)}" font-size="9" font-weight="600" text-anchor="middle">${d.no}</text>` : ''}`);
  const patch = (t, more = '') => `<rect class="kd-gap${more}" x="${num(t.x - 3 - (t.anchor === 'end' ? t.w : t.anchor === 'middle' ? t.w / 2 : 0))}" y="${num(t.y - t.size)}" width="${num(t.w + 6)}" height="${num(t.size * 1.3)}"/>`;
  const titles = s.bands.flatMap((b) => b.lines.map((t) => (b.frame ? patch(t) : '') + words(t))); const grounds = (s.texts ?? []).filter((t) => t.ground).map((t) => patch(t, ' kd-gap--lane'));
  return [...back, ...titles, ...lines, ...labels, ...boxes, ...grounds, ...dots, ...(s.texts ?? []).map(words)].join('');
}

function asText(input, labels) {
  const li = (s) => `<li>${esc(s)}</li>`;
  if (input.type === 'sequence') {
    const { participants, messages } = readSequence(input);
    const one = (m) => `<li value="${m.no}">${esc(fill(m.from === m.to ? labels.self : m.kind === 'reply' ? labels.reply : labels.call, { from: participants[m.from].label, to: participants[m.to].label, label: m.label }))}</li>`;
    return `<ol>${messages.map((m) => (m.when ? `<li class="kd-when">${esc(frameTitle(m, labels))}<ol>${m.messages.map(one).join('')}</ol></li>` : one(m))).join('')}</ol>`;
  }
  if (input.type === 'quadrant') {
    const q = readQuadrant(input); const say = (p) => li(fill(labels.point, { label: p.label, x: q.x.label ?? q.x.high, y: q.y.label ?? q.y.high, xv: p.x, yv: p.y }));
    // A point on a middle line belongs to no quarter; it stands after them, like the points of a quarter without a name.
    const of = (p) => (p.x === 0.5 || p.y === 0.5 ? '' : `${p.y > 0.5 ? 'top' : 'bottom'}${p.x > 0.5 ? 'Right' : 'Left'}`);
    return `<ul>${Object.entries(q.names).map(([c, name]) => { const some = q.points.filter((p) => of(p) === c); return `<li>${esc(fill(labels.quarter, { quarter: name, y: c.startsWith('top') ? q.y.high : q.y.low, x: c.endsWith('Right') ? q.x.high : q.x.low }))}${some.length ? `<ul>${some.map(say).join('')}</ul>` : ''}</li>`; }).join('')}${q.points.filter((p) => !q.names[of(p)]).map(say).join('')}</ul>`;
  }
  const { lanes, nodes, edges } = readFlow(input);
  // The second line of a node is said where the node is named first.
  const told = new Set(); const name = (n) => { const full = n.text && !told.has(n); told.add(n); return full ? `${n.label} (${n.text})` : n.label; };
  const used = new Set(edges.flatMap((e) => [e.from, e.to]));
  return `<ul>${lanes.map((l, i) => li(fill(labels.lane, { lane: l.label, names: nodes.filter((n) => n.lane === i).map(name).join(', ') }))).join('')}${edges.map((e) => li(fill(e.label ? labels.leadsWith : labels.leads, { from: name(nodes[e.from]), to: name(nodes[e.to]), label: e.label }))).join('')}${nodes.filter((n, i) => !used.has(i)).map((n) => li(fill(labels.alone, { from: name(n) }))).join('')}</ul>`;
}

function build(input, o) {
  const value = typeof input === 'string' ? parseDiagram(input) : input;
  const scene = layout(value, o); const opt = (k) => (value[k] === undefined ? '' : typeof value[k] === 'string' && value[k].trim() ? value[k].trim() : fail(k, 'must be a text'));
  const title = opt('title'); const description = opt('description');
  const h = o.headingLevel; const wide = scene.width > o.width;
  const svg = `<svg class="kd-svg" viewBox="0 0 ${scene.width} ${scene.height}" width="${scene.width}" height="${scene.height}" role="img" aria-label="${esc(title || value.type)}">${draw(scene)}</svg>`;
  return { scene, html: `<figure class="kd${o.className ? ` ${esc(o.className)}` : ''}" data-theme="${o.theme}">${title ? `<h${h} class="kd-title">${esc(title)}</h${h}>` : ''}${description ? `<p class="kd-desc">${esc(description)}</p>` : ''}<div class="kd-view"${wide ? ` role="region" tabindex="0" aria-label="${esc(o.labels.scroll)}"` : ''}>${svg}</div>${o.text ? `<details class="kd-text"><summary>${esc(o.labels.asText)}</summary>${asText(value, o.labels)}</details>` : ''}</figure>` };
}

export const renderDiagram = (input, opts) => build(input, options(opts)).html;

export function mountDiagram(target, input, opts) {
  if (!target || target.nodeType !== 1) throw new DiagramError('target must be a DOM element');
  let given = opts; let o = options(given); let value = input; let scene; let at = 0; let gone = false; const find = (q) => target.querySelector(q);
  const room = () => given?.width ?? Math.floor(find('.kd-view')?.clientWidth || target.clientWidth || o.width);
  // A new drawing replaces the old one; what the reader has opened, reached by keyboard or scrolled to stays.
  const show = (width) => {
    const next = build(value, { ...o, width }); const open = find('.kd-text')?.open ?? false; const left = find('.kd-view')?.scrollLeft ?? 0;
    const active = target.getRootNode().activeElement; const held = active ? ['.kd-view', '.kd-text summary'].find((q) => find(q) === active) : null;
    target.innerHTML = next.html; scene = next.scene; at = width; const d = find('.kd-text'); if (d) d.open = open;
    if (left) find('.kd-view').scrollLeft = left;
    const again = held && find(held); if (again) { if (held === '.kd-view' && !again.hasAttribute('tabindex')) again.tabIndex = -1; again.focus({ preventScroll: true }); }
  };
  // Drawn once to learn how much room the frame leaves, and again if that changes the layout.
  const fit = () => { const width = room(); if (width !== at) show(width); };
  show(o.width); fit();
  const win = target.ownerDocument.defaultView; let frame = 0;
  const watch = typeof win?.ResizeObserver === 'function' ? new win.ResizeObserver(() => { win.cancelAnimationFrame(frame); frame = win.requestAnimationFrame(fit); }) : null;
  watch?.observe(target);
  return {
    get scene() { return scene; },
    /** New input, new options or both. What is left out stays as it was; a refused call changes nothing. */
    update(next, more) {
      if (gone) return; const before = [given, o, value];
      try { o = options({ ...given, ...more }); given = { ...given, ...more }; value = next ?? value; show(room()); fit(); } catch (error) { [given, o, value] = before; throw error; }
    },
    destroy() { gone = true; watch?.disconnect(); win?.cancelAnimationFrame(frame); target.replaceChildren(); },
  };
}
