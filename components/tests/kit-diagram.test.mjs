import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as kit from '../kit/diagram/index.mjs';
import { settle } from '../kit/diagram/flow.mjs';

const { renderDiagram, layoutDiagram, checkScene, parseDiagram, DiagramError, LIMITS } = kit;
const EXAMPLES = Object.entries(kit).filter(([k]) => k.startsWith('EXAMPLE_'));
const refused = (input, message, options) => assert.throws(() => renderDiagram(input, options), (e) => e instanceof DiagramError && message.test(e.message), String(message));

/** The same row of numbers in every run. */
function random(seed) { let s = seed; const next = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; return { next, pick: (a) => a[Math.floor(next() * a.length)], to: (n) => Math.floor(next() * n) }; }
const WORDS = ['Ok', 'Check berth', 'Is the berth free for the larger ferries?', 'Timetable service', 'Send the notice to all passengers who booked', 'Unbreakableunbreakableunbreakable', 'Причал', '港口办公室'];
const none = (scene, name) => { const problems = checkScene(scene); assert.deepEqual(problems, [], name); };

test('the examples have a clean geometry at every width and at most one of them scrolls in 720 px', () => {
  for (const [name, e] of EXAMPLES) for (let width = 280; width <= 1300; width += 60) none(layoutDiagram(e, { width }), `${name} at ${width}`);
  assert.ok(EXAMPLES.every(([, e]) => layoutDiagram(e, { width: 720 }).width <= 720));
});

test('900 made-up flows, with lanes and circles: nothing covers anything', () => {
  const r = random(7);
  for (let k = 0; k < 450; k += 1) {
    const n = 2 + r.to(k % 3 ? 9 : 22); const lanes = k % 2 ? 0 : 1 + r.to(4);
    const input = { type: 'flow', nodes: Array.from({ length: n }, (_, i) => ({ id: `n${i}`, label: r.pick(WORDS), kind: r.pick(kit.NODE_KINDS), ...(r.next() < 0.3 ? { text: '13 April to 5 May' } : {}), ...(lanes ? { lane: `l${r.to(lanes)}` } : {}) })), edges: [] };
    if (lanes) input.lanes = Array.from({ length: lanes }, (_, i) => ({ id: `l${i}`, label: r.pick(WORDS) }));
    for (let i = 0; i < n * 1.5; i += 1) { const [a, b] = [r.to(n), r.to(n)]; if (a !== b) input.edges.push({ from: `n${r.next() < 0.8 ? Math.min(a, b) : a}`, to: `n${r.next() < 0.8 ? Math.max(a, b) : b}`, ...(r.next() < 0.4 ? { label: r.pick(['yes', 'when the wind is over 14 m/s']) } : {}) }); }
    input.edges = input.edges.filter((e) => e.from !== e.to);
    for (const direction of ['right', 'down']) { const s = layoutDiagram({ ...input, direction }); none(s, JSON.stringify(input)); assert.equal(s.lines.length, input.edges.length); }
  }
});

test('300 made-up sequences and quadrants: nothing covers anything, and no point is lost', () => {
  const r = random(11);
  for (let k = 0; k < 150; k += 1) {
    const n = 2 + r.to(6); const m = () => ({ from: `p${r.to(n)}`, to: `p${r.to(n)}`, label: r.pick(WORDS), ...(r.next() < 0.3 ? { kind: 'reply' } : {}) });
    const width = r.pick([320, 720, 1200]);
    none(layoutDiagram({ type: 'sequence', participants: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, label: r.pick(WORDS) })), messages: Array.from({ length: 1 + r.to(9) }, () => (r.next() < 0.2 ? { when: r.pick(WORDS), messages: [m(), m()] } : m())) }, { width }), `sequence ${k}`);
    const points = Array.from({ length: 1 + r.to(k % 5 ? 12 : LIMITS.points) }, () => ({ label: r.pick(WORDS), x: r.next(), y: r.next() }));
    const s = layoutDiagram({ type: 'quadrant', x: { label: 'Effort' }, y: { label: 'Gain' }, quadrants: { topLeft: 'Do now', bottomRight: 'Leave' }, points }, { width }); none(s, `quadrant ${k}`); assert.equal(s.dots.length, points.length);
  }
});

test('the check finds what it is there for', () => {
  const clean = layoutDiagram(kit.EXAMPLE_FLOW, { width: 1200 }); const spoil = (change) => { const s = structuredClone(clean); change(s); return checkScene(s).join('\n'); };
  assert.match(spoil((s) => { s.boxes[1].x = s.boxes[0].x + 20; }), /boxes "wind" and "strong" touch/); assert.match(spoil((s) => { s.boxes[0].w = 40; }), /leaves its box "wind"/);
  assert.match(spoil((s) => { s.lines[0].points[1][0] += 300; }), /runs through box/); assert.match(spoil((s) => { s.labels[1].x = s.labels[0].x; s.labels[1].y = s.labels[0].y; }), /labels .* touch/);
  assert.match(spoil((s) => { s.lines[1].points = structuredClone(s.lines[0].points); }), /run over each other/); assert.match(spoil((s) => { s.width = 200; }), /leaves the sheet/);
});

test('settle keeps the order, the distances and the limits', () => {
  assert.deepEqual(settle([0, 0, 0], [1, 1, 1], [10, 10], -100, 100), [-10, 0, 10]); assert.deepEqual(settle([5, 50], [1, 1], [10], -100, 100), [5, 50]); assert.deepEqual(settle([-50, 500], [1, 1], [10], 0, 60), [0, 60]);
});

test('texts are escaped, the drawing is named and the same content is there as text', () => {
  const evil = '<img src=x onerror=1>"'; const swap = (v, key) => (typeof v === 'string' && ['label', 'text', 'title', 'description', 'when', 'low'].includes(key) ? evil : Array.isArray(v) ? v.map((x) => swap(x)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, swap(x, k)])) : v);
  for (const [name, e] of EXAMPLES) { assert.doesNotMatch(renderDiagram(swap(e), { labels: { asText: evil } }), /<img/, name); assert.match(renderDiagram(e), /<svg [^>]*role="img" aria-label="[^"]+"/, name); }
  const html = renderDiagram(kit.EXAMPLE_FLOW); assert.match(html, /<li>Over 14 m\/s from the east\? leads to Is the ferry over 600 t\?: yes<\/li>/); assert.doesNotMatch(renderDiagram(kit.EXAMPLE_FLOW, { text: false }), /<details/);
  assert.match(renderDiagram(kit.EXAMPLE_FLOW, { width: 300 }), /role="region" tabindex="0"/); assert.doesNotMatch(renderDiagram(kit.EXAMPLE_FLOW, { width: 1300 }), /tabindex/);
});

test('wrong input is refused with its path', () => {
  const flow = (more) => ({ type: 'flow', nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], ...more });
  refused({}, /^type must be one of flow, sequence, quadrant/); refused(null, /^type/); refused(flow({ nodes: [] }), /^nodes must be a list with at least 1/); refused(flow({ colour: 1 }), /^colour is not a field here/);
  refused(flow({ nodes: [{ id: 'a', label: 'A' }, { id: 'a', label: 'B' }] }), /^nodes\[1\]\.id "a" is used twice/); refused(flow({ edges: [{ from: 'a', to: 'c' }] }), /^edges\[0\]\.to names no node: "c"/); refused(flow({ edges: [{ from: 'a', to: 'a' }] }), /^edges\[0\] goes from a node to itself/);
  refused(flow({ lanes: [{ id: 'l', label: 'L' }] }), /^nodes\[0\]\.lane must name one of the lanes: l/); refused(flow({ nodes: [{ id: 'a', label: 'x'.repeat(201) }] }), /201 characters/); refused(flow({ nodes: Array.from({ length: 61 }, (_, i) => ({ id: `n${i}`, label: 'x' })) }), /limit is 60/);
  refused({ type: 'sequence', participants: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], messages: [{ when: 'x', messages: [{ when: 'y', messages: [] }] }] }, /^messages\[0\]\.messages\[0\] is a frame inside a frame/);
  refused({ type: 'quadrant', x: { label: 'x' }, y: {}, points: [{ label: 'p', x: 0, y: 0 }] }, /^y needs a label/); refused({ type: 'quadrant', x: { label: 'x' }, y: { label: 'y' }, points: [{ label: 'p', x: 1.2, y: 0 }] }, /^points\[0\]\.x must be a number from 0 to 1/);
  refused(kit.EXAMPLE_FLOW, /^options\.nope is not an option/, { nope: 1 }); refused(kit.EXAMPLE_FLOW, /^options\.width/, { width: NaN }); refused(kit.EXAMPLE_FLOW, /^options\.labels\.x/, { labels: { x: 'y' } }); assert.throws(() => kit.mountDiagram(null, kit.EXAMPLE_FLOW), /target must be a DOM element/);
});

test('plain text: flowchart with groups, chains, & and labels in both spellings', () => {
  const d = parseDiagram('flowchart LR\n  %% note\n  subgraph pub [Public]\n    A["Read (the) wind"] --> B{Over 14 m/s?}\n  end\n  subgraph data\n    C[(Log)] & D([Sail])\n  end\n  B -- yes --> C\n  B -->|no| D\n  B -. wind drops .-> A;');
  assert.deepEqual(d.nodes.map((n) => [n.id, n.label, n.kind ?? 'step', n.lane]), [['A', 'Read (the) wind', 'step', 'pub'], ['B', 'Over 14 m/s?', 'decision', 'pub'], ['C', 'Log', 'store', 'data'], ['D', 'Sail', 'start', 'data']]);
  assert.deepEqual(d.edges.slice(0, 3), [{ from: 'A', to: 'B' }, { from: 'B', to: 'C', label: 'yes' }, { from: 'B', to: 'D', label: 'no' }]); assert.equal(d.direction, 'right'); none(layoutDiagram(d));
  assert.deepEqual(parseDiagram('graph TD\nA ==> B -.-> C').edges, [{ from: 'A', to: 'B', kind: 'strong' }, { from: 'B', to: 'C', kind: 'dashed' }]);
  for (const [text, message] of [['pie', /line 1 must begin with/], ['', /must not be empty/], ['flowchart XX', /direction/], ['flowchart\nA --o B', /line 2/], ['flowchart\nsubgraph a\nA', /not closed/], ['flowchart\nsubgraph a\nA\nend\nB', /outside the groups/], ['flowchart\nclassDef x fill:red', /line 2/]]) assert.throws(() => parseDiagram(text), (e) => e instanceof DiagramError && message.test(e.message), text);
});

test('plain text: sequence and quadrant', () => {
  const s = parseDiagram('sequenceDiagram\n  autonumber\n  participant O as Harbour office\n  O->>Signs: closed\n  alt ticket\n  Signs-->>O: ok\n  else no ticket\n  O->>O: wait: a minute\n  end');
  assert.deepEqual(s.participants, [{ id: 'O', label: 'Harbour office' }, { id: 'Signs', label: 'Signs' }]); assert.deepEqual(s.messages.map((m) => m.when ?? m.label), ['closed', 'ticket', 'no ticket']); assert.equal(s.messages[2].messages[0].label, 'wait: a minute'); assert.equal(s.messages[1].messages[0].kind, 'reply'); none(layoutDiagram(s));
  const q = parseDiagram('quadrantChart\n  title T\n  x-axis Low effort --> High effort\n  y-axis Gain\n  quadrant-1 Plan\n  Piles: [0.8, 0.9]'); assert.deepEqual([q.title, q.x, q.y, q.quadrants, q.points], ['T', { low: 'Low effort', high: 'High effort' }, { label: 'Gain' }, { topRight: 'Plan' }, [{ label: 'Piles', x: 0.8, y: 0.9 }]]); assert.match(renderDiagram(q), /High effort →/);
  assert.throws(() => parseDiagram('sequenceDiagram\nNote over A: x'), /line 2 is not understood/); assert.throws(() => parseDiagram('sequenceDiagram\nloop x\nA->>B: y'), /not closed/);
});

test('the stylesheet asks for nothing from outside', () => assert.doesNotMatch(readFileSync(new URL('../kit/diagram/kit-diagram.css', import.meta.url), 'utf8'), /https?:|@import|url\(/));
