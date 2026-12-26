// One model of a straight trench, and a plan, a section and a body that are drawn from it. compareViews() reads the three
// files back and looks for dimensions that contradict each other. The 3D picture is drawn from the body file.
//
// node engineering/pilots/geometry-reference/views.mjs <folder>    writes plan.svg, section.svg, body.glb and view.svg
import {mkdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readGlb, readSvg} from './adapters.mjs';
import {corners} from './check.mjs';
import {areaOf, distance, lengthOf, toSurvey, volumeOf} from './measure.mjs';
import {TOLERANCE} from './reference.mjs';

/** Metres. `left` and `right`: how far that side leans out for each metre of height, seen from `a` towards `b`. */
export const TRENCH = {a: [2, 3], b: [8, 11], bottom: 18.5, depth: 1.5, width: 1, left: 1, right: 0};

// How each file is laid out. The section: millimetres, x to the right of the centreline, y down from level 21.
export const PLAN = {unit: 'mm', axes: ['east', 'south'], origin: [0, 15]};
export const BODY = {unit: 'm', axes: ['east', 'up', 'south']};
const SECTION_TOP = 21;

const mm = v => Number((v * 1000).toFixed(3));
const svg = (box, ...lines) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.join(' ')}">\n  ${lines.join('\n  ')}\n</svg>\n`;

// The section, clockwise from the top left corner, as [to the right of the centreline, level].
function cut({bottom, depth, width, left, right}) {
  const top = bottom + depth;
  return [[-width / 2 - left * depth, top], [width / 2 + right * depth, top], [width / 2, bottom], [-width / 2, bottom]];
}

// A point of the section, put on one end of the centreline: east, north, up.
function stand({a, b}, end, [offset, level]) {
  const [east, north] = b.map((v, i) => (v - a[i]) / distance(a, b));
  return [end[0] + north * offset, end[1] - east * offset, level];
}

export function drawPlan(model) {
  const xy = ([east, north]) => `${mm(east)},${mm(PLAN.origin[1] - north)}`;
  const [left, right] = cut(model), {a, b} = model;
  const edge = [stand(model, a, right), stand(model, b, right), stand(model, b, left), stand(model, a, left)];
  return svg([0, 0, 10000, 15000], `<polygon id="outline" points="${edge.map(xy).join(' ')}" fill="none" stroke="black" stroke-width="40"/>`,
    `<polyline id="centreline" points="${xy(a)} ${xy(b)}" stroke="black" stroke-width="40"/>`);
}

export const drawSection = model => svg([-3000, 0, 6000, 4000],
  `<polygon id="section" points="${cut(model).map(([x, level]) => `${mm(x)},${mm(SECTION_TOP - level)}`).join(' ')}" fill="none" stroke="black" stroke-width="20"/>`);

/** A GLB with one node, "trench". */
export function buildBody(model) {
  const points = [model.a, model.b].flatMap(end => cut(model).map(p => stand(model, end, p))).map(([e, n, up]) => [e, up, -n]);
  const quads = [[0, 3, 2, 1], [4, 5, 6, 7], ...[0, 1, 2, 3].map(i => [i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i])]; // seen from outside, anticlockwise
  const order = quads.flatMap(([p, q, r, s]) => [p, q, r, p, r, s]), low = i => Math.min(...points.map(p => p[i])), high = i => Math.max(...points.map(p => p[i]));
  const bin = Buffer.alloc(points.length * 12 + order.length * 2);
  points.flat().forEach((v, i) => bin.writeFloatLE(v, i * 4));
  order.forEach((v, i) => bin.writeUInt16LE(v, points.length * 12 + i * 2));
  const f = Math.fround, text = JSON.stringify({asset: {version: '2.0'}, scene: 0, scenes: [{nodes: [0]}], nodes: [{name: 'trench', mesh: 0}],
    meshes: [{primitives: [{attributes: {POSITION: 0}, indices: 1}]}],
    accessors: [{bufferView: 0, componentType: 5126, count: points.length, type: 'VEC3', min: [0, 1, 2].map(i => f(low(i))), max: [0, 1, 2].map(i => f(high(i)))},
      {bufferView: 1, componentType: 5123, count: order.length, type: 'SCALAR'}],
    bufferViews: [{buffer: 0, byteLength: points.length * 12}, {buffer: 0, byteOffset: points.length * 12, byteLength: order.length * 2}],
    buffers: [{byteLength: bin.length}]});
  const json = Buffer.from(text.padEnd(Math.ceil(text.length / 4) * 4)), word = (...n) => Buffer.from(Uint32Array.from(n).buffer);
  return Buffer.concat([word(0x46546c67, 2, 28 + json.length + bin.length, json.length, 0x4e4f534a), json, word(bin.length, 0x004e4942), bin]);
}

/** Reads the three files back and returns every contradiction between them, or an empty list. */
export function compareViews({plan, section, body}) {
  const {line, outline} = toSurvey(readSvg(String(plan)).geometry, PLAN), {solid} = toSurvey(readGlb(body).geometry, BODY);
  const profile = readSvg(String(section), {line: null, outline: 'section'}).geometry.outline.map(([x, y]) => [x / 1000, SECTION_TOP - y / 1000]);
  const [a, b] = [line[0], line.at(-1)], length = lengthOf(line), [east, north] = b.map((v, i) => (v - a[i]) / length);
  // Any survey point as [along the centreline, to the right of it, level].
  const along = ([e, n, ...level]) => [(e - a[0]) * east + (n - a[1]) * north, (e - a[0]) * north - (n - a[1]) * east, ...level];
  const both = points => [0, length].flatMap(at => points.map(p => [at, ...p]));
  const top = Math.max(...profile.map(p => p[1])), volume = volumeOf(solid), expected = areaOf(profile) * length;
  return [
    ['the body does not fit the plan and the section', corners(solid.points.map(along), both(profile))],
    ['the edge in the plan does not fit the section', corners(outline.map(along), both(profile.filter(p => p[1] === top).map(p => [p[0]])))],
    ['the volume is not section times length', Math.abs(volume - expected) <= TOLERANCE.volume ? null : `${volume.toFixed(3)} m3 against ${expected.toFixed(3)} m3`],
  ].filter(([, why]) => why).map(([what, why]) => `${what}: ${why}`);
}

/** A picture of the body in a GLB, seen from above and from the north-east. It is an illustration: nothing may be measured in it. */
export function drawView(body) {
  const {points, triangles} = toSurvey(readGlb(body).geometry, BODY).solid;
  const flat = points.map(([e, n, up]) => [(e - n) * 0.866, (e + n) * 0.5 - up]), low = [0, 1].map(i => Math.min(...flat.map(p => p[i])));
  const xy = i => flat[i].map((v, k) => ((v - low[k]) * 40 + 20).toFixed(1)).join(','), size = [0, 1].map(i => Math.max(...flat.map(p => p[i])) - low[i]);
  const sides = new Map();
  for (const t of triangles) {
    const [u, v] = [1, 2].map(k => points[t[k]].map((x, i) => x - points[t[0]][i]));
    const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], length = Math.hypot(...normal);
    if (normal[0] + normal[1] + normal[2] <= 1e-6 * length) continue; // it faces away from the eye, which looks along (-1, -1, -1)
    const key = normal.map(x => Math.round(x / length * 1000) / 1000 || 0).join(); // one side, however many triangles
    sides.set(key, [...(sides.get(key) ?? []), `M${t.map(xy).join('L')}Z`]);
  }
  const shade = key => { const [e, n, up] = key.split(',').map(Number); return `hsl(28 30% ${Math.round(48 + 26 * Math.max(up, 0) + 10 * e - 10 * n)}%)`; };
  const width = Math.max(size[0] * 40 + 40, 400), height = size[1] * 40 + 70;
  return svg([0, 0, Math.ceil(width), Math.ceil(height)].map(String), '<title>The reference trench as a body, an illustration</title>',
    ...[...sides].map(([key, d]) => `<path d="${d.join('')}" fill="${shade(key)}" stroke="${shade(key)}"/>`),
    `<text x="20" y="${Math.ceil(height) - 14}" font-family="sans-serif" font-size="14">Illustration. Do not measure in this picture.</text>`);
}

export const drawAll = model => ({plan: drawPlan(model), section: drawSection(model), body: buildBody(model)});

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const folder = process.argv[2];
  if (!folder) { console.error('Usage: views.mjs <folder>'); process.exit(64); }
  const views = drawAll(TRENCH), wrong = compareViews(views);
  mkdirSync(folder, {recursive: true});
  for (const [name, data] of [['plan.svg', views.plan], ['section.svg', views.section], ['body.glb', views.body], ['view.svg', drawView(views.body)]])
    writeFileSync(join(folder, name), data);
  console.log(wrong.length ? wrong.join('\n') : 'Plan, section and body agree. The view is an illustration.');
  process.exitCode = wrong.length ? 1 : 0;
}
