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
    assert.ok(readFileSync(join(root, 'recipes/README.md'), 'utf8').includes(`(./${name}/)`), name);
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

test('the dashboard: every field of data.json stands in the README', async () => {
  const app = readFileSync(join(root, 'recipes/dashboard/app.mjs'), 'utf8'); const words = readFileSync(join(root, 'recipes/README.md'), 'utf8').split("**The dashboard's `data.json`.**")[1].split('**Numbers on the dashboard.**')[0];
  const lists = app.split('\n').filter((l) => /\bonly\(|^const NUMBER/.test(l)).flatMap((l) => [...l.matchAll(/\[((?:'\w+'(?:, )?)+)(?:, \.\.\.NUMBER)?\]/g)].flatMap((m) => m[1].match(/\w+/g))); assert.ok(lists.length > 25); for (const f of new Set(lists)) assert.match(words, new RegExp(`[\`{ ]${f}\\b`), f);
});

test('the dashboard: text on its series colours can be read, by day and by night', async () => {
  const css = readFileSync(join(root, 'recipes/dashboard/page.css'), 'utf8'); const own = (n) => new RegExp(`--look-${n}: (#[0-9A-F]{6});`).exec(css)?.[1]; const { PLAIN_ROLES } = await import('../components/kit/charts/plain-css.mjs'); const usual = (n, night) => Object.values(PLAIN_ROLES).find(([name]) => name === n)[night ? 2 : 1];
  const light = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  for (const night of [false, true]) for (const slot of ['accent', 'series-2', 'series-3', 'series-4', 'series-5', 'series-6']) { const [a, b] = [slot, `on-${slot}`].map((n) => light(own(`${night ? 'dark-' : ''}${n}`) ?? usual(n, night))).sort((x, y) => y - x); assert.ok((a + 0.05) / (b + 0.05) >= 4.5, `${night ? 'dark ' : ''}${slot}: ${((a + 0.05) / (b + 0.05)).toFixed(2)}`); }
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
  assert.equal([...picture('Q-02').matchAll(/<circle /g)].length, value('Q-02', 0)); assert.equal(27.5 * 6 * 2.5, value('Q-03', 0)); assert.equal(27.5 * 6 * 2.35, value('Q-03', 1)); for (const v of [value('Q-03', 0), value('Q-03', 1)]) assert.ok(item('Q-03').diagram.nodes.some((n) => n.label === `${v.toFixed(2)} m³`), v);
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
    const none = run('--recipe', 'nope', '--out', join(dir, 'x')); assert.equal(none.status, 2); assert.match(none.stderr, /no recipe "nope"; there are dashboard, project-page/); assert.equal(existsSync(join(dir, 'x')), false); assert.match(run('--list').stdout, /^talk: A talk\./m); const inside = run('--recipe', 'talk', '--out', join(root, 'recipes/new')); assert.equal(inside.status, 2, inside.stdout); assert.equal(existsSync(join(root, 'recipes/new')), false);
    // A name that the code page of a pipe cannot hold; a file; a folder with somebody's notice.
    const far = join(dir, 'Страница'); const piped = spawnSync(python, [join(root, 'scripts/start_page.py'), '--recipe', 'talk', '--out', far], { encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'cp1252' } }); assert.equal(piped.status, 0, piped.stderr); assert.deepEqual(files.filter((f) => !existsSync(join(far, f))), []); assert.equal(existsSync(join(far, 'write.mjs')), false);
    const file = run('--recipe', 'talk', '--out', join(out, 'data.json')); assert.equal(file.status, 2); assert.match(file.stderr, /^ERROR: .* is a file; name a folder/); mkdirSync(join(dir, 'own/design-reference-library'), { recursive: true }); writeFileSync(join(dir, 'own/design-reference-library/NOTICE.md'), 'mine'); const own = run('--recipe', 'talk', '--out', join(dir, 'own')); assert.equal(own.status, 2); assert.match(own.stderr, /NOTICE\.md .*\s+Choose another folder\. Nothing was written/); assert.doesNotMatch(own.stderr, /--force/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
