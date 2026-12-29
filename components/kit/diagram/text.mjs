/**
 * Diagram kit, plain text: the common part of Mermaid's flowchart, sequenceDiagram and quadrantChart.
 * Every line is read from left to right; what is left over or not drawn here is refused with its line, never left out.
 */
import { DiagramError } from './shared.mjs';
import { readFlow } from './flow.mjs';
import { readSequence } from './sequence.mjs';
import { readQuadrant } from './quadrant.mjs';

const SIGNS = { quot: '"', amp: '&', lt: '<', gt: '>', apos: "'", nbsp: ' ' };
const no = (r, why) => { throw new DiagramError(`line ${r.no} ${why}: ${r.line.slice(0, 80)}`); };

/** The words of a text: quotes and <br> go, codes such as #quot; become their sign, other markup is refused. */
function clean(words, r) {
  const t = words.trim().replace(/^"(.*)"$/, '$1').replace(/<br\s*\/?>/gi, ' ');
  if (/<\/?[a-z][^>]*>|^`.*`$|\$\$|\bfa[a-z]?:fa-/i.test(t)) no(r, 'has a text with markup, which is not drawn');
  const out = t.replace(/[&#]#?(\w+);/g, (code, k) => SIGNS[k] ?? (/^\d+$/.test(k) && k >= 32 && k <= 0x10ffff ? String.fromCodePoint(k) : no(r, `has a code that is not known, ${code}`))).replace(/\s+/g, ' ').trim();
  return out || no(r, 'has an empty text');
}

export function parseDiagram(source) {
  if (typeof source !== 'string' || !source.trim()) throw new DiagramError('text must not be empty');
  const rows = source.split(/\r?\n/).map((line, i) => ({ line: line.replace(/^\s*%%(?!\{).*$/, '').trim(), no: i + 1 })).filter((r) => r.line);
  for (const r of rows) if (r.line.startsWith('%%{')) no(r, 'holds settings, which are not read here');
  const top = rows.shift() ?? { no: 1, line: '' }; const [, word, rest] = /^(\S*)\s*(.*?);?$/.exec(top.line);
  const kind = { flowchart: [flow, readFlow], graph: [flow, readFlow], sequenceDiagram: [sequence, readSequence], quadrantChart: [quadrant, readQuadrant] }[word];
  if (!kind || (rest && kind[0] !== flow)) no(top, 'must begin with flowchart, sequenceDiagram or quadrantChart');
  // The input is checked here, so that a refusal names the line of the text and not a place in the JSON.
  const where = new Map(); const input = kind[0](rows, where, top, rest);
  try { kind[1](input); } catch (error) {
    if (!(error instanceof DiagramError)) throw error;
    const [, path, why] = /^(\S+) (.*)$/s.exec(error.message); let known = path;
    while (known && !where.has(known)) known = known.replace(/(^|[.[])[^.[]*$/, '');
    no(where.get(known) ?? top, `is refused, ${`${path.slice(known.length).replace(/^\./, '')} ${why}`.trim()}`);
  }
  return input;
}

/** Shapes: opening mark, what may not stand in a text without quotes, closing mark, kind. */
const SHAPES = [['\\(\\[', '\\[\\]', '\\]\\)', 'start'], ['\\[\\(', '()', '\\)\\]', 'store'], ['\\[\\[', '\\[\\]', '\\]\\]', 'external'], ['\\{(?!\\{)', '{}', '\\}', 'decision'], ['\\((?![(\\[])', '()', '\\)', 'start'], ['\\[(?![(\\[/\\\\])', '\\[\\]', '\\]', 'step']]
  .map(([open, not, close, kind]) => [new RegExp(`\\s*${open}\\s*("[^"]*"|[^"${not}]+)${close}`, 'y'), kind]);
const LINKS = [[/\s*-->\s*(?:\|\s*("[^"]*"|[^"|]+)\|)?/y, null], [/\s*-\.->\s*(?:\|\s*("[^"]*"|[^"|]+)\|)?/y, 'dashed'], [/\s*==>\s*(?:\|\s*("[^"]*"|[^"|]+)\|)?/y, 'strong'],
  [/\s*--(?![->xo])\s*("[^"]*"|(?:(?!--)[^"])+?)\s*-->/y, null], [/\s*-\.(?![-.])\s*("[^"]*"|(?:(?!\.-)[^"])+?)\s*\.->/y, 'dashed'], [/\s*==(?![=>xo])\s*("[^"]*"|(?:(?!==)[^"])+?)\s*==>/y, 'strong']];
const ID = /\s*([\p{L}\p{N}\p{M}_]+(?:-[\p{L}\p{N}\p{M}_]+)*)/uy;

function flow(rows, where, top, way) {
  const direction = { LR: 'right', TD: 'down', TB: 'down', '': 'auto' }[way]; if (!direction) no(top, 'names a direction other than LR, TD or TB');
  const nodes = new Map(); const edges = []; const lanes = []; let lane = null; let title;
  for (const r of rows) {
    const { line } = r; let at = 0; const take = (re) => { re.lastIndex = at; const m = re.exec(line); if (m) at = re.lastIndex; return m; };
    const head = /^title\s+(?!--|==|-\.|[<&;])(.+?);?$/.exec(line); if (head) { title = clean(head[1], r); continue; }
    if (/^subgraph(?![^\s;])/.test(line)) {
      if (lane !== null) no(r, 'opens a group inside a group');
      const m = /^subgraph\s+(?:([\p{L}\p{N}\p{M}_-]+)\s*\[\s*("[^"]*"|[^"[\]]+)\]|("[^"]*"|[^"[\];]+?));?$/u.exec(line) ?? no(r, 'has a group title that cannot be read; write subgraph id [Title]');
      const label = clean(m[2] ?? m[3], r); lane = m[1] ?? label; where.set(`lanes[${lanes.length}]`, r); lanes.push({ id: lane, label }); continue;
    }
    if (/^end\s*;?$/.test(line)) { if (lane === null) no(r, 'closes a group that is not open'); lane = null; continue; }
    const node = () => {
      const id = take(ID)?.[1] ?? no(r, 'has a node that cannot be read'); const known = nodes.get(id) ?? { id, label: id }; const place = `nodes[${nodes.has(id) ? [...nodes.keys()].indexOf(id) : nodes.size}]`;
      if (!nodes.has(id)) where.set(place, r);
      for (const [re, kind] of SHAPES) { const m = take(re); if (!m) continue; known.label = clean(m[1], r); if (kind === 'step') delete known.kind; else known.kind = kind; where.set(place, r); break; }
      if (/^\s*[[({>@]/.test(line.slice(at))) no(r, 'has a node shape that is not drawn here, or an open bracket');
      if (lane !== null && known.lane === undefined) known.lane = lane; nodes.set(id, known); return id;
    };
    do {
      let before = []; let link = null;
      for (;;) {
        const ends = []; do ends.push(node()); while (take(/\s*&/y));
        for (const from of before) for (const to of ends) { where.set(`edges[${edges.length}]`, r); edges.push({ from, to, ...link }); }
        let m; const hit = LINKS.find(([re]) => (m = take(re))); if (!hit) break;
        link = { ...(m[1] ? { label: clean(m[1], r) } : {}), ...(hit[1] ? { kind: hit[1] } : {}) }; before = ends;
      }
      const left = line.slice(at).trim();
      if (left && !take(/\s*;\s*/y)) no(r, /^[<xo]?(--|==|-\.)|^~~~/.test(left) ? 'has a line that is not drawn here; use -->, -.-> or ==>' : `is not understood from "${left.slice(0, 20)}" on`);
    } while (at < line.length);
  }
  if (lane !== null) no(where.get(`lanes[${lanes.length - 1}]`), 'opens a group that is not closed with "end"');
  [...nodes.values()].forEach((n, i) => { if (lanes.length && n.lane === undefined) no(where.get(`nodes[${i}]`), lanes.some((l) => l.id === n.id) ? `uses the group "${n.id}" as a node; a line goes from node to node` : `has the node "${n.id}" outside the groups; put every node into one`); });
  return { type: 'flow', ...(title ? { title } : {}), direction, ...(lanes.length ? { lanes } : {}), nodes: [...nodes.values()], edges };
}

const WHO = '[^\\s<>:;,+@{}()|\\\\-]+(?:[ -]+[^\\s<>:;,+@{}()|\\\\-]+)*';
const MESSAGE = new RegExp(`^(${WHO})\\s*(-->>|->>|-->|->)\\s*([+-]?)\\s*(${WHO})\\s*:(?!(?:no)?wrap:)(.+)$`);
const PERSON = new RegExp(`^(?:participant|actor)\\s+(${WHO}?)(?:\\s+as\\s+(.+))?$`);

function sequence(rows, where) {
  const people = new Map(); const messages = []; let frame = null; let open; let tests = []; let title;
  const who = (id, r, label) => { if (!people.has(id)) where.set(`participants[${people.size}]`, r); if (label || !people.has(id)) people.set(id, { id, label: clean(label ?? id, r) }); return id; };
  // A semicolon ends a statement, unless it ends a code such as #35;
  for (const r of rows.flatMap((row) => (row.line.match(/(?:#\w+;|[^;])+/g) ?? []).map((s) => ({ no: row.no, line: s.trim() })).filter((s) => s.line))) {
    const { line } = r; let m;
    if ((m = /^title(?::|\s)\s*(.+)$/.exec(line))) title = clean(m[1], r);
    else if ((m = PERSON.exec(line))) who(m[1], r, m[2] ?? m[1]);
    else if (line === 'autonumber') continue;
    else if ((m = /^(alt|opt|loop|else)(?:\s+(.*))?$/.exec(line))) {
      const other = m[1] === 'else'; if (other !== Boolean(frame)) no(r, frame ? 'opens a frame inside a frame' : 'has "else" without a frame');
      if (other && open.word !== 'alt') no(r, `has "else" in a frame that began with "${open.word}"`); if (!other) { open = { word: m[1], r }; tests = []; } if (!m[2] && !other) no(r, 'has a frame without a text');
      const when = m[2] ? clean(m[2], r) : tests.join(', '); tests.push(when); where.set(`messages[${messages.length}]`, r);
      frame = { when, ...(m[1] === 'loop' ? { kind: 'loop' } : m[2] ? {} : { kind: 'not' }), messages: [] }; messages.push(frame);
    } else if (line === 'end') { if (!frame) no(r, 'closes a frame that is not open'); frame = null; }
    else if ((m = MESSAGE.exec(line))) {
      if (m[3]) no(r, `marks with "${m[3]}" how long somebody is active, which is not drawn; leave the mark out`);
      const list = frame ? frame.messages : messages; where.set(frame ? `messages[${messages.length - 1}].messages[${list.length}]` : `messages[${list.length}]`, r);
      list.push({ from: who(m[1], r), to: who(m[4], r), label: clean(m[5], r), ...(m[2].startsWith('--') ? { kind: 'reply' } : {}) });
    } else no(r, 'is not understood');
  }
  if (frame) no(open.r, 'opens a frame that is not closed with "end"');
  return { type: 'sequence', ...(title ? { title } : {}), participants: [...people.values()], messages };
}

function quadrant(rows, where, top) {
  const out = { type: 'quadrant', points: [] }; const names = {}; const corner = { 1: 'topRight', 2: 'topLeft', 3: 'bottomLeft', 4: 'bottomRight' };
  for (const r of rows) {
    let m;
    if ((m = /^title\s+(.+)$/.exec(r.line))) out.title = clean(m[1], r);
    else if ((m = /^([xy])-axis\s+(.+)$/.exec(r.line))) {
      const ends = m[2].split('-->').map((s) => (s.trim() ? clean(s, r) : no(r, 'has an arrow without a text at both ends'))); if (ends.length > 2) no(r, 'names more than two ends');
      out[m[1]] = ends.length === 2 ? { low: ends[0], high: ends[1] } : { label: ends[0] }; where.set(m[1], r);
    } else if ((m = /^quadrant-([1-4])\s+(.+)$/.exec(r.line))) { names[corner[m[1]]] = clean(m[2], r); where.set(`quadrants.${corner[m[1]]}`, r); }
    else if ((m = /^((?:(?!:::).)+?)\s*:\s*\[\s*(\d*\.?\d+)\s*,\s*(\d*\.?\d+)\s*\]$/.exec(r.line))) { where.set(`points[${out.points.length}]`, r); out.points.push({ label: clean(m[1], r), x: Number(m[2]), y: Number(m[3]) }); }
    else no(r, 'is not understood');
  }
  if (!out.x || !out.y) no(top, 'needs an x-axis and a y-axis');
  if (Object.keys(names).length) out.quadrants = names;
  return out;
}
