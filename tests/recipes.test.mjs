import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url)); const recipes = JSON.parse(readFileSync(join(root, 'recipes/recipes.json'), 'utf8')); const index = JSON.parse(readFileSync(join(root, 'catalog/library-index.json'), 'utf8'));
const python = ['python', 'python3', 'py'].find((cmd) => spawnSync(cmd, ['--version'], { encoding: 'utf8' }).status === 0); const run = (...args) => spawnSync(python, [join(root, 'scripts/start_page.py'), ...args], { encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
const files = ['app.mjs', 'data.json', 'index.html', 'page.css']; const kit = (name) => import(new URL(`../components/kit/${name}/index.mjs`, import.meta.url)); const data = (name) => JSON.parse(readFileSync(join(root, 'recipes', name, 'data.json'), 'utf8'));
/** The files a page asks for: links, scripts, imports. */
const asked = (dir) => ['index.html', 'app.mjs'].flatMap((f) => [...readFileSync(join(dir, f), 'utf8').matchAll(/(?:href="|src="|from ')([^"']+)["']/g)].map((m) => m[1]));

test('every recipe is listed, whole, and asks only for files of the kits it names', () => {
  const folders = readdirSync(join(root, 'recipes'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); assert.deepEqual(folders.sort(), Object.keys(recipes).sort());
  for (const [name, r] of Object.entries(recipes)) {
    const dir = join(root, 'recipes', name); assert.deepEqual(readdirSync(dir).sort(), [...files, ...(r.files ?? [])].sort(), name); const carried = new Set(r.items.flatMap((id) => index.items.find((i) => i.id === id).dependencies.closure));
    for (const ref of asked(dir)) { const at = resolve(dir, ref); assert.ok(existsSync(at), `${name}: ${ref}`); if (ref.startsWith('../')) assert.ok(carried.has(at.slice(root.length).replaceAll('\\', '/')), `${name}: ${ref} does not come with ${r.items.join(', ')}`); }
    const row = readFileSync(join(root, 'recipes/README.md'), 'utf8').split('\n').find((l) => l.startsWith('|') && l.includes(`(./${name}/)`)); assert.ok(row, name);
    assert.deepEqual(row.split('|').at(-2).trim().split(', ').sort(), r.items.map((id) => id.slice(4)).filter((id) => id !== 'type').sort(), `${name}: the kits in its row`);
  }
});

test('the data is right for its kits, and the sums and dates agree', async () => {
  const [site, forms, schedule, map, diagram, deck, print] = await Promise.all(['site', 'forms', 'schedule', 'map', 'diagram', 'deck', 'print'].map(kit)); const p = data('project-page'); const s = data('public-site'); const calc = data('calculator'); const offers = data('comparison');
  for (const html of [site.renderSite(p.site), schedule.renderSchedule(p.schedule), map.renderMap(p.map), diagram.renderDiagram(p.diagram), site.renderSite(s.site), forms.renderForm(s.form), forms.renderForm(calc.form, { values: calc.start }), site.renderSite(offers), site.renderSite(data('article')), deck.renderDeck(data('talk')), print.renderDocument(data('report'))]) assert.ok(html.length > 500);
  const plan = schedule.resolveSchedule(p.schedule); const tasks = plan.tasks ?? plan.groups.flatMap((g) => g.tasks); assert.equal(tasks.find((t) => t.id === 'open').end, '2027-06-04'); assert.match(p.site.hero.title, /4 June/); assert.equal(tasks.find((t) => t.id === 'set').start, '2027-05-13'); assert.equal(tasks.find((t) => t.id === 'steel').critical, false);
  // The offers: what is best is the lowest, and the compared price is the offer with what it left out.
  const [asked, extra, whole] = offers.sections[0].rows.map((r) => r.slice(1).map((v) => Number(String(v.value ?? v).replace(/[^\d]/g, '')))); asked.forEach((v, i) => assert.equal(v + extra[i], whole[i])); const best = (row) => offers.sections[0].rows[row].findIndex((v) => v.best) - 1; assert.equal(whole[best(2)], Math.min(...whole)); assert.equal(asked[best(0)], Math.min(...asked)); assert.equal(offers.sections[0].columns[best(2)], offers.sections[0].pick); assert.match(offers.hero.text, new RegExp(`${whole[0] - whole[2]},000 cheaper`));
  const n = (v) => Number(String(v).replace(/[,+]/g, '')); const add = (t) => { for (let c = 1; c < t.total.length; c += 1) assert.equal(t.rows.reduce((a, r) => a + n(r[c]), 0), n(t.total[c]), `${t.caption ?? ''} column ${c}`); }; add(data('report').sections[0].body[1].table); const talk = data('talk').slides.find((x) => x.id === 'result').table; add(talk); for (const r of [...talk.rows, talk.total]) assert.equal(n(r[2]) - n(r[1]), n(r[3]), r[0]);
});

test('the dashboard: every column that its settings name is in the file, and the file is read without a warning', async () => {
  const kitData = await kit('data'); const p = data('dashboard'); const { rows, columns, warnings } = kitData.readCsv(readFileSync(join(root, 'recipes/dashboard', p.file), 'utf8'), p.read); assert.deepEqual(warnings, []); const type = Object.fromEntries(columns.map((c) => [c.name, c.type]));
  assert.equal(type[p.date], 'date'); assert.equal(type[p.filter.column], 'text'); for (const f of [...p.figures, ...p.charts]) { assert.equal(type[f.value], 'number', f.value); if (f.per) assert.equal(type[f.per], 'number', f.per); if (f.split) assert.ok(type[f.split], f.split); if (f.by) assert.ok(type[f.by], f.by); assert.ok(kitData.measure(rows, { value: f.value, per: f.per }) > 0); }
  for (const r of rows) assert.ok(r['On time'] + r.Cancelled <= r.Planned && r['On time'] >= 0, JSON.stringify(r));
});

/** The fields that a part of recipes/README.md explains: what stands in the first cell of a row, and in the second one a word that begins an explanation (`wide: true` takes …). */
const explained = (from, to) => new Set(readFileSync(join(root, 'recipes/README.md'), 'utf8').split(from)[1].split(to)[0].split('\n').filter((l) => l.startsWith('| `')).flatMap((l) => { const [, first, second] = l.split('|'); return [...[...first.matchAll(/`([^`]+)`/g)].flatMap((m) => m[1].match(/\w+/g)), ...[...second.matchAll(/`(\w+)(?:: \w+)?` (?:is|takes|turns|writes)\b/g)].map((m) => m[1])]; }));
const lists = (code) => new Set([...code.matchAll(/\[((?:'\w+'(?:, )?)+)(?:, \.\.\.NUMBER)?\]/g)].flatMap((m) => m[1].match(/\w+/g)));

test('the dashboard and the review queue: every field stands in a table of the README', () => {
  const app = (name) => readFileSync(join(root, 'recipes', name, 'app.mjs'), 'utf8').split('\n'); const fields = lists(app('dashboard').filter((l) => /\bonly\(|^const NUMBER/.test(l)).join('\n')); assert.ok(fields.size > 25);
  assert.deepEqual([...fields].filter((f) => !explained("**The dashboard's `data.json`.**", '**Numbers on the dashboard.**').has(f)), []);
  const queue = app('review-queue'); const own = lists(queue.slice(queue.findIndex((l) => l.startsWith('function compare('))).flatMap((l) => l.match(/\bonly\([^()]*\]\)/g) ?? []).join('\n')); assert.ok(own.size > 20, [...own].join());
  assert.deepEqual([...own].filter((f) => !explained('**The review queue.**', 'For a report page').has(f)), []);
});

test('the dashboard: text on its series colours can be read, by day and by night', async () => {
  const css = readFileSync(join(root, 'recipes/dashboard/page.css'), 'utf8'); const own = (n) => new RegExp(`--look-${n}: (#[0-9A-F]{6});`).exec(css)?.[1]; const { PLAIN_ROLES } = await import('../components/kit/charts/plain-css.mjs'); const usual = (n, night) => Object.values(PLAIN_ROLES).find(([name]) => name === n)[night ? 2 : 1];
  const light = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  for (const night of [false, true]) for (const slot of ['accent', 'series-2', 'series-3', 'series-4', 'series-5', 'series-6']) { const [a, b] = [slot, `on-${slot}`].map((n) => light(own(`${night ? 'dark-' : ''}${n}`) ?? usual(n, night))).sort((x, y) => y - x); assert.ok((a + 0.05) / (b + 0.05) >= 4.5, `${night ? 'dark ' : ''}${slot}: ${((a + 0.05) / (b + 0.05)).toFixed(2)}`); }
});

const due = () => import(new URL('../recipes/document-calendar/due.mjs', import.meta.url)); const sender = (rhythm, more = {}) => ({ name: 'S', rhythm, ...more });

test('the document calendar: the day on which something is due, at the ends of months, in leap years, quarters and agreements', async () => {
  const d = await due(); const days = (s, first, count) => d.monthsFrom(first, count).map((m) => d.dueIn(d.checkSender(s), m)); const monthly = (day) => sender({ every: 'month', day });
  assert.deepEqual(days(monthly('last'), '2027-11', 5), ['2027-11-30', '2027-12-31', '2028-01-31', '2028-02-29', '2028-03-31']); assert.deepEqual(days(monthly(31), '2027-01', 4), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']); assert.deepEqual(days(monthly(29), '2027-02', 1), ['2027-02-28']); assert.deepEqual(days(monthly(30), '2028-02', 1), ['2028-02-29']); assert.equal(d.lastDay('2100-02'), 28); assert.equal(d.lastDay('2000-02'), 29);
  const quarter = days(sender({ every: 'quarter', month: 2, day: 'last' }), '2026-10', 6); assert.deepEqual(quarter, [null, '2026-11-30', null, null, '2027-02-28', null]); assert.deepEqual(days(sender({ every: 'quarter', month: 1, day: 15 }), '2027-01', 12).filter(Boolean), ['2027-01-15', '2027-04-15', '2027-07-15', '2027-10-15']);
  assert.deepEqual(days(sender({ every: 'year', month: 2, day: 29 }), '2027-01', 24).filter(Boolean), ['2027-02-28', '2028-02-29']); assert.deepEqual(days(sender({ every: 'once', date: '2028-02-29' }), '2027-02', 13).filter(Boolean), ['2028-02-29']);
  // The first and the last day of an agreement belong to it.
  const agreed = sender({ every: 'month', day: 10 }, { from: '2026-12-10', until: '2027-02-10' }); assert.deepEqual(days(agreed, '2026-11', 5), [null, '2026-12-10', '2027-01-10', '2027-02-10', null]); assert.deepEqual(days({ ...agreed, from: '2026-12-11', until: '2027-02-09' }, '2026-11', 5), [null, null, '2027-01-10', null, null]);
  assert.equal(d.addMonths('2026-12', 1), '2027-01'); assert.equal(d.addMonths('2027-01', -13), '2025-12'); assert.equal(d.addDays('2027-12-29', 5), '2028-01-03'); assert.equal(d.daysBetween('2028-02-28', '2028-03-01'), 2); assert.equal(d.daysBetween('2027-02-28', '2027-03-01'), 1);
  for (const [v, ok] of [['2027-02-29', false], ['2028-02-29', true], ['2027-04-31', false], ['2027-13-01', false], ['2027-2-1', false], [20270201, false]]) assert.equal(d.isDay(v), ok, String(v));
});

test('the document calendar: the state on each day around the due day, and a mistake in a rule is named with its place', async () => {
  const d = await due(); const at = (today, more = {}) => d.itemsOf([sender({ every: 'month', day: 'last' }, { grace: 3 })], ['2026-12'], new Map([[d.keyOf('S', '2026-12'), more]]), today)[0];
  assert.deepEqual(['2026-12-30', '2026-12-31', '2027-01-03', '2027-01-04'].map((t) => at(t).state), ['expected', 'due', 'due', 'late']); assert.equal(at('2027-01-04').days, 4); assert.equal(at('2027-01-04').last, '2027-01-03'); assert.equal(at('2026-12-30').days, -1);
  assert.equal(at('2027-01-20', { arrived: '2027-01-19' }).state, 'arrived'); assert.equal(at('2027-01-20', { arrived: '2027-01-19', processed: '2027-01-20' }).state, 'processed'); assert.equal(at('2026-12-02', { arrived: '2026-12-01' }).state, 'arrived'); // early
  const now = at('2027-01-20', { arrived: '2027-01-20' }); assert.deepEqual([now.state, now.arrived], ['arrived', '2027-01-20']); // what arrives today counts today
  const future = at('2027-01-20', { arrived: '2027-01-21', processed: '2027-01-21' }); assert.deepEqual([future.state, future.arrived], ['late', null]); assert.equal(at('2027-01-20', { arrived: '2027-01-19', processed: '2027-01-21' }).state, 'arrived');
  const [none] = d.itemsOf([sender({ every: 'year', month: 3, day: 1 })], ['2027-02'], new Map(), '2027-02-10'); assert.deepEqual([none.state, none.due, none.days], ['none', null, null]); assert.equal(d.itemsOf([sender({ every: 'month', day: 5 })], ['2027-02'], new Map(), '2027-02-05')[0].state, 'due'); assert.equal(d.itemsOf([sender({ every: 'month', day: 5 })], ['2027-02'], new Map(), '2027-02-06')[0].state, 'late');
  for (const [s, said] of [[{ rhythm: { every: 'week', day: 1 } }, /senders\[2\]\.rhythm\.every must be month, quarter, year, once, not "week"/], [{}, /rhythm\.every must be/], [{ rhythm: { every: 'month', day: 32 } }, /rhythm\.day must be 1 to 31 or "last", not 32/], [{ rhythm: { every: 'month' } }, /rhythm\.day must be/], [{ rhythm: { every: 'month', day: 1, month: 2 } }, /rhythm\.month is not a field/],
    [{ rhythm: { every: 'quarter', month: 4, day: 1 } }, /rhythm\.month must be 1 to 3, the month of the quarter/], [{ rhythm: { every: 'year', month: 0, day: 1 } }, /rhythm\.month must be 1 to 12/], [{ rhythm: { every: 'once', date: '2027-02-29' } }, /rhythm\.date must be a day/], [{ rhythm: { every: 'month', day: 1 }, grace: -1 }, /grace must be/], [{ rhythm: { every: 'month', day: 1 }, until: '31.3.2027' }, /until must be a day/], [{ rhythm: { every: 'month', day: 1 }, from: '2027-02-01', until: '2027-01-01' }, /until 2027-01-01 is before/]]) assert.throws(() => d.checkSender(s, 'senders[2]'), said);
  assert.throws(() => d.todayOf('tomorrow'), /today must be a day/);
});

test('the document calendar: what is missing stands by age, and the next steps by day', async () => {
  const d = await due(); const said = (steps) => steps.map((x) => `${x.day.slice(5)} ${x.what} ${x.sender.name}`); const s = (name, day, more) => ({ name, rhythm: { every: 'month', day }, ...more }); const all = [s('late', 1), s('older', 'last'), s('due', 25, { grace: 5 }), s('here', 3, { until: '2027-03-31' }), s('next', 28)]; const today = '2027-02-26';
  const records = new Map([...all.filter((x) => x.name !== 'older').map((x) => [d.keyOf(x.name, '2027-01'), { arrived: '2027-01-30', processed: '2027-01-31' }]), [d.keyOf('here', '2027-02'), { arrived: '2027-02-04' }]]); const items = d.itemsOf(all, ['2027-01', '2027-02', '2027-03'], records, today);
  assert.deepEqual(d.missingOf(items).map((i) => `${i.sender.name} ${i.month} ${i.state}`), ['older 2027-01 late', 'late 2027-02 late', 'due 2027-02 due']);
  assert.deepEqual(said(d.stepsOf(items, all, today, '2027-03-31')), ['02-26 ask older', '02-26 ask late', '02-26 now due', '02-26 process here', '02-28 due older', '02-28 due next', '03-01 due late', '03-02 grace due', '03-03 due here', '03-25 due due', '03-28 due next', '03-31 due older', '03-31 end here']);
  // What is due is a step of today, however short the time ahead; the last day of grace is named only where there is grace, and an agreement that ends today ends today.
  assert.deepEqual(said(d.stepsOf(items, all, today, today)), ['02-26 ask older', '02-26 ask late', '02-26 now due', '02-26 process here']);
  const steps = (grace, day, end = '2027-03-05', more = {}) => { const one = [s('x', 26, { grace, ...more })]; return said(d.stepsOf(d.itemsOf(one, ['2027-02'], new Map(), day), one, day, end)); };
  assert.deepEqual(steps(0, '2027-02-26'), ['02-26 now x']); assert.deepEqual(steps(3, '2027-02-26'), ['02-26 now x', '03-01 grace x']); assert.deepEqual(steps(3, '2027-02-28'), ['02-28 now x', '03-01 grace x']); assert.deepEqual(steps(3, '2027-03-01'), ['03-01 grace x']); assert.deepEqual(steps(3, '2027-03-02'), ['03-02 ask x']);
  assert.deepEqual(steps(45, '2027-02-26'), ['02-26 now x']); assert.deepEqual(steps(0, '2027-02-20', '2027-02-26'), ['02-26 due x']); assert.deepEqual(steps(0, '2027-02-20', '2027-02-25'), []); assert.deepEqual(steps(0, '2027-02-26', '2027-02-26', { until: '2027-02-26' }), ['02-26 now x', '02-26 end x']); assert.deepEqual(steps(0, '2027-02-27', '2027-03-05', { until: '2027-02-26' }), ['02-27 ask x']);
});

test('the document calendar: a line whose month is not the month in which its document was due is told, with the month that was probably meant', async () => {
  const d = await due(); const p = data('document-calendar'); const named = (name) => p.senders.find((x) => x.name.startsWith(name)); const odd = (who, month, days, ...lines) => { const [arrived, processed = null] = [days].flat(); const r = d.oddLine(typeof who === 'string' ? named(who) : who, month, { arrived, processed }, (m) => lines.includes(m)); return r && [r.why, r.other]; };
  // Nothing falls due in the month: a quarterly return that is due on 30 November and came on 2 December. With its line there the page names no other month.
  assert.deepEqual(odd('Harbour dues', '2026-12', '2026-12-02'), ['nothing', '2026-11']); assert.deepEqual(odd('Harbour dues', '2026-12', '2026-12-02', '2026-11'), ['nothing', null]); assert.deepEqual(odd('Harbour dues', '2026-12', [null, '2026-12-04']), ['nothing', '2026-11']); assert.deepEqual(odd('Saltmarsh', '2026-09', '2026-09-21', '2026-10'), ['nothing', null]);
  // The month in which it came, a wrong year of the month, a wrong year of the day.
  assert.deepEqual(odd('Lantern', '2027-01', '2027-01-04'), ['other', '2026-12']); assert.equal(odd('Lantern', '2027-01', '2027-01-04', '2026-12'), null); assert.deepEqual(odd('Northlight', '2026-02', '2027-02-13'), ['other', '2027-02']); assert.deepEqual(odd('Northlight', '2027-02', '2026-02-13'), ['other', '2026-02']); assert.deepEqual(odd('Northlight', '2027-02', '2026-02-13', '2026-02'), ['early', null]);
  // A month that was not changed: the document came within five days of the due day of another month, and that month has no line. In its own days of grace a document is in time.
  assert.deepEqual(odd('Northlight', '2026-10', '2027-02-10'), ['other', '2027-02']); assert.equal(odd('Northlight', '2026-10', '2027-02-10', '2027-02'), null); for (const [day, month] of [['2027-02-06', null], ['2027-02-07', '2027-02'], ['2027-02-12', '2027-02'], ['2027-02-17', '2027-02'], ['2027-02-18', null]]) assert.deepEqual(odd('Northlight', '2027-01', day), month && ['other', month], day);
  const patient = sender({ every: 'month', day: 5 }, { grace: 30 }); assert.equal(odd(patient, '2027-01', '2027-02-04'), null); assert.deepEqual(odd(patient, '2027-01', '2027-02-05'), ['other', '2027-02']); assert.equal(odd('Harbour dues', '2026-11', '2027-02-22'), null); assert.deepEqual(odd('Harbour dues', '2026-11', '2027-02-23'), ['other', '2027-02']);
  // The day of processing does not say how late a document came; it says that it was there by then.
  assert.equal(odd('Northlight', '2027-01', [null, '2027-02-12']), null); assert.deepEqual(odd('Lantern', '2027-01', [null, '2027-01-04']), ['other', '2026-12']);
  // Two weeks before its day a document is early, a day more and the nearer month is named.
  assert.equal(odd('Northlight', '2027-03', '2027-02-26'), null); assert.deepEqual(odd('Northlight', '2027-03', '2027-02-25'), ['other', '2027-02']);
  // Early, late and very late documents are what they are.
  for (const [who, month, day, ...lines] of [['Northlight', '2027-02', '2027-01-29'], ['Northlight', '2026-10', '2027-01-27'], ['Northlight', '2026-07', '2027-02-10', '2027-02'], ['Mooring', '2027-03', '2027-02-24'], ['Mooring', '2027-03', '2026-10-01'], ['Safety', '2027-03', '2026-01-10'], ['Harbour dues', '2026-11', '2027-02-10'], ['Northlight', '2027-02', null]]) assert.equal(odd(who, month, day, ...lines), null, `${who} ${month} ${day}`);
});

test('the document calendar gives the same days in every time zone, and today is the day on the reader\'s own clock', () => {
  const code = `import(${JSON.stringify(new URL('../recipes/document-calendar/due.mjs', import.meta.url).href)}).then((d) => { const at = (t) => d.todayOf(undefined, new Date(t)); const s = [{ name: 'S', rhythm: { every: 'month', day: 'last' }, grace: 2 }];
    console.log(JSON.stringify({ clock: [at('2027-03-01T05:30:00Z'), at('2028-01-01T00:30:00Z')], rules: d.itemsOf(s, d.monthsFrom('2026-10', 24), new Map(), '2027-03-30').map((i) => [i.due, i.last, i.state, i.days]) })); });`;
  const got = Object.fromEntries(['UTC', 'America/Vancouver', 'Pacific/Kiritimati', 'Pacific/Pago_Pago', 'Europe/Berlin', 'Asia/Kathmandu'].map((zone) => { const r = spawnSync(process.execPath, ['-e', code], { encoding: 'utf8', env: { ...process.env, TZ: zone } }); assert.equal(r.status, 0, r.stderr); return [zone, JSON.parse(r.stdout)]; }));
  assert.deepEqual(got.UTC.clock, ['2027-03-01', '2028-01-01']); assert.deepEqual(got['America/Vancouver'].clock, ['2027-02-28', '2027-12-31']); assert.deepEqual(got['Pacific/Pago_Pago'].clock, ['2027-02-28', '2027-12-31']); assert.deepEqual(got['Pacific/Kiritimati'].clock, ['2027-03-01', '2028-01-01']);
  for (const [zone, { rules }] of Object.entries(got)) assert.deepEqual(rules, got.UTC.rules, zone); assert.deepEqual(got.UTC.rules.slice(4, 6), [['2027-02-28', '2027-03-02', 'late', 30], ['2027-03-31', '2027-04-02', 'expected', -1]]);
});

test('the document calendar: its file is read without a warning, fits its senders, and shows every state', async () => {
  const d = await due(); const p = data('document-calendar'); const { rows, warnings } = (await kit('data')).readCsv(readFileSync(join(root, 'recipes/document-calendar', p.file), 'utf8')); assert.deepEqual(warnings, []); p.senders.forEach((s, i) => d.checkSender(s, `senders[${i}]`)); assert.equal(p.senders.length, 12); assert.equal(p.months.count, 12);
  const months = d.monthsFrom(p.months.first, p.months.count); const seen = new Set(); const records = new Map(rows.map((r) => { const s = p.senders.find((x) => x.name === r.Sender); assert.ok(s, r.Sender); assert.ok(d.dueIn(s, r.Month), `${r.Sender} has nothing due in ${r.Month}`); const key = d.keyOf(r.Sender, r.Month); assert.ok(!seen.has(key), key); seen.add(key); assert.ok(r.Arrived <= p.today && (!r.Processed || (r.Processed >= r.Arrived && r.Processed <= p.today)), JSON.stringify(r)); return [key, { arrived: r.Arrived, processed: r.Processed }]; }));
  for (const r of rows) assert.equal(d.oddLine(p.senders.find((x) => x.name === r.Sender), r.Month, { arrived: r.Arrived, processed: r.Processed }, (m) => seen.has(d.keyOf(r.Sender, m))), null, JSON.stringify(r));
  const items = d.itemsOf(p.senders, months, records, p.today); assert.deepEqual(new Set(items.map((i) => i.state)), new Set(d.STATES)); assert.deepEqual(new Set(p.senders.map((s) => s.rhythm.every)), new Set(['month', 'quarter', 'year', 'once'])); assert.ok(p.senders.some((s) => s.until) && p.senders.some((s) => s.from));
});

test('what the example data claims can be so', async () => {
  const p = data('project-page'); const { items } = p.site.sections[0]; const task = p.schedule.groups.flatMap((g) => g.tasks).find((t) => t.id === 'piles'); const [, driven, all] = items.find((f) => f.label === 'piles are in').value.match(/^(\d+) of (\d+)$/).map(Number); assert.equal(Math.round(task.done * task.days), driven); assert.equal(all, task.days);
  // On foot: 4 to 6 km an hour along the drawn way. To read: some 230 words a minute.
  const way = p.map.features.features.find((f) => f.properties.name.startsWith('On foot')); const minutes = Number(way.properties.name.match(/\d+/)[0]); const km = way.geometry.coordinates.reduce((sum, [x, y], i, c) => (i ? sum + Math.hypot((x - c[i - 1][0]) * 111.32 * Math.cos((y * Math.PI) / 180), (y - c[i - 1][1]) * 111.2) : 0), 0); const speed = km / (minutes / 60); assert.ok(speed > 4 && speed < 6, `${speed} km/h`); assert.match(p.site.sections.find((s) => s.id === 'map').text, /twenty minutes on foot/); assert.equal(minutes, 20);
  const { renderSite } = await kit('site'); const words = renderSite(data('article')).replace(/<[^>]*>/g, ' ').split(/\s+/).length; assert.match(data('article').hero.meta, new RegExp(`${['No', 'One', 'Two', 'Three', 'Four'][Math.round(words / 230)]} minutes to read`), `${words} words`);
});

test('the review queue: pictures, sizes and texts of the items agree with their values', () => {
  const p = data('review-queue'); const item = (id) => p.items.find((it) => it.id === id); const value = (id, i) => item(id).compare.values[i].value; const picture = (id) => readFileSync(join(root, 'recipes/review-queue', item(id).picture.src), 'utf8');
  assert.deepEqual(p.items.filter((it) => it.picture).map((it) => it.picture.src.replace('./', '')).sort(), [...recipes['review-queue'].files].sort()); assert.ok(p.items.length >= 28 && p.items.length <= 32);
  // The apron: field and bay in the picture make the measured area, the field alone the bill; the gravel is that area times its thickness.
  const sizes = [...picture('Q-01').matchAll(/([\d.]+) m/g)].map((m) => Number(m[1])); assert.deepEqual([...sizes].sort((a, b) => a - b), [10, 45.8, 74.5, 80]); assert.equal(80 * 74.5, value('Q-01', 1)); assert.equal(Math.round(80 * 74.5 + 45.8 * 10), value('Q-01', 0)); assert.match(item('Q-24').found[0], /Q-01 times 0\.45 m/); assert.equal(Number((value('Q-01', 0) * 0.45).toFixed(1)), value('Q-24', 0));
  assert.equal([...picture('Q-02').matchAll(/<circle /g)].length, value('Q-02', 0)); assert.equal(27.5 * 6 * 2.5, value('Q-03', 0)); assert.equal(27.5 * 6 * 2.35, value('Q-03', 1)); for (const v of [value('Q-03', 0), value('Q-03', 1)]) assert.ok(item('Q-03').diagram.nodes.some((n) => n.label === `${v} m³`), v);
  // Who says "measured on version B" names that version as the source, and an old one was followed by the day the new one came.
  for (const it of p.items) { const said = `${it.found.join(' ')} ${it.history[0].text}`.match(/(?:[Mm]easured|[Cc]ounted) on version ([A-Z])/)?.[1]; if (said) assert.equal(it.sources[0].version, said, it.id); for (const s of it.sources) if (s.version !== p.sources[s.id].version) assert.ok(it.history.some((h) => h.date === p.sources[s.id].date && h.text.startsWith(`Version ${p.sources[s.id].version} `)), `${it.id} ${s.id}`); else assert.ok(it.history[0].date >= p.sources[s.id].date || s.id === 'BQ', `${it.id}: measured before ${s.id} was there`); }
});

test('every page tells a mistake on the page itself, with the same few lines', () => {
  const told = Object.keys(recipes).map((name) => readFileSync(join(root, 'recipes', name, 'index.html'), 'utf8').match(/<script>[\s\S]*?<\/script>/)?.[0]); assert.ok(told[0]); assert.equal(new Set(told).size, 1); assert.match(told[0], /role', 'alert'/);
});

test('start_page writes a folder that stands alone, and never over somebody\'s files', { timeout: 120000 }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'drl-recipe-'));
  try {
    const out = join(dir, 'page'); const r = run('--recipe', 'public-site', '--out', out); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /kit-site: .*a kit, no fidelity status/); assert.doesNotMatch(r.stdout, /not catalogued/); for (const ref of asked(out)) { assert.doesNotMatch(ref, /^\.\.\//); assert.ok(existsSync(resolve(out, ref)), ref); }
    // The parts bring their own imports with them: follow them all.
    const seen = new Set(); const follow = (file) => { if (seen.has(file)) return; seen.add(file); assert.ok(existsSync(file), file); for (const [, ref] of readFileSync(file, 'utf8').matchAll(/^(?:import|export)[^'";]*? from '(\.[^']+)'/gm)) follow(resolve(dirname(file), ref)); }; follow(join(out, 'app.mjs')); assert.ok(seen.size > 5); assert.ok(existsSync(join(out, 'design-reference-library/NOTICE.md')));
    // write.mjs puts the page into index.html, with what a link preview asks for.
    const site = JSON.parse(readFileSync(join(out, 'data.json'), 'utf8')); Object.assign(site.site, { lang: 'de', title: 'Meine Firma', address: 'https://example.com/', preview: 'https://example.com/p.png' }); writeFileSync(join(out, 'data.json'), JSON.stringify(site)); const written = spawnSync(process.execPath, ['write.mjs'], { cwd: out, encoding: 'utf8' }); assert.equal(written.status, 0, written.stderr);
    const page = readFileSync(join(out, 'index.html'), 'utf8'); for (const want of ['<html lang="de">', '<title>Meine Firma</title>', 'property="og:image" content="https://example.com/p.png"', '<h1>A classroom', 'src="./app.mjs"', 'href="./page.css"']) assert.ok(page.includes(want), want);
    writeFileSync(join(out, 'data.json'), 'mine'); const again = run('--recipe', 'public-site', '--out', out); assert.equal(again.status, 2); assert.match(again.stderr, /already holds .*data\.json/); assert.equal(readFileSync(join(out, 'data.json'), 'utf8'), 'mine');
    const none = run('--recipe', 'nope', '--out', join(dir, 'x')); assert.equal(none.status, 2); assert.match(none.stderr, /no recipe "nope"; there are dashboard, document-calendar, project-page/); assert.equal(existsSync(join(dir, 'x')), false); assert.match(run('--list').stdout, /^talk: A talk\./m); const inside = run('--recipe', 'talk', '--out', join(root, 'recipes/new')); assert.equal(inside.status, 2, inside.stdout); assert.equal(existsSync(join(root, 'recipes/new')), false);
    // A name that the code page of a pipe cannot hold; a file; a folder with somebody's notice.
    const far = join(dir, 'Страница'); const piped = spawnSync(python, [join(root, 'scripts/start_page.py'), '--recipe', 'talk', '--out', far], { encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'cp1252' } }); assert.equal(piped.status, 0, piped.stderr); assert.deepEqual(files.filter((f) => !existsSync(join(far, f))), []); assert.equal(existsSync(join(far, 'write.mjs')), false);
    const file = run('--recipe', 'talk', '--out', join(out, 'data.json')); assert.equal(file.status, 2); assert.match(file.stderr, /^ERROR: .* is a file; name a folder/); mkdirSync(join(dir, 'own/design-reference-library'), { recursive: true }); writeFileSync(join(dir, 'own/design-reference-library/NOTICE.md'), 'mine'); const own = run('--recipe', 'talk', '--out', join(dir, 'own')); assert.equal(own.status, 2); assert.match(own.stderr, /NOTICE\.md .*\s+Choose another folder\. Nothing was written/); assert.doesNotMatch(own.stderr, /--force/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
