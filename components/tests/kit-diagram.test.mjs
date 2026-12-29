import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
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
  assert.match(spoil((s) => { s.boxes[1].x = s.boxes[0].x + 20; s.boxes[1].y = s.boxes[0].y; }), /boxes "wind" and "strong" touch/); assert.match(spoil((s) => { s.boxes[0].w = 40; }), /leaves its box "wind"/);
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

const flowText = (...lines) => parseDiagram(['flowchart LR', ...lines].join('\n'));
const REFUSED = [
  // A line, a shape or a mark that is not drawn: never part of a name, never another shape.
  ...['A[Start] --- B[Middle]', 'A{x} --- B{y}', 'A(x) --- B(y)', 'A[One] -- text --- B[Two]', 'A[One] --x B[Two]', 'A--xB', 'A---B', 'A--->B', 'A[a] ~~~ B[b]', 'A[a] === B[b]', 'A[a] -.- B[b]', 'A <--> B'].map((l) => [`flowchart LR\n${l}`, /^line 2 has a line that is not drawn here; use -->/]),
  ...['A((Circle))', 'A(((Stop)))', 'B{{Hexagon}}', 'C[/Input/]', 'C[\\Output\\]', 'C[/Trapezoid\\]', 'D>flag]', 'E@{ shape: circle }', 'A[open --> B'].map((l) => [`flowchart LR\n${l}`, /^line 2 has a node shape that is not drawn here/]),
  ...['A:::big --> B', 'A[One] B[Two]', 'A --> B %% note', 'class A big'].map((l) => [`flowchart LR\n${l}`, /^line 2 is not understood from "/]),
  ['flowchart LR\nA["<b>Bold</b>"]', /^line 2 has a text with markup/], ['flowchart LR\nA[x &hearts; y]', /^line 2 has a code that is not known/], ['%%{init: {"theme":"dark"}}%%\nflowchart LR\nA', /^line 1 holds settings/], ['flowchart LR\nsubgraph pub [Public] junk\nA\nend', /^line 2 has a group title/],
  ['flowchart LR\nA --> B\n\nB --> B', /^line 4 is refused, goes from a node to itself/], ['flowchart LR\nsubgraph a\nA\nend\nA --> B', /^line 5 has the node "B" outside the groups/], ['flowchart LR\nsubgraph a\nA\nend\nsubgraph b\nB\nend\nA --> b', /^line 8 uses the group "b" as a node/], [`flowchart LR\nA --> B\nB[${'x'.repeat(201)}]`, /^line 3 is refused, label has 201/],
  ['sequenceDiagram\nAlice->>+John: Hello', /^line 2 marks with "\+"/], ['sequenceDiagram\nA->>B: x\nB-->>-A: y', /^line 3 marks with "-"/], ...['A<<->>B: both', 'Note over A,B: then A->>B: again', 'A-xB: lost', 'activate A'].map((l) => [`sequenceDiagram\n${l}`, /^line 2 is not understood/]),
  ['sequenceDiagram\nA->>B: x\nalt a\nend', /^line 3 is refused, messages must be a list/], ['sequenceDiagram\nA->>B: x\nopt a\nA->>B: y\nelse\nA->>B: z\nend', /^line 5 has "else" in a frame that began with "opt"/],
  ['quadrantChart\nx-axis Low Reach -->\ny-axis b\nA: [0, 0]', /^line 2 has an arrow without a text/], ['quadrantChart\nx-axis a\ny-axis b\nA:::c: [0.9, 0.0]', /^line 4 is not understood/], ['quadrantChart\nx-axis a\ny-axis b\nA: [1.3, 0]', /^line 4 is refused, x must be a number from 0 to 1/], ['quadrantChart\nA: [0.3, 0]', /^line 1 needs an x-axis and a y-axis/],
];

test('plain text: what is not drawn is refused with its line, never changed or left out', () => {
  for (const [text, message] of REFUSED) assert.throws(() => parseDiagram(text), (e) => e instanceof DiagramError && message.test(e.message), text);
});

test('plain text: lines without spaces, two statements in a line, codes, groups named by several words', () => {
  assert.deepEqual(flowText('B--yes-->C-.->D==>|go|E').edges, [{ from: 'B', to: 'C', label: 'yes' }, { from: 'C', to: 'D', kind: 'dashed' }, { from: 'D', to: 'E', label: 'go', kind: 'strong' }]);
  const two = flowText('A[One] --> B[Two]; B[Two] --> node-3["#quot;Three#quot; [x] --> &amp; #35;4"]'); assert.deepEqual([two.nodes.map((n) => n.label), two.edges.length], [['One', 'Two', '"Three" [x] --> & #4'], 2]);
  const groups = flowText('title May it sail?', 'subgraph Team A', 'title --> B', 'end', 'subgraph Team B', 'C', 'end'); assert.deepEqual([groups.title, groups.lanes.map((l) => l.label), groups.edges], ['May it sail?', ['Team A', 'Team B'], [{ from: 'title', to: 'B' }]]); none(layoutDiagram(groups));
  assert.deepEqual(parseDiagram('sequenceDiagram\nHarbour office->>B: one; B->>Harbour office: #35;2').messages, [{ from: 'Harbour office', to: 'B', label: 'one' }, { from: 'B', to: 'Harbour office', label: '#2' }]);
});

test('a frame says in the drawing and in words whether it repeats or depends', () => {
  const html = renderDiagram('sequenceDiagram\nA->>B: ask\nloop Every minute\nB->>A: ping\nend\nalt ticket valid\nB->>A: go\nelse\nB->>A: stop\nend').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  for (const title of ['Repeat: Every minute', 'If: ticket valid', 'If not: ticket valid']) assert.equal(html.split(title).length, 3, title);
  assert.match(renderDiagram(kit.EXAMPLE_SEQUENCE, { labels: { if: 'Wenn {when}' } }), /<text [^>]*>Wenn the passenger/); refused({ ...kit.EXAMPLE_SEQUENCE, messages: [{ when: 'x', kind: 'while', messages: [] }] }, /^messages\[0\]\.kind must be one of if, loop, not/);
});

test('the version in words says all the drawing says: second lines, quarters, the numbers of the messages', () => {
  const words = (input) => /<details[\s\S]*<\/details>/.exec(renderDiagram(input))[0]; const flow = words({ type: 'flow', nodes: [{ id: 'a', label: 'Valve 7', text: 'closed since March' }, { id: 'b', label: 'Tank', text: 'do not open' }], edges: [{ from: 'a', to: 'b' }, { from: 'b', to: 'a' }] });
  assert.match(flow, /<li>Valve 7 \(closed since March\) leads to Tank \(do not open\)<\/li><li>Tank leads to Valve 7<\/li>/);
  for (const e of [kit.EXAMPLE_FLOW, kit.EXAMPLE_ARCHITECTURE]) for (const n of e.nodes) for (const t of [n.label, n.text ?? '']) assert.ok(words(e).includes(t), t);
  assert.deepEqual([...words(kit.EXAMPLE_SEQUENCE).matchAll(/<li value="(\d+)">/g)].map((m) => m[1]), ['1', '2', '3', '4', '5', '6', '7']);
  const quarters = words({ ...kit.EXAMPLE_QUADRANT, points: [...kit.EXAMPLE_QUADRANT.points, { label: 'On the line', x: 0.5, y: 0.9 }] }); assert.match(quarters, /<li>Do now \(Fewer closed days: high, Effort: low\)<ul><li>Lighter ferry/); assert.match(quarters, /<li>Leave \([^<]*\)<ul><li>Breakwater[^<]*<\/li><\/ul><\/li><li>On the line/);
});

const apart = (a, b) => Math.hypot(Math.max(0, a.x - b.x - b.w, b.x - a.x - a.w), Math.max(0, a.y - b.y - b.h, b.y - a.y - a.h));
test('the words on a line stand at the box it comes from, also on a line that runs backwards', () => {
  const retry = flowText('A[Write the draft] --> B[Read it aloud] --> C[Send to the editor] --> D{Approved?}', 'D -- yes --> E[Publish]', 'D -- no --> A');
  for (const input of [retry, kit.EXAMPLE_FLOW]) for (const direction of ['right', 'down']) { const s = layoutDiagram({ ...input, direction }); for (const l of s.labels) { const e = s.lines.find((x) => x.id === l.line); assert.ok(apart(l, s.boxes.find((b) => b.id === e.from)) < 8, l.lines[0].text); } none(s, direction); }
});

test('a chain has no small steps in its lines', () => {
  const s = layoutDiagram(parseDiagram(`flowchart TD\n${['Receive the order', 'Check the stock', 'Reserve', 'Pack', 'Invoice', 'Paid', 'Hand over to the carrier', 'Done'].map((l, i) => `n${i}[${l}]`).join(' --> ')}`));
  assert.ok(s.lines.every((l) => l.points.length === 2));
});

test('lines that change places between two pairs of boxes do not lie on each other, and a scene names its own problems', () => {
  const s = layoutDiagram(flowText('A --> C', 'B --> C', 'B -.-> C', 'A --> D', 'B --> D', 'A -.-> D')); none(s); assert.deepEqual(s.problems, []);
  for (const [name, e] of EXAMPLES) assert.deepEqual(layoutDiagram(e).problems, [], name);
});

test('a process with branches, drawn downwards: boxes move with their lines rather than leave a small step in them', () => {
  const process = parseDiagram(`flowchart TD
    a([Order received]) --> b{In stock?} -- yes --> c[Reserve the goods] --> g[Pack and ship] --> h[Send the invoice] --> i{Paid in 30 days?} -- yes --> l([Close the order])
    b -- no --> d[Order from the supplier] --> e{Supplier confirms?} -- yes --> c
    e -- no --> f[Tell the customer] -- customer cancels --> l
    f -. customer waits .-> d
    i -- no --> j[Reminder] -. after 14 days .-> i
    j == third time ==> k[[Collection agency]] --> l`); const s = layoutDiagram(process); none(s);
  const steps = s.lines.flatMap((l) => l.points.slice(1).map((q, i) => Math.abs(q[0] - l.points[i][0]))).filter(Boolean); assert.ok(Math.min(...steps) >= 24, steps.join(' '));
  for (const [from, to] of [['a', 'b'], ['c', 'g'], ['g', 'h'], ['h', 'i'], ['j', 'k'], ['k', 'l']]) assert.equal(s.lines.find((l) => l.from === from && l.to === to).points.length, 2, `${from} ${to}`);
  // A line begins and ends beside the round corner of a box, not on it.
  const right = layoutDiagram({ ...process, direction: 'right' }); for (const l of right.lines) for (const [id, [, y]] of [[l.from, l.points[0]], [l.to, l.points.at(-1)]]) { const b = right.boxes.find((x) => x.id === id); assert.ok(Math.min(y - b.y, b.y + b.h - y) >= 10, `${l.from} ${l.to}`); }
});

test('a point stays in its quarter when points are moved apart, and nothing stands over the long name of a scale', () => {
  const q = (points, more) => ({ type: 'quadrant', x: { label: 'Chance' }, y: { label: 'Hours saved in the office every week', high: 'more than twenty' }, quadrants: { topLeft: 'Do now', topRight: 'Act now', bottomLeft: 'Accept' }, points, ...more });
  const names = (n, x, y) => Array.from({ length: n }, (_, i) => ({ label: `Risk ${i}`, x, y }));
  for (const width of [240, 320, 720]) for (const [x, y] of [[0.47, 0.47], [0.49, 0.2], [0.51, 0.52], [0, 1]]) {
    const s = layoutDiagram(q(names(10, x, y)), { width }); none(s, `${x} ${y} ${width}`); const { plot } = s;
    for (const d of s.dots) { assert.equal(d.x > plot.x + plot.w / 2, x > 0.5); assert.equal(d.y < plot.y + plot.h / 2, y > 0.5); }
  }
  const crowd = layoutDiagram(q(names(40, 0.3, 0.3)), { width: 320 }); none(crowd); assert.ok(crowd.dots.some((d) => d.no > 9) && crowd.dots.every((d) => d.r === 8)); assert.equal(layoutDiagram(q(names(1, 0.3, 0.5)), { width: 260 }).width, 260);
  // Forty points on one place, also in a corner and in the narrowest drawing: none touches another and none goes farther than the crowd needs.
  for (const width of [240, 720]) for (const [x, y] of [[0.3, 0.3], [0, 1], [0.49, 0.49]]) { const s = layoutDiagram(q(names(40, x, y)), { width }); none(s, `${x} ${y} ${width}`); const { plot } = s; for (const d of s.dots) assert.ok(Math.hypot(d.x - plot.x - 10 - x * (plot.w - 20), d.y - plot.y - plot.h + 10 + y * (plot.h - 20)) < 130, `${d.id} ${width}`); }
});

test('the check finds a line that ends short, a line through a head, a title on a text, points and words that are covered', () => {
  const spoil = (input, change) => { const s = structuredClone(layoutDiagram(input, { width: 1200 })); change(s); return checkScene(s).join('\n'); };
  assert.match(spoil(kit.EXAMPLE_FLOW, (s) => { s.lines[0].points.at(-1)[0] -= 20; }), /line wind → strong does not end at "strong"/); assert.match(spoil(kit.EXAMPLE_SEQUENCE, (s) => { s.lines[0].points.forEach((p) => { p[1] = 10; }); }), /runs through box "office"/);
  assert.match(spoil(kit.EXAMPLE_SEQUENCE, (s) => { Object.assign(s.bands[0].lines[0], { x: s.labels[4].x, y: s.labels[4].y + 12 }); }), /title .* touch/); assert.match(spoil(kit.EXAMPLE_QUADRANT, (s) => { s.dots[1].x = s.dots[0].x; s.dots[1].y = s.dots[0].y; }), /points .* touch/);
  assert.match(spoil({ ...kit.EXAMPLE_QUADRANT, points: [{ label: 'Survey error', x: 0.25, y: 0.5 }] }, (s) => { s.texts.forEach((t) => { delete t.ground; }); }), /struck through/);
});

test('a word that fits is not cut to make the lines of a text equally long', () => {
  const joined = (b) => b.lines.map((t) => t.text).join(' '); const e = kit.EXAMPLE_SEQUENCE; const s = layoutDiagram(e, { width: 320 });
  assert.deepEqual(s.boxes.map(joined), e.participants.map((x) => x.label)); assert.deepEqual(s.labels.map(joined), e.messages.flatMap((m) => m.messages ?? [m]).map((m, i) => `${i + 1}. ${m.label}`));
});

test('layoutDiagram checks its options like the others', () => {
  assert.throws(() => layoutDiagram(kit.EXAMPLE_FLOW, { direction: 'down' }), /^DiagramError: options\.direction is not an option/); assert.throws(() => layoutDiagram(kit.EXAMPLE_QUADRANT, { width: 'x' }), /options\.width must be a number/);
  assert.equal(layoutDiagram(kit.EXAMPLE_FLOW, null).direction, layoutDiagram(kit.EXAMPLE_FLOW).direction); refused(kit.EXAMPLE_FLOW, /^options\.labels must be an object/, { labels: 5 });
});

test('the stylesheet asks for nothing from outside', () => assert.doesNotMatch(readFileSync(new URL('../kit/diagram/kit-diagram.css', import.meta.url), 'utf8'), /https?:|@import|url\(/));

test('classes and custom properties begin with kw, and no other kit has those', () => { // but for a sheet that says where its own rules end
  const kits = new URL('../kit/', import.meta.url); const marks = (s) => new Set([...s.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(?<![\w-])(?:\.|--)(k[a-z])(?![a-z0-9])/g)].map((m) => m[1]));
  for (const file of readdirSync(kits, { recursive: true }).map((n) => n.replaceAll('\\', '/')).filter((n) => n.endsWith('.css'))) { const found = marks(readFileSync(new URL(file, kits), 'utf8').replace(/:not\(:where\([^()]*\) \*\)/g, '')); if (file.startsWith('diagram/')) assert.deepEqual([...found], ['kw']); else assert.ok(!found.has('kw'), file); }
  for (const [name, e] of EXAMPLES) for (const [, names] of renderDiagram(e, { width: 300 }).matchAll(/ class="([^"]*)"/g)) assert.match(names, /^kw[\w-]*( kw-[\w-]+)*$/, name);
});
