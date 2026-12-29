// Readers for three kinds of file. Each returns {geometry, stated}: the source's own numbers, not converted, and the
// unit that the file itself states (or null). A reader looks only for the elements that are named to it. Of these, and
// of everything that can move them, it accepts only what is on its lists and refuses the rest; it never skips it.
//
// geometry = {line: [[x, y], ...], outline: [[x, y], ...], solid: {points: [[x, y, z], ...], triangles: [[i, j, k], ...]}}
// Any other source needs no reader: hand its numbers to checkSource() in this shape.
// `names` says how the elements are called; null means that the file has none and the part is not tested.

const refuse = why => { throw new Error(`Not read: ${why}`); };
const only = (list, what) => (list.length === 1 ? list[0] : refuse(`${list.length} elements for ${what}, expected 1`));

const PAINT = /^(fill|stroke|opacity|color|font|text)(-[a-z-]+)?$/; // changes the look, not the place
const PLAIN = /^(id|class|style|role|d|points|[xy][12]|viewBox|width|height|version|preserveAspectRatio|xmlns(:[\w-]+)?|xml:space|(data|aria)-[\w-]+)$/;

/** SVG: elements by id. Straight lines only. An SVG number has no unit of its own. */
export function readSvg(text, {line = 'centreline', outline = 'outline'} = {}) {
  const clean = text.replace(/<!--[\s\S]*?-->|<\?xml[^>]*\?>|<!DOCTYPE[^>[]*>/g, '');
  // Every element with its attributes and the elements around it.
  const elements = [], around = [];
  const rest = clean.replace(/<(\/?)([\w:-]+)((?:\s+[\w:-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g, (_, end, tag, list, single) => {
    if (end) return (around.pop()?.tag === tag ? '' : refuse(`</${tag}> closes something else`));
    const attributes = Object.fromEntries([...list.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map(m => [m[1], m[2] ?? m[3]]));
    elements.push({tag, attributes, around: [...around]});
    if (!single) around.push(elements.at(-1));
    return '';
  });
  if (rest.includes('<') || around.length) refuse('the SVG has a part that is not a plain element');
  if (elements.filter(e => e.tag === 'svg').length !== 1) refuse('the SVG has not exactly one <svg> element');
  const moving = elements.find(e => /^(use|script|set|animate\w*)$/.test(e.tag));
  if (moving) refuse(`the SVG has <${moving.tag}>, which can draw or move other elements`);
  const onlyPaint = declarations => {
    for (const name of declarations.split(';').map(d => d.split(':')[0].trim()))
      if (name && !PAINT.test(name)) refuse(`the SVG has the style "${name}", which may move or hide something`);
  };
  for (const [, sheet] of clean.matchAll(/<style[^>]*>([^<]*)</g)) { // a rule may reach any element
    if (sheet.includes('@')) refuse('the SVG has a style sheet with @ rules');
    for (const [, declarations] of sheet.matchAll(/\{([^{}]*)\}/g)) onlyPaint(declarations);
  }

  const element = (id, closed) => {
    const e = only(elements.filter(x => x.attributes.id === id), `id "${id}"`), value = name => e.attributes[name] ?? '';
    const inside = e.around.find(a => !['svg', 'g'].includes(a.tag));
    if (inside) refuse(`"${id}" stands inside <${inside.tag}>`);
    for (const {attributes} of [e, ...e.around]) {
      for (const name of Object.keys(attributes)) if (!PLAIN.test(name) && !PAINT.test(name)) refuse(`"${id}" or something around it has "${name}"`);
      onlyPaint(attributes.style ?? '');
    }
    let points, ends = e.tag === 'polygon'; // does the element itself draw the line back to its start?
    if (e.tag === 'line') points = pairs(['x1', 'y1', 'x2', 'y2'].map(value).join(' '));
    else if (e.tag === 'polyline' || e.tag === 'polygon') points = pairs(value('points'));
    else if (e.tag === 'path') {
      const d = value('d').trim();
      if (!/^M[^A-Za-z]+(L[^A-Za-z]+)*Z?$/.test(d)) refuse(`the path "${id}" has more than M, L and Z`);
      points = d.match(/[ML][^MLZ]+/g).flatMap(part => pairs(part.slice(1)));
      ends = d.endsWith('Z');
    } else refuse(`<${e.tag}> for "${id}"`);
    if (closed && !ends && String(points[0]) !== String(points.at(-1))) refuse(`the outline "${id}" is not closed`);
    if (!closed && ends) refuse(`the line "${id}" is a closed shape`);
    return points;
  };
  return {stated: null, geometry: {line: line && element(line, false), outline: outline && element(outline, true)}};
}

function pairs(text) {
  const n = text.trim().split(/[\s,]+/).map(v => (v === '' ? NaN : Number(v)));
  if (n.length % 2 || !n.every(Number.isFinite)) refuse(`"${text}" is not a list of points`);
  return n.flatMap((v, i) => (i % 2 ? [] : [[v, n[i + 1]]]));
}

// What a flat, visible entity in model space has. Any other value of these group codes is refused, with the reason.
const FLAT = {30: [0, 'has a height'], 31: [0, 'has a height'], 38: [0, 'has a height'], 39: [0, 'has a thickness'], 42: [0, 'has arcs'],
  60: [0, 'is not visible'], 67: [0, 'stands in paper space'], 210: [0, 'has its own axes (extrusion)'],
  220: [0, 'has its own axes (extrusion)'], 230: [1, 'has its own axes (extrusion)']};
// Points, flags, names, colours, line types, line widths and handles.
const KNOWN = [5, 6, 8, 10, 11, 20, 21, 40, 41, 43, 48, 62, 70, 90, 91, 100, 102, 284, 330, 347, 348, 360, 370, 390, 410, 420, 430, 440, 999];
const UNITS = {0: null, 1: 'in', 2: 'ft', 4: 'mm', 5: 'cm', 6: 'm'};

/** ASCII DXF: LINE and closed LWPOLYLINE by layer. The header may state a unit. */
export function readDxf(text, {line = 'CENTRELINE', outline = 'OUTLINE'} = {}) {
  const rows = text.trim().split(/\r?\n/).map(s => s.trim());
  if (rows.length % 2) refuse('the DXF does not consist of pairs of lines');
  const codes = rows.flatMap((v, i) => (i % 2 ? [] : [[Number(v), rows[i + 1]]]));
  const at = codes.findIndex(([c, v]) => c === 9 && v === '$INSUNITS');
  const unit = at < 0 ? '0' : codes[at + 1][1];
  if (!(unit in UNITS)) refuse(`the file states its unit with code ${unit}, which is not one of ${Object.keys(UNITS).join(', ')}`);
  const section = name => {
    const from = codes.findIndex(([c, v], i) => c === 2 && v === name && codes[i - 1]?.[1] === 'SECTION');
    const length = codes.slice(from).findIndex(([c, v]) => c === 0 && v === 'ENDSEC');
    return from < 0 ? [] : length < 0 ? refuse(`section ${name} has no end`) : codes.slice(from + 1, from + length);
  };
  const entities = [];
  for (const [code, value] of section('ENTITIES')) {
    if (code === 0) entities.push({type: value, codes: []});
    else entities.at(-1)?.codes.push([code, value]);
  }
  const element = (layer, type) => {
    const onLayer = ([c, v]) => c === 8 && v.toUpperCase() === layer.toUpperCase(); // DXF names ignore the case
    const e = only(entities.filter(x => x.codes.some(onLayer)), `layer "${layer}"`);
    if (section('BLOCKS').some(onLayer)) refuse(`layer "${layer}" is also used in a block, which the drawing may show again`);
    if (e.type !== type) refuse(`${e.type} on layer "${layer}", expected ${type}`);
    for (const [code, value] of e.codes) {
      if (FLAT[code] && Number(value) !== FLAT[code][0]) refuse(`the ${type} ${FLAT[code][1]}: group code ${code} is ${value}`);
      if (!FLAT[code] && !KNOWN.includes(code) && code < 1000) refuse(`the ${type} has group code ${code}`);
    }
    const all = c => e.codes.filter(([code]) => code === c).map(([, v]) => v);
    const points = (x, y) => (x.length === y.length ? x.flatMap((v, i) => pairs(`${v} ${y[i]}`)) : refuse(`the ${type} has points without a second number`));
    if (type === 'LINE') return [...points(all(10), all(20)), ...points(all(11), all(21))];
    if (!(all(70)[0] & 1)) refuse('the outline is not closed');
    if (Number(all(90)[0]) !== all(10).length) refuse('the outline has another number of points than it says');
    return points(all(10), all(20));
  };
  return {stated: UNITS[unit], geometry: {line: line && element(line, 'LINE'), outline: outline && element(outline, 'LWPOLYLINE')}};
}

const allowOnly = (thing, keys, what) => {
  for (const key of Object.keys(thing)) if (!keys.includes(key)) refuse(`${what} with "${key}"`);
};

/** GLB (binary glTF 2.0): the triangles of one node by name. The format's unit is the metre and its Y axis points up. */
export function readGlb(bytes, {solid = 'trench'} = {}) {
  const data = Buffer.from(bytes);
  if (data.length < 20 || data.toString('latin1', 0, 4) !== 'glTF' || data.readUInt32LE(4) !== 2) refuse('not a GLB of version 2');
  const jsonEnd = 20 + data.readUInt32LE(12);
  const gltf = JSON.parse(data.toString('utf8', 20, jsonEnd)), bin = data.subarray(jsonEnd + 8);
  if (gltf.extensionsRequired?.length) refuse(`the file needs ${gltf.extensionsRequired}`);
  if (gltf.animations?.length) refuse('the file has animations, which may move the body');

  const accessor = i => {
    const a = gltf.accessors[i], view = gltf.bufferViews[a.bufferView];
    const [size, read] = {5121: [1, 'readUInt8'], 5123: [2, 'readUInt16LE'], 5125: [4, 'readUInt32LE'], 5126: [4, 'readFloatLE']}[a.componentType];
    const width = {SCALAR: 1, VEC3: 3}[a.type];
    if (a.sparse || a.normalized || !view || view.buffer || !width) refuse('this way of storing numbers');
    const from = (view.byteOffset ?? 0) + (a.byteOffset ?? 0), step = view.byteStride ?? size * width;
    return Array.from({length: a.count}, (_, k) => Array.from({length: width}, (_, c) => bin[read](from + k * step + c * size)));
  };
  const nodes = gltf.nodes ?? [];
  let i = nodes.indexOf(only(nodes.filter(n => n.name === solid && n.mesh !== undefined), `node "${solid}"`));
  const points = [], triangles = [];
  if (nodes[i].children?.length) refuse(`node "${solid}" has other nodes below it`);
  for (const p of gltf.meshes[nodes[i].mesh].primitives) {
    allowOnly(p, ['attributes', 'indices', 'mode', 'material', 'extras'], 'a mesh');
    if ((p.mode ?? 4) !== 4) refuse('a mesh that is not made of triangles');
    const own = accessor(p.attributes.POSITION), first = points.length;
    const order = p.indices === undefined ? own.map((_, k) => k) : accessor(p.indices).flat();
    if (!order.length || order.length % 3) refuse('a mesh that is not made of whole triangles');
    points.push(...own);
    for (let k = 0; k < order.length; k += 3) triangles.push([0, 1, 2].map(c => first + order[k + c]));
  }
  // A node may be moved or scaled by itself and by every node above it.
  let top = i;
  for (; i >= 0; i = nodes.findIndex(n => n.children?.includes(top))) {
    top = i;
    const {translation: t = [0, 0, 0], scale: s = [1, 1, 1], rotation, matrix} = nodes[i];
    if (matrix || rotation?.some((v, k) => v !== (k === 3 ? 1 : 0))) refuse('a rotated node');
    allowOnly(nodes[i], ['name', 'mesh', 'children', 'translation', 'scale', 'rotation', 'extras'], 'a node');
    points.forEach((p, k) => { points[k] = p.map((v, c) => v * s[c] + t[c]); });
  }
  if (gltf.scenes && !gltf.scenes.some(s => s.nodes?.includes(top))) refuse(`node "${solid}" is in no scene`);
  return {stated: 'm', geometry: {solid: {points, triangles}}};
}
