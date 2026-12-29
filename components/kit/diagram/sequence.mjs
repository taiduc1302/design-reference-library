/** Diagram kit, sequence: who tells whom what, from top to bottom. layoutSequence(input, { width, labels }) → scene. */
import { fail, fields, text, list, choice, ids, block, place, LIMITS } from './shared.mjs';

const HEAD_PAD = 12; const GAP = 24;

export const FRAME_KINDS = Object.freeze(['if', 'loop', 'not']);
/** The words over a frame, the same in the drawing and in the version in words. */
export const frameTitle = (m, labels) => labels[m.kind].replace('{when}', () => m.when);

export function readSequence(input) {
  fields(input, '', ['type', 'title', 'description', 'participants', 'messages']);
  const participants = list(input.participants, 'participants', 2, LIMITS.participants).map((p, i) => { fields(p, `participants[${i}]`, ['id', 'label']); return { id: p.id, label: text(p.label, `participants[${i}].label`) }; });
  const byId = ids(participants, 'participants'); let count = 0;
  const one = (m, at, nested) => {
    if (m && typeof m === 'object' && 'when' in m) {
      if (nested) fail(at, 'is a frame inside a frame; one level is drawn');
      fields(m, at, ['when', 'kind', 'messages']);
      return { when: text(m.when, `${at}.when`), kind: choice(m.kind, `${at}.kind`, FRAME_KINDS, 'if'), messages: list(m.messages, `${at}.messages`, 1, LIMITS.messages).map((x, i) => one(x, `${at}.messages[${i}]`, true)) };
    }
    fields(m, at, ['from', 'to', 'label', 'kind']); count += 1;
    if (count > LIMITS.messages) fail(at, `is message ${count}; the limit is ${LIMITS.messages}. Split the diagram`);
    for (const end of ['from', 'to']) if (!byId.has(m[end])) fail(`${at}.${end}`, `names no participant: ${JSON.stringify(m[end])}`);
    return { no: count, from: byId.get(m.from), to: byId.get(m.to), label: text(m.label, `${at}.label`), kind: choice(m.kind, `${at}.kind`, ['call', 'reply'], 'call') };
  };
  return { participants, messages: list(input.messages, 'messages', 1, LIMITS.messages).map((m, i) => one(m, `messages[${i}]`, false)) };
}

export function layoutSequence(input, { width, labels: says }) {
  const { participants, messages } = readSequence(input);
  const n = participants.length;
  // The text of a message gets as much room as the width allows, between 96 and 240 pixels.
  const room = Math.max(96, Math.min(240, Math.floor((width - 60) / Math.max(1, n - 1)) - 34));
  const heads = participants.map((p) => block(p.label, { max: Math.min(150, Math.max(72, room)), size: 14, weight: 600 }));
  const flat = messages.flatMap((m) => (m.when ? m.messages : [m]));
  flat.forEach((m) => { m.block = block(`${m.no}. ${m.label}`, { max: Math.max(room, (Math.abs(m.from - m.to) || 1) * (room + 34) - 34), size: 13 }); });

  // ---- columns: each as far right as the heads and the texts before it ask for
  const inner = messages.some((m) => m.when) ? 12 : 0; const x = [Math.ceil(heads[0].w / 2) + HEAD_PAD + inner + 1];
  for (let c = 1; c < n; c += 1) {
    let at = x[c - 1] + (heads[c - 1].w + heads[c].w) / 2 + 2 * HEAD_PAD + GAP;
    for (const m of flat) { const [a, b] = [Math.min(m.from, m.to), Math.max(m.from, m.to)]; if (a !== b && b === c) at = Math.max(at, x[a] + m.block.w + 28); if (a === b && a === c - 1) at = Math.max(at, x[a] + m.block.w + 44); }
    x.push(Math.ceil(at));
  }
  let right = x[n - 1] + heads[n - 1].w / 2 + HEAD_PAD; for (const m of flat) if (m.from === m.to && m.from === n - 1) right = Math.max(right, x[n - 1] + m.block.w + 40);
  const whens = messages.filter((m) => m.when).map((m) => (m.title = block(frameTitle(m, says), { max: Math.max(120, right - 40), size: 12, weight: 600 })));
  right = Math.ceil(Math.max(right, ...whens.map((b) => b.w + 40)) + inner + 1);

  // ---- rows
  const headH = Math.max(...heads.map((b) => b.h)) + 2 * HEAD_PAD - 4; let y = headH + 14;
  const boxes = participants.map((p, i) => ({ id: p.id, kind: 'participant', x: x[i] - heads[i].w / 2 - HEAD_PAD, y: 1, w: heads[i].w + 2 * HEAD_PAD, h: headH, lines: place([heads[i]], x[i], 1 + (headH - heads[i].h) / 2) }));
  const lines = []; const labels = []; const bands = [];
  const draw = (m) => {
    if (m.from === m.to) {
      const top = y + 8 + Math.max(0, Math.ceil(m.block.h / 2) - 13); const [a] = [x[m.from]];
      lines.push({ id: m.no, from: participants[m.from].id, to: participants[m.to].id, kind: m.kind === 'reply' ? 'dashed' : 'normal', points: [[a, top], [a + 22, top], [a + 22, top + 18], [a, top + 18]], head: true });
      labels.push({ line: m.no, x: a + 28, y: top + 9 - m.block.h / 2, w: m.block.w + 4, h: m.block.h, lines: place([m.block], a + 30, top + 9 - m.block.h / 2, 'start') });
      y = Math.max(top + 18, top + 9 + m.block.h / 2) + 14; return;
    }
    const mid = (x[m.from] + x[m.to]) / 2; y += 4;
    labels.push({ line: m.no, x: mid - m.block.w / 2 - 2, y, w: m.block.w + 4, h: m.block.h, lines: place([m.block], mid, y) }); y += m.block.h + 6;
    lines.push({ id: m.no, from: participants[m.from].id, to: participants[m.to].id, kind: m.kind === 'reply' ? 'dashed' : 'normal', points: [[x[m.from], y], [x[m.to], y]], head: true }); y += 14;
  };
  for (const m of messages) {
    if (!m.when) { draw(m); continue; }
    const top = y + 4; y = top + m.title.h + 14; m.messages.forEach(draw);
    bands.push({ id: `when ${bands.length + 1}`, x: 1, y: top, w: right - 1, h: y - top, frame: true, lines: place([m.title], 12, top + 7, 'start') }); y += 14;
  }
  const lives = participants.map((_, i) => ({ x: x[i], y1: headH + 1, y2: y }));
  return { type: 'sequence', width: right + 1, height: Math.ceil(y + 2), bands, boxes, lines, labels, lives };
}
