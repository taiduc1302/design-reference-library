// The consumer skill: its layout, the report check, the page check's refusals, the item list and what an export carries.
// No browser is started here; the page check has its own browser self-test (check_consumer_page.py --self-test).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync, readdirSync, unlinkSync } from 'node:fs';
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

/** An answer of its own for every point, as a careful agent would write it. */
const ANSWERS = {
  'state-loading': 'delayed routes.json by 3 s: the panel showed "Loading crossings"',
  'state-empty': 'empty route list: "No routes this week"; a missing value: "not reported"',
  'state-error': 'sent onTime as text: the panel showed "Crossings cannot be shown"',
  'state-long-text': 'route "Saint Aurelia Outer Harbour Night Service" with 1,284,310 at 390 and 320 px: wraps to two lines',
  'keyboard-focus': 'focus-visible PASS: every control that Tab reached looks different; the order goes from the period to the table',
  'narrow-width': 'overflow-390 PASS and overflow-320 PASS; the table wraps in the picture',
  contrast: 'contrast PASS: 41 runs of text; there is no canvas on the page',
  'real-data': 'placeholders PASS; "1,284" = routes[0].crossings, "96.2 %" = routes[0].onTime, "Tidewater" = routes[0].name',
  'licence-notices': 'the attribution text is in THIRD_PARTY.md, --export ran with the copy',
  'no-network': 'external-requests PASS: 12 requests, all to localhost',
  'text-alternatives': 'text-alternatives PASS; the chart name says "Crossings fell in week 14"',
  'reduced-motion': 'reduced-motion PASS: no animation is running',
  'console-errors': 'console-errors PASS: no error in 6 loads',
};
const LICENCE_OPEN = { 'licence-notices': ['NOT_RUN', 'there is no exported copy in this test'] };

/** A filled-in report; `change` edits the rows ({ id: [result, how] | null }) and `build` the heading lines. */
function report({ change = {}, build = {}, stays = 'nothing', notDone = 'A screen reader and Safari were not tried.', extraRows = [] } = {}) {
  const lines = { 'Page checked': 'http://localhost:8000/report.html', 'Library items used': 'city-radar', 'Library commit': 'abcdef1234567', Date: '2026-12-25',
    'Browser and system': 'Chromium 151 on Windows 11', ...build };
  const rows = Object.fromEntries(POINTS.map((id) => [id, ['PASS', ANSWERS[id]]]));
  Object.assign(rows, change);
  return ['# Consumer report', '', '## Build', '', ...Object.entries(lines).filter(([, v]) => v !== null).map(([k, v]) => `- ${k}: ${v}`), '', '## Points', '',
    '| Point | What must be true | Result | How it was checked |', '|---|---|---|---|',
    ...Object.entries(rows).filter(([, v]) => v !== null).map(([id, [result, how]]) => `| \`${id}\` | text | ${result} | ${how} |`), ...extraRows,
    '', '## FAIL points that stay', '', stays, '', ...(notDone === null ? [] : ['## Not done, and why', '', notDone]), ''].join('\n');
}

const sha = (data) => createHash('sha256').update(data).digest('hex');
const CHECKS = ['load', 'viewport-meta', 'overflow-1440', 'overflow-390', 'overflow-320', 'keyboard-reach', 'focus-order', 'focus-visible', 'external-requests',
  'console-errors', 'contrast', 'text-alternatives', 'placeholders', 'reduced-motion'];
/** The sum that check_consumer_page.py writes and check_consumer_report.py compares (a third copy, so that a change of the format is noticed). */
const digestOf = (data) => sha([String(data.checked_on), String(data.browser), ...data.targets.flatMap((t) => [`target ${t.target} ${t.url}`,
  ...t.checks.map((c) => `${c.id} ${c.result} ${c.detail}`), ...t.files.map((f) => `${f.path} ${f.sha256}`)])].join('\n'));

/** A --json file of the page check: everything PASS except `checks` ({ id: [result, detail, items] | null }). */
function pageResults(folder, { checks = {}, files = [], target = {}, edit = null, ...top } = {}) {
  const all = CHECKS.filter((id) => checks[id] !== null).map((id) => {
    const [result, detail, items] = checks[id] ?? ['PASS', 'measured'];
    return { id, result, detail, ...(items ? { items } : {}) };
  });
  const data = { tool: 'check_consumer_page', version: 2, checked_on: '2026-12-25', browser: 'Chromium 151.0.7922.34', options: {}, ...top,
    targets: [{ target: 'report.html', url: 'http://localhost:8000/report.html', library_styles: true, ...target, checks: all, files }] };
  data.digest = digestOf(data);
  edit?.(data);
  const file = join(folder, `page-${Math.random().toString(36).slice(2)}.json`);
  writeFileSync(file, JSON.stringify(data));
  return file;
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
  for (const step of ['library_items.py', 'export_component.py', 'check_consumer_page.py', 'check_consumer_report.py', 'USAGE.md', 'DESIGN-', 'NOTICE.md', 'NOT_RUN', 'build_document_pdf.py --input']) {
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
  assert.match(empty.stdout, /^PROBLEM: "## FAIL points that stay" is not answered/m);
  assert.match(empty.stdout, /^REFUSED: new\.md: 33 problem\(s\)/m);
}));

test('a report ends in one of three ways: all PASS, open points that are named, or a FAIL that has no decision', { skip }, () => withFolder((folder) => {
  const open = checkReport(folder, report({ change: LICENCE_OPEN }), '--page-results', pageResults(folder));
  assert.equal(open.status, 4, `NOT_RUN is not a pass:\n${open.stdout}${open.stderr}`);
  assert.match(open.stdout, /^NOT_RUN +licence-notices: there is no exported copy/m);
  assert.match(open.stdout, /^COMPLETE_WITH_OPEN_POINTS: report\.md: 13 points: PASS 12, FAIL 0, NOT_RUN 1\. This is not a pass/m);

  // The item draws a label too faint: the point stays FAIL, and the report still comes to an end.
  const detail = '1 text colour(s) below the limit: 2.85:1 (needs 4.5): span.crd-axis "week 14" [inside a library item]';
  const measured = pageResults(folder, { checks: { contrast: ['FAIL', detail, ['2.85:1 (needs 4.5): span.crd-axis "week 14" [inside a library item]']] } });
  const failing = { ...LICENCE_OPEN, contrast: ['FAIL', 'axis label "week 14" is 2.85:1 on white, needs 4.5'] };
  const undecided = checkReport(folder, report({ change: failing }), '--page-results', measured);
  assert.equal(undecided.status, 1, undecided.stdout);
  assert.match(undecided.stdout, /^COMPLETE_WITH_FAILURES: .*PASS 11, FAIL 1, NOT_RUN 1\. Repair contrast and check again/m);
  const stays = '- contrast: item city-radar; cause: the axis label #999999 of the author is 2.85:1 on white; decision: kept for this draft, the page owner has to accept it';
  const json = join(folder, 'out.json');
  const decided = checkReport(folder, report({ change: failing, stays }), '--page-results', measured, '--json', json);
  assert.equal(decided.status, 4, decided.stdout + decided.stderr);
  assert.match(decided.stdout, /^FAIL +contrast: axis label/m);
  assert.match(decided.stdout, /stays: item city-radar; cause: the axis label #999999.*; decision: kept for this draft/);
  assert.match(decided.stdout, /^COMPLETE_WITH_OPEN_POINTS: .*FAIL 1/m);
  const out = JSON.parse(readFileSync(json, 'utf8'));
  assert.equal(out.outcome, 'COMPLETE_WITH_OPEN_POINTS');
  assert.equal(out.exit_code, 4);
  assert.deepEqual(out.points.map((p) => p.id), POINTS);
  assert.equal(out.points.find((p) => p.id === 'contrast').stays.item, 'city-radar');

  const refused = (options, pattern, results = measured) => {
    const done = checkReport(folder, report(options), ...(results ? ['--page-results', results] : []));
    assert.equal(done.status, 2, `expected a refusal for ${pattern}:\n${done.stdout}`);
    assert.match(done.stdout, pattern);
  };
  refused({ change: failing, stays: '- contrast: item kit-charts; cause: the axis label is 2.85:1 on white; decision: kept, the page owner accepts it' }, /names the item kit-charts, which is not in "Library items used"/);
  refused({ change: failing, stays: '- contrast: item city-radar; cause: source colour; decision: kept, the page owner accepts it' }, /the cause in "FAIL points that stay" is too short/);
  refused({ change: failing, stays: '- contrast: item city-radar; cause: the axis label is 2.85:1 on white; decision: accepted' }, /the decision in "FAIL points that stay" is too short/);
  refused({ change: failing, stays: 'contrast stays because of the library' }, /takes lines of the form/);
  refused({ change: LICENCE_OPEN, stays }, /contrast: listed in "FAIL points that stay", but its result is PASS/, pageResults(folder));
  refused({ change: failing, stays }, /a measured FAIL can stay only with its measurement/, null);
  // What is wrong on the page itself is repaired, not accepted.
  refused({ change: failing, stays }, /1 measured failure\(s\) are not inside a library item, they are your page's own/,
    pageResults(folder, { checks: { contrast: ['FAIL', '2 text colour(s)', ['2.85:1: span "week 14" [inside a library item]', '1.92:1: p.note "Source"']] } }));
  refused({ change: { ...LICENCE_OPEN, 'no-network': ['FAIL', 'chart.js is loaded from a CDN on this page'] },
    stays: '- no-network: item city-radar; cause: it loads chart.js from a CDN; decision: kept, the page owner accepts it' }, /this FAIL cannot come from a library item; repair it/,
  pageResults(folder, { checks: { 'external-requests': ['FAIL', 'cdn.example.invalid'] } }));
}));

test('a report with a missing, doubled, unknown or unanswered point is refused', { skip }, () => withFolder((folder) => {
  const measured = pageResults(folder);
  const refused = (text, pattern) => {
    const done = checkReport(folder, text, '--page-results', measured);
    assert.equal(done.status, 2, `expected a refusal for ${pattern}:\n${done.stdout}${done.stderr}`);
    assert.match(done.stdout + done.stderr, pattern);
  };
  const draft = ({ change = {}, ...rest } = {}) => report({ change: { ...LICENCE_OPEN, ...change }, ...rest });
  assert.equal(checkReport(folder, draft(), '--page-results', measured).status, 4, 'the draft itself is complete');
  // An answer may name a tag: only the hints of the empty report count as unanswered.
  assert.equal(checkReport(folder, draft({ change: { 'text-alternatives': ['PASS', 'the <svg> has role img and a <title> that states the finding'] } }), '--page-results', measured).status, 4);
  refused(draft({ change: { contrast: null } }), /^PROBLEM: contrast: the point has no row$/m);
  refused(draft({ extraRows: ['| `contrast` | text | PASS | measured again with another tool, same result |'] }), /^PROBLEM: contrast: the point has two rows/m);
  refused(draft({ extraRows: ['| `looks-nice` | text | PASS | the page looks nice to me |'] }), /^PROBLEM: looks-nice: not a point of this report/m);
  refused(draft({ change: { contrast: ['', 'measured with the page check, all fine'] } }), /^PROBLEM: contrast: no result \(found nothing\)/m);
  refused(draft({ change: { contrast: ['OK', 'measured with the page check, all fine'] } }), /^PROBLEM: contrast: no result \(found "OK"\)/m);
  refused(draft({ change: { contrast: ['PASS / FAIL', 'measured with the page check, all fine'] } }), /^PROBLEM: contrast: no result/m);
  refused(draft({ change: { contrast: ['NOT_APPLICABLE', 'the page has no text at all on it'] } }), /^PROBLEM: contrast: no result \(found "NOT_APPLICABLE"\)/m);
  refused(draft({ change: { contrast: ['PASS', ''] } }), /^PROBLEM: contrast: "How it was checked" is empty$/m);
  refused(draft({ change: { contrast: ['PASS', 'looks good'] } }), /^PROBLEM: contrast: "How it was checked" says only "looks good"$/m);
  refused(draft({ change: { contrast: ['PASS', 'checked it'] } }), /^PROBLEM: contrast: "How it was checked" is too short/m);
  refused(draft({ change: { contrast: ['NOT_RUN', 'n/a'] } }), /^PROBLEM: contrast: "How it was checked" says only "n\/a"$/m);
  refused(draft({ change: { contrast: ['PASS', 'a | b in the cell that is not escaped here'] } }), /a point row has 4 cells/);
  refused(draft({ build: { Date: '25 December' } }), /^PROBLEM: Build: "Date" must be YYYY-MM-DD/m);
  refused(draft({ build: { 'Library commit': null } }), /^PROBLEM: Build: the line "- Library commit: \.\.\." is missing$/m);
  refused(draft({ build: { 'Page checked': '' } }), /^PROBLEM: Build: "Page checked" is empty$/m);
  refused(draft({ notDone: null }), /^PROBLEM: the section "## Not done, and why" is missing/m);
  refused('# Notes\n\nEverything passed.\n', /no "## Build" lines and no "## Points" table found/);
  assert.equal(run(REPORT, join(folder, 'nowhere.md')).status, 2);
  assert.equal(run(REPORT).status, 2);
}));

test('a PASS without evidence is refused: no measurement, a copied answer, the hint repeated, a state without its words', { skip }, () => withFolder((folder) => {
  const bare = checkReport(folder, report());
  assert.equal(bare.status, 2, 'all PASS and nothing measured');
  for (const id of ['keyboard-focus', 'narrow-width', 'contrast', 'real-data', 'no-network', 'text-alternatives', 'reduced-motion', 'console-errors']) {
    assert.match(bare.stdout, new RegExp(`^PROBLEM: ${id}: PASS needs the measurement`, 'm'));
  }
  assert.match(bare.stdout, /^PROBLEM: licence-notices: PASS needs --export/m);
  const measured = pageResults(folder);
  const refused = (change, pattern) => {
    const done = checkReport(folder, report({ change: { ...LICENCE_OPEN, ...change } }), '--page-results', measured);
    assert.equal(done.status, 2, `expected a refusal for ${pattern}:\n${done.stdout}`);
    assert.match(done.stdout, pattern);
  };
  const copied = Object.fromEntries(POINTS.map((id) => [id, ['PASS', `check_consumer_page.py printed PASS for ${id}; picture looked at`]]));
  refused(copied, /^PROBLEM: narrow-width: "How it was checked" is the answer of \S+ again/m);
  refused({ 'keyboard-focus': ['PASS', 'check_consumer_page.py: keyboard-reach, focus-order, focus-visible'] }, /^PROBLEM: keyboard-focus: "How it was checked" repeats the hint/m);
  refused({ 'state-empty': ['PASS', 'feed an empty list and a missing value; quote what was on screen for each'] }, /^PROBLEM: state-empty: "How it was checked" repeats the hint/m);
  refused({ 'state-error': ['PASS', 'a failed request gives a readable message on the page'] }, /^PROBLEM: state-error: PASS needs the words or the label that were on screen/m);
  refused({ contrast: ['PASS', 'cannot occur: the page has no text on it'] }, /^PROBLEM: contrast: "cannot occur" answers only the four states/m);
  refused({ 'real-data': ['PASS', 'compared the page with the data source and all values agree'] }, /^PROBLEM: real-data: PASS needs the three values/m);
  // A state that this page cannot have is an answer, when it says why.
  const honest = checkReport(folder, report({ change: { ...LICENCE_OPEN, 'state-loading': ['PASS', 'cannot occur: the figures are written into the page by the build'] } }), '--page-results', measured);
  assert.equal(honest.status, 4, honest.stdout);
}));

test('a report cannot say PASS where the page check measured FAIL or nothing', { skip }, () => withFolder((folder) => {
  const measured = pageResults(folder, { checks: { 'overflow-320': ['FAIL', 'the page is 40 px wider than 320 px: table.wide'], 'focus-visible': ['FAIL', '1 control(s) look the same'],
    contrast: ['NOT_RUN', 'the page holds a frame'], 'reduced-motion': null } });
  const contradicted = checkReport(folder, report({ change: LICENCE_OPEN }), '--page-results', measured);
  assert.equal(contradicted.status, 2);
  assert.match(contradicted.stdout, /^PROBLEM: narrow-width: the report says PASS, but check_consumer_page\.py measured FAIL for overflow-320 \(report\.html: the page is 40 px wider/m);
  assert.match(contradicted.stdout, /^PROBLEM: keyboard-focus: the report says PASS, but check_consumer_page\.py measured FAIL for focus-visible/m);
  assert.match(contradicted.stdout, /^PROBLEM: contrast: the report says PASS, but check_consumer_page\.py did not measure contrast/m);
  assert.match(contradicted.stdout, /^PROBLEM: reduced-motion: the report says PASS, but check_consumer_page\.py did not measure reduced-motion/m);
  assert.doesNotMatch(contradicted.stdout, /PROBLEM: (real-data|console-errors)/);
  const change = { ...LICENCE_OPEN, 'narrow-width': ['FAIL', 'overflow-320 FAIL: table.wide is 40 px too wide at 320 px'], contrast: ['NOT_RUN', 'the page holds a frame that was not checked'],
    'reduced-motion': ['NOT_RUN', 'the check is missing in the results of the page'] };
  const hidden = checkReport(folder, report({ change: { ...change, 'keyboard-focus': ['NOT_RUN', 'there was no time to look at this'] } }), '--page-results', measured);
  assert.match(hidden.stdout, /^PROBLEM: keyboard-focus: the report says NOT_RUN, but check_consumer_page\.py measured FAIL for focus-visible/m);
  const honest = checkReport(folder, report({ change: { ...change, 'keyboard-focus': ['FAIL', 'focus-visible FAIL: the Close button has no focus mark'] } }), '--page-results', measured);
  assert.equal(honest.status, 1, honest.stdout);
  // The wide view belongs to the same point.
  const wide = checkReport(folder, report({ change: LICENCE_OPEN }), '--page-results', pageResults(folder, { checks: { 'overflow-1440': ['FAIL', 'the page is 30 px wider than 1440 px'] } }));
  assert.match(wide.stdout, /^PROBLEM: narrow-width: the report says PASS, but check_consumer_page\.py measured FAIL for overflow-1440/m);
  // Two pages: a FAIL on either one counts.
  const second = pageResults(folder, { checks: { 'console-errors': ['FAIL', '1: HTTP 404 /data.json'] } });
  const two = checkReport(folder, report({ change: LICENCE_OPEN }), '--page-results', pageResults(folder), '--page-results', second);
  assert.match(two.stdout, /^PROBLEM: console-errors: the report says PASS/m);
}));

test('page results of another page, of an older state or changed by hand are refused', { skip }, () => withFolder((folder) => {
  const give = (results, options = {}, cwd = folder) => {
    const file = join(folder, 'report.md');
    writeFileSync(file, report({ change: LICENCE_OPEN, ...options }));
    return spawnSync(python, [join(ROOT, REPORT), file, '--page-results', results], { encoding: 'utf8', cwd });
  };
  const refused = (results, pattern, options) => {
    const done = give(results, options);
    assert.equal(done.status, 2, `expected a refusal for ${pattern}:\n${done.stdout}${done.stderr}`);
    assert.match(done.stdout + done.stderr, pattern);
  };
  refused(pageResults(folder, { target: { target: 'demo.html', url: 'http://localhost:8000/demo.html' } }), /"Page checked" is http:\/\/localhost:8000\/report\.html, but .* was measured on http:\/\/localhost:8000\/demo\.html: that is evidence for another page/);
  refused(pageResults(folder), /no page results for http:\/\/localhost:8000\/other\.html/, { build: { 'Page checked': 'http://localhost:8000/report.html, http://localhost:8000/other.html' } });
  // The same page under another name is the same page: a file served by the check, a folder with its index.html.
  assert.equal(give(pageResults(folder, { target: { target: 'app/report.html', url: 'http://127.0.0.1:50123/app/report.html' } }), { build: { 'Page checked': 'app/report.html' } }).status, 4);
  assert.equal(give(pageResults(folder, { target: { target: 'http://localhost:8000/app/', url: 'http://localhost:8000/app/' } }), { build: { 'Page checked': 'http://localhost:8000/app/index.html' } }).status, 4);

  refused(pageResults(folder, { edit: (data) => { data.targets[0].checks[3].result = 'PASS'; data.targets[0].checks[3].detail = 'fits'; } }), /the results were changed after the page check wrote them/);
  refused(pageResults(folder, { edit: (data) => { delete data.digest; } }), /written by an older check_consumer_page\.py/);
  refused(pageResults(folder, { checked_on: '2026-12-26' }), /"Date" is 2026-12-25, before .* was written \(2026-12-26\)/);
  refused(pageResults(folder, { browser: 'Chromium 149.0.1' }), /"Browser and system" is "Chromium 151 on Windows 11", .* was measured with Chromium 149/);
  refused(pageResults(folder, { options: { allow_fixture_data: true } }), /real-data: the report says PASS, but the page check ran with --allow-fixture-data/);
  refused(pageResults(folder, { options: { allow_origin: ['https://cdn.example.invalid'] } }), /no-network: the report says PASS, but the page check was told to allow https:\/\/cdn\.example\.invalid/);
  assert.equal(give(pageResults(folder, { options: { allow_origin: ['http://127.0.0.1:9000'] } })).status, 4, 'another port of this machine is local');

  // The page was edited after it was measured.
  mkdirSync(join(folder, 'app'));
  writeFileSync(join(folder, 'app', 'page.css'), 'p { color: #333; }');
  const results = pageResults(folder, { files: [{ path: '/app/page.css', sha256: sha('p { color: #333; }'), local: 'app/page.css' }] });
  assert.equal(give(results).status, 4);
  writeFileSync(join(folder, 'app', 'page.css'), 'p { color: #bbb; }');
  refused(results, /is older than the page: app\/page\.css changed after the page check; run it again/);

  const other = join(folder, 'other.json');
  writeFileSync(other, JSON.stringify({ some: 'file' }));
  refused(other, /not the --json output of check_consumer_page\.py/);
}));

test('a finding is said to be inside a library item only on markup of the library', async () => {
  // The browser runs the same lines in --self-test ("owner page"); here they get a page made of plain objects.
  const lines = /(?:  \/\/ The first class of every selector[\s\S]*?)?  \/\/ Is the element inside markup[\s\S]*?(?=  w\.where = )/.exec(read(PAGE))[0];
  const page = (styleSheets) => {
    const w = { up: (el) => el.parent };
    const document = { styleSheets, body: {}, documentElement: {} };
    new Function('w', 'document', lines)(w, document);
    return w;
  };
  const el = (classes, parent, ...attributes) => ({ classList: classes, attributes: attributes.map((name) => ({ name })), parent });
  const sheet = (href, ...selectors) => ({ href, cssRules: selectors.map((selectorText) => ({ selectorText })) });
  const kit = page([sheet('http://localhost/design-reference-library/components/kit/x/kit-x.css', "[data-theme='dark'] .kx", '.kx, .kx-card', '.kx .is-active', '.kx__a:is(.is-on, .is-off):hover')]);
  const wrapper = el(['app'], null, 'data-theme');
  assert.equal(kit.fromLibrary(el(['own'], wrapper)), false, 'data-theme on a wrapper of the page');
  assert.equal(kit.fromLibrary(el(['is-active'], wrapper)), false, 'a state class of the page');
  assert.equal(kit.fromLibrary(el(['is-off'], wrapper)), false);
  assert.equal(kit.fromLibrary(el([], el(['kx'], wrapper))), true);
  assert.equal(kit.fromLibrary(el(['kx-card'], wrapper)), true);
  // A chart in the neutral look has no stylesheet: its rules are in the drawing or in the head of the page.
  const { PLAIN_CSS } = await import(pathToFileURL(join(ROOT, 'components/kit/charts/plain-css.mjs')).href);
  assert.match(PLAIN_CSS, /^\.kc--plain\{/, 'the rules of the neutral look begin with .kc--plain');
  const plain = page([sheet(null, 'body', '.own'), sheet(null, '.kc--plain', '.kcx text')]);
  assert.equal(plain.fromLibrary(el(['kcx'], wrapper)), true);
  assert.equal(plain.fromLibrary(el(['own'], wrapper)), false);
  assert.equal(page([sheet(null, 'body', '.own')]).libraryNames, null, 'a page without the library');
});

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
  const fixtures = ['components/fidelity', 'components/kit', 'components/concepts', 'recipes'].flatMap(walk).filter((f) => /\.(mjs|json|html)$/.test(f)).map((f) => readFileSync(join(ROOT, f), 'utf8')).join('\n');
  assert.ok(markers.length >= 4);
  for (const marker of markers) assert.ok(fixtures.includes(marker), `fixture name ${marker} no longer occurs in the library`);
  // The report check knows every check id the page check can print.
  const reportSource = read(REPORT);
  for (const [, id] of source.matchAll(/^  ([a-z-]+(?:-<width>)?) {2,}\S/gm)) {
    if (id === 'load') continue;
    const stem = id.replace('<width>', '390');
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
  writeFileSync(join(folder, 'THIRD_PARTY.md'), readFileSync(join(root, 'NOTICE.md'), 'utf8'));
  const css = 'components/fidelity/design-systems/city.css';
  const loaded = (digest) => pageResults(folder, { files: [{ path: `/vendor/design-reference-library/${css}`, sha256: digest }] });
  const measured = loaded(manifest.files.find((f) => f.path === css).sha256);
  const withCopy = (options, results = measured) => checkReport(folder, report(options), '--export', folder, '--page-results', results);
  const complete = withCopy({ build: base });
  assert.equal(complete.status, 0, complete.stdout + complete.stderr);
  assert.match(complete.stdout, /^COMPLETE: report\.md: 13 points: PASS 13, FAIL 0, NOT_RUN 0$/m);
  assert.match(withCopy({ build: base }, loaded('0'.repeat(64))).stdout, /the page loaded library files that are not the ones of this export: components\/fidelity\/design-systems\/city\.css/);
  const nowhere = withCopy({ build: base, change: { 'licence-notices': ['PASS', 'the attribution text is in the footer of the page'] } });
  assert.match(nowhere.stdout, /^PROBLEM: licence-notices: the report says PASS, but names no file of the project/m);
  const inCopy = withCopy({ build: base, change: { 'licence-notices': ['PASS', 'the attribution text is in design-reference-library/NOTICE.md'] } });
  assert.match(inCopy.stdout, /^PROBLEM: licence-notices: the report says PASS, but names no file of the project/m, 'the copy itself is not the notices of the project');
  // A file that only names the library, and the text of an older export, are not the notices either.
  writeFileSync(join(folder, 'app.html'), '<link rel="stylesheet" href="vendor/design-reference-library/x.css"> Look from design-reference-library');
  const mention = withCopy({ build: base, change: { 'licence-notices': ['PASS', 'the attribution text is in app.html'] } });
  assert.match(mention.stdout, /^PROBLEM: licence-notices: the report says PASS, but names no file of the project/m);
  const text = readFileSync(join(root, 'NOTICE.md'), 'utf8').split('```')[1];
  writeFileSync(join(folder, 'OLD.md'), text.replaceAll(manifest.library.commit, 'f'.repeat(40)));
  const old = withCopy({ build: base, change: { 'licence-notices': ['PASS', 'the attribution text is in OLD.md'] } });
  assert.match(old.stdout, new RegExp(`^PROBLEM: licence-notices: .*OLD\\.md does not hold the whole attribution text of this export: it lacks "commit ${manifest.library.commit}"`, 'm'));
  writeFileSync(join(folder, 'PASTED.md'), text);
  assert.equal(withCopy({ build: base, change: { 'licence-notices': ['PASS', 'the attribution text is in PASTED.md'] } }).status, 0);
  assert.match(withCopy({ build: { ...base, 'Library items used': 'city-radar, kit-charts' } }).stdout, /^PROBLEM: Build: "Library items used" names kit-charts, not in the export/m);
  assert.match(withCopy({ build: { ...base, 'Library commit': '0000000aaaa' } }).stdout, /^PROBLEM: Build: "Library commit" is 0000000aaaa, the export was made from/m);
  const short = withCopy({ build: { ...base, 'Library commit': `${commit.slice(0, 4)} (from MANIFEST.json)` } });
  assert.match(short.stdout, /^PROBLEM: Build: "Library commit" is [0-9a-f]{4}, .*at least 7 characters/m);
  assert.equal(withCopy({ build: { ...base, 'Library commit': `${commit} (from MANIFEST.json)` } }).status, 0);
  unlinkSync(join(root, manifest.licences[0].file));
  const gone = withCopy({ build: base });
  assert.equal(gone.status, 2);
  assert.match(gone.stdout, /^PROBLEM: licence-notices: the report says PASS, but in .*is missing/m);
  const said = withCopy({ build: base, change: { 'licence-notices': ['FAIL', 'one licence file of the export was deleted by mistake'] } });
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
    'onboarding tour': ['kit-tour', 'city-tutorial'],
    'story with captions': ['assisted-report'],
    'brand colours and fonts': ['design-system-pbi-theme'],
    'donut chart': ['kit-charts', 'peaches-test-donut'],
    'stacked bar chart': ['kit-charts'],
    'gantt chart': ['kit-schedule'],
    'timeline of events': ['kit-dashboard'],
    'slides': ['kit-deck'],
    'pdf report': ['kit-print'],
    'command palette': ['kit-overlays'],
    'contact form': ['kit-forms'],
    'price calculator': ['kit-forms'],
    'landing page': ['kit-site'],
    'photo gallery': ['kit-site'],
    'flow chart': ['kit-diagram'],
    'map with places': ['kit-map'],
    'loading skeleton': ['kit-skeleton'],
    'read a csv file': ['kit-data'],
  };
  for (const [need, first] of Object.entries(NEEDS)) {
    const { ids, text } = ranked(need);
    assert.deepEqual(ids.slice(0, first.length), first, `--need "${need}":\n${text}`);
  }
  // A word that a kit's "not for" names takes the kit's place in front away, and the output says so.
  const radar = ranked('radar matrix chart');
  assert.notEqual(radar.ids[0], 'kit-charts');
  assert.match(radar.text, /^kit-charts [^\n]*\n(?: {4}[^\n]*\n)*? {4}matches: [^\n]*ITS "NOT FOR" NAMES: [^\n]*matrix/m);
  assert.notEqual(ranked('table with a filter per column').ids[0], 'kit-charts', 'a column of a table is not a column chart');
  // Nothing in the library: the word "chart" alone brings no list of unrelated charts.
  const violin = ranked('violin chart');
  assert.deepEqual(violin.ids, []);
  assert.match(violin.text, /^no item is for: violin\. /m);
  // A whole page to start from is named beside the items, and its words count as served.
  const offers = ranked('compare suppliers');
  assert.match(offers.text, /^  comparison: Offers side by side\. /m);
  assert.doesNotMatch(offers.text, /no item is for/);
});

/** The output of the item list for many needs, from one Python process. */
function answers(needs, ...options) {
  const code = `
import io, json, runpy, sys
script, needs, options = sys.argv[1], json.loads(sys.argv[2]), sys.argv[3:]
main = runpy.run_path(script, run_name='library_items')['main']
real, out = sys.stdout, []
for need in needs:
    sys.stdout = io.TextIOWrapper(io.BytesIO(), encoding='utf-8')
    main([*options, '--need', need])
    out.append(sys.stdout.buffer.getvalue().decode('utf-8'))
sys.stdout = real
print(json.dumps(out))
`;
  const done = spawnSync(python, ['-c', code, join(ROOT, ITEMS), JSON.stringify(needs), ...options], { encoding: 'utf8', cwd: ROOT });
  assert.equal(done.status, 0, done.stderr);
  return JSON.parse(done.stdout).map((text) => ({ text, ids: [...text.matchAll(/^([a-z0-9-]+)  \(/gm)].map((m) => m[1]), recipes: [...text.matchAll(/^  ([a-z-]+): /gm)].map((m) => m[1]) }));
}

test('--need answers people who do not know the names of the parts', { skip }, () => {
  // need -> 'a' must come first, '~a' among the first three, 'page:a' offered as a whole page, '!page:a' not offered, '-word' said to be absent.
  const PLAIN = {
    'a graph that shows how our sales went up and down over the year': 'kit-charts', 'bar chart of revenue per region': 'kit-charts',
    'page with a chart, a table and figures from my csv file': '~kit-charts ~kit-dashboard', 'printed two-page report with a chart': 'kit-print ~kit-charts page:report',
    'report for the printer with a graph': 'kit-print ~kit-charts page:report', 'key figures at the top': '~kit-dashboard', 'big numbers at the top of the page': '~kit-dashboard',
    'work out what it costs': 'kit-forms page:calculator', 'something people can fill in': 'kit-forms', 'booking request with a date': 'kit-forms', 'questions and answers': 'kit-site',
    'where our shops are': 'kit-map', 'who does what and when': 'kit-schedule', 'plan with start and end dates': 'kit-schedule', 'steps of how an order is handled': '~kit-diagram',
    'box that pops up when you click': 'kit-overlays', 'one sheet to hand out at the meeting': 'kit-print', 'letter to a customer': 'kit-print', 'share of each product in a circle': 'kit-charts',
    'list of the ten best customers': 'kit-dashboard', 'table I can sort and search': 'kit-dashboard', 'presentation for the board': 'kit-deck page:talk', 'small arrows that say up or down': 'kit-charts',
    'how far along we are': '~kit-dashboard page:project-page', 'progress bar': 'kit-dashboard', 'error message for the reader': '~kit-dashboard ~kit-overlays', 'explain the screen to new staff': 'kit-tour',
    'menu on the left side': 'kit-dashboard', 'calendar with the busy days': 'kit-charts', 'this year against last year': 'kit-charts', 'budget against actual': 'kit-charts', 'where the money goes': '~kit-charts',
    'company website': 'kit-site page:public-site', 'compare three offers': 'page:comparison', 'wheel that turns while it loads': 'kit-skeleton', 'our own colours': '~design-system-pbi-theme',
    'history of our company year by year': '~kit-dashboard', 'line chart': 'kit-charts !page:calculator !page:comparison', 'long text to read': 'kit-site page:article', 'video player': '-video',
    'which statements are missing': 'page:document-calendar', 'invoices that are overdue': 'page:document-calendar', 'permits and their expiry dates': 'page:document-calendar',
    'sign up sheet for a course': 'kit-forms', 'visitors per month': 'kit-charts', 'buttons to switch between months': 'kit-dashboard', 'first steps for new users': 'kit-tour',
    'list of things somebody has to check': 'page:review-queue', 'review queue with evidence beside it': 'page:review-queue', 'quantities that need verification': 'page:review-queue',
    'approve quantities': 'page:review-queue', 'a list of invoices somebody has to approve': 'page:review-queue', 'to-do list with priorities': 'page:review-queue', 'a checklist': 'page:review-queue', 'differences between two bills': 'page:review-queue',
    'chart of the difference between budget and actual': 'kit-charts !page:review-queue', 'how a request is approved': 'kit-diagram !page:review-queue',
  };
  const wrong = answers(Object.keys(PLAIN)).flatMap(({ ids, recipes, text }, n) => {
    const [need, want] = Object.entries(PLAIN)[n];
    const holds = (w) => (w.startsWith('~') ? ids.slice(0, 3).includes(w.slice(1)) : w.startsWith('page:') ? recipes.includes(w.slice(5)) : w.startsWith('!page:') ? !recipes.includes(w.slice(6))
      : w.startsWith('-') ? new RegExp(`^no item is for: [^.]*${w.slice(1)}`, 'm').test(text) : ids[0] === w);
    return want.split(' ').filter((w) => !holds(w)).map((w) => `"${need}" wants ${w}: ${ids.slice(0, 3).join(', ') || 'no item'}; pages: ${recipes.join(', ') || 'none'}`);
  });
  assert.deepEqual(wrong, []);
  const [revenue] = answers(['bar chart of revenue per region']);
  assert.doesNotMatch(revenue.text, /no item is for/, 'what the chart shows is not asked of the library');
});

test('"csv" says where the numbers come from, unless an item is made for it', { skip }, () => withFolder((folder) => {
  assert.doesNotMatch(run(ITEMS, '--need', 'a table from a csv file').stdout, /not found here|no item is for/);
  assert.equal(run('scripts/export_component.py', '--id', 'kit-type,kit-icons', '--out', folder).status, 0);
  const manifest = join(folder, 'design-reference-library', 'MANIFEST.json');
  const data = JSON.parse(readFileSync(manifest, 'utf8'));
  data.items.find((i) => i.id === 'kit-type').tags = ['csv'];
  writeFileSync(manifest, JSON.stringify(data));
  const found = run(ITEMS, '--lib', folder, '--need', 'a csv file').stdout;
  assert.match(found, / 1 of 2 items.*\n+kit-type /);
  assert.match(found, /^ +matches: .*csv/m);
}));

test('a search without an answer does not claim that the library has nothing, least of all in an exported copy', { skip }, () => withFolder((folder) => {
  assert.equal(run('scripts/export_component.py', '--id', 'kit-print', '--out', folder).status, 0);
  const [copy] = answers(['tooltip'], '--lib', folder);
  assert.deepEqual(copy.ids, []);
  assert.match(copy.text, /this copy holds only the items exported into it, a checkout of the library has more/);
  const [checkout] = answers(['violin chart']);
  assert.match(checkout.text, /^no item is for: violin\. .*try another word for it and read the whole list/m);
  for (const { text } of [copy, checkout]) assert.doesNotMatch(text, /the library has nothing/);
}));

test('the example of every item and every recipe holds a name that the page check knows as fictional', async () => {
  const source = read(PAGE);
  const markers = JSON.parse(/FIXTURE_MARKERS = (\[[^\]]+\])/.exec(source)[1].replaceAll("'", '"'));
  assert.match(source, /if \(!options\.allowFixtureData\) for \(const marker of options\.fixtureMarkers\) if \(value\.includes\(marker\)\) add\([^\n]*'the name of '/, 'names for assistive technology are searched too');
  // These examples show figures or fixed copy without any name.
  const NAMELESS = ['city-peak-card', 'city-rank-card', 'city-yoy-pill', 'city-tutorial', 'peaches-test-donut', 'kit-icons', 'kit-skeleton'];
  const unknown = [];
  for (const item of index.items.filter((i) => i.primary?.fixture && i.primary.render && !NAMELESS.includes(i.id))) {
    const fixtures = await import(pathToFileURL(join(ROOT, item.primary.fixture_module)).href);
    const input = item.primary.fixture.split(/[.[\]]+/).filter(Boolean).reduce((value, key) => value[key], fixtures);
    const code = await import(pathToFileURL(join(ROOT, item.entrypoint)).href);
    const html = String(code[item.primary.render](...(item.primary.render_args ?? ['input']).map((a) => (a === 'input' ? input : a.value)))).replaceAll('&#39;', "'");
    if (!markers.some((marker) => html.includes(marker))) unknown.push(item.id);
  }
  for (const name of Object.keys(JSON.parse(read('recipes/recipes.json')))) if (!markers.some((marker) => read(`recipes/${name}/data.json`).includes(marker))) unknown.push(`recipe ${name}`);
  assert.deepEqual(unknown, []);
});

test('the item list says where the look of an item comes from, for every kit and in a copy without it', { skip }, () => withFolder((folder) => {
  const shown = (id, ...rest) => run(ITEMS, id, ...rest).stdout;
  for (const item of index.items.filter((i) => i.kind === 'kit' && i.css.length)) {
    const text = shown(item.id);
    if (item.design_system) {
      assert.match(text, new RegExp(`export ${item.design_system} together with it`), item.id);
      continue;
    }
    const sheet = /^  look: +the neutral one of the kits, .* are declared in (\S+); the font is Inter$/m.exec(text)?.[1];
    if (item.id === 'kit-icons') { assert.equal(sheet, undefined, `${item.id} has no properties of its own`); continue; }
    assert.ok(sheet, `${item.id}:\n${text}`);
    assert.match(read(sheet), /--k[a-z]+-[\w-]+:/, `${sheet} declares the properties`);
  }
  assert.equal(run('scripts/export_component.py', '--id', 'kit-dashboard', '--out', folder).status, 0);
  assert.match(shown('kit-dashboard', '--lib', folder), /^  look: +design system design-system-city \(not in this copy: export it from a checkout into the same folder\)$/m);
  assert.equal(run('scripts/export_component.py', '--id', 'design-system-city', '--out', folder).status, 0);
  const copied = shown('kit-dashboard', '--lib', folder);
  assert.match(copied, /^  look: +\S*DESIGN-city\.md /m);
  assert.doesNotMatch(copied, /together with it/, 'the tokens are in the copy already');
}));

test('what the item list says about a call is true for every kit: brackets, optional arguments, functions that are no part', { skip }, () => withFolder((folder) => {
  const shown = (id, ...rest) => run(ITEMS, id, ...rest).stdout;
  for (const item of index.items.filter((i) => i.kind === 'kit')) {
    const text = shown(item.id);
    for (const line of text.split('\n').filter((l) => /^ {4}[a-z-]+: {2}\w+\(/.test(l))) {
      const call = line.split('  ')[3] ?? line;
      for (const [open, close] of ['()', '{}']) assert.equal(call.split(open).length, call.split(close).length, `${item.id}: ${line}`);
    }
    assert.equal(/^  mount: /m.test(text), item.parts.some((p) => p.mount), `${item.id}: a mount line where something mounts`);
    const guide = read(item.usage_doc ?? item.source_doc);
    const also = /^  also: +(.*?)  functions of the same module; their calls are in (\S+)$/m.exec(text);
    assert.deepEqual(also?.[1].split(', ') ?? [], item.exports.function.filter((name) => !name.endsWith('Error') && new RegExp(`\\b${name}\\(`).test(guide)), item.id);
    if (also) assert.equal(also[2], item.usage_doc ?? item.source_doc);
  }
  // Without these lines the search answers "a dialog", "a tour" and "a loading state" with a kit whose call for it stays unsaid.
  assert.match(shown('kit-overlays'), /^  also: .*attachMenu, attachTooltip, .*createToaster, openCommandMenu, openDialog/m);
  assert.match(shown('kit-tour'), /^  also: .*startTour/m);
  assert.match(shown('kit-skeleton'), /^  also: .*showSkeleton/m);
  assert.match(shown('kit-motion'), /^  also: .*moveList, reveal/m);
  assert.match(shown('kit-site'), /renderSiteFile\(site, options\)/);
  assert.equal(run('scripts/export_component.py', '--id', 'kit-overlays', '--out', folder).status, 0);
  assert.match(shown('kit-overlays', '--lib', folder), /^  also: .*openDialog/m);
}));

test('what an agent reads before it opens the skill names every kind of page the kits and recipes make', () => {
  const SUBJECT = { 'kit-charts': /chart/, 'kit-dashboard': /dashboard/, 'kit-data': /CSV file/, dashboard: /dashboard/, 'document-calendar': /documents that are due or missing/, pictures: /picture for a post/, 'kit-deck': /slides/, 'kit-diagram': /diagram/, 'kit-forms': /form\b/, 'kit-map': /map/, 'kit-print': /letter for paper/,
    'kit-schedule': /schedule/, 'kit-site': /public page/, 'kit-tour': /guided tour/,
    'project-page': /project page/, 'public-site': /public page/, article: /article/, calculator: /calculator/, comparison: /comparison/, 'review-queue': /queue of items to check/, talk: /slides/, report: /report/ };
  const HELPERS = ['kit-icons', 'kit-motion', 'kit-overlays', 'kit-skeleton', 'kit-type']; // parts of a page that somebody already builds
  const names = [...index.items.filter((i) => i.kind === 'kit' && !HELPERS.includes(i.id)).map((i) => i.id), ...Object.keys(JSON.parse(read('recipes/recipes.json')))];
  const description = /^description: (.*)$/m.exec(read(`${SKILL}/SKILL.md`))[1];
  const blocks = read('docs/AGENTS_SNIPPET.md').match(/^- For a .*$/gm);
  assert.equal(blocks.length, 2);
  for (const name of names) {
    assert.ok(SUBJECT[name], `${name}: say here and in both texts what it is for`);
    for (const text of [description, ...blocks]) assert.match(text, SUBJECT[name], `${name} in "${text.slice(0, 60)}..."`);
  }
});

test('the chart kit names every look a chart can be drawn in, and the skill how to get the look of an item', { skip }, async () => {
  const kit = await import(pathToFileURL(join(ROOT, 'components/kit/charts/index.mjs')).href);
  const line = run(ITEMS, 'kit-charts').stdout.split('\n').find((l) => /^ {2}limit: +Styles/.test(l));
  const looks = new Set(Object.keys(kit).filter((name) => name.endsWith('_STYLES')).flatMap((name) => Object.keys(kit[name])));
  assert.ok(looks.size >= 5);
  for (const look of looks) assert.match(line, new RegExp(`\\b${look} \\(`), `the limit names ${look}`);
  for (const name of Object.keys(kit).filter((n) => n.endsWith('_STYLES'))) for (const look of ['plain', 'city']) assert.ok(look in kit[name], `${name}: "every chart" is true for ${look}`);
  const skill = read(`${SKILL}/SKILL.md`);
  assert.match(skill, /--id kit-charts,design-system-city/);
  assert.match(skill, /style: 'plain'/);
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

test('line ends that git changes are no change of an exported file; a changed word is', { skip }, () => withFolder((folder) => {
  assert.equal(run('scripts/export_component.py', '--id', 'kit-icons,design-system-city', '--out', folder).status, 0);
  const root = join(folder, 'design-reference-library');
  const manifest = JSON.parse(readFileSync(join(root, 'MANIFEST.json'), 'utf8'));
  const texts = manifest.files.filter((f) => !readFileSync(join(root, f.path)).includes(0));
  assert.ok(texts.length > 10);
  for (const f of texts) assert.ok(!readFileSync(join(root, f.path), 'latin1').includes('\r\n'), `${f.path} has LF line ends, on Windows too`);
  const css = 'components/fidelity/design-systems/city.css';
  const original = readFileSync(join(root, css), 'latin1');
  for (const f of texts) writeFileSync(join(root, f.path), readFileSync(join(root, f.path), 'latin1').replaceAll('\n', '\r\n'), 'latin1');
  const verified = run('scripts/export_component.py', '--verify', folder);
  assert.equal(verified.status, 0, verified.stdout);
  // The report check: the page loaded the file as it now is.
  writeFileSync(join(folder, 'NOTES.md'), readFileSync(join(root, 'NOTICE.md'), 'utf8'));
  const build = { 'Library items used': 'design-system-city', 'Library commit': manifest.library.commit.slice(0, 12) };
  const results = pageResults(folder, { files: [{ path: `/vendor/design-reference-library/${css}`, sha256: sha(readFileSync(join(root, css))) }] });
  const checked = checkReport(folder, report({ build, change: { 'licence-notices': ['PASS', 'the attribution text is in NOTES.md'] } }), '--export', folder, '--page-results', results);
  assert.equal(checked.status, 0, checked.stdout + checked.stderr);
  const again = run('scripts/export_component.py', '--id', 'kit-type', '--out', folder);
  assert.equal(again.status, 0, again.stderr);
  // A real change is still seen, whatever the line ends are.
  writeFileSync(join(root, css), original.replace('#0066CC', '#0066CD').replaceAll('\n', '\r\n'), 'latin1');
  assert.match(run('scripts/export_component.py', '--verify', folder).stdout, /^MODIFIED {2}components\/fidelity\/design-systems\/city\.css$/m);
  const refused = run('scripts/export_component.py', '--id', 'kit-type', '--out', folder);
  assert.equal(refused.status, 2);
  assert.match(refused.stderr, /city\.css \(changed since the last export\)/);
  assert.ok(readFileSync(join(root, css), 'latin1').includes('#0066CD'), 'the changed file is still there');
}));

test('odd folders: any script in the name, the export itself, a file in the way, no item', { skip }, () => withFolder((folder) => {
  const name = 'проект 図 & co';
  const exported = run('scripts/export_component.py', '--id', 'kit-icons', '--out', join(folder, name));
  assert.equal(exported.status, 0, exported.stderr);
  assert.ok(exported.stdout.includes(name), exported.stdout);
  assert.equal(run('scripts/export_component.py', '--verify', join(folder, name)).status, 0);
  const page = join(folder, `${name} page`);
  const started = run('scripts/start_page.py', '--recipe', 'calculator', '--out', page);
  assert.equal(started.status, 0, started.stderr);
  for (const file of ['index.html', 'app.mjs', 'data.json', 'page.css', 'design-reference-library/NOTICE.md']) assert.ok(existsSync(join(page, file)), file);
  // The export folder given as --out: refreshed, not nested.
  const root = join(folder, name, 'design-reference-library');
  assert.equal(run('scripts/export_component.py', '--id', 'kit-type', '--out', root).status, 0);
  assert.ok(!existsSync(join(root, 'design-reference-library')));
  assert.deepEqual(JSON.parse(readFileSync(join(root, 'MANIFEST.json'), 'utf8')).items.map((i) => i.id).sort(), ['kit-icons', 'kit-type']);
  writeFileSync(join(folder, 'a-file'), 'x');
  for (const out of ['a-file', 'a-file/below']) {
    const blocked = run('scripts/export_component.py', '--id', 'kit-icons', '--out', join(folder, out));
    assert.equal(blocked.status, 2);
    assert.match(blocked.stderr, /^ERROR: .*a-file is a file, not a folder/);
  }
  const none = run('scripts/export_component.py', '--id', ' , ', '--out', join(folder, 'empty'));
  assert.equal(none.status, 2);
  assert.ok(!existsSync(join(folder, 'empty')));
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
