// The consumer skill: its layout, the report check, the page check's refusals, the item list and what an export carries.
// No browser is started here; the page check has its own browser self-test (check_consumer_page.py --self-test).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdtempSync, rmSync, writeFileSync, readdirSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SKILL = 'skill/design-reference-library';
const read = (path) => readFileSync(join(ROOT, path), 'utf8').replace(/\r\n/g, '\n');
const python = ['python', 'python3', 'py'].find((cmd) => spawnSync(cmd, ['--version'], { encoding: 'utf8' }).status === 0);
const skip = python ? false : 'NOT_RUN: python not found on PATH';
const run = (script, ...args) => spawnSync(python, [join(ROOT, script), ...args], { encoding: 'utf8', cwd: ROOT, timeout: 120000 });
const REPORT = `${SKILL}/scripts/check_consumer_report.py`;
const PAGE = `${SKILL}/scripts/check_consumer_page.py`;
const ITEMS = `${SKILL}/scripts/library_items.py`;
const index = JSON.parse(read('catalog/library-index.json'));

const POINTS = ['state-loading', 'state-empty', 'state-error', 'state-long-text', 'keyboard-focus', 'narrow-width', 'contrast', 'real-data',
  'licence-notices', 'no-network', 'text-alternatives', 'reduced-motion', 'console-errors'];

/** A filled-in report; `change` edits the rows ({ id: [result, how] | null }) and `build` the heading lines. */
function report({ change = {}, build = {}, notDone = 'A screen reader and Safari were not tried.', extraRows = [] } = {}) {
  const lines = { 'Page checked': 'http://localhost:8000/report.html', 'Library items used': 'city-radar', 'Library commit': 'abcdef1234567', Date: '2026-12-25',
    'Browser and system': 'Chromium 151 on Windows 11', ...build };
  const rows = Object.fromEntries(POINTS.map((id) => [id, ['PASS', `check_consumer_page.py printed PASS for ${id}; picture looked at`]]));
  Object.assign(rows, change);
  return ['# Consumer report', '', '## Build', '', ...Object.entries(lines).filter(([, v]) => v !== null).map(([k, v]) => `- ${k}: ${v}`), '', '## Points', '',
    '| Point | What must be true | Result | How it was checked |', '|---|---|---|---|',
    ...Object.entries(rows).filter(([, v]) => v !== null).map(([id, [result, how]]) => `| \`${id}\` | text | ${result} | ${how} |`), ...extraRows,
    '', ...(notDone === null ? [] : ['## Not done, and why', '', notDone]), ''].join('\n');
}

/** Repository-relative paths of every file below a folder. */
function walk(folder) {
  return readdirSync(join(ROOT, folder), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${folder}/${e.name}`) : [`${folder}/${e.name}`]));
}

function withFolder(work) {
  const folder = mkdtempSync(join(tmpdir(), 'drl-consumer-'));
  try { return work(folder); } finally { rmSync(folder, { recursive: true, force: true }); }
}

function checkReport(folder, text, ...args) {
  const file = join(folder, 'report.md');
  writeFileSync(file, text);
  return run(REPORT, file, ...args);
}

test('SKILL.md has the layout agents expect and names only files that exist', () => {
  const text = read(`${SKILL}/SKILL.md`);
  const front = /^---\n([\s\S]*?)\n---\n/.exec(text);
  assert.ok(front, 'front matter');
  const fields = Object.fromEntries(front[1].split('\n').map((line) => [line.slice(0, line.indexOf(':')), line.slice(line.indexOf(':') + 1).trim()]));
  assert.deepEqual(Object.keys(fields), ['name', 'description']);
  assert.equal(fields.name, SKILL.split('/').at(-1), 'the name is the folder name');
  assert.match(fields.name, /^[a-z0-9]+(-[a-z0-9]+)*$/);
  assert.ok(fields.description.length >= 80 && fields.description.length <= 1024, `description length ${fields.description.length}`);
  assert.match(fields.description, /\bUse when\b/, 'the description says when to use the skill');
  const body = text.slice(front[0].length);
  assert.ok(body.split('\n').length <= 70, `the body is read in full each time: ${body.split('\n').length} lines`);
  for (const [, path] of body.matchAll(/\bSKILL\/([\w./-]+\.\w+)/g)) assert.ok(existsSync(join(ROOT, SKILL, path)), `SKILL/${path}`);
  for (const [, path] of body.matchAll(/\bLIB\/([\w./-]+\.\w+)/g)) assert.ok(existsSync(join(ROOT, path)), `LIB/${path}`);
  for (const step of ['library_items.py', 'export_component.py', 'check_consumer_page.py', 'check_consumer_report.py', 'USAGE.md', 'DESIGN-', 'NOTICE.md', 'NOT_RUN']) {
    assert.ok(body.includes(step), `the body names ${step}`);
  }
  // Every option the skill tells an agent to type exists in the script it is given to.
  for (const [, script, rest] of body.matchAll(/^python (?:SKILL|LIB)\/scripts\/(\w+\.py)(.*)$/gm)) {
    const source = read(existsSync(join(ROOT, SKILL, 'scripts', script)) ? `${SKILL}/scripts/${script}` : `scripts/${script}`);
    for (const [option] of rest.matchAll(/--[a-z-]+/g)) assert.ok(source.includes(`'${option}'`), `${script} has no option ${option}`);
  }
});

test('the scripts of the skill use no syntax newer than Python 3.9, which their docstrings promise', { skip }, () => {
  // Grammar by ast.parse(feature_version) and, where this Python can tell (3.12+), f-strings that reuse their own quote or hold a backslash.
  const code = `
import ast, io, sys, tokenize
problems = []
for name in sys.argv[1:]:
    src = open(name, encoding='utf-8').read()
    try:
        ast.parse(src, feature_version=(3, 9))
    except SyntaxError as error:
        problems.append(f'{name}:{error.lineno}: {error.msg}')
    if not hasattr(tokenize, 'FSTRING_START'):
        continue
    stack = []
    for tok in tokenize.generate_tokens(io.StringIO(src).readline):
        if tok.type == tokenize.FSTRING_START:
            quote = tok.string.lstrip('rRbBfFuU')[0]
            if quote in stack:
                problems.append(f'{name}:{tok.start[0]}: an f-string inside an f-string with the same quote')
            stack.append(quote)
        elif tok.type == tokenize.FSTRING_END:
            stack.pop()
        elif stack and tok.type == tokenize.STRING and (tok.string.lstrip('rRbBfFuU')[0] in stack or chr(92) in tok.string):
            problems.append(f'{name}:{tok.start[0]}: {tok.string[:24]} reuses the quote of its f-string or holds a backslash')
print(chr(10).join(problems) or 'OK')
`;
  const files = walk(`${SKILL}/scripts`).filter((f) => f.endsWith('.py')).concat(['scripts/check_consumer_page.py', 'scripts/check_consumer_report.py']);
  assert.ok(files.length >= 5);
  const done = spawnSync(python, ['-c', code, ...files], { encoding: 'utf8', cwd: ROOT });
  assert.equal(done.status, 0, done.stderr);
  assert.equal(done.stdout.trim(), 'OK');
});

test('the index names the skill, the checks and the snippet; the usual scripts/ names start the same code', { skip }, () => {
  const skill = index.consumer_skill;
  for (const key of ['skill', 'report_template', 'picker', 'page_check', 'report_check', 'agents_snippet']) assert.ok(existsSync(join(ROOT, skill[key])), `${key}: ${skill[key]}`);
  assert.equal(skill.skill, `${SKILL}/SKILL.md`);
  const onDisk = walk(SKILL).filter((f) => !f.includes('__pycache__')).sort();
  assert.deepEqual(skill.files, onDisk, 'the index lists every file of the skill folder');
  for (const id of ['consumer-skill', 'check-consumer-page', 'check-consumer-report']) {
    const item = index.items.find((i) => i.id === id);
    assert.ok(item, `${id} is in the index`);
    assert.equal(item.kind, 'tool');
    assert.equal(item.with_every_export, true);
    assert.equal(item.exportable, false);
    assert.ok(skill.files.includes(item.script), `${id}: ${item.script}`);
    assert.ok(item.tags.includes('consumer-check'));
  }
  assert.equal(index.items.find((i) => i.id === 'render-cli').with_every_export, false);
  assert.equal(index.items.find((i) => i.id === 'city-radar').design_system, 'design-system-city');
  assert.equal(index.items.find((i) => i.id === 'kit-charts').design_system, 'design-system-city', 'the default look of a kit with several');
  assert.deepEqual(index.items.find((i) => i.id === 'kit-charts').design_systems, ['design-system-city', 'design-system-peaches']);
  assert.deepEqual(index.items.find((i) => i.id === 'city-radar').design_systems, ['design-system-city']);
  assert.equal(index.items.find((i) => i.id === 'peaches-kpi-row').design_system, 'design-system-peaches');
  assert.equal(index.items.find((i) => i.id === 'design-system-city').design_system, null);
  for (const name of ['check_consumer_report.py', 'check_consumer_page.py']) {
    const usual = run(`scripts/${name}`, '--help');
    const own = run(`${SKILL}/scripts/${name}`, '--help');
    assert.equal(usual.status, 0, usual.stderr);
    assert.equal(usual.stdout, own.stdout, `scripts/${name} starts the script of the skill`);
  }
});

test('the empty report in the skill folder is what the report check writes, and it is refused line by line', { skip }, () => withFolder((folder) => {
  const printed = run(REPORT, '--template');
  assert.equal(printed.status, 0, printed.stderr);
  assert.equal(printed.stdout.replace(/\r\n/g, '\n'), read(`${SKILL}/REPORT_TEMPLATE.md`), 'REPORT_TEMPLATE.md is stale: write it again with --new');
  const file = join(folder, 'new.md');
  assert.equal(run(REPORT, '--new', file).status, 0);
  assert.equal(readFileSync(file, 'utf8'), read(`${SKILL}/REPORT_TEMPLATE.md`));
  const again = run(REPORT, '--new', file);
  assert.equal(again.status, 2, 'an existing report is not overwritten');
  const empty = run(REPORT, file);
  assert.equal(empty.status, 2);
  for (const id of POINTS) {
    assert.match(empty.stdout, new RegExp(`^PROBLEM: ${id}: no result`, 'm'));
    assert.match(empty.stdout, new RegExp(`^PROBLEM: ${id}: "How it was checked" still holds the hint`, 'm'));
  }
  for (const line of ['Page checked', 'Library items used', 'Library commit', 'Date', 'Browser and system']) assert.match(empty.stdout, new RegExp(`^PROBLEM: Build: "${line}"`, 'm'));
  assert.match(empty.stdout, /^PROBLEM: "## Not done, and why" is not answered/m);
  assert.match(empty.stdout, /^REFUSED: new\.md: 32 problem\(s\)/m);
}));

test('a complete report passes; a FAIL point ends with exit code 1; NOT_RUN is listed and is not a pass', { skip }, () => withFolder((folder) => {
  const good = checkReport(folder, report());
  assert.equal(good.status, 0, good.stdout + good.stderr);
  assert.match(good.stdout, /^COMPLETE: report\.md: 13 points: PASS 13, FAIL 0, NOT_RUN 0$/m);
  // An answer may name a tag: only the hints of the empty report count as unanswered.
  const tag = checkReport(folder, report({ change: { 'text-alternatives': ['PASS', 'the <svg> has role img and a <title> that states the finding'] } }));
  assert.equal(tag.status, 0, tag.stdout);
  const failed = checkReport(folder, report({ change: { contrast: ['FAIL', 'row label is 2.85:1 on white, measured by check_consumer_page.py'] } }));
  assert.equal(failed.status, 1);
  assert.match(failed.stdout, /^FAIL +contrast: row label is 2\.85:1/m);
  assert.match(failed.stdout, /^COMPLETE_WITH_FAILURES: .*PASS 12, FAIL 1, NOT_RUN 0/m);
  const notRun = checkReport(folder, report({ change: { 'reduced-motion': ['NOT_RUN', 'Python Playwright is not installed on this machine'] } }));
  assert.equal(notRun.status, 0);
  assert.match(notRun.stdout, /^NOT_RUN +reduced-motion: Python Playwright is not installed/m);
  assert.match(notRun.stdout, /NOT_RUN 1\. NOT_RUN is not a pass/);
  const json = join(folder, 'out.json');
  assert.equal(checkReport(folder, report(), '--json', json).status, 0);
  const out = JSON.parse(readFileSync(json, 'utf8'));
  assert.equal(out.outcome, 'COMPLETE');
  assert.deepEqual(out.points.map((p) => p.id), POINTS);
}));

test('a report with a missing, doubled, unknown or unanswered point is refused', { skip }, () => withFolder((folder) => {
  const refused = (text, pattern, ...args) => {
    const done = checkReport(folder, text, ...args);
    assert.equal(done.status, 2, `expected a refusal for ${pattern}:\n${done.stdout}${done.stderr}`);
    assert.match(done.stdout + done.stderr, pattern);
  };
  refused(report({ change: { contrast: null } }), /^PROBLEM: contrast: the point has no row$/m);
  refused(report({ extraRows: ['| `contrast` | text | PASS | measured again with another tool, same result |'] }), /^PROBLEM: contrast: the point has two rows/m);
  refused(report({ extraRows: ['| `looks-nice` | text | PASS | the page looks nice to me |'] }), /^PROBLEM: looks-nice: not a point of this report/m);
  refused(report({ change: { contrast: ['', 'measured with the page check, all fine'] } }), /^PROBLEM: contrast: no result \(found nothing\)/m);
  refused(report({ change: { contrast: ['OK', 'measured with the page check, all fine'] } }), /^PROBLEM: contrast: no result \(found "OK"\)/m);
  refused(report({ change: { contrast: ['PASS / FAIL', 'measured with the page check, all fine'] } }), /^PROBLEM: contrast: no result/m);
  refused(report({ change: { contrast: ['NOT_APPLICABLE', 'the page has no text at all on it'] } }), /^PROBLEM: contrast: no result \(found "NOT_APPLICABLE"\)/m);
  refused(report({ change: { contrast: ['PASS', ''] } }), /^PROBLEM: contrast: "How it was checked" is empty$/m);
  refused(report({ change: { contrast: ['PASS', 'looks good'] } }), /^PROBLEM: contrast: "How it was checked" says only "looks good"$/m);
  refused(report({ change: { contrast: ['PASS', 'checked it'] } }), /^PROBLEM: contrast: "How it was checked" is too short/m);
  refused(report({ change: { contrast: ['NOT_RUN', 'n/a'] } }), /^PROBLEM: contrast: "How it was checked" says only "n\/a"$/m);
  refused(report({ change: { contrast: ['PASS', 'a | b in the cell that is not escaped here'] } }), /a point row has 4 cells/);
  refused(report({ build: { Date: '25 December' } }), /^PROBLEM: Build: "Date" must be YYYY-MM-DD/m);
  refused(report({ build: { 'Library commit': null } }), /^PROBLEM: Build: the line "- Library commit: \.\.\." is missing$/m);
  refused(report({ build: { 'Page checked': '' } }), /^PROBLEM: Build: "Page checked" is empty$/m);
  refused(report({ notDone: null }), /^PROBLEM: the section "## Not done, and why" is missing/m);
  refused('# Notes\n\nEverything passed.\n', /no "## Build" lines and no "## Points" table found/);
  assert.equal(run(REPORT, join(folder, 'nowhere.md')).status, 2);
  assert.equal(run(REPORT).status, 2);
}));

test('a report cannot say PASS where the page check measured FAIL', { skip }, () => withFolder((folder) => {
  const results = (checks) => {
    const file = join(folder, `page-${Math.random().toString(36).slice(2)}.json`);
    writeFileSync(file, JSON.stringify({ tool: 'check_consumer_page', version: 1, targets: [{ target: 'app/report.html', checks }] }));
    return file;
  };
  const measured = results([
    { id: 'overflow-390', result: 'PASS', detail: '' }, { id: 'overflow-320', result: 'FAIL', detail: 'the page is 40 px wider than 320 px: table.wide' },
    { id: 'focus-visible', result: 'FAIL', detail: '1 control(s) look the same' }, { id: 'contrast', result: 'NOT_RUN', detail: '' },
    { id: 'placeholders', result: 'PASS', detail: '' },
  ]);
  const contradicted = checkReport(folder, report(), '--page-results', measured);
  assert.equal(contradicted.status, 2);
  assert.match(contradicted.stdout, /^PROBLEM: narrow-width: the report says PASS, but check_consumer_page\.py measured FAIL for overflow-320 \(app\/report\.html: the page is 40 px wider/m);
  assert.match(contradicted.stdout, /^PROBLEM: keyboard-focus: the report says PASS, but check_consumer_page\.py measured FAIL for focus-visible/m);
  assert.doesNotMatch(contradicted.stdout, /PROBLEM: (contrast|real-data)/, 'NOT_RUN and PASS measurements contradict nothing');
  const honest = checkReport(folder, report({ change: {
    'narrow-width': ['FAIL', 'overflow-320 FAIL: table.wide is 40 px too wide at 320 px'], 'keyboard-focus': ['FAIL', 'focus-visible FAIL: the Close button has no focus mark'],
  } }), '--page-results', measured);
  assert.equal(honest.status, 1, honest.stdout);
  // Two pages: a FAIL on either one counts.
  const second = results([{ id: 'console-errors', result: 'FAIL', detail: '1: HTTP 404 /data.json' }]);
  const two = checkReport(folder, report(), '--page-results', results([{ id: 'console-errors', result: 'PASS', detail: '' }]), '--page-results', second);
  assert.match(two.stdout, /^PROBLEM: console-errors: the report says PASS/m);
  const other = join(folder, 'other.json');
  writeFileSync(other, JSON.stringify({ some: 'file' }));
  const wrong = checkReport(folder, report(), '--page-results', other);
  assert.equal(wrong.status, 2);
  assert.match(wrong.stderr, /not the --json output of check_consumer_page\.py/);
}));

test('the page check refuses what it cannot check, and without a browser every check is NOT_RUN', { skip }, () => withFolder((folder) => {
  assert.equal(run(PAGE).status, 2);
  const remote = run(PAGE, 'https://example.org/report.html');
  assert.equal(remote.status, 2);
  assert.match(remote.stderr, /not a local address/);
  assert.match(run(PAGE, 'file:///tmp/report.html').stderr, /give the file path/);
  assert.match(run(PAGE, join(folder, 'missing.html')).stderr, /no such file/);
  assert.equal(run(PAGE, join(folder, 'missing.html'), '--widths', 'wide').status, 2);
  const page = join(folder, 'page.html');
  writeFileSync(page, '<!DOCTYPE html><title>t</title><p>text</p>');
  assert.match(run(PAGE, page, '--root', join(ROOT, 'tests')).stderr, /not inside --root/);
  // The same script with the Playwright import blocked: nothing is measured, and it says so (exit code 3).
  const out = join(folder, 'page-check.json');
  const code = "import sys, runpy\nsys.modules['playwright'] = None\nsys.modules['playwright.sync_api'] = None\nscript, page, out = sys.argv[1:4]\n"
    + "sys.argv = [script, page, '--json', out]\nrunpy.run_path(script, run_name='__main__')";
  const blocked = spawnSync(python, ['-c', code, join(ROOT, PAGE), page, out], { encoding: 'utf8', cwd: ROOT });
  assert.equal(blocked.status, 3, blocked.stdout + blocked.stderr);
  assert.match(blocked.stdout, /^NOT_RUN: Python Playwright is not installed/m);
  const written = JSON.parse(readFileSync(out, 'utf8'));
  assert.equal(written.tool, 'check_consumer_page');
  assert.deepEqual(written.targets[0].checks.map((c) => c.result), ['NOT_RUN']);
  // A report may not turn that into PASS silently: the results file contradicts nothing, so the answer must be written.
  const source = read(PAGE);
  const markers = JSON.parse(/FIXTURE_MARKERS = (\[[^\]]+\])/.exec(source)[1].replaceAll("'", '"'));
  const fixtures = ['components/fidelity', 'components/kit'].flatMap(walk).filter((f) => /\.(mjs|json|html)$/.test(f)).map((f) => readFileSync(join(ROOT, f), 'utf8')).join('\n');
  assert.ok(markers.length >= 4);
  for (const marker of markers) assert.ok(fixtures.includes(marker), `fixture name ${marker} no longer occurs in the library`);
  // The report check knows every check id the page check can print.
  const reportSource = read(REPORT);
  for (const [, id] of source.matchAll(/^  ([a-z-]+(?:-<width>)?) {2,}\S/gm)) {
    if (id === 'load') continue;
    const stem = id.replace('<width>', '');
    assert.ok(reportSource.includes(`'${stem}'`), `check_consumer_report.py does not compare ${id} with any point`);
  }
}));

test('an export carries the skill; the item list reads a checkout and an exported copy; the licence point is checked against the copy', { skip }, () => withFolder((folder) => {
  const exported = run('scripts/export_component.py', '--id', 'city-radar,design-system-city', '--out', folder);
  assert.equal(exported.status, 0, exported.stderr);
  assert.match(exported.stdout, /for an agent: design-reference-library\/skill\/design-reference-library\/SKILL\.md/);
  const root = join(folder, 'design-reference-library');
  const manifest = JSON.parse(readFileSync(join(root, 'MANIFEST.json'), 'utf8'));
  for (const file of index.consumer_skill.files) {
    assert.equal(readFileSync(join(root, file), 'utf8').replace(/\r\n/g, '\n'), read(file), `${file} is copied unchanged`);
    assert.equal(manifest.files.find((f) => f.path === file)?.kind, 'skill');
  }
  assert.equal(manifest.consumer_skill.skill, `${SKILL}/SKILL.md`);
  const radar = manifest.items.find((i) => i.id === 'city-radar');
  assert.equal(radar.design_system, 'design-system-city');
  assert.ok(radar.use_for && radar.tags.includes('radar') && Array.isArray(radar.limits) && radar.checks_not_run > 0);
  assert.equal(run('scripts/export_component.py', '--verify', folder).status, 0);

  // The item list, run from the copy (no checkout in sight) and from the checkout.
  const exportedList = spawnSync(python, [join(root, ITEMS)], { encoding: 'utf8', cwd: folder });
  assert.equal(exportedList.status, 0, exportedList.stderr);
  assert.match(exportedList.stdout, /\(exported copy, library commit [0-9a-f]{12}\): 2 of 2 items/);
  const one = spawnSync(python, [join(root, ITEMS), 'city-radar'], { encoding: 'utf8', cwd: folder });
  for (const line of [/^  module: +(\S+)/m, /^  style: +(\S+)/m, /^  input: +(\S+)/m, /^  look: +(\S+)/m, /^  example: +(\S+)/m]) {
    const found = line.exec(one.stdout);
    assert.ok(found, `${line} in:\n${one.stdout}`);
    assert.ok(existsSync(join(root, found[1])), `the copy has ${found[1]}`);
  }
  assert.match(one.stdout, /call: +mountRadar\(element, input\)/);
  assert.match(one.stdout, /look: +\S*DESIGN-city\.md/);
  const absent = spawnSync(python, [join(root, ITEMS), 'kit-charts'], { encoding: 'utf8', cwd: folder });
  assert.equal(absent.status, 2);
  assert.match(absent.stderr, /unknown item id\(s\): kit-charts.*exported copy/s);
  const all = run(ITEMS);
  assert.equal(all.status, 0, all.stderr);
  for (const item of index.items.filter((i) => i.kind !== 'tool')) assert.match(all.stdout, new RegExp(`^${item.id}  \\(`, 'm'));
  const need = run(ITEMS, '--need', 'line charts for our own data');
  assert.match(need.stdout.split('\n')[1], /^kit-charts /, need.stdout);
  const detail = run(ITEMS, 'peaches-kpi-row', '--lib', ROOT);
  assert.match(detail.stdout, /input: +components\/fidelity\/peaches-kpi-row\/USAGE\.md/);
  assert.match(detail.stdout, /copy it: +python \S+scripts\/export_component\.py --id peaches-kpi-row --out/);
  assert.equal(run(ITEMS, '--lib', join(folder, 'nothing-here')).status, 2);

  // The report check against the copy: unknown item, another commit, and a licence file that is gone.
  const commit = manifest.library.commit.slice(0, 12);
  const base = { 'Library items used': 'city-radar, design-system-city', 'Library commit': commit };
  assert.equal(checkReport(folder, report({ build: base }), '--export', folder).status, 0);
  const unknown = checkReport(folder, report({ build: { ...base, 'Library items used': 'city-radar, kit-charts' } }), '--export', folder);
  assert.match(unknown.stdout, /^PROBLEM: Build: "Library items used" names kit-charts, not in the export/m);
  const stale = checkReport(folder, report({ build: { ...base, 'Library commit': '0000000aaaa' } }), '--export', folder);
  assert.match(stale.stdout, /^PROBLEM: Build: "Library commit" is 0000000aaaa, the export was made from/m);
  const short = checkReport(folder, report({ build: { ...base, 'Library commit': `${commit.slice(0, 4)} (from MANIFEST.json)` } }), '--export', folder);
  assert.match(short.stdout, /^PROBLEM: Build: "Library commit" is [0-9a-f]{4}, .*at least 7 characters/m);
  assert.equal(checkReport(folder, report({ build: { ...base, 'Library commit': `${commit} (from MANIFEST.json)` } }), '--export', folder).status, 0);
  unlinkSync(join(root, manifest.licences[0].file));
  const gone = checkReport(folder, report({ build: base }), '--export', folder);
  assert.equal(gone.status, 2);
  assert.match(gone.stdout, /^PROBLEM: licence-notices: the report says PASS, but in .*is missing/m);
  const said = checkReport(folder, report({ build: base, change: { 'licence-notices': ['FAIL', 'one licence file of the export was deleted by mistake'] } }), '--export', folder);
  assert.equal(said.status, 1, said.stdout);
  assert.equal(checkReport(folder, report({ build: base }), '--export', join(folder, 'nothing-here')).status, 2);
}));

test('--need puts the kit that serves a need before the ports, and a port or nothing where no kit does', { skip }, () => {
  const ranked = (need) => {
    const done = run(ITEMS, '--need', need);
    assert.equal(done.status, 0, done.stderr);
    return { ids: [...done.stdout.matchAll(/^([a-z0-9-]+)  \(/gm)].map((m) => m[1]), text: done.stdout };
  };
  // What a consumer types -> what must come first, in this order.
  const NEEDS = {
    'kpi card with trend': ['kit-dashboard', 'kit-charts'],
    'line chart of monthly sales': ['kit-charts'],
    'bar chart': ['kit-charts'],
    'sparklines': ['kit-charts'],
    'change against last year': ['kit-charts'],
    'sortable data table': ['kit-dashboard'],
    'filter panel': ['kit-dashboard'],
    'dashboard with a sidebar menu': ['kit-dashboard'],
    'switch between two views': ['kit-dashboard'],
    'alerts': ['kit-dashboard'],
    'insight text': ['kit-dashboard'],
    'stat tiles for our own numbers': ['kit-dashboard'],
    'radar chart': ['city-radar'],
    'before and after comparison': ['with-without-toggle'],
    'onboarding tour': ['city-tutorial'],
    'story with captions': ['assisted-report'],
    'brand colours and fonts': ['design-system-pbi-theme'],
    'donut chart': ['peaches-test-donut'],
  };
  for (const [need, first] of Object.entries(NEEDS)) {
    const { ids, text } = ranked(need);
    assert.deepEqual(ids.slice(0, first.length), first, `--need "${need}":\n${text}`);
  }
  // A word that a kit's "not for" names takes the kit's place in front away, and the output says so.
  const stacked = ranked('stacked bar chart');
  assert.notEqual(stacked.ids[0], 'kit-charts');
  assert.match(stacked.text, /^no item is for: stacked\./m);
  assert.match(stacked.text, /^kit-charts [^\n]*\n(?: {4}[^\n]*\n)*? {4}matches: bar, chart; ITS "NOT FOR" NAMES: stacked$/m);
  assert.notEqual(ranked('table with a filter per column').ids[0], 'kit-charts', 'a column of a table is not a column chart');
  // Nothing in the library: the word "chart" alone brings no list of unrelated charts.
  const gantt = ranked('gantt chart');
  assert.deepEqual(gantt.ids, []);
  assert.match(gantt.text, /^no item is for: gantt\. /m);
});

test('a kit prints the call of every part, read from its registry and exports, with the callbacks it reports to', { skip }, async () => {
  for (const id of ['kit-dashboard', 'kit-charts']) {
    const item = index.items.find((i) => i.id === id);
    const kit = await import(pathToFileURL(join(ROOT, item.entrypoint)).href);
    const shown = run(ITEMS, id).stdout;
    const mounts = Object.keys(kit).filter((name) => /^mount[A-Z]/.test(name));
    assert.ok(mounts.length >= 4);
    for (const name of mounts) assert.match(shown, new RegExp(`^ {4}[a-z-]+:  ${name}\\(element, `, 'm'), `${id} shows ${name}`);
    for (const type of Object.keys(kit.KIT_RENDERERS ?? {})) assert.match(shown, new RegExp(`^ {4}${type}:  `, 'm'), `${id} shows the registry name ${type}`);
    for (const part of item.parts) {
      assert.ok(existsSync(join(ROOT, part.module)), part.module);
      assert.match(read(part.module), /^\/\*\*/, `${part.module} begins with the comment that describes the input`);
      if (part.mount) assert.ok(part.example, `${id}: ${part.name} has an example input`);
    }
  }
  const dashboard = run(ITEMS, 'kit-dashboard').stdout;
  assert.match(dashboard, /^ {4}toggle:  mountToggle\(element, input, \{ onSelect \}\)  \| controls\.mjs \| EXAMPLE_TOGGLE$/m);
  assert.match(dashboard, /mountFilterPanel\(element, input, \{ onChange, onApply, onClose \}\)/);
  assert.match(dashboard, /mountReportShell\(element, input, \{ onNavigate, onAction, onSelect, onFilterChange, onFilter \}\)/);
  assert.match(run(ITEMS, 'kit-charts').stdout, /mountSparkline\(element, data, options\)  \| spark\.mjs \| EXAMPLE_SPARKLINE\.data, EXAMPLE_SPARKLINE\.options/);
});

test('an export carries the live pages its documents link to; other links lead into the library, not to a missing file', { skip }, () => withFolder((folder) => {
  const ids = index.items.filter((i) => i.exportable).map((i) => i.id);
  const done = run('scripts/export_component.py', '--id', ids.join(','), '--out', folder);
  assert.equal(done.status, 0, done.stderr);
  const root = join(folder, 'design-reference-library');
  const manifest = JSON.parse(readFileSync(join(root, 'MANIFEST.json'), 'utf8'));
  const files = new Set(manifest.files.map((f) => f.path));
  const broken = [];
  for (const file of [...files].filter((f) => f.endsWith('.md') && f.startsWith('components/'))) {
    for (const [, link] of readFileSync(join(root, file), 'utf8').matchAll(/\]\(([^)\s#]+)(?:#[^)]*)?\)/g)) {
      if (/^[a-z]+:/.test(link)) continue;
      const target = posix.normalize(posix.join(posix.dirname(file), link));
      // The library's own records, tests and tools are not exported, and the specimen shows all three design systems.
      if (/^(docs|catalog|scripts|tests)\/|^components\/tests\//.test(target) || target.endsWith('design-systems/specimen.html')) continue;
      if (!existsSync(join(root, target))) broken.push(`${file} -> ${link}`);
    }
  }
  assert.deepEqual(broken, []);
  const kit = manifest.items.find((i) => i.id === 'kit-dashboard');
  assert.deepEqual(kit.pages, ['components/kit/dashboard/examples/ferry-dashboard.html', 'components/kit/dashboard/examples/items.html']);
  assert.ok(files.has('components/kit/charts/examples/gallery.html'));
  // Everything those pages load is in the copy as well (the export refuses a page with a missing module; look at one link by hand).
  for (const page of manifest.items.flatMap((i) => i.pages)) {
    const html = readFileSync(join(root, page), 'utf8');
    for (const [, url] of html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="([^":]+)"/g)) assert.ok(files.has(posix.normalize(posix.join(posix.dirname(page), url))), `${page} -> ${url}`);
  }
  const shown = spawnSync(python, [join(root, ITEMS), 'kit-dashboard'], { encoding: 'utf8', cwd: folder }).stdout;
  assert.match(shown, /^ {4}toggle:  mountToggle\(element, input, \{ onSelect \}\)/m, 'the calls are printed from the copy too');
  assert.match(shown, /^  open: +components\/kit\/dashboard\/examples\/items\.html /m);
}));

test('a flattened export keeps the skill at its own path', { skip }, () => withFolder((folder) => {
  const exported = run('scripts/export_component.py', '--id', 'city-radar', '--out', folder, '--flatten');
  assert.equal(exported.status, 0, exported.stderr);
  const root = join(folder, 'design-reference-library');
  assert.ok(existsSync(join(root, SKILL, 'SKILL.md')));
  assert.ok(existsSync(join(root, 'city-radar', 'city-radar.mjs')), 'the item itself is flattened');
  const one = spawnSync(python, [join(root, ITEMS), 'city-radar'], { encoding: 'utf8', cwd: folder });
  assert.match(one.stdout, /module: +city-radar\/city-radar\.mjs/);
}));

test('the block for AGENTS.md names real paths in both cases and is linked from the guide and the README', { skip }, () => withFolder((folder) => {
  const text = read('docs/AGENTS_SNIPPET.md');
  const block = (name) => new RegExp(`<!-- snippet:begin ${name} -->\\n\`\`\`markdown\\n([\\s\\S]*?)\\n\`\`\`\\n<!-- snippet:end ${name} -->`).exec(text)?.[1];
  const checkout = block('checkout');
  const copy = block('export');
  assert.ok(checkout && copy, 'both blocks are present');
  for (const body of [checkout, copy]) {
    assert.ok(body.split('\n').length <= 12, 'the block is short');
    assert.match(body, /Do not improvise a look/);
    assert.match(body, /The three commands:\n  1\. .*\n  2\. .*\n  3\. /);
    for (const word of ['library_items.py', 'check_consumer_page.py', 'check_consumer_report.py', 'SKILL.md', 'NOTICE.md']) assert.ok(body.includes(word), word);
    assert.doesNotMatch(body, /[A-Za-z]:[\\/]|\/Users\/|\/home\//, 'no private path');
  }
  const paths = [...checkout.matchAll(/<LIB>\/([\w./-]+\.\w+)/g)].map((m) => m[1]);
  assert.ok(paths.length >= 5);
  for (const path of paths) assert.ok(existsSync(join(ROOT, path)), `<LIB>/${path}`);
  assert.equal(run('scripts/export_component.py', '--id', 'city-yoy-pill', '--out', folder).status, 0);
  const copied = [...copy.matchAll(/<vendor>\/design-reference-library\/([\w./-]+\.\w+)/g)].map((m) => m[1]);
  assert.ok(copied.length >= 5);
  for (const path of copied) assert.ok(existsSync(join(folder, 'design-reference-library', path)), `<vendor>/design-reference-library/${path}`);
  assert.ok(!copy.includes('export_component.py'), 'a project with only a copy has no export tool');
  for (const doc of ['docs/USING_THIS_LIBRARY.md', 'README.md']) {
    assert.ok(read(doc).includes('AGENTS_SNIPPET.md'), `${doc} links the block`);
    assert.ok(read(doc).includes(`${SKILL}/SKILL.md`), `${doc} links the skill`);
  }
}));
