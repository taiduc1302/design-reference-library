// Readers for three kinds of file. Each returns {geometry, stated}: the source's own numbers, not converted, and the
// unit that the file itself states (or null). A reader refuses what it does not understand; it never skips it.
//
// geometry = {line: [[x, y], [x, y]], outline: [[x, y], ...], solid: {points: [[x, y, z], ...], triangles: [[i, j, k], ...]}}
// Any other source needs no reader: hand its numbers to checkSource() in this shape.

const refuse = why => { throw new Error(`Not read: ${why}`); };
const only = (list, what) => (list.length === 1 ? list[0] : refuse(`${list.length} elements for ${what}, expected 1`));

/** SVG: elements by id. Straight lines only. An SVG number has no unit of its own. */
export function readSvg(text, {line, outline} = {line: 'centreline', outline: 'outline'}) {
  const clean = text.replace(/<!--[\s\S]*?-->/g, '');
  if (/\stransform\s*=/.test(clean)) refuse('the SVG uses transform');
  if ((clean.match(/<svg[\s>]/g) ?? []).length !== 1) refuse('the SVG has not exactly one <svg> element');
  const element = id => {
    const [, tag, rest] = only([...clean.matchAll(/<(\w+)((?:\s+[\w:-]+\s*=\s*"[^"]*")*)\s*\/?>/g)]
      .filter(m => new RegExp(`\\sid\\s*=\\s*"${id}"`).test(m[2])), `id "${id}"`);
    const value = name => rest.match(new RegExp(`\\s${name}\\s*=\\s*"([^"]*)"`))?.[1] ?? '';
    if (tag === 'line') return pairs(['x1', 'y1', 'x2', 'y2'].map(value).join(' '));
    if (tag === 'polyline' || tag === 'polygon') return pairs(value('points'));
    if (tag === 'path') {
      const d = value('d').trim();
      if (!/^M[^A-Za-z]+(L[^A-Za-z]+)*Z?$/.test(d)) refuse(`the path "${id}" has more than M, L and Z`);
      return pairs(d.replace(/[MLZ]/g, ' '));
    }
    return refuse(`<${tag}> for "${id}"`);
  };
  return {stated: null, geometry: {line: line && element(line), outline: outline && element(outline)}};
}

function pairs(text) {
  const n = text.trim().split(/[\s,]+/).map(Number);
  if (n.length < 4 || n.length % 2 || !n.every(Number.isFinite)) refuse(`"${text}" is not a list of points`);
  return n.flatMap((v, i) => (i % 2 ? [] : [[v, n[i + 1]]]));
}

/** ASCII DXF: LINE and closed LWPOLYLINE by layer. The header may state a unit. */
export function readDxf(text, {line, outline} = {line: 'CENTRELINE', outline: 'OUTLINE'}) {
  const rows = text.trim().split(/\r?\n/).map(s => s.trim());
  if (rows.length % 2) refuse('the DXF does not consist of pairs of lines');
  const codes = rows.flatMap((v, i) => (i % 2 ? [] : [[Number(v), rows[i + 1]]]));
  const at = codes.findIndex(([c, v]) => c === 9 && v === '$INSUNITS');
  const stated = at < 0 ? null : {1: 'in', 2: 'ft', 4: 'mm', 5: 'cm', 6: 'm'}[codes[at + 1][1]] ?? null;
  const start = codes.findIndex(([c, v]) => c === 2 && v === 'ENTITIES');
  const entities = [];
  for (const [code, value] of start < 0 ? [] : codes.slice(start + 1)) {
    if (code === 0 && value === 'ENDSEC') break;
    if (code === 0) entities.push({type: value, codes: []});
    else entities.at(-1)?.codes.push([code, value]);
  }
  const element = (layer, type) => {
    const e = only(entities.filter(x => x.codes.some(([c, v]) => c === 8 && v === layer)), `layer "${layer}"`);
    if (e.type !== type) refuse(`${e.type} on layer "${layer}", expected ${type}`);
    const all = c => e.codes.filter(([code]) => code === c).map(([, v]) => Number(v));
    if (all(42).some(b => b !== 0)) refuse('the polyline has arcs');
    if (all(230).some(z => z !== 1)) refuse('the entity has its own axes (extrusion)');
    if (type === 'LINE') return [[all(10)[0], all(20)[0]], [all(11)[0], all(21)[0]]];
    if (!(all(70)[0] & 1)) refuse('the outline is not closed');
    return all(10).map((x, i) => [x, all(20)[i]]);
  };
  return {stated, geometry: {line: line && element(line, 'LINE'), outline: outline && element(outline, 'LWPOLYLINE')}};
}

/** GLB (binary glTF 2.0): the triangles of one node by name. The format's unit is the metre and its Y axis points up. */
export function readGlb(bytes, {solid} = {solid: 'trench'}) {
  const data = Buffer.from(bytes);
  if (data.length < 20 || data.toString('latin1', 0, 4) !== 'glTF' || data.readUInt32LE(4) !== 2) refuse('not a GLB of version 2');
  const jsonEnd = 20 + data.readUInt32LE(12);
  const gltf = JSON.parse(data.toString('utf8', 20, jsonEnd)), bin = data.subarray(jsonEnd + 8);
  if (gltf.extensionsRequired?.length) refuse(`the file needs ${gltf.extensionsRequired}`);

  const accessor = i => {
    const a = gltf.accessors[i], view = gltf.bufferViews[a.bufferView];
    const [size, read] = {5121: [1, 'readUInt8'], 5123: [2, 'readUInt16LE'], 5125: [4, 'readUInt32LE'], 5126: [4, 'readFloatLE']}[a.componentType];
    const width = {SCALAR: 1, VEC3: 3}[a.type];
    if (a.sparse || !view || view.buffer || !width) refuse('this way of storing numbers');
    const from = (view.byteOffset ?? 0) + (a.byteOffset ?? 0), step = view.byteStride ?? size * width;
    return Array.from({length: a.count}, (_, k) => Array.from({length: width}, (_, c) => bin[read](from + k * step + c * size)));
  };
  const nodes = gltf.nodes ?? [];
  let i = nodes.indexOf(only(nodes.filter(n => n.name === solid && n.mesh !== undefined), `node "${solid}"`));
  const points = [], triangles = [];
  for (const p of gltf.meshes[nodes[i].mesh].primitives) {
    if ((p.mode ?? 4) !== 4) refuse('a mesh that is not made of triangles');
    const own = accessor(p.attributes.POSITION), first = points.length;
    const order = p.indices === undefined ? own.map((_, k) => k) : accessor(p.indices).flat();
    points.push(...own);
    for (let k = 0; k < order.length; k += 3) triangles.push([0, 1, 2].map(c => first + order[k + c]));
  }
  // A node may be moved or scaled by itself and by every node above it.
  for (; i >= 0; i = nodes.findIndex(n => n.children?.includes(i))) {
    const {translation: t = [0, 0, 0], scale: s = [1, 1, 1], rotation, matrix} = nodes[i];
    if (matrix || rotation?.some((v, k) => v !== (k === 3 ? 1 : 0))) refuse('a rotated node');
    points.forEach((p, k) => { points[k] = p.map((v, c) => v * s[c] + t[c]); });
  }
  return {stated: 'm', geometry: {solid: {points, triangles}}};
}
