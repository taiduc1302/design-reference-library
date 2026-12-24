import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(join(ROOT, path), 'utf8');
const catalog = JSON.parse(read('catalog/web-interaction-references.json'));
const doc = read('docs/WEB_INTERACTION_REFERENCES.md');
const upstreams = JSON.parse(read('catalog/upstreams.json'));
const items = catalog.items;

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TEXT_FIELDS = ['pattern', 'what_it_does', 'why_it_works', 'mechanics', 'accessibility', 'risks'];
const SITE_LICENCE = 'NO_LICENCE_ALL_RIGHTS_RESERVED';

function repoPath(path, where) {
  assert.equal(typeof path, 'string', where);
  assert.ok(!path.startsWith('/') && !path.includes('..') && !/^[a-z]+:/i.test(path) && !path.includes('\\'), `${where}: repository-relative path required, got ${path}`);
  assert.ok(existsSync(join(ROOT, path)), `${where}: ${path} does not exist`);
}

function validDate(value) {
  return DATE.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().startsWith(value);
}

test('catalog header and controlled vocabularies', () => {
  assert.equal(catalog.schema_version, 1);
  assert.ok(validDate(catalog.catalog_date));
  assert.match(catalog.classification_notice, /RESEARCH_LEAD never means SOURCE_REVIEWED, VISUALLY_CHECKED or ADOPTED/);
  assert.deepEqual(Object.keys(catalog.statuses).sort(), ['RESEARCH_LEAD', 'SOURCE_ADAPTATION_PENDING']);
  assert.deepEqual(Object.keys(catalog.licence_statuses).sort(), ['MIT', SITE_LICENCE]);
  assert.ok(Array.isArray(items) && items.length >= 6);
});

test('ids are unique kebab-case and every record has the required fields', () => {
  const ids = items.map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length, 'duplicate id');
  for (const item of items) {
    assert.match(item.id, ID, item.id);
    assert.ok(validDate(item.captured_on) && item.captured_on <= catalog.catalog_date, `${item.id}: captured_on`);
    assert.ok(Object.hasOwn(catalog.licence_statuses, item.licence_status), `${item.id}: licence_status ${item.licence_status}`);
    assert.ok(Object.hasOwn(catalog.statuses, item.status), `${item.id}: status ${item.status}`);
    for (const field of TEXT_FIELDS) {
      assert.equal(typeof item[field], 'string', `${item.id}.${field}`);
      assert.ok(item[field].trim().length >= (field === 'pattern' ? 8 : 30), `${item.id}.${field} too short`);
    }
    assert.ok(typeof item.location === 'string' && item.location.length >= 4, `${item.id}.location`);
    assert.match(item.summary_ru, /[А-Яа-яЁё]/, `${item.id}: summary_ru must be Russian`);
    assert.doesNotMatch(item.summary_en, /[А-Яа-яЁё]/, `${item.id}: summary_en must be English`);
    for (const key of ['summary_ru', 'summary_en']) assert.ok(item[key].length <= 200, `${item.id}.${key} longer than one line`);
    assert.ok('implementation' in item, `${item.id}: implementation pointer or null required`);
  }
});

test('URLs are https and carry no credentials, queries or fragments', () => {
  for (const item of items) {
    const url = new URL(item.site_url);
    assert.equal(url.protocol, 'https:', item.id);
    assert.equal(url.username + url.password, '', item.id);
    assert.equal(url.search + url.hash, '', item.id);
  }
});

test('site ideas stay research leads: no licence, nothing copied, captures not committed', () => {
  for (const item of items.filter((i) => i.licence_status === SITE_LICENCE)) {
    assert.equal(item.status, 'RESEARCH_LEAD', item.id);
    assert.ok(!item.licence_copy, `${item.id}: no licence copy can exist`);
    if (item.implementation) assert.equal(item.implementation.fidelity_status, 'ORIGINAL_CONCEPT', `${item.id}: unlicensed sites may only inspire original concepts`);
    assert.equal(item.observation?.captures_committed, false, item.id);
    repoPath(item.observation.notes, `${item.id}.observation.notes`);
    assert.ok(read(item.observation.notes).includes(item.site_url), `${item.id}: notes must cite the URL`);
  }
});

test('licensed items point at existing adaptations pinned to catalog/upstreams.json', () => {
  const pins = Object.fromEntries(upstreams.forks.map((f) => [f.upstream, f.upstream_sha]));
  for (const item of items.filter((i) => i.status === 'SOURCE_ADAPTATION_PENDING')) {
    assert.equal(item.licence_status, 'MIT', item.id);
    repoPath(item.licence_copy, `${item.id}.licence_copy`);
    assert.match(read(item.licence_copy), /MIT License/i, `${item.id}: licence copy`);
    const match = item.site_url.match(/^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/tree\/([0-9a-f]{40})$/);
    assert.ok(match, `${item.id}: pinned GitHub tree URL required`);
    assert.equal(match[2], pins[match[1]], `${item.id}: commit differs from catalog/upstreams.json`);
    assert.ok(item.implementation, `${item.id}: implementation required`);
    assert.equal(item.implementation.fidelity_status, 'SOURCE_ADAPTATION_PENDING', item.id);
  }
});

test('every implementation pointer exists in this repository', () => {
  for (const item of items.filter((i) => i.implementation)) {
    repoPath(item.implementation.path, `${item.id}.implementation.path`);
    repoPath(item.implementation.notes, `${item.id}.implementation.notes`);
    assert.ok(item.implementation.summary?.length >= 20, `${item.id}.implementation.summary`);
    if (item.implementation.fidelity_status === 'ORIGINAL_CONCEPT') {
      const notes = read(item.implementation.notes);
      assert.match(notes, /ORIGINAL_CONCEPT/, item.id);
      assert.match(notes, /Nothing was copied/i, item.id);
      assert.ok(notes.includes(item.site_url), `${item.id}: concept notes must cite the reference URL`);
    }
  }
});

test('the human-readable list covers every record', () => {
  for (const item of items) {
    assert.ok(doc.includes(`\`${item.id}\``), `${item.id} missing from docs/WEB_INTERACTION_REFERENCES.md`);
    assert.ok(doc.includes(item.site_url), `${item.id}: URL missing from the list`);
    assert.ok(doc.includes(item.summary_ru) && doc.includes(item.summary_en), `${item.id}: summaries differ from the JSON`);
  }
});

test('no capture of a reference site is committed', () => {
  const hosts = [...new Set(items.filter((i) => i.licence_status === SITE_LICENCE).map((i) => new URL(i.site_url).hostname.split('.').at(-2)))];
  const walk = (dir) => readdirSync(join(ROOT, dir)).flatMap((name) => {
    const rel = `${dir}/${name}`;
    return statSync(join(ROOT, rel)).isDirectory() ? walk(rel) : [rel];
  });
  const media = walk('docs').concat(walk('components')).filter((p) => /\.(png|jpe?g|webp|gif|mp4|webm|svg)$/i.test(p));
  for (const host of hosts) assert.deepEqual(media.filter((p) => p.toLowerCase().includes(host)), [], `capture named after ${host}`);
});
