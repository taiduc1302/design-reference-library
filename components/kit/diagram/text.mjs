/**
 * Diagram kit, plain text: the common part of Mermaid's flowchart, sequenceDiagram and quadrantChart.
 * What is not understood is refused with its line, never left out.
 */
import { DiagramError } from './shared.mjs';

const SHAPES = [[/^\(\[(.+)\]\)$/, 'start'], [/^\[\((.+)\)\]$/, 'store'], [/^\{(.+)\}$/, 'decision'], [/^\[\[(.+)\]\]$/, 'external'], [/^\((.+)\)$/, 'start'], [/^\[(.+)\]$/, 'step']];
const clean = (s) => { const t = s.trim().replace(/^"(.*)"$/, '$1').replace(/<br\s*\/?>/gi, ' ').replace(/\s+/g, ' ').trim(); return t; };
const MARK = /\s*(?:(-\.->|-->|==>)(?:\|([^|]*)\|)?|--\s+([^|>]+?)\s+-->|-\.\s+([^|>]+?)\s+\.->|==\s+([^|>]+?)\s+==>)\s*/;

export function parseDiagram(source) {
  if (typeof source !== 'string' || !source.trim()) throw new DiagramError('text must not be empty');
  const rows = source.split(/\r?\n/).map((line, i) => ({ line: line.replace(/^\s*%%.*$/, '').trim(), no: i + 1 })).filter((r) => r.line);
  const no = (r, why) => { throw new DiagramError(`line ${r.no} ${why}: ${r.line.slice(0, 80)}`); };
  const top = rows.shift(); const [, word, rest] = /^(\S+)\s*(.*?);?$/.exec(top?.line ?? '') ?? [];
  if (word === 'flowchart' || word === 'graph') return flow(rows, rest, top, no);
  if (word === 'sequenceDiagram') return sequence(rows, no);
  if (word === 'quadrantChart') return quadrant(rows, no);
  return no(top ?? { no: 1, line: '' }, 'must begin with flowchart, sequenceDiagram or quadrantChart');
}

function flow(rows, way, top, no) {
  const direction = { LR: 'right', TD: 'down', TB: 'down', '': 'auto' }[way]; if (!direction) no(top, 'names a direction other than LR, TD or TB');
  const nodes = new Map(); const edges = []; const lanes = []; let lane = null; let title;
  const node = (words, r) => {
    const m = /^([\p{L}\p{N}_-]+)(.*)$/u.exec(words.trim()); if (!m) no(r, 'has a node that cannot be read');
    const known = nodes.get(m[1]) ?? { id: m[1], label: m[1] };
    if (m[2].trim()) { const hit = SHAPES.map(([re, kind]) => [re.exec(m[2].trim()), kind]).find(([x]) => x); if (!hit) no(r, 'has a node shape that is not known'); known.label = clean(hit[0][1]); if (hit[1] !== 'step') known.kind = hit[1]; }
    if (lane && !known.lane) known.lane = lane; nodes.set(m[1], known); return m[1];
  };
  for (const r of rows) {
    const line = r.line.replace(/;$/, '');
    if (/^title\s/.test(line)) { title = clean(line.slice(6)); continue; }
    const sub = /^subgraph\s+([\p{L}\p{N}_-]+)?\s*(?:\[(.+)\])?(.*)$/u.exec(line);
    if (sub) { if (lane) no(r, 'opens a group inside a group'); const id = sub[1] ?? `lane${lanes.length + 1}`; lanes.push({ id, label: clean(sub[2] ?? `${sub[1] ?? ''}${sub[3] ?? ''}`) }); lane = id; continue; }
    if (line === 'end') { if (!lane) no(r, 'closes a group that is not open'); lane = null; continue; }
    // Text in brackets may hold anything, so the lines between nodes are looked for outside of them.
    const kept = []; const bare = line.replace(/"[^"]*"|\[[^\]]*\]+|\{[^}]*\}|\([^)]*\)+/g, (s) => { kept.push(s); return `\u0001${kept.length - 1}\u0001`; });
    const give = (s) => s.replace(/\u0001(\d+)\u0001/g, (_, k) => kept[k]);
    let left = bare; let before = null; let pending = null;
    for (;;) {
      const m = MARK.exec(left); const ends = (m ? left.slice(0, m.index) : left).split(/\s+&\s+/).map((s) => node(give(s), r));
      if (before) for (const a of before) for (const b of ends) edges.push({ from: a, to: b, ...pending });
      if (!m) break;
      const label = m[2] ?? m[3] ?? m[4] ?? m[5]; const kind = m[1] === '-.->' || m[4] !== undefined ? 'dashed' : m[1] === '==>' || m[5] !== undefined ? 'strong' : null;
      pending = { ...(label?.trim() ? { label: clean(give(label)) } : {}), ...(kind ? { kind } : {}) }; before = ends; left = left.slice(m.index + m[0].length);
    }
  }
  if (lane) throw new DiagramError(`group "${lane}" is not closed with "end"`);
  if (lanes.length) for (const n of nodes.values()) if (!n.lane) throw new DiagramError(`node "${n.id}" stands outside the groups; put every node into one`);
  return { type: 'flow', ...(title ? { title } : {}), direction, ...(lanes.length ? { lanes } : {}), nodes: [...nodes.values()], edges };
}

function sequence(rows, no) {
  const people = new Map(); const out = []; let frame = null; let title;
  const who = (id) => { const key = id.trim(); if (!people.has(key)) people.set(key, { id: key, label: key }); return key; };
  for (const r of rows) {
    const line = r.line.replace(/;$/, ''); let m;
    if ((m = /^title:?\s+(.+)$/.exec(line))) title = clean(m[1]);
    else if ((m = /^(?:participant|actor)\s+(.+?)(?:\s+as\s+(.+))?$/.exec(line))) people.set(m[1].trim(), { id: m[1].trim(), label: clean(m[2] ?? m[1]) });
    else if (line === 'autonumber') continue;
    else if ((m = /^(?:alt|opt|loop|else)\b\s*(.*)$/.exec(line))) { if (line.startsWith('else') !== Boolean(frame)) no(r, frame ? 'opens a frame inside a frame' : 'has "else" without a frame'); frame = { when: clean(m[1]) || (line.startsWith('else') ? 'otherwise' : no(r, 'has a frame without a text')), messages: [] }; out.push(frame); }
    else if (line === 'end') { if (!frame) no(r, 'closes a frame that is not open'); frame = null; }
    else if ((m = /^(.+?)\s*(-->>|->>|-->|->)\s*([^:]+?)\s*:\s*(.+)$/.exec(line))) (frame ? frame.messages : out).push({ from: who(m[1]), to: who(m[3]), label: clean(m[4]), ...(m[2].startsWith('--') ? { kind: 'reply' } : {}) });
    else no(r, 'is not understood');
  }
  if (frame) throw new DiagramError('the last frame is not closed with "end"');
  return { type: 'sequence', ...(title ? { title } : {}), participants: [...people.values()], messages: out };
}

function quadrant(rows, no) {
  const out = { type: 'quadrant', points: [] }; const names = {}; const corner = { 1: 'topRight', 2: 'topLeft', 3: 'bottomLeft', 4: 'bottomRight' };
  for (const r of rows) {
    let m;
    if ((m = /^title\s+(.+)$/.exec(r.line))) out.title = clean(m[1]);
    else if ((m = /^([xy])-axis\s+(.+?)(?:\s*-->\s*(.+))?$/.exec(r.line))) out[m[1]] = m[3] ? { low: clean(m[2]), high: clean(m[3]) } : { label: clean(m[2]) };
    else if ((m = /^quadrant-([1-4])\s+(.+)$/.exec(r.line))) names[corner[m[1]]] = clean(m[2]);
    else if ((m = /^(.+?):\s*\[\s*([\d.]+)\s*,\s*([\d.]+)\s*\]$/.exec(r.line))) out.points.push({ label: clean(m[1]), x: Number(m[2]), y: Number(m[3]) });
    else no(r, 'is not understood');
  }
  if (Object.keys(names).length) out.quadrants = names;
  return out;
}
