/**
 * Diagram kit, flow and architecture: a layered layout with straight, right-angled lines.
 * layoutFlow(input, { direction }) → scene. "Main" is the axis the flow runs along, "cross" the other one, so that
 * "right" and "down" share the whole code.
 */
import { fail, fields, text, maybe, list, choice, ids, block, place, LIMITS } from './shared.mjs';
import { checkScene } from './check.mjs';

export const NODE_KINDS = Object.freeze(['step', 'start', 'end', 'decision', 'store', 'external']);
export const LINE_KINDS = Object.freeze(['normal', 'dashed', 'strong']);
const PORT = 12; const TRACK = 12; const HEAD = 9; const PAD = 12; const LANE_PAD = 14;

export function readFlow(input) {
  fields(input, '', ['type', 'title', 'description', 'direction', 'lanes', 'nodes', 'edges']);
  const lanes = (input.lanes === undefined ? [] : list(input.lanes, 'lanes', 1, LIMITS.lanes)).map((l, i) => { fields(l, `lanes[${i}]`, ['id', 'label']); return { id: l.id, label: text(l.label, `lanes[${i}].label`) }; });
  const laneOf = ids(lanes, 'lanes');
  const nodes = list(input.nodes, 'nodes', 1, LIMITS.nodes).map((n, i) => {
    const at = `nodes[${i}]`; fields(n, at, ['id', 'label', 'text', 'kind', 'lane']);
    if (lanes.length && !laneOf.has(n.lane)) fail(`${at}.lane`, `must name one of the lanes: ${[...laneOf.keys()].join(', ')}`);
    if (!lanes.length && n.lane !== undefined) fail(`${at}.lane`, 'needs a list "lanes" in the input');
    return { id: n.id, label: text(n.label, `${at}.label`), text: maybe(n.text, `${at}.text`), kind: choice(n.kind, `${at}.kind`, NODE_KINDS, 'step'), lane: lanes.length ? laneOf.get(n.lane) : 0 };
  });
  const byId = ids(nodes, 'nodes');
  const edges = list(input.edges ?? [], 'edges', 0, LIMITS.edges).map((e, i) => {
    const at = `edges[${i}]`; fields(e, at, ['from', 'to', 'label', 'kind']);
    for (const end of ['from', 'to']) if (!byId.has(e[end])) fail(`${at}.${end}`, `names no node: ${JSON.stringify(e[end])}`);
    if (e.from === e.to) fail(at, 'goes from a node to itself; say it in the text of the node');
    return { from: byId.get(e.from), to: byId.get(e.to), label: maybe(e.label, `${at}.label`), kind: choice(e.kind, `${at}.kind`, LINE_KINDS, 'normal') };
  });
  return { lanes, nodes, edges, direction: choice(input.direction, 'direction', ['right', 'down', 'auto'], 'auto') };
}

/** Marks the lines that would close a circle; they are laid out backwards and drawn with the head at the other end. */
function breakCircles(count, edges) {
  const out = Array.from({ length: count }, () => []); edges.forEach((e, i) => out[e.from].push(i));
  const state = new Uint8Array(count); const back = new Set();
  const visit = (start) => {
    const stack = [[start, 0]]; state[start] = 1;
    while (stack.length) {
      const top = stack[stack.length - 1]; const i = out[top[0]][top[1]];
      if (i === undefined) { state[top[0]] = 2; stack.pop(); continue; }
      top[1] += 1; const to = edges[i].to;
      if (state[to] === 1) back.add(i); else if (!state[to]) { state[to] = 1; stack.push([to, 0]); }
    }
  };
  const indegree = new Uint16Array(count); edges.forEach((e) => { indegree[e.to] += 1; });
  for (let n = 0; n < count; n += 1) if (!indegree[n] && !state[n]) visit(n);
  for (let n = 0; n < count; n += 1) if (!state[n]) visit(n);
  return back;
}

function ranksOf(count, links) {
  const rank = new Array(count).fill(0);
  for (let moved = true; moved;) { moved = false; for (const l of links) if (rank[l.a] + 1 > rank[l.b]) { rank[l.b] = rank[l.a] + 1; moved = true; } }
  // A node that nothing leads to stands right before the first one it leads to.
  for (let n = 0; n < count; n += 1) if (!links.some((l) => l.b === n)) { const next = links.filter((l) => l.a === n).map((l) => rank[l.b]); if (next.length) rank[n] = Math.min(...next) - 1; }
  return rank;
}

const mean = (pairs) => pairs.reduce((s, [v, w]) => s + v * w, 0) / pairs.reduce((s, [, w]) => s + w, 0);

/** Nearest places to `want` that keep the distances `gaps` and stay between lo and hi (pool adjacent violators). */
export function settle(want, weight, gaps, lo, hi) {
  const off = [0]; for (const g of gaps) off.push(off[off.length - 1] + g);
  const pools = [];
  want.forEach((v, i) => {
    pools.push({ v: v - off[i], w: weight[i], n: 1 });
    while (pools.length > 1 && pools[pools.length - 2].v > pools[pools.length - 1].v) { const b = pools.pop(); const a = pools.pop(); pools.push({ v: (a.v * a.w + b.v * b.w) / (a.w + b.w), w: a.w + b.w, n: a.n + b.n }); }
  });
  const most = hi - off[off.length - 1];
  return pools.flatMap((p) => new Array(p.n).fill(Math.round(Math.max(lo, Math.min(most, p.v))))).map((v, i) => v + off[i]);
}

/** Tries: air between the boxes, and room between the lines at the side of a box, so that a line can give way there. */
const TRIES = [[0, 0], [5, 0], [0, 8], [9, 0], [9, 8], [14, 0], [22, 8]];
/** The first of these layouts in which nothing covers anything; else the best of them. */
export function layoutFlow(input, { direction = 'right' } = {}) {
  const read = readFlow(input); let best;
  for (const [air, loose] of TRIES) { const scene = layoutOnce(read, direction, air, loose); scene.problems = checkScene(scene); if (!best || scene.problems.length < best.problems.length) best = scene; if (!best.problems.length) break; }
  return best;
}

function layoutOnce({ lanes, nodes, edges }, direction, air, loose) {
  const down = direction === 'down';
  const back = breakCircles(nodes.length, edges);
  const links = edges.map((e, i) => (back.has(i) ? { a: e.to, b: e.from, i } : { a: e.from, b: e.to, i }));
  const rank = ranksOf(nodes.length, links);

  // ---- items: the nodes, and one empty place per rank that a long line passes
  const items = nodes.map((n, i) => ({ node: i, rank: rank[i], lane: n.lane, out: [], in: [] }));
  const parts = [];
  for (const l of links) {
    const label = edges[l.i].label; const lab = label ? block(label, { max: down ? 110 : 130, size: 12, muted: true }) : null;
    // The label stands at the box the line comes from; for a line laid out backwards that is its last piece.
    const part = (a, b) => { const reversed = back.has(l.i); const p = { a, b, link: l.i, label: (reversed ? b === l.b : a === l.a) ? lab : null, reversed }; parts.push(p); items[a].out.push(p); items[b].in.push(p); };
    let from = l.a;
    for (let r = rank[l.a] + 1; r < rank[l.b]; r += 1) { items.push({ node: -1, rank: r, lane: nodes[l.a].lane, out: [], in: [] }); part(from, items.length - 1); from = items.length - 1; }
    part(from, l.b);
  }

  // ---- order inside each rank
  const count = Math.max(...rank) + 1;
  let rows = Array.from({ length: count }, (_, r) => items.map((_, i) => i).filter((i) => items[i].rank === r));
  const place0 = () => { rows.forEach((row) => row.forEach((i, k) => { items[i].k = k; })); };
  const crossings = () => {
    let n = 0;
    for (let r = 0; r < count - 1; r += 1) { const ps = rows[r].flatMap((i) => items[i].out); for (let x = 0; x < ps.length; x += 1) for (let y = x + 1; y < ps.length; y += 1) if ((items[ps[x].a].k - items[ps[y].a].k) * (items[ps[x].b].k - items[ps[y].b].k) < 0) n += 1; }
    return n;
  };
  rows.forEach((row) => row.sort((i, j) => items[i].lane - items[j].lane)); place0();
  let best = { n: crossings(), rows: rows.map((r) => [...r]) };
  for (let sweep = 0; sweep < 12 && best.n; sweep += 1) {
    const forward = sweep % 2 === 0;
    for (let s = 1; s < count; s += 1) {
      const row = rows[forward ? s : count - 1 - s];
      const key = new Map(row.map((i) => { const o = forward ? items[i].in.map((p) => items[p.a].k) : items[i].out.map((p) => items[p.b].k); return [i, o.length ? o.reduce((a, b) => a + b, 0) / o.length : items[i].k]; }));
      row.sort((i, j) => items[i].lane - items[j].lane || key.get(i) - key.get(j) || items[i].k - items[j].k); row.forEach((i, k) => { items[i].k = k; });
    }
    const n = crossings(); if (n < best.n) best = { n, rows: rows.map((r) => [...r]) };
  }
  rows = best.rows; place0();

  // ---- sizes
  const portNeed = (p, side) => (p.label && side === (p.reversed ? 'in' : 'out') ? Math.max(PORT, (down ? p.label.w : p.label.h) + 8) : PORT);
  for (const it of items) {
    it.out.sort((p, q) => items[p.b].k - items[q.b].k || p.link - q.link); it.in.sort((p, q) => items[p.a].k - items[q.a].k || p.link - q.link);
    if (it.node < 0) { it.c = 2; it.m = 0; continue; }
    const n = nodes[it.node]; const max = down ? 150 : 160;
    it.blocks = [block(n.label, { max, size: 14, weight: 600 }), ...(n.text ? [block(n.text, { max, size: 12, muted: true })] : [])];
    const w = Math.max(...it.blocks.map((b) => b.w)) + 2 * PAD + (n.kind === 'decision' || n.kind === 'start' || n.kind === 'end' ? 8 : 0);
    const h = it.blocks.reduce((s, b) => s + b.h, 0) + 2 * PAD - 4 + (n.kind === 'store' ? 10 : 0);
    const sides = Math.max(...['out', 'in'].map((s) => it[s].reduce((a, p) => a + portNeed(p, s) + loose, 0))) + 12;
    it.c = Math.max(down ? w : h, sides); it.m = down ? h : w; it.c += it.c % 2;
  }
  const rankSize = rows.map((row) => Math.max(0, ...row.map((i) => items[i].m)));
  // Ports: where on its side a line leaves or enters, measured from the middle of the item.
  for (const it of items) for (const side of ['out', 'in']) {
    if (it.node < 0) { it[side].forEach((p) => { p[side] = 0; }); continue; }
    let at = -it[side].reduce((a, p) => a + portNeed(p, side) + loose, 0) / 2;
    for (const p of it[side]) { const need = portNeed(p, side) + loose; p[side] = Math.round(at + need / 2); at += need; }
  }

  // ---- cross axis
  const gapOf = (i, j) => { const [a, b] = [items[i], items[j]]; const least = a.node < 0 && b.node < 0 ? 12 : a.node < 0 || b.node < 0 ? 16 : down ? 28 : 24; return Math.ceil((a.c + b.c) / 2 + least + air + (a.lane === b.lane ? 0 : 2 * LANE_PAD)); };
  const laneCount = Math.max(1, lanes.length); const laneTitle = lanes.map((l) => block(l.label, { max: down ? 150 : 96, size: 12, weight: 600 }));
  const laneRows = Array.from({ length: laneCount }, (_, l) => rows.map((row) => row.filter((i) => items[i].lane === l)));
  const stack = (row) => (row.length ? row.slice(1).reduce((s, i, k) => s + gapOf(row[k], i), 0) + (items[row[0]].c + items[row[row.length - 1]].c) / 2 : 0);
  const bounds = []; let edge = 0;
  for (let l = 0; l < laneCount; l += 1) {
    const need = Math.max(...laneRows[l].map(stack), lanes.length ? (down ? laneTitle[l].w : laneTitle[l].h) : 0);
    bounds.push(lanes.length ? [edge + LANE_PAD, edge + LANE_PAD + need] : [-1e6, 1e6]); edge += need + 2 * LANE_PAD;
  }
  for (let l = 0; l < laneCount; l += 1) for (const row of laneRows[l]) { let at = lanes.length ? (bounds[l][0] + bounds[l][1] - stack(row)) / 2 : -stack(row) / 2; row.forEach((i, k) => { at += k ? gapOf(row[k - 1], i) : items[i].c / 2; items[i].at = Math.round(at); }); }
  const pull = (p) => (items[p.a].node < 0 && items[p.b].node < 0 ? 8 : items[p.a].node < 0 || items[p.b].node < 0 ? 3 : 1);
  const wish = (it, before, after) => [...(before ? it.in.map((p) => [items[p.a].at + p.out - p.in, pull(p)]) : []), ...(after ? it.out.map((p) => [items[p.b].at + p.in - p.out, pull(p)]) : [])];
  for (let pass = 0; pass < 24; pass += 1) {
    const forward = pass % 2 === 0; const both = pass > 15;
    for (let s = 0; s < count; s += 1) for (let l = 0; l < laneCount; l += 1) {
      const row = laneRows[l][forward ? s : count - 1 - s]; if (!row.length) continue;
      const wants = row.map((i) => { const near = wish(items[i], forward || both, !forward || both); return near.length ? [mean(near), near.reduce((a, [, w]) => a + w, 0)] : [items[i].at, 0.1]; });
      const placed = settle(wants.map((w) => w[0]), wants.map((w) => w[1]), row.slice(1).map((i, k) => gapOf(row[k], i)), bounds[l][0] + Math.ceil(items[row[0]].c / 2), bounds[l][1] - Math.ceil(items[row[row.length - 1]].c / 2));
      row.forEach((i, k) => { items[i].at = placed[k]; });
    }
  }
  // An empty place moves in line with its neighbour before or after it where that saves a bend and the row has room.
  for (let pass = 0; pass < 4; pass += 1) for (const row of rows) row.forEach((i, k) => {
    const it = items[i]; if (it.node >= 0) return;
    const [a, b] = [items[it.in[0].a].at + it.in[0].out, items[it.out[0].b].at + it.out[0].in]; const bends = (v) => (v !== a) + (v !== b);
    for (const v of [a, b]) if (bends(v) < bends(it.at) && (k === 0 || v - items[row[k - 1]].at >= gapOf(row[k - 1], i)) && (k === row.length - 1 || items[row[k + 1]].at - v >= gapOf(i, row[k + 1])) && v >= bounds[it.lane][0] && v <= bounds[it.lane][1]) it.at = v;
  });
  // A small step in a line looks like a mistake: move what stands in one straight line with its end, or else the port, where there is room.
  const slide = (it, side, p, to) => { const lim = (it.c - portNeed(p, side)) / 2 - 6; const others = it[side].filter((q) => q !== p); if (it.node < 0 || Math.abs(to) > lim || others.some((q) => Math.abs(q[side] - to) < (portNeed(p, side) + portNeed(q, side)) / 2 || (q[side] - to) * (q[side] - p[side]) < 0)) return false; p[side] = to; return true; };
  const [from, to] = [(p) => items[p.a].at + p.out, (p) => items[p.b].at + p.in];
  const small = (p) => from(p) !== to(p) && Math.abs(to(p) - from(p)) < 24;
  const cost = (run) => [...new Set(run.flatMap((i) => [...items[i].in, ...items[i].out]))].reduce((s, p) => s + (small(p) ? 3 : from(p) === to(p) ? 0 : 1), 0);
  const shift = (i, d) => {
    const run = [i]; for (const j of run) for (const p of [...items[j].in, ...items[j].out]) if (from(p) === to(p)) for (const k of [p.a, p.b]) if (!run.includes(k)) run.push(k);
    for (const some of [run, [i]]) {
      const free = (j) => { const it = items[j]; const row = rows[it.rank]; const at = it.at + d; const [lo, hi] = bounds[it.lane]; const [prev, next] = [row[it.k - 1], row[it.k + 1]].map((k) => (some.includes(k) ? undefined : k)); return !((prev !== undefined && at - items[prev].at < gapOf(prev, j)) || (next !== undefined && items[next].at - at < gapOf(j, next)) || at - it.c / 2 < lo || at + it.c / 2 > hi); };
      if (!some.every(free)) continue;
      const was = cost(some); const move = (by) => some.forEach((j) => { items[j].at += by; }); move(d); if (cost(some) < was) return true; move(-d);
    }
    return false;
  };
  for (let pass = 0; pass < 4; pass += 1) for (const p of parts) {
    const d = to(p) - from(p); if (!d || Math.abs(d) > 48 || shift(p.b, -d) || shift(p.a, d) || !small(p)) continue;
    if (slide(items[p.b], 'in', p, p.in - d) || slide(items[p.a], 'out', p, p.out + d)) continue;
    if (slide(items[p.a], 'out', p, p.out + Math.round(d / 2))) slide(items[p.b], 'in', p, p.in - (to(p) - from(p)));
  }
  // Two lines that each end where the other begins cannot both turn first: one of the four ports gives way.
  for (let r = 0; r < count - 1; r += 1) {
    const ps = rows[r].flatMap((i) => items[i].out).filter((p) => from(p) !== to(p));
    const before = (e, f) => e !== f && Math.abs(from(f) - to(e)) < 6;
    const circle = (e) => { const seen = new Set(); const go = (x) => ps.some((f) => before(x, f) && (f === e || (!seen.has(f) && (seen.add(f), go(f))))); return go(e); };
    for (const e of ps) {
      if (!circle(e)) continue;
      const tries = [7, -7, 10, -10, 14, -14, 20, -20].flatMap((d) => [['in', items[e.b], d], ['out', items[e.a], d]]);
      for (const [side, it, d] of tries) { const old = e[side]; if (slide(it, side, e, old + d)) { if (!circle(e)) break; e[side] = old; } }
    }
  }

  // ---- main axis, and a track for every piece that runs across a channel
  const mainAt = []; let m = 0; const long = (p) => (down ? p.label.h : p.label.w + 4);
  for (let r = 0; r < count; r += 1) {
    mainAt.push(m); m += rankSize[r];
    if (r === count - 1) break;
    const ps = rows[r].flatMap((i) => items[i].out);
    const zone = Math.max(12, ...ps.map((p) => (p.label && !p.reversed ? long(p) + 8 : 0) + (p.reversed && items[p.a].node >= 0 ? HEAD + 4 : 0)));
    const runs = ps.filter((p) => from(p) !== to(p)).map((p) => ({ p, lo: Math.min(from(p), to(p)), hi: Math.max(from(p), to(p)), up: to(p) < from(p) }));
    // Where one line ends at the height another begins, the beginning one must turn first, or both would run over each other.
    for (const e of runs) e.after = runs.filter((f) => f !== e && Math.abs(from(f.p) - to(e.p)) < 6);
    const left = new Set(runs); const done = [];
    while (left.size) {
      const free = [...left].filter((e) => !e.after.some((f) => left.has(f)));
      const pool = free.length ? free : [...left];
      pool.sort((x, y) => (x.up === y.up ? (x.up ? from(x.p) - from(y.p) : from(y.p) - from(x.p)) : x.up ? -1 : 1));
      const e = pool[0]; let t = Math.max(0, ...e.after.filter((f) => f.track !== undefined).map((f) => f.track + 1));
      while (done.some((f) => f.track === t && f.lo - 8 < e.hi && e.lo - 8 < f.hi)) t += 1;
      e.track = t; e.p.track = t; done.push(e); left.delete(e);
    }
    const tracks = Math.max(0, ...runs.map((e) => e.track + 1));
    for (const p of ps) p.turn = m + zone + (p.track ?? 0) * TRACK + 4;
    m += zone + Math.max(0, tracks - 1) * TRACK + Math.max(HEAD + 16, ...ps.map((p) => (p.label && p.reversed ? long(p) + 24 : 0)));
  }

  // ---- drawing, with the axes put back
  const first = Math.min(...items.map((it) => it.at - it.c / 2), ...(lanes.length ? [0] : [])); const lead = lanes.length ? (down ? Math.max(...laneTitle.map((b) => b.h)) + 16 : Math.max(...laneTitle.map((b) => b.w)) + 28) : 0;
  const crossSize = lanes.length ? edge : Math.max(...items.map((it) => it.at + it.c / 2)) - first;
  const xy = (main, cross) => { const p = [main + lead + 1, cross - first + 1]; return down ? [p[1], p[0]] : p; };
  const rect = (m0, c0, ms, cs) => { const [x, y] = xy(m0, c0); return down ? { x, y, w: cs, h: ms } : { x, y, w: ms, h: cs }; };
  const boxes = items.filter((it) => it.node >= 0).map((it) => {
    const n = nodes[it.node]; const r = rect(mainAt[it.rank], it.at - it.c / 2, rankSize[it.rank], it.c); it.box = r;
    const h = it.blocks.reduce((s, b) => s + b.h, 0); const drop = n.kind === 'store' ? 5 : 0;
    return { id: n.id, kind: n.kind, ...r, lines: place(it.blocks, r.x + r.w / 2, r.y + (r.h - h) / 2 + drop) };
  });
  const lines = []; const labels = [];
  links.forEach((l) => {
    const chain = parts.filter((p) => p.link === l.i); const pts = [];
    for (const p of chain) {
      const start = items[p.a].node >= 0 ? mainAt[items[p.a].rank] + rankSize[items[p.a].rank] : mainAt[items[p.a].rank];
      pts.push(xy(start, from(p)));
      if (from(p) !== to(p)) pts.push(xy(p.turn, from(p)), xy(p.turn, to(p)));
      pts.push(xy(mainAt[items[p.b].rank], to(p)));
      if (p.label) { const [x, y] = p.reversed ? xy(mainAt[items[p.b].rank] - 6 - long(p), to(p)) : xy(start + 6, from(p)); const lane = lanes.length ? items[p.reversed ? p.b : p.a].lane : -1; labels.push(down ? { line: l.i, lane, x: x - p.label.w / 2 - 3, y, w: p.label.w + 6, h: p.label.h, lines: place([p.label], x, y) } : { line: l.i, lane, x, y: y - p.label.h / 2, w: p.label.w + 4, h: p.label.h, lines: place([p.label], x + 2, y - p.label.h / 2, 'start') }); }
    }
    // Points on a straight run are left out.
    const path = pts.filter((q, i) => i === 0 || i === pts.length - 1 || !((q[0] === pts[i - 1][0] && q[0] === pts[i + 1][0]) || (q[1] === pts[i - 1][1] && q[1] === pts[i + 1][1])));
    if (back.has(l.i)) path.reverse();
    lines.push({ id: l.i, from: nodes[edges[l.i].from].id, to: nodes[edges[l.i].to].id, kind: edges[l.i].kind, points: path, head: true });
  });
  const total = m + lead + (lanes.length ? LANE_PAD : 0);
  const bands = lanes.map((l, i) => { const c0 = bounds[i][0] - LANE_PAD; const c1 = i + 1 < lanes.length ? bounds[i + 1][0] - LANE_PAD : edge; const [x, y] = down ? [c0 + 1, 1] : [1, c0 + 1]; const b = down ? { x, y, w: c1 - c0, h: total } : { x, y, w: total, h: c1 - c0 };
    return { id: l.id, ...b, lines: down ? place([laneTitle[i]], b.x + b.w / 2, b.y + 8) : place([laneTitle[i]], b.x + 12, b.y + 10, 'start') }; });
  return { type: 'flow', direction, width: Math.ceil((down ? crossSize : total) + 2), height: Math.ceil((down ? total : crossSize) + 2), bands, boxes, lines, labels };
}
