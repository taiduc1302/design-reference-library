import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { entryProblems, groupByFidelity, statusLine, dimensionLabel, cssUrl, cropBackground, safeHref, FIDELITY_STATES } from '../gallery/fidelity-model.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => JSON.parse(readFileSync(join(ROOT, path), 'utf8'));
const catalog = read('catalog/visual-fidelity/patterns.json');
const inventory = read('catalog/visual-fidelity/upstream-inventory.json');
const upstreams = read('catalog/upstreams.json');
const components = read('catalog/components.json');

test('every fidelity entry is valid and ids are unique', () => {
  assert.deepEqual(catalog.entries.flatMap(entryProblems), []);
  const ids = catalog.entries.map((e) => e.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('no entry claims SOURCE_FAITHFUL without an accepted review', () => {
  for (const entry of catalog.entries.filter((e) => e.fidelity_status === 'SOURCE_FAITHFUL')) {
    assert.equal(entry.reviewer_verdict, 'ACCEPTED', entry.id);
  }
});

test('all legacy components and patterns are labelled LEGACY_GENERIC', () => {
  const legacy = new Set(catalog.entries.filter((e) => e.fidelity_status === 'LEGACY_GENERIC').map((e) => e.id));
  for (const c of components.components) assert.ok(legacy.has(c.id), `${c.id} must be LEGACY_GENERIC`);
  for (const id of ['pattern-dashboard', 'pattern-website', 'pattern-presentations']) assert.ok(legacy.has(id));
});

test('source pins in fidelity entries match catalog/upstreams.json and the inventory', () => {
  const pins = Object.fromEntries(upstreams.forks.map((f) => [f.upstream, f.upstream_sha]));
  const inventoried = Object.fromEntries(inventory.repositories.map((r) => [r.repository, r]));
  for (const entry of catalog.entries.filter((e) => e.source?.repository)) {
    assert.equal(entry.source.commit, pins[entry.source.repository], entry.id);
    const repo = inventoried[entry.source.repository];
    assert.ok(repo, `${entry.source.repository} missing from inventory`);
    assert.equal(repo.commit, entry.source.commit);
    const listed = new Set([...(repo.html_components ?? []).flatMap((c) => [c.html, c.css, c.dax]), ...(repo.css_files ?? []), ...(repo.entry_points ?? [])]);
    // Single-template ports list only template files; pages and component families also cite helper measures,
    // report layout, theme and SVG files, so they must cite at least one inventoried template. Design systems port none.
    if (!entry.kind) for (const path of entry.source.paths) assert.ok(listed.has(path), `${path} not in inventory`);
    else if (entry.kind !== 'design-system') assert.ok(entry.source.paths.some((path) => listed.has(path)), `${entry.id}: no inventoried template among source paths`);
  }
});

test('files referenced by source-based entries exist in this repository', () => {
  for (const entry of catalog.entries.filter((e) => e.fidelity_status !== 'LEGACY_GENERIC')) {
    const paths = [entry.source.license_copy, ...Object.values(entry.adaptation).filter((v) => typeof v === 'string'),
      entry.evidence.report, ...(entry.evidence.reports ?? []), entry.evidence.upstream_render, entry.evidence.adaptation_render,
      ...entry.evidence.paired_images, ...entry.evidence.viewport_images].filter(Boolean);
    for (const path of paths) assert.ok(existsSync(join(ROOT, path)), `missing ${path}`);
  }
  for (const entry of catalog.entries.filter((e) => e.fidelity_status === 'LEGACY_GENERIC')) {
    assert.ok(existsSync(join(ROOT, entry.adaptation.demo)), `missing legacy demo ${entry.adaptation.demo}`);
  }
});

test('committed evidence reports no QA failures and near-identical baseline pixels', () => {
  const report = read('docs/evidence/vf-03/report.json');
  assert.deepEqual(report.failures, []);
  assert.equal(report.upstream.commit, '0692068e53acf75550c0290824f0fc0aa6090a8a');
  const base = report.pairs.find((p) => p.state === 'base' && p.active === 'Production' && !p.hover);
  assert.ok(base.changed_pixel_ratio < 0.01, `baseline differs on ${base.changed_pixel_ratio}`);
  assert.deepEqual(report.viewports.map((v) => v.width).filter((w, i, a) => a.indexOf(w) === i), [1440, 1024, 768, 390, 320]);
});

test('every source-based entry has a QA report without failures', () => {
  for (const entry of catalog.entries.filter((e) => e.fidelity_status !== 'LEGACY_GENERIC')) {
    // Component families may be covered by several QA runs (evidence.reports).
    for (const path of entry.evidence.reports ?? [entry.evidence.report]) {
      const report = read(path);
      assert.deepEqual(report.failures, [], `${entry.id} ${path}`);
      if (entry.fidelity_status === 'ORIGINAL_CONCEPT') continue; // no upstream to pin
      if (entry.kind === 'design-system') {
        assert.ok(report.upstreams.some((u) => u.repository === entry.source.repository && u.commit === entry.source.commit), entry.id);
        continue;
      }
      // Reports covering two upstreams key them by name: { peaches: {commit}, city: {commit} }.
      const commit = report.upstream.commit ?? Object.values(report.upstream).find((u) => u?.commit === entry.source.commit)?.commit;
      assert.equal(commit, entry.source.commit, entry.id);
      if (report.upstream.path) assert.ok(entry.source.paths.includes(report.upstream.path), `${entry.id}: report path not in source paths`);
    }
  }
});

test('template catalog covers all 91 templates and links ports', () => {
  const tc = read('catalog/visual-fidelity/template-catalog.json');
  assert.equal(tc.templates.length, 91);
  // A page entry ports several templates, so compare the sets of ids; design systems port no single template.
  const ported = [...new Set(tc.templates.filter((t) => t.port).map((t) => t.port.id))].sort();
  // Only Power BI reports have templates; the Assisted Report web page and design systems port none.
  const templateRepos = new Set(inventory.repositories.filter((r) => (r.html_components ?? []).length).map((r) => r.repository));
  const sourceIds = catalog.entries.filter((e) => e.fidelity_status !== 'LEGACY_GENERIC' && e.kind !== 'design-system' && templateRepos.has(e.source?.repository)).map((e) => e.id).sort();
  assert.deepEqual(ported, sourceIds);
  for (const t of tc.templates) assert.ok(['P1', 'P2', 'P3'].includes(t.priority));
});

test('inventory records README claims, licences and rights-sensitive hosts', () => {
  assert.equal(inventory.repositories.length, 4);
  for (const repo of inventory.repositories) {
    assert.equal(repo.license.spdx, 'MIT', repo.repository);
    assert.match(repo.commit, /^[0-9a-f]{40}$/);
    for (const claim of Object.values(repo.claims)) assert.ok(['MATCHES_README', 'DIFFERS_FROM_README'].includes(claim.status));
    for (const host of repo.external_hosts) assert.notEqual(host.kind, 'UNCLASSIFIED', `${repo.repository}: ${host.host}`);
  }
  const peaches = inventory.repositories.find((r) => r.repository === 'gusbavia/the-world-of-peaches');
  assert.equal(peaches.html_components.length, 17);
  const city = inventory.repositories.find((r) => r.repository === 'gusbavia/city-sustainability-scorecard');
  assert.equal(city.html_components.length, 74);
  assert.ok(peaches.media.every((m) => m.rights), 'every media file needs a rights note');
});

test('crop geometry maps the author screenshot box onto a box of the same aspect', () => {
  const g = cropBackground([5104, 2872], [1073, 562, 4988, 1398]);
  assert.equal(g.aspectRatio, '3915 / 836');
  assert.equal(g.backgroundSize, '130.370% auto');
  assert.equal(g.backgroundPosition, '90.244% 27.603%');
  assert.throws(() => cropBackground([100, 100], [0, 0, 200, 50]), RangeError);
});

test('gallery links accept repository paths and https only', () => {
  assert.equal(safeHref('docs/evidence/vf-03/report.json'), '../docs/evidence/vf-03/report.json');
  assert.equal(safeHref('https://github.com/x'), 'https://github.com/x');
  assert.equal(safeHref('javascript:alert(1)'), null);
  assert.equal(safeHref('../../etc/passwd'), null);
  assert.equal(safeHref('http://insecure.example'), null);
});

test('entry validation catches missing evidence and unreviewed faithful claims', () => {
  const pending = catalog.entries.find((e) => e.id === 'peaches-kpi-row');
  assert.ok(entryProblems({ ...pending, evidence: { paired_images: [] } }).some((p) => p.includes('paired')));
  assert.ok(entryProblems({ ...pending, fidelity_status: 'SOURCE_FAITHFUL' }).some((p) => p.includes('reviewer_verdict')));
  assert.ok(entryProblems({ ...pending, comparison: {} }).some((p) => p.includes('comparison.typography')));
  const groups = groupByFidelity(catalog.entries);
  assert.deepEqual([...groups.keys()], FIDELITY_STATES);
});

test('the gallery counts the entries it shows, not one with an unknown status', () => {
  const groups = groupByFidelity([{ fidelity_status: 'SOURCE_FAITHFUL' }, { fidelity_status: 'NEARLY_FAITHFUL' }, null, { fidelity_status: 'LEGACY_GENERIC' }]);
  assert.equal(statusLine([...groups.values()].flat(), '2026-01-01'), '1 source-based pattern(s), 1 legacy demo(s) \u00b7 catalog updated 2026-01-01');
});

test('every underscore of a comparison dimension becomes a space', () => {
  assert.equal(dimensionLabel('small_screen_order'), 'small screen order');
});

test('an address cannot leave the CSS url it is written into', () => {
  const plain = 'https://raw.githubusercontent.com/a/b/c%20d.png?x=(1)';
  assert.equal(cssUrl(plain), `url("${plain}")`);
  const hostile = safeHref('https://example.com/a.png"), url("https://example.org/b\\\n');
  assert.equal(cssUrl(hostile), 'url("https://example.com/a.png%22), url(%22https://example.org/b%5C%0A")');
});
