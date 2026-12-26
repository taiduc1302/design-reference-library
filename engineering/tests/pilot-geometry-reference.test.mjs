// The geometry reference: hand-typed sources in three conventions must agree with numbers worked out by hand, and
// every trap (flipped Y, millimetres read as metres, swapped axes, a changed file, an open body) must fail and say why.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {checkFile, checkSource, release} from '../pilots/geometry-reference/check.mjs';
import {readDxf, readGlb, readSvg} from '../pilots/geometry-reference/adapters.mjs';
import {areaOf, distance, lengthOf, toSurvey, volumeOf} from '../pilots/geometry-reference/measure.mjs';
import {REFERENCE} from '../pilots/geometry-reference/reference.mjs';
import {TRENCH, buildBody, compareViews, drawAll, drawPlan, drawSection, drawView} from '../pilots/geometry-reference/views.mjs';

const file = name => readFileSync(new URL(`../pilots/geometry-reference/fixtures/${name}`, import.meta.url));
const SVG = {unit: 'mm', axes: ['east', 'south'], origin: [0, 15]}, DXF = {unit: 'm', axes: ['east', 'north']};
const GLB = {unit: 'm', axes: ['east', 'up', 'south']};
const failed = checked => checked.results.filter(r => r.status === 'FAIL').map(r => r.check);

// The body in the glTF convention (x east, y up, z south), typed by hand: four top corners, four bottom corners.
const POINTS = [[2.4, 20, -2.7], [8.4, 20, -10.7], [6.4, 20, -12.2], [0.4, 20, -4.2],
  [2.4, 18.5, -2.7], [8.4, 18.5, -10.7], [7.6, 18.5, -11.3], [1.6, 18.5, -3.3]];
const FACES = [[0, 1, 2], [0, 2, 3], [4, 6, 5], [4, 7, 6], [0, 5, 1], [0, 4, 5], [1, 6, 2], [1, 5, 6], [2, 7, 3], [2, 6, 7], [3, 4, 0], [3, 7, 4]];

// A GLB as exporters write it: every triangle has its own three corners, and a node may be moved or scaled.
function glb(points, faces, {nodes = [{name: 'trench', mesh: 0}], json = {}} = {}) {
  const flat = faces.flat().map(i => points[i]);
  const bin = Buffer.alloc(flat.length * 12);
  flat.flat().forEach((v, i) => bin.writeFloatLE(v, i * 4));
  const text = JSON.stringify({asset: {version: '2.0'}, nodes, meshes: [{primitives: [{attributes: {POSITION: 0}}]}],
    accessors: [{bufferView: 0, componentType: 5126, count: flat.length, type: 'VEC3'}],
    bufferViews: [{buffer: 0, byteLength: bin.length}], buffers: [{byteLength: bin.length}], ...json});
  const body = Buffer.from(text.padEnd(Math.ceil(text.length / 4) * 4));
  const head = Buffer.alloc(20), next = Buffer.alloc(8);
  head.write('glTF', 'latin1');
  [2, 28 + body.length + bin.length, body.length, 0x4e4f534a].forEach((v, i) => head.writeUInt32LE(v, 4 + 4 * i));
  [bin.length, 0x004e4942].forEach((v, i) => next.writeUInt32LE(v, 4 * i));
  return Buffer.concat([head, body, next, bin]);
}

test('three hand-typed sources in three conventions agree with the reference', () => {
  for (const [name, bytes, frame, tested] of [['trench.svg', file('trench.svg'), SVG, 5], ['trench.dxf', file('trench.dxf'), DXF, 5],
    ['trench.glb', glb(POINTS, FACES), GLB, 2]]) {
    const checked = checkFile(name, bytes, frame);
    assert.deepEqual([checked.status, failed(checked), checked.results.filter(r => r.status === 'PASS' && r.check !== 'stated_unit').length],
      ['INCOMPLETE', [], tested], name);
  }
});

test('the measuring code gives the hand-made numbers', () => {
  assert.equal(distance([2, 3], [8, 11]), 10);
  assert.equal(lengthOf([[0, 0], [3, 4], [3, 10], [0, 6]]), 16); // 5 + 6 + 5
  assert.equal(areaOf([[0, 0], [10, 0], [10, 2.5], [0, 2.5]]), 25);
  assert.equal(areaOf([[0, 0], [4, 0], [4, 1], [1, 1], [1, 3], [0, 3]]), 6); // an L: 4 x 1 and 1 x 2
  const box = {points: [[0, 0, 0], [2, 0, 0], [2, 3, 0], [0, 3, 0], [0, 0, 4], [2, 0, 4], [2, 3, 4], [0, 3, 4]],
    triangles: [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]]};
  assert.equal(volumeOf(box), 24);
  // Two such boxes that touch along one edge are two closed bodies, not a fault.
  const pair = {points: [...box.points, ...box.points.map(([x, y, z]) => [x + 2, y + 3, z])],
    triangles: [...box.triangles, ...box.triangles.map(t => t.map(i => i + 8))]};
  assert.equal(volumeOf(pair), 48);
  const {solid} = toSurvey({solid: {points: POINTS, triangles: FACES}}, GLB);
  assert.ok(Math.abs(volumeOf(solid) - 26.25) < 1e-9);
  const far = {...solid, points: solid.points.map(([x, y, z]) => [x + 480000, y + 5460000, z])}; // survey-sized coordinates
  assert.ok(Math.abs(volumeOf(far) - 26.25) < 1e-4);
});

test('10 m stay 10 m on the way to a source and back, with Y up and with Y down', () => {
  for (const [out, frame] of [[([e, n]) => [e * 1000, 15000 - n * 1000], SVG], [([e, n]) => [e, n], DXF],
    [([e, n]) => [n / 0.3048, e / 0.3048], {unit: 'ft', axes: ['north', 'east']}]]) {
    const {line} = toSurvey({line: REFERENCE.line.map(out)}, frame);
    assert.ok(Math.abs(distance(...line) - 10) < 1e-9);
    assert.ok(distance(line[1], [8, 11]) < 1e-9);
  }
});

test('trap: Y points down and is read as up', () => {
  const plan = checkFile('trench.svg', file('trench.svg'), {unit: 'mm', axes: ['east', 'north']});
  assert.deepEqual(failed(plan), ['direction', 'position', 'outline_corners']);
  assert.equal(plan.hint, 'The numbers fit the reference when they are read as unit mm, axes east, south, origin (0, 15).');
  // Length and area alone would have let it through. So would the volume of a body.
  assert.deepEqual(plan.results.filter(r => r.status === 'PASS').map(r => r.check), ['length', 'area']);
  const body = checkFile('trench.glb', glb(POINTS, FACES), {unit: 'm', axes: ['east', 'up', 'north']});
  assert.deepEqual(failed(body), ['solid_corners']);
  assert.match(body.hint, /unit m, axes east, up, south, origin \(0, 0, 0\)/);
});

test('trap: millimetres are read as metres, and metres as millimetres', () => {
  const big = checkFile('trench.svg', file('trench.svg'), {...SVG, unit: 'm'});
  assert.deepEqual(failed(big), ['length', 'direction', 'position', 'area', 'outline_corners']);
  assert.match(big.results[0].why, /10000 m instead of 10 m \(1000 times\)/);
  assert.match(big.hint, /unit mm, axes east, south, origin \(0, 15\)/);
  const small = checkFile('trench.dxf', file('trench.dxf'), {...DXF, unit: 'mm'});
  assert.ok(failed(small).includes('length') && failed(small).includes('stated_unit'));
  assert.match(small.hint, /unit m, axes east, north/);
  const feet = checkSource({geometry: {line: REFERENCE.line}, frame: {unit: 'ft', axes: ['east', 'north']}});
  assert.match(feet.hint, /unit m,/);
});

test('trap: X and Y are swapped, in the plan and in the body', () => {
  const plan = checkFile('trench.dxf', file('trench.dxf'), {unit: 'm', axes: ['north', 'east']});
  assert.deepEqual(failed(plan), ['direction', 'position', 'outline_corners']);
  assert.match(plan.hint, /axes east, north, origin \(0, 0\)/);
  const body = checkFile('trench.glb', glb(POINTS, FACES), {unit: 'm', axes: ['south', 'up', 'east']});
  assert.deepEqual(failed(body), ['solid_corners']);
  assert.match(body.hint, /axes east, up, south/);
});

test('trap: one part in millimetres and one in metres fit no single reading', () => {
  const {geometry} = readDxf(file('trench.dxf').toString());
  const mixed = checkSource({geometry: {...geometry, outline: geometry.outline.map(p => p.map(v => v * 1000))}, frame: DXF});
  assert.deepEqual(failed(mixed), ['area', 'outline_corners']);
  assert.match(mixed.hint, /^No single unit/);
});

test('trap: a shape that is right in size but wrong in place, or wrong by 2 mm', () => {
  const moved = checkSource({geometry: {line: REFERENCE.line}, frame: {...DXF, origin: [100, 0]}});
  assert.deepEqual(failed(moved), ['position']);
  const {geometry} = readDxf(file('trench.dxf').toString());
  const bent = checkSource({geometry: {...geometry, outline: [[2.402, 2.7], ...geometry.outline.slice(1)]}, frame: DXF});
  assert.deepEqual(failed(bent), ['outline_corners']);
  const [a, b, c, d] = geometry.outline;
  assert.deepEqual(failed(checkSource({geometry: {...geometry, outline: [a, [5.4, 6.7], b, c, d]}, frame: DXF})), ['outline_corners']);
  assert.deepEqual(failed(checkSource({geometry: {...geometry, outline: [a, b, c]}, frame: DXF})), ['area', 'outline_corners']);
});

test('trap: a centreline that runs there and back, or has a point too many, is not 10 m', () => {
  const plan = points => Buffer.from(file('trench.svg').toString().replace(/<line[^>]*>/, `<polyline id="centreline" points="${points}"/>`));
  const run = points => checkFile('trench.svg', plan(points), SVG);
  const [there, back] = ['2000,12000 8000,4000', '2000,12000 8000,4000 2000,12000'].map(run);
  assert.deepEqual([failed(there), there.measured.length_m], [[], 10]);
  assert.deepEqual([failed(back), back.measured.length_m], [['length', 'direction'], 20]);
  const three = run('2000,12000 8000,4000 2000,12000 8000,4000');
  assert.deepEqual([failed(three), three.measured.length_m], [['length'], 30]);
  assert.match(three.results[0].why, /30 m instead of 10 m \(3 times\)/);
  assert.deepEqual(failed(run('2000,12000 5000,8000 8000,4000')), ['position'], 'a point on the way is not in the reference');
  const body = glb(POINTS, FACES), solid = {checked: checkFile('trench.glb', body, GLB), bytes: body};
  assert.equal(release([{checked: there, bytes: plan('2000,12000 8000,4000')}, solid]).length_m, 10);
  assert.throws(() => release([{checked: back, bytes: plan('2000,12000 8000,4000 2000,12000')}, solid]), /together the files are FAIL/);
});

test('a DXF that states a unit is held to it, whatever the unit is', () => {
  const dxf = file('trench.dxf').toString().replaceAll('\r\n', '\n'), stating = code => Buffer.from(dxf.replace('$INSUNITS\n70\n6', `$INSUNITS\n70\n${code}`));
  assert.deepEqual(failed(checkFile('trench.dxf', stating(4), DXF)), ['stated_unit']);
  assert.equal(checkFile('trench.dxf', stating(0), DXF).results.at(-1).status, 'NOT_APPLICABLE', '0 means that no unit is stated');
  for (const code of [7, 10, 14, 21, 99, 'x']) assert.throws(() => checkFile('trench.dxf', stating(code), DXF), new RegExp(`states its unit with code ${code}`));
});

test('trap: a body that is open or has a wrong face has no volume', () => {
  const open = checkFile('trench.glb', glb(POINTS, FACES.slice(1)), GLB);
  assert.match(open.results.find(r => r.check === 'volume').why, /no volume: the body is not closed/);
  const turned = checkFile('trench.glb', glb(POINTS, [[0, 2, 1], ...FACES.slice(1)]), GLB);
  assert.match(turned.results.find(r => r.check === 'volume').why, /a face is turned inside out/);
  // Drawn twice, the body is closed and has the right corners. Only the volume tells.
  const twice = checkFile('trench.glb', glb(POINTS, [...FACES, ...FACES]), GLB);
  assert.deepEqual(failed(twice), ['volume']);
  assert.match(twice.results.find(r => r.check === 'volume').why, /52\.5 m3 instead of 26\.25 m3/);
});

test('numbers are handed out only for the checked files, and only when nothing is missing', () => {
  const plan = file('trench.svg'), body = glb(POINTS, FACES);
  const files = [{checked: checkFile('trench.svg', plan, SVG), bytes: plan}, {checked: checkFile('trench.glb', body, GLB), bytes: body}];
  const {length_m, area_m2, volume_m3} = release(files);
  assert.deepEqual([length_m, area_m2, volume_m3].map(v => Number(v.toFixed(4))), [10, 25, 26.25]);
  assert.throws(() => release(files.slice(0, 1)), /together the files are INCOMPLETE/);
  const newer = Buffer.from(plan.toString().replace('8000', '8001'));
  assert.throws(() => release([{...files[0], bytes: newer}, files[1]]), /changed after it was checked/);
  const wrong = {checked: checkFile('trench.svg', plan, {...SVG, axes: ['east', 'north']}), bytes: plan};
  assert.throws(() => release([wrong, files[0], files[1]]), /together the files are FAIL/);
});

test('a node that was moved and scaled above the mesh is read where it stands', () => {
  const half = POINTS.map(([x, y, z]) => [(x - 1) * 500, y * 500, z * 500]);
  const nodes = [{name: 'scene', children: [1], scale: [2, 2, 2]}, {name: 'site', children: [2], scale: [0.001, 0.001, 0.001], translation: [0.5, 0, 0]}, {name: 'trench', mesh: 0}];
  assert.deepEqual(failed(checkFile('trench.glb', glb(half, FACES, {nodes}), GLB)), []);
});

test('a plan, a section and a body drawn from one model agree with the hand-made reference and with each other', () => {
  const {plan, section, body} = drawAll(TRENCH), bytes = Buffer.from(plan);
  const {length_m, area_m2, volume_m3} = release([{checked: checkFile('plan.svg', bytes, SVG), bytes}, {checked: checkFile('body.glb', body, GLB), bytes: body}]);
  assert.deepEqual([length_m, area_m2, volume_m3].map(v => Number(v.toFixed(4))), [10, 25, 26.25]);
  const drawn = readSvg(section, {line: null, outline: 'section'}).geometry.outline.map(([x, y]) => [x / 1000, 21 - y / 1000]);
  assert.deepEqual(drawn, REFERENCE.section);
  assert.equal(areaOf(drawn), REFERENCE.sectionArea);
  assert.deepEqual(compareViews({plan, section, body}), []);
  // Every triangle faces outwards, as glTF asks: a viewer hides a face that is seen from behind.
  const {points, triangles} = toSurvey(readGlb(body).geometry, GLB).solid, middle = [0, 1, 2].map(i => points.reduce((sum, p) => sum + p[i] / points.length, 0));
  for (const [a, b, c] of triangles.map(t => t.map(i => points[i]))) {
    const [u, v, w] = [b, c, middle].map(p => p.map((x, i) => x - a[i]));
    assert.ok(w[0] * (u[1] * v[2] - u[2] * v[1]) + w[1] * (u[2] * v[0] - u[0] * v[2]) + w[2] * (u[0] * v[1] - u[1] * v[0]) < 0);
  }
  // Other trenches: any direction, depth and slope. The expected volume comes from the formula, not from the drawing.
  let seed = 11;
  const between = (low, high) => low + (seed = (seed * 48271) % 2147483647) / 2147483647 * (high - low);
  for (let i = 0; i < 60; i++) {
    const model = {a: [between(0, 10), between(0, 15)], b: [between(0, 10), between(0, 15)], bottom: between(17, 18.5), depth: between(0.5, 2.5),
      width: between(0.6, 2), left: between(0, 2), right: between(0, 2)};
    const views = drawAll(model), top = model.width + (model.left + model.right) * model.depth;
    assert.deepEqual(compareViews(views), [], JSON.stringify(model));
    const {solid} = toSurvey(readGlb(views.body).geometry, GLB);
    assert.ok(Math.abs(volumeOf(solid) - (top + model.width) / 2 * model.depth * distance(model.a, model.b)) < 1e-3);
  }
});

test('trap: views of two states of one trench contradict each other', () => {
  const now = drawAll(TRENCH), told = change => compareViews({...now, ...change}).map(c => c.split(':')[0]);
  const BODY_WRONG = 'the body does not fit the plan and the section', EDGE_WRONG = 'the edge in the plan does not fit the section', VOLUME_WRONG = 'the volume is not section times length';
  assert.deepEqual(told({section: drawSection({...TRENCH, bottom: 18.2, depth: 1.8})}), [BODY_WRONG, EDGE_WRONG, VOLUME_WRONG]); // dug deeper
  assert.deepEqual(told({section: drawSection({...TRENCH, left: 0, right: 1})}), [BODY_WRONG, EDGE_WRONG], 'a mirrored section has the same area');
  assert.deepEqual(told({plan: drawPlan({...TRENCH, b: [7.4, 10.2]})}), [BODY_WRONG, VOLUME_WRONG]); // one metre shorter
  assert.deepEqual(told({plan: drawPlan({...TRENCH, a: TRENCH.b, b: TRENCH.a})}), [BODY_WRONG], 'seen from the other end the slope is on the other side');
  assert.deepEqual(told({body: buildBody({...TRENCH, bottom: 18.4})}), [BODY_WRONG]); // the same body, 0.1 m lower
  assert.match(compareViews({...now, body: buildBody({...TRENCH, bottom: 18.4})})[0], /nothing at \(0, -2, 20\), but a point at \(0, -2, 19\.9\)/);
});

test('the picture is drawn from the body file, says that it is an illustration, and is the committed one', () => {
  const picture = drawView(buildBody(TRENCH));
  assert.equal(picture, file('view.svg').toString().replaceAll('\r\n', '\n'));
  assert.match(picture, /Illustration\. Do not measure in this picture/);
  assert.equal(picture.match(/<path/g).length, 3, 'from this side one sees the top, the end and the upright side');
  assert.notEqual(drawView(buildBody({...TRENCH, depth: 2})), picture);
  assert.throws(() => readSvg(picture), /0 elements for id/, 'no part of it can be taken for a plan');
});

test('the readers refuse what they do not understand', () => {
  const svg = file('trench.svg').toString(), dxf = file('trench.dxf').toString().replaceAll('\r\n', '\n');
  const cases = [
    [() => readSvg(svg.replace('<line', '<line transform="scale(2)"')), /transform/],
    [() => readSvg(svg.replace(/<polygon.*\/>/, '<path id="outline" d="M0 0 L1 1 A 5 5 0 0 1 9 9 Z"/>')), /more than M, L and Z/],
    [() => readSvg(svg.replace(/<polygon.*\/>/, '<rect id="outline" width="1" height="1"/>')), /<rect>/],
    [() => readSvg(svg.replace('id="outline"', 'id="other"')), /0 elements for id "outline"/],
    [() => readSvg(svg.replace('</svg>', '<svg x="5"></svg></svg>')), /exactly one <svg>/],
    [() => readSvg(svg.replace('12300 ', '12300 x')), /not a list of points/],
    [() => readDxf(dxf.replace('0\nENDSEC\n0\nEOF', '42\n0.5\n0\nENDSEC\n0\nEOF')), /arcs/],
    [() => readDxf(dxf.replace('0\nENDSEC\n0\nEOF', '230\n-1.0\n0\nENDSEC\n0\nEOF')), /extrusion/],
    [() => readDxf(dxf.replace('90\n4\n70\n1', '90\n4\n70\n0')), /not closed/],
    [() => readDxf(dxf.replace('\nLWPOLYLINE\n', '\nSPLINE\n')), /SPLINE on layer/],
    [() => readGlb(glb(POINTS, FACES, {nodes: [{name: 'trench', mesh: 0, rotation: [0.7071, 0, 0, 0.7071]}]})), /rotated/],
    [() => readGlb(glb(POINTS, FACES, {json: {extensionsRequired: ['KHR_draco_mesh_compression']}})), /KHR_draco/],
    [() => readGlb(glb(POINTS, FACES, {nodes: [{name: 'trench', mesh: 0}, {name: 'trench', mesh: 0}]})), /2 elements/],
    [() => readGlb(Buffer.from('not a model, just some text')), /not a GLB/],
    // What could move, hide or repeat an element without a transform attribute of its own.
    [() => readSvg(svg.replace(/<line[^>]*>/, m => `<g style="transform: scale(2)">${m}</g>`)), /style "transform"/],
    [() => readSvg(svg.replace(/<line[^>]*>/, m => `<g transform="scale(2)"><g>${m}</g></g>`)), /around it has "transform"/],
    [() => readSvg(svg.replace('<line', '<line style="stroke: red; translate: 500px"')), /style "translate"/],
    [() => readSvg(svg.replace('<polygon', '<style>line { transform: scale(2) }</style><polygon')), /style "transform"/],
    [() => readSvg(svg.replace('<polygon', '<style>@import "x.css";</style><polygon')), /@ rules/],
    [() => readSvg(svg.replace('</svg>', '<use href="#centreline" x="500"/></svg>')), /<use>/],
    [() => readSvg(svg.replace(/<line[^>]*>/, m => `<defs>${m}</defs>`)), /inside <defs>/],
    [() => readSvg(svg.replace('<line', '<line display="none"')), /has "display"/],
    [() => readSvg(svg.replace('</svg>', "<line id='centreline' x1='0' y1='0' x2='5' y2='5'/></svg>")), /2 elements for id "centreline"/],
    [() => readSvg(svg.replace('</svg>', '')), /not a plain element/],
    // An outline must close, a line must not.
    [() => readSvg(svg.replace('<polygon', '<polyline')), /not closed/],
    [() => readSvg(svg.replace(/<polygon.*\/>/, '<path id="outline" d="M2400,12300 L8400,4300 L6400,2800 L400,10800"/>')), /not closed/],
    [() => readSvg(svg.replace(/<line[^>]*>/, '<path id="centreline" d="M2000,12000 L8000,4000 Z"/>')), /closed shape/],
    [() => readSvg(svg.replace(/<line[^>]*>/, '<path id="centreline" d="M2000 L12000 8000 4000"/>')), /not a list of points/],
    [() => checkFile('x.svg', Buffer.from(svg.replace(/<line[^>]*>/, '<polyline id="centreline" points="1,1"/>')), SVG), /A line needs two points/],
    [() => readDxf(dxf.replace('21\n11.0', '21\n11.0\n31\n5.0')), /LINE has a height: group code 31 is 5\.0/],
    [() => readDxf(dxf.replace('90\n4\n', '90\n4\n38\n5.0\n')), /LWPOLYLINE has a height/],
    [() => readDxf(dxf.replace('0\nLINE\n', '0\nLINE\n67\n1\n')), /paper space/],
    [() => readDxf(dxf.replace('0\nLINE\n', '0\nLINE\n77\n1\n')), /group code 77/],
    [() => readDxf(dxf.replace('90\n4\n', '90\n5\n')), /another number of points/],
    [() => readDxf(dxf.replace('21\n11.0\n', '')), /without a second number/],
    [() => readDxf(dxf.replace('0\nLWPOLYLINE', '0\nLINE\n8\ncentreline\n0\nLWPOLYLINE')), /2 elements for layer/],
    [() => readDxf(dxf.replace('0\nSECTION\n2\nENTITIES', '0\nSECTION\n2\nBLOCKS\n0\nLINE\n8\nCENTRELINE\n0\nENDSEC\n0\nSECTION\n2\nENTITIES')), /used in a block/],
    [() => readGlb(glb(POINTS, FACES, {nodes: [{name: 'trench', mesh: 0, children: [1]}, {name: 'extra', mesh: 0, translation: [50, 0, 0]}]})), /other nodes below/],
    [() => readGlb(glb(POINTS, FACES, {nodes: [{name: 'trench', mesh: 0, skin: 0}]})), /a node with "skin"/],
    [() => readGlb(glb(POINTS, FACES, {json: {animations: [{}]}})), /animations/],
    [() => readGlb(glb(POINTS, FACES, {json: {scenes: [{nodes: []}]}})), /in no scene/],
    [() => readGlb(glb(POINTS, FACES, {json: {meshes: [{primitives: [{attributes: {POSITION: 0}, targets: []}]}]}})), /a mesh with "targets"/],
  ];
  for (const [read, why] of cases) assert.throws(read, why);
  assert.deepEqual(readSvg(svg.replace(/<polygon.*\/>/, '<path id="outline" d="M2400,12300 L8400,4300 L6400,2800 L400,10800 Z"/>')), readSvg(svg));
  // What only changes the look, or something else in the drawing, is no reason to refuse.
  assert.deepEqual(readSvg(svg.replace('</svg>', '<text transform="rotate(90)" style="letter-spacing: 1px">Berth 2</text></svg>')), readSvg(svg));
  const styled = svg.replace('<polygon', '<style>line { stroke: red; stroke-width: 2 }</style><g fill="none" class="a"><polygon').replace('</svg>', '</g></svg>');
  assert.deepEqual(readSvg(styled), readSvg(svg));
  assert.deepEqual(readSvg(svg.replace(/<polygon.*\/>/, '<polyline id="outline" points="2400,12300 8400,4300 6400,2800 400,10800 2400,12300"/>')).geometry.outline.length, 5);
  assert.deepEqual(readDxf(dxf.replace('0\nLINE\n', '0\nLINE\n5\n2A\n100\nAcDbLine\n62\n1\n30\n0.0\n31\n0.0\n')), readDxf(dxf));
  assert.throws(() => checkSource({geometry: {line: REFERENCE.line}, frame: {unit: 'm', axes: ['east', 'west']}}), /same way/);
  assert.throws(() => checkSource({geometry: {line: REFERENCE.line}, frame: {unit: 'yard', axes: ['east', 'north']}}), /Unknown unit/);
});

test('the command line tells the same, with an exit code', () => {
  const tool = fileURLToPath(new URL('../pilots/geometry-reference/check.mjs', import.meta.url));
  const svg = fileURLToPath(new URL('../pilots/geometry-reference/fixtures/trench.svg', import.meta.url));
  const run = (...args) => spawnSync(process.execPath, [tool, ...args], {encoding: 'utf8'});
  const right = run(svg, '--unit', 'mm', '--axes', 'east,south', '--origin', '0,15');
  assert.deepEqual([right.status, right.stdout.trim().split('\n').at(-1)], [2, 'INCOMPLETE']);
  const wrong = run(svg, '--unit', 'mm', '--axes', 'east,north');
  assert.equal(wrong.status, 1);
  assert.match(wrong.stdout, /FAIL\. The numbers fit the reference when they are read as unit mm, axes east, south/);
  assert.equal(run(svg).status, 64);
  // Naming one element does not switch off the checks of the other. Leaving one out has to be said.
  const plan = [svg, '--unit', 'mm', '--axes', 'east,south', '--origin', '0,15'], named = run(...plan, '--line', 'centreline');
  assert.deepEqual([named.status, named.stdout], [right.status, right.stdout]);
  assert.match(run(...plan, '--outline', 'none').stdout, /PASS +length[\s\S]*NOT_TESTED area/);
  assert.equal(run(...plan, '--lines', 'centreline').status, 64, 'a misspelt option is not ignored');
  const refused = run(...plan, '--line', 'axis');
  assert.deepEqual([refused.status, refused.stderr.trim()], [3, 'Not read: 0 elements for id "axis", expected 1']);
  assert.match(run(...plan, '--solid', 'trench').stderr, /has no solid/);
});
