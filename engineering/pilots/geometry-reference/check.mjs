// Compares what a source drew with the reference trench, and says which reading of its axes and units would fit.
//
// node engineering/pilots/geometry-reference/check.mjs trench.svg --unit mm --axes east,south --origin 0,15
//   --line, --outline, --solid name the elements in the file, "none" when it has no such element.
// Exit code: 0 PASS, 1 FAIL, 2 INCOMPLETE, 3 the reader refused the file, 64 wrong options.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {readDxf, readGlb, readSvg} from './adapters.mjs';
import {METRES, areaOf, distance, lengthOf, toSurvey, volumeOf, weld} from './measure.mjs';
import {REFERENCE, TOLERANCE} from './reference.mjs';

const say = v => (Array.isArray(v) ? `(${v.map(say).join(', ')})` : String(Number(v.toFixed(4))));
const near = (a, b, t) => Math.abs(a - b) <= t;

// Every check gets the converted geometry and returns null, or what is wrong.
const CHECKS = {
  length: ['line', g => {
    const got = lengthOf(g.line);
    return near(got, REFERENCE.length, TOLERANCE.length) ? null : `${say(got)} m instead of ${REFERENCE.length} m (${say(got / REFERENCE.length)} times)`;
  }],
  direction: ['line', g => {
    const of = points => points.at(-1).map((v, i) => v - points[0][i]), got = of(g.line), want = of(REFERENCE.line);
    return distance(got, want) <= TOLERANCE.length ? null : `from start to end ${say(got)} east, north instead of ${say(want)}`;
  }],
  position: ['line', g => corners(g.line, REFERENCE.line)],
  area: ['outline', g => {
    const got = areaOf(g.outline);
    return near(got, REFERENCE.area, TOLERANCE.area) ? null : `${say(got)} m2 instead of ${REFERENCE.area} m2`;
  }],
  outline_corners: ['outline', g => corners(g.outline, REFERENCE.outline)],
  volume: ['solid', g => {
    let got;
    try { got = volumeOf(g.solid); } catch (error) { return `no volume: ${error.message}`; }
    return near(got, REFERENCE.volume, TOLERANCE.volume) ? null : `${say(got)} m3 instead of ${REFERENCE.volume} m3`;
  }],
  solid_corners: ['solid', g => corners(weld(g.solid).points, REFERENCE.solid)],
};

/** The same corners, in any order: none missing, none extra. Returns null, or what is wrong. */
export function corners(got, want) {
  const lost = want.filter(w => !got.some(p => distance(p, w) <= TOLERANCE.length));
  const extra = got.filter(p => !want.some(w => distance(p, w) <= TOLERANCE.length));
  return !lost.length && !extra.length ? null
    : [lost.length && `nothing at ${say(lost[0])}`, extra.length && `but a point at ${say(extra[0])}`].filter(Boolean).join(', ');
}

const run = survey => Object.entries(CHECKS).map(([check, [part, test]]) => {
  if (!survey[part]) return {check, status: 'NOT_TESTED', why: `the source has no ${part}`};
  const why = test(survey);
  return {check, status: why ? 'FAIL' : 'PASS', why};
});

/**
 * `frame` is what the source claims: {unit, axes, origin}. `stated` is the unit written in the file, if any.
 * A missing part gives NOT_TESTED and the whole is INCOMPLETE, never PASS.
 */
export function checkSource({geometry, frame, stated = null, fingerprint = null}) {
  const survey = toSurvey(geometry, frame), results = run(survey);
  if (stated === null) results.push({check: 'stated_unit', status: 'NOT_APPLICABLE', why: 'the file states none, the declared one was used'});
  else results.push({check: 'stated_unit', status: stated === frame.unit ? 'PASS' : 'FAIL',
    why: stated === frame.unit ? null : `the file says ${stated}, the declaration says ${frame.unit}`});
  const status = overall(results);
  const measured = {length_m: survey.line && lengthOf(survey.line), area_m2: survey.outline && areaOf(survey.outline),
    volume_m3: results.some(r => r.check === 'volume' && r.status === 'PASS') ? volumeOf(survey.solid) : undefined};
  return {status, results, measured, fingerprint, hint: status === 'FAIL' ? otherReading(geometry, frame) : null};
}

const overall = results => {
  const has = status => results.some(r => r.status === status);
  return has('FAIL') ? 'FAIL' : has('NOT_TESTED') ? 'INCOMPLETE' : 'PASS';
};

// Tries every unit and every direction of the axes, puts the result on the reference by its lowest corner and
// checks again. The reference has no symmetry along the axes, so at most one reading fits.
function otherReading(geometry, declared) {
  const all = g => [...(g.line ?? []), ...(g.outline ?? []), ...(g.solid?.points ?? [])];
  const wanted = all({line: geometry.line && REFERENCE.line, outline: geometry.outline && REFERENCE.outline,
    solid: geometry.solid && {points: REFERENCE.solid}});
  const lowest = points => [0, 1, 2].map(i => Math.min(...points.filter(p => p.length > i).map(p => p[i]))).map(v => (Number.isFinite(v) ? v : 0));
  const plan = geometry.line || geometry.outline, level = axes => !axes.slice(0, 2).some(a => ['up', 'down'].includes(a));
  for (const unit of Object.keys(METRES)) for (const axes of allAxes(declared.axes.length).filter(a => !plan || level(a))) {
    const low = lowest(all(toSurvey(geometry, {unit, axes})));
    const origin = lowest(wanted).map((v, i) => Number((v - low[i]).toFixed(4)));
    const frame = {unit, axes, origin: origin.slice(0, axes.length)};
    if (run(toSurvey(geometry, frame)).every(r => r.status !== 'FAIL'))
      return `The numbers fit the reference when they are read as unit ${unit}, axes ${axes.join(', ')}, origin ${say(frame.origin)}.`;
  }
  return 'No single unit and direction of the axes fits: the shape is wrong, or its parts do not share one frame.';
}

function allAxes(n) {
  const both = [['east', 'west'], ['north', 'south'], ['up', 'down']].slice(0, n);
  const orders = n === 2 ? [[0, 1], [1, 0]] : [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  return orders.flatMap(o => o.reduce((list, i) => list.flatMap(l => both[i].map(d => [...l, d])), [[]]));
}

export const fingerprintOf = bytes => createHash('sha256').update(bytes).digest('hex');

/**
 * Hands out the measured numbers of one source, drawn in one or more files (a plan and a body):
 * [{checked, bytes}, ...]. Together the files must pass every check, and each must still be the file that was checked.
 */
export function release(files) {
  for (const {checked, bytes} of files)
    if (checked.fingerprint !== fingerprintOf(bytes)) throw new Error('No quantities: a file changed after it was checked');
  const all = files.flatMap(f => f.checked.results);
  const status = overall(Object.keys(CHECKS).map(check => {
    const own = all.filter(r => r.check === check && r.status !== 'NOT_TESTED');
    return own.find(r => r.status === 'FAIL') ?? own[0] ?? {status: 'NOT_TESTED'};
  }).concat(all.filter(r => r.check === 'stated_unit')));
  if (status !== 'PASS') throw new Error(`No quantities: together the files are ${status}`);
  const measured = {};
  for (const {checked} of files) for (const [k, v] of Object.entries(checked.measured)) if (v !== undefined) measured[k] = v;
  return measured;
}

/** `names` changes the names of single elements: {line: 'axis'}. The others keep their usual names; null leaves one out. */
export function checkFile(name, bytes, frame, names = {}) {
  const reader = {svg: readSvg, dxf: readDxf, glb: readGlb}[name.split('.').pop().toLowerCase()];
  if (!reader) throw new Error(`No reader for ${name}; hand its numbers to checkSource()`);
  const parts = reader === readGlb ? ['solid'] : ['line', 'outline'];
  for (const part of Object.keys(names)) if (!parts.includes(part)) throw new Error(`${name} has no ${part}, only: ${parts}`);
  return checkSource({...reader(reader === readGlb ? bytes : bytes.toString('utf8'), names), frame, fingerprint: fingerprintOf(bytes)});
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [file, ...rest] = process.argv.slice(2);
  const pairs = rest.flatMap((v, i) => (i % 2 ? [] : [[v, rest[i + 1]]]));
  const {unit, axes, origin = '', ...names} = Object.fromEntries(pairs.map(([k, v]) => [k.slice(2), v === 'none' ? null : v]));
  if (!file || !unit || !axes || !pairs.every(([k, v]) => /^--(unit|axes|origin|line|outline|solid)$/.test(k) && v)) {
    console.error('Usage: check.mjs <file.svg|dxf|glb> --unit mm --axes east,south [--origin 0,15] [--line id] [--outline id] [--solid name]');
    process.exit(64);
  }
  try {
    const {status, results, hint} = checkFile(file, readFileSync(file), {unit, axes: axes.split(','),
      origin: origin.split(',').filter(Boolean).map(Number)}, names);
    for (const r of results) console.log(`${r.status.padEnd(10)} ${r.check}${r.why ? `: ${r.why}` : ''}`);
    console.log([status, hint].filter(Boolean).join('. '));
    process.exitCode = {PASS: 0, FAIL: 1, INCOMPLETE: 2}[status];
  } catch (error) {
    console.error(error.message);
    process.exitCode = 3;
  }
}
