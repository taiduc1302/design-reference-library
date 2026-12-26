/**
 * Diagram kit, the geometry check. checkScene(scene) → list of problems in words; an empty list means that no box, line or
 * text covers another and every text stays inside its box. It works on numbers, before anything is drawn.
 */
const over = (a, b, air = 0) => a.x < b.x + b.w + air && b.x < a.x + a.w + air && a.y < b.y + b.h + air && b.y < a.y + a.h + air;
const inside = (a, b, air = 0) => a.x >= b.x - air && a.y >= b.y - air && a.x + a.w <= b.x + b.w + air && a.y + a.h <= b.y + b.h + air;
const boxOf = (t) => ({ x: t.anchor === 'middle' ? t.x - t.w / 2 : t.anchor === 'end' ? t.x - t.w : t.x, y: t.y - t.size * 0.78, w: t.w, h: t.size });
const pieces = (line) => line.points.slice(1).map((p, i) => { const q = line.points[i]; return { x: Math.min(p[0], q[0]), y: Math.min(p[1], q[1]), w: Math.abs(p[0] - q[0]), h: Math.abs(p[1] - q[1]) }; });

export function checkScene(scene) {
  const out = []; const { boxes = [], lines = [], labels = [], bands = [], texts = [], dots = [] } = scene; const sheet = { x: 0, y: 0, w: scene.width, h: scene.height };
  const name = (b) => `"${b.id ?? b.lines?.[0]?.text}"`;
  boxes.forEach((b, i) => {
    if (!inside(b, sheet)) out.push(`box ${name(b)} leaves the sheet`);
    for (const c of boxes.slice(i + 1)) if (over(b, c, 7)) out.push(`boxes ${name(b)} and ${name(c)} touch`);
    for (const t of b.lines) if (!inside(boxOf(t), b, -2)) out.push(`text "${t.text}" leaves its box ${name(b)}`);
    if (bands.some((l) => !l.frame) && !bands.some((l) => inside(b, l))) out.push(`box ${name(b)} is in no lane`);
  });
  for (const b of bands) for (const t of b.lines) { if (!inside(boxOf(t), b)) out.push(`title "${t.text}" leaves its lane`); for (const c of boxes) if (over(boxOf(t), c)) out.push(`title "${t.text}" is covered by box ${name(c)}`); for (const l of labels) if (over(boxOf(t), l, -1)) out.push(`title "${t.text}" and label ${name(l)} touch`); }
  labels.forEach((l, i) => {
    if (!inside(l, sheet)) out.push(`label ${name(l)} leaves the sheet`);
    for (const t of l.lines) if (!inside(boxOf(t), l, 1)) out.push(`text "${t.text}" leaves its label`);
    for (const m of labels.slice(i + 1)) if (over(l, m)) out.push(`labels ${name(l)} and ${name(m)} touch`);
    for (const b of boxes) if (over(l, b, -1)) out.push(`label ${name(l)} covers box ${name(b)}`);
    for (const e of lines) if (e.id !== l.line && pieces(e).some((p) => over(p, l, -1))) out.push(`label ${name(l)} covers a line`);
  });
  lines.forEach((e, i) => {
    const mine = pieces(e);
    if (e.points.some(([x, y]) => !Number.isFinite(x + y) || x < 0 || y < 0 || x > scene.width || y > scene.height)) out.push(`line ${i} leaves the sheet`);
    if (mine.some((p) => p.w && p.h)) out.push(`line ${i} is not straight`);
    // A line may touch its own boxes with its ends only.
    for (const b of boxes) if (mine.some((p) => over(p, b, -1))) out.push(`line ${e.from} → ${e.to} runs through box ${name(b)}`);
    for (const t of bands.flatMap((b) => b.lines)) if (mine.some((p) => over(p, boxOf(t)))) out.push(`line ${e.from} → ${e.to} runs through the title "${t.text}"`);
    // It ends at the edge of its boxes; in a sequence, under the middle of them.
    for (const [id, [x, y]] of [[e.from, e.points[0]], [e.to, e.points[e.points.length - 1]]]) {
      const b = boxes.find((c) => c.id === id); const p = { x, y, w: 0, h: 0 };
      if (!b || !(scene.type === 'sequence' ? Math.abs(x - b.x - b.w / 2) < 1 : inside(p, b, 1) && !inside(p, b, -1))) out.push(`line ${e.from} → ${e.to} does not end at "${id}"`);
    }
    for (const f of lines.slice(i + 1)) for (const p of mine) for (const q of pieces(f)) {
      const along = p.w && q.w && !p.h && !q.h ? Math.abs(p.y - q.y) < 4 && Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x) > 4 : p.h && q.h && !p.w && !q.w ? Math.abs(p.x - q.x) < 4 && Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y) > 4 : false;
      if (along) out.push(`lines ${e.from} → ${e.to} and ${f.from} → ${f.to} run over each other`);
    }
  });
  const { plot } = scene;
  dots.forEach((d, i) => {
    if (!inside({ x: d.x - d.r, y: d.y - d.r, w: 2 * d.r, h: 2 * d.r }, plot, 1)) out.push(`point "${d.id}" leaves the plot`);
    for (const c of dots.slice(i + 1)) if (Math.hypot(c.x - d.x, c.y - d.y) < c.r + d.r) out.push(`points "${d.id}" and "${c.id}" touch`);
  });
  const middle = plot ? [{ x: plot.x, y: plot.y + plot.h / 2, w: plot.w, h: 0 }, { x: plot.x + plot.w / 2, y: plot.y, w: 0, h: plot.h }] : [];
  const words = texts.map(boxOf);
  words.forEach((w, i) => {
    if (!inside(w, sheet)) out.push(`text "${texts[i].text}" leaves the sheet`);
    words.slice(i + 1).forEach((v, k) => { if (over(w, v)) out.push(`texts "${texts[i].text}" and "${texts[i + 1 + k].text}" touch`); });
    for (const b of boxes) if (over(w, b)) out.push(`text "${texts[i].text}" is covered by box ${name(b)}`);
    if (!texts[i].ground && middle.some((m) => over(w, m))) out.push(`text "${texts[i].text}" is struck through by a middle line`);
    for (const d of dots) if (over(w, { x: d.x - d.r, y: d.y - d.r, w: 2 * d.r, h: 2 * d.r }, -1)) out.push(`text "${texts[i].text}" is covered by point "${d.id}"`);
  });
  return [...new Set(out)];
}
