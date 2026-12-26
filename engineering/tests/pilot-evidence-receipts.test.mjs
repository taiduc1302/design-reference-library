// The seven fixtures of docs/CHANMENG666_PILOT_ACCEPTANCE_2026-11-17.md (pilot A), the guards, and an audit that must
// catch a report in which the last text wins. All names, dates and texts are invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createReceipts, fingerprintOf} from '../pilots/evidence-receipts/receipts.mjs';
import {createLedger, verifyChain} from '../pilots/evidence-receipts/ledger.mjs';
import {REPEALED} from '../pilots/evidence-receipts/state.mjs';
import {buildReport, toMarkdown} from '../pilots/evidence-receipts/report.mjs';
import {auditReport} from '../pilots/evidence-receipts/audit.mjs';
import {agentKey, roster, runDemo, signed} from '../pilots/evidence-receipts/demo.mjs';

// A small driver: every command gets the next minute, and every report is audited.
function tender(events) {
  const receipts = createReceipts({roster, events});
  let minute = 0;
  const now = () => `2031-04-01T${String(8 + Math.floor(minute / 60)).padStart(2, '0')}:${String(minute++ % 60).padStart(2, '0')}:00Z`;
  const t = {
    receipts, now,
    version: (version_id, pages, more = {}) => receipts.discover({at: now(), source_id: 'berth', version_id,
      bytes: `${version_id} file`, pages, authority: `cover of ${version_id}`, ...more}).version,
    page: (version, page_id, bytes, ...requirements) => receipts.extract({at: now(), version, page_id, bytes,
      requirements: requirements.map(([requirement_id, text, change, evidence, withdraws]) => ({requirement_id, text, change, evidence, withdraws}))}),
    unreadable: (version, page_id, reason) => receipts.extract({at: now(), version, page_id, unreadable: reason}),
    close: version => receipts.closeScan({at: now(), version}),
    accept: (requirement_id, text, more = {}, key) => receipts.review(signed('review', receipts.document, {at: now(), requirement_id,
      fingerprint: text === REPEALED ? text : fingerprintOf(text), decision: 'accepted', actor: 'reviewer-1', evidence: 'review sheet 1', ...more}, key)),
    resolve: (hold, more = {}, key) => receipts.resolve(signed('resolve', receipts.document, {at: now(), hold, actor: 'reviewer-1', evidence: 'minutes, item 2', ...more}, key)),
    apply: (requirement_id, text, output = 'work plan') => receipts.apply({at: now(), requirement_id, fingerprint: fingerprintOf(text), output,
      by: 'reading-agent', evidence: 'plan revision 1'}),
    report() {
      const report = buildReport(receipts.events);
      assert.deepEqual(auditReport(receipts.events, report, {roster}), []);
      return report;
    },
    row: id => t.report().requirements.find(r => r.requirement_id === id),
    holds: () => t.report().queue.filter(q => q.what === 'decide'),
    kinds: kind => receipts.events.filter(e => e.kind === kind),
  };
  return t;
}
const reasons = t => t.holds().map(h => [h.requirement_id, h.reason.split(':')[0]]);
const base = (t, ...requirements) => {
  const v = t.version('Base', ['p1']);
  t.page(v, 'p1', 'base page', ...requirements);
  t.close(v);
  return v;
};

test('fixture 1: a base and two cumulative addenda with reissued page numbers keep every requirement', () => {
  const t = tender();
  const b = t.version('Base', ['p1', 'p2'], {scope: 'full'});
  t.page(b, 'p1', 'one', ['A', 'Close on 2 June.'], ['B', 'Keep a berth open.']);
  t.page(b, 'p2', 'two', ['C', 'Panels are 1.2 m wide.']);
  t.close(b);
  const a1 = t.version('Addendum 1', ['p1', 'n1'], {follows: 'Base'});
  t.page(a1, 'p1', 'one, first reissue', ['A', 'Close on 9 June.', 'supersedes', 'item 1'], ['B', 'Keep a berth  open.']);
  t.page(a1, 'n1', 'new sheet', ['D', 'Test the bolts.']);
  t.close(a1);
  const a2 = t.version('Addendum 2', ['p1', 'n1', 'n2'], {follows: 'Addendum 1'});
  t.page(a2, 'p1', 'one, second reissue', ['A', 'Close on 16 June.', 'supersedes', 'item 1'], ['B', 'Keep a berth open.']);
  t.page(a2, 'n1', 'new sheet', ['D', 'Test the bolts.']);
  t.page(a2, 'n2', 'newest sheet', ['E', 'Light the ramp.']);
  t.close(a2);
  const report = t.report();
  assert.deepEqual(report.requirements.map(r => [r.requirement_id, r.status, r.readings.length]),
    [['A', 'IN_FORCE', 3], ['B', 'IN_FORCE', 1], ['C', 'IN_FORCE', 1], ['D', 'IN_FORCE', 1], ['E', 'IN_FORCE', 1]]);
  assert.equal(t.row('A').in_force, fingerprintOf('Close on 16 June.'));
  assert.deepEqual(t.row('A').links.map(l => [l.type, l.evidence]), [['supersedes', 'item 1'], ['supersedes', 'item 1']]);
  assert.deepEqual(report.versions.map(v => [v.follows, v.authority]),
    [[null, 'cover of Base'], [b, 'cover of Addendum 1'], [a1, 'cover of Addendum 2']]);
  assert.deepEqual(t.kinds('page_reissued').map(e => [e.body.version === a1 ? 1 : 2, e.body.page_id, e.body.changed]),
    [[1, 'p1', true], [2, 'p1', true], [2, 'p1', true], [2, 'n1', false]]);
  assert.deepEqual(t.holds(), []);
});

test('fixture 2: the same page number with other bytes keeps both pages and asks a person', () => {
  const t = tender();
  const b = base(t, ['A', 'Close on 2 June.']);
  t.page(b, 'p1', 'another page with the same number', ['A', 'Close on 9 June.']);
  assert.deepEqual(t.holds().map(h => h.reason.split(':')[0]), ['same_page_different_bytes', 'conflicting_text']);
  assert.equal(t.row('A').readings.length, 2);
  assert.equal(t.row('A').in_force, fingerprintOf('Close on 2 June.'));

  // The same label on another file, and a version that does not say what it follows.
  const twin = t.version('Base', ['p1'], {bytes: 'another base file'});
  assert.notEqual(twin, b);
  const loose = t.version('Loose sheet', ['s1']);
  t.page(loose, 's1', 'loose', ['A', 'Close on 30 June.', 'supersedes', 'says so itself']);
  assert.deepEqual(t.holds().slice(2).map(h => [h.version, h.reason.split(':')[0]]),
    [[twin, 'same_label_different_bytes'], [twin, 'unknown_order'], [loose, 'unknown_order'], [loose, 'conflicting_text']]);
  assert.equal(t.row('A').in_force, fingerprintOf('Close on 2 June.'));
});

test('fixture 3: identical bytes under another page number are reported and not counted twice', () => {
  const t = tender();
  const b = t.version('Base', ['p1', 'p7']);
  t.page(b, 'p1', 'same bytes', ['A', 'Close on 2 June.']);
  t.page(b, 'p7', 'same bytes', ['A', 'Close on 2 June.']);
  t.close(b);
  assert.deepEqual(t.kinds('duplicate_found').map(e => e.body.same_bytes_as), [`${b} p1`]);
  assert.equal(t.report().totals.requirements, 1);
  assert.deepEqual(t.row('A').readings[0].seen.map(s => s.page_id), ['p1', 'p7']);
  assert.deepEqual(t.holds(), []);
  // The same bytes, but this time the reader found less on them.
  const again = t.version('Copy', ['p1'], {follows: 'Base'});
  t.page(again, 'p1', 'same bytes');
  t.close(again);
  assert.deepEqual(reasons(t), [[null, 'extraction_mismatch'], ['A', 'missing_in_second_reading']]);
  // The same list in another order is the same reading.
  const u = tender(), v = u.version('Base', ['p1', 'p2']);
  u.page(v, 'p1', 'bytes', ['A', 'two'], ['B', 'bolts']);
  u.page(v, 'p2', 'bytes', ['B', 'bolts'], ['A', 'two']);
  assert.deepEqual(reasons(u), []);
});

test('fixture 4: a requirement that is gone without a stated repeal is held, not erased', () => {
  for (const more of [{}, {scope: 'full'}]) {
    const t = tender();
    base(t, ['A', 'Close on 2 June.'], ['B', 'Test the bolts.']);
    const a1 = t.version('Addendum 1', [more.scope ? 'x1' : 'p1'], {follows: 'Base', ...more});
    t.page(a1, more.scope ? 'x1' : 'p1', 'reissued', ['A', 'Close on 2 June.']);
    t.close(a1);
    assert.deepEqual(t.holds().map(h => [h.requirement_id, h.reason.split(':')[0]]), [['B', 'gone_without_repeal']]);
    assert.deepEqual([t.row('B').status, t.row('B').in_force], ['HELD', fingerprintOf('Test the bolts.')]);
    // Only a person ends it, by keeping the text or by confirming the repeal.
    assert.equal(t.resolve(t.holds()[0].hold, {keep: REPEALED}).ok, true);
    assert.equal(t.row('B').status, 'REPEALED');
    assert.equal(t.row('B').readings[0].text, 'Test the bolts.');
  }
});

test('fixture 4, when the order or an earlier page becomes known only after the scan was closed', () => {
  const late = {
    'the order is settled by a person'(t) {
      const b = t.version('Base', ['p1'], {scope: 'full'}), a1 = t.version('Addendum 1', ['p1'], {scope: 'full'});
      t.page(b, 'p1', 'one', ['A', 'two'], ['B', 'bolts']);
      t.page(a1, 'p1', 'one again', ['A', 'two']);
      [b, a1].forEach(t.close);
      return () => t.resolve(t.holds()[0].hold, {follows: b});
    },
    'the version between arrives last'(t) {
      base(t, ['A', 'two'], ['B', 'bolts']);
      const a2 = t.version('Addendum 2', ['p1'], {follows: 'Addendum 1'});
      t.page(a2, 'p1', 'one again', ['A', 'two']);
      t.close(a2);
      const a1 = t.version('Addendum 1', ['n1'], {follows: 'Base'});
      t.page(a1, 'n1', 'new sheet');
      t.close(a1);
      return () => t.resolve(t.holds()[0].hold, {follows: a1});
    },
    'the page of the base is read last'(t) {
      const b = t.version('Base', ['p1', 'p2']), a1 = t.version('Addendum 1', ['p1'], {follows: 'Base', scope: 'full'});
      t.page(b, 'p1', 'one', ['A', 'two']);
      t.unreadable(b, 'p2', 'black scan');
      t.page(a1, 'p1', 'one again', ['A', 'two']);
      [b, a1].forEach(t.close);
      return () => t.page(b, 'p2', 'readable now', ['B', 'bolts']);
    },
  };
  for (const [name, story] of Object.entries(late)) {
    const t = tender(), last = story(t);
    assert.equal(reasons(t).some(([id]) => id === 'B'), false, `${name}: nothing to ask yet`);
    assert.equal(last().ok, true);
    assert.deepEqual(reasons(t), [['B', 'gone_without_repeal']], name);
    assert.equal(t.row('B').status, 'HELD');
    // Asked once: the answer is not asked for again, whatever comes next.
    assert.equal(t.resolve(t.holds()[0].hold, {keep: fingerprintOf('bolts')}).ok, true);
    t.accept('B', 'bolts');
    assert.deepEqual(t.holds(), [], name);
  }
});

test('a version that dropped a requirement is not asked about when a later one shows it again', () => {
  const t = tender();
  base(t, ['A', 'two'], ['B', 'bolts']);
  const a1 = t.version('Addendum 1', ['n1'], {follows: 'Base'});
  t.page(a1, 'n1', 'x', ['B', undefined, 'repeals', 'item 1']);
  const a2 = t.version('Addendum 2', ['p1'], {follows: 'Addendum 1', scope: 'full'}); // without B, as it should be
  t.page(a2, 'p1', 'y', ['A', 'two']);
  const a3 = t.version('Addendum 3', ['n3'], {follows: 'Addendum 2'});
  t.page(a3, 'n3', 'z', ['B', 'bolts', 'supersedes', 'item 1: B is back']);
  [a1, a2, a3].forEach(t.close);
  assert.deepEqual(t.holds(), []);
  assert.deepEqual([t.row('B').status, t.row('B').evidence], ['IN_FORCE', 'item 1: B is back']);
});

test('gone is also what stood on the reissued page before its text was changed on another sheet', () => {
  const t = tender();
  base(t, ['A', 'two'], ['B', 'bolts']);
  const a1 = t.version('Addendum 1', ['n1'], {follows: 'Base'});
  t.page(a1, 'n1', 'loose sheet', ['A', 'nine', 'supersedes', 'item 1']);
  t.close(a1);
  const a2 = t.version('Addendum 2', ['p1'], {follows: 'Addendum 1'});
  t.page(a2, 'p1', 'one again', ['B', 'bolts']);
  t.close(a2);
  assert.deepEqual(reasons(t), [['A', 'gone_without_repeal']]);
});

test('a text that replaces something never seen is held, and its evidence is in the report', () => {
  const t = tender();
  base(t, ['R-01', 'Bids close 2 June.']);
  t.accept('R-01', 'Bids close 2 June.');
  const a1 = t.version('Addendum 1', ['n1'], {follows: 'Base'});
  t.page(a1, 'n1', 'new', ['R-1', 'Bids close 9 June.', 'supersedes', 'item 1: the closing date is replaced']); // R-1 is not R-01
  t.close(a1);
  assert.deepEqual(reasons(t), [['R-1', 'nothing_to_change']]);
  assert.match(toMarkdown(t.report()), /no older text of this id is known; it says: item 1: the closing date is replaced/);
  assert.match(t.apply('R-01', 'Bids close 2 June.').reason, /1 open hold/);
  // The way out: read the page again with the right id, and let a person drop the wrong one.
  t.page(a1, 'n1', 'new', ['R-01', 'Bids close 9 June.', 'supersedes', 'item 1: the closing date is replaced']);
  t.close(a1);
  assert.equal(t.row('R-01').in_force, fingerprintOf('Bids close 9 June.'));
  for (const {hold, requirement_id} of t.holds()) assert.equal(t.resolve(hold, requirement_id ? {keep: REPEALED} : {}).ok, true);
  assert.deepEqual([t.row('R-1').status, t.holds()], ['REPEALED', []]);
});

test('a second delivery of a page names every requirement that it does not show any more', () => {
  const t = tender(), b = base(t, ['A', 'two'], ['B', 'bolts']);
  t.accept('A', 'two');
  t.accept('B', 'bolts');
  t.apply('B', 'bolts', 'test plan');
  t.page(b, 'p1', 'the page again', ['A', 'two']);
  t.close(b);
  assert.deepEqual(reasons(t), [[null, 'same_page_different_bytes'], ['B', 'missing_in_second_reading']]);
  assert.deepEqual([t.row('B').stage, t.row('B').stale_outputs, t.row('A').stage], ['EXTRACTED', ['test plan'], 'REVIEWED']);
  t.resolve(t.holds()[0].hold);
  assert.deepEqual([t.report().ready, t.holds().length], [false, 1], 'the answer about the page is no answer about B');
});

test('evidence that comes after a person has answered opens the question again', () => {
  const t = tender();
  base(t, ['A', 'two']);
  const a1 = t.version('Addendum 1', ['n1', 'n2'], {follows: 'Base'});
  t.page(a1, 'n1', 'x', ['A', 'nine']);
  t.resolve(t.holds()[0].hold, {keep: fingerprintOf('two')});
  t.page(a1, 'n2', 'y', ['A', 'nine', 'supersedes', 'item 5: two is replaced']);
  assert.deepEqual(reasons(t), [['A', 'conflicting_text']]);
  assert.match(t.holds()[0].reason, /item 5: two is replaced/);
});

test('two versions that follow the same one: a person is asked for the order, and either can be moved', () => {
  const t = tender();
  const b = t.version('Base', ['p1'], {scope: 'full'});
  t.page(b, 'p1', 'one', ['A', 'two']);
  const a2 = t.version('Addendum 2', ['p1'], {follows: 'Base', scope: 'full'}); // it means "the tender", not "after the base"
  t.page(a2, 'p1', 'two', ['A', 'two']);
  const a1 = t.version('Addendum 1', ['p1'], {follows: 'Base'});
  t.page(a1, 'p1', 'three', ['A', 'two'], ['C', 'lights']);
  [b, a2, a1].forEach(t.close);
  assert.deepEqual(t.holds().map(h => [h.version, h.reason.split(':')[0]]), [[a2, 'unknown_order'], [a1, 'unknown_order']]);
  t.resolve(t.holds()[1].hold);
  assert.equal(t.resolve(t.holds()[0].hold, {follows: a1}).ok, true);
  assert.deepEqual(reasons(t), [['C', 'gone_without_repeal']], 'only now it is known that Addendum 2 came last');
  // The same question when it is a person's answer that puts two versions behind one.
  const a3 = t.version('Addendum 3', ['n3'], {follows: 'Adendum 2'});
  t.resolve(t.holds().find(h => h.version === a3).hold, {follows: a1});
  assert.deepEqual(t.holds().filter(h => !h.requirement_id).map(h => h.version), [a2, a3]);
});

test('when nobody can say which version came first, what only one of them shows is asked about', () => {
  const t = tender();
  base(t, ['A', 'two'], ['B', 'bolts']);
  const x = t.version('Undated reissue', ['p1'], {scope: 'full'});
  t.page(x, 'p1', 'again', ['A', 'two']);
  t.close(x);
  assert.deepEqual(reasons(t), [[null, 'unknown_order']], 'the order comes first: it may answer the rest');
  t.resolve(t.holds()[0].hold, {evidence: 'the owner does not know either'});
  assert.deepEqual(reasons(t), [['B', 'gone_without_repeal']]);
  // The audit comes to the same question by itself.
  const silent = createLedger();
  for (const e of t.receipts.events) if (e.body.reason !== 'gone_without_repeal') silent.append(e.kind, e.at, e.cause, e.body);
  assert.deepEqual(auditReport(silent.events, buildReport(silent.events), {roster}).map(p => p.code), ['DROP_UNASKED']);
});

test('an addendum that withdraws another one as a whole puts everything that it had settled to a person', () => {
  const t = tender();
  base(t, ['A', 'two'], ['B', 'bolts'], ['D', 'paint']);
  const a1 = t.version('Addendum 1', ['n1'], {follows: 'Base'});
  t.page(a1, 'n1', 'x', ['A', 'nine', 'supersedes', 'item 1'], ['C', 'lights'], ['D', undefined, 'repeals', 'item 2']);
  t.close(a1);
  t.accept('A', 'nine');
  const a2 = t.version('Addendum 2', ['m1'], {follows: 'Addendum 1'});
  t.page(a2, 'm1', 'y', ['W', 'Addendum 1 is withdrawn in full.', undefined, undefined, 'Addendum 1'],
    ['V', 'Addendum 7 is withdrawn.', undefined, undefined, 'Addendum 7']);
  t.close(a2);
  assert.deepEqual(reasons(t).sort(), [[null, 'unknown_withdrawal'], ['A', 'source_withdrawn'], ['C', 'source_withdrawn'], ['D', 'source_withdrawn']]);
  assert.equal(t.row('A').stage, 'EXTRACTED');
  for (const {hold, requirement_id: id} of t.holds())
    t.resolve(hold, id ? {keep: {A: fingerprintOf('two'), C: REPEALED, D: fingerprintOf('paint')}[id]} : {});
  assert.deepEqual([t.holds(), ...['A', 'C', 'D'].map(id => t.row(id).in_force)], [[], fingerprintOf('two'), REPEALED, fingerprintOf('paint')]);
});

test('a stated repeal needs evidence, and a repealed requirement stays in the report', () => {
  const t = tender();
  base(t, ['A', 'Paint the shelter.'], ['B', 'Test the bolts.']);
  const a1 = t.version('Addendum 1', ['n1'], {follows: 'Base'});
  t.page(a1, 'n1', 'new', ['A', undefined, 'repeals', 'item 3'], ['B', undefined, 'repeals'], ['Z', undefined, 'repeals', 'item 4']);
  assert.deepEqual([t.row('A').status, t.row('A').readings[0].text], ['REPEALED', 'Paint the shelter.']);
  assert.deepEqual(t.holds().map(h => [h.requirement_id, h.reason.split(':')[0]]), [['B', 'unproven_repeal'], ['Z', 'unproven_repeal']]);
  assert.match(t.holds()[1].reason, /never seen; it says: item 4/);
  const a2 = t.version('Addendum 2', ['n1'], {follows: 'Addendum 1'});
  t.page(a2, 'n1', 'cumulative', ['A', undefined, 'repeals', 'item 3']);
  assert.equal(t.holds().length, 2, 'the same repeal, stated again, is no new question');
  t.page(a2, 'n2', 'undeclared sheet', ['A', 'Paint the shelter.']);
  assert.deepEqual(t.holds().slice(2).map(h => h.reason.split(':')[0]), ['undeclared_page', 'conflicting_text']);
});

test('fixture 5: an unreadable or omitted page keeps the scan incomplete and the queue open', () => {
  const t = tender();
  const b = t.version('Base', ['p1', 'p2', 'p3']);
  t.page(b, 'p1', 'one', ['A', 'Close on 2 June.']);
  t.receipts.extract({at: t.now(), version: b, page_id: 'p2', unreadable: 'black scan'});
  t.close(b);
  assert.equal(t.accept('A', 'Close on 2 June.').ok, true);
  assert.deepEqual(t.report().queue, [{what: 'read', version: b, reason: 'missing: p3; unreadable: p2'}]);
  assert.equal(t.report().ready, false);
  assert.match(t.apply('A', 'Close on 2 June.').reason, /reading is not complete: Base/);
  // A shorter page list for the same file must not close the gap.
  assert.equal(t.receipts.discover({at: t.now(), source_id: 'berth', version_id: 'Base', bytes: 'Base file', pages: ['p1'],
    authority: 'cover of Base'}).ok, false);
  t.page(b, 'p2', 'two');
  t.page(b, 'p3', 'three');
  assert.equal(t.report().queue[0].reason, 'the reading of this version was not closed');
  t.close(b);
  assert.equal(t.report().ready, true);
  assert.equal(t.apply('A', 'Close on 2 June.').ok, true);
});

test('a page that could not be read is asked about, also when the list does not name it or when it was read before', () => {
  for (const [page_id, reason] of [['p1a', 'undeclared_page'], ['p1', 'unreadable_delivery']]) {
    const t = tender(), b = base(t, ['A', 'two']);
    t.unreadable(b, page_id, 'black scan');
    t.close(b);
    t.accept('A', 'two');
    assert.deepEqual(reasons(t), [[null, reason]]);
    assert.match(t.holds()[0].reason, /could not be read: black scan/);
    assert.equal(t.report().ready, false);
    assert.match(toMarkdown(t.report()), new RegExp(`Base ${page_id} .*black scan`));
    assert.match(t.apply('A', 'two').reason, /1 open hold/);
    assert.equal(t.resolve(t.holds()[0].hold, {evidence: 'the sheet belongs to another document'}).ok, true);
    assert.equal(t.report().ready, true);
  }
});

test('fixture 6: an approval that is not a signed decision of a person is refused and recorded', () => {
  const t = tender();
  const text = 'Close on 2 June.';
  base(t, ['A', text]);
  const refused = [
    t.accept('A', text, {actor: 'reading-agent'}, agentKey),
    t.accept('A', text, {}, agentKey), // the agent writes the reviewer's name and signs with its own key
    t.receipts.review({at: t.now(), requirement_id: 'A', fingerprint: fingerprintOf(text), decision: 'accepted', actor: 'reviewer-1', evidence: 'x'}),
    t.receipts.review({...signed('review', t.receipts.document, {at: t.now(), requirement_id: 'A', fingerprint: fingerprintOf(text), decision: 'rejected',
      actor: 'reviewer-1', evidence: 'x'}), decision: 'accepted'}), // a signed "no", changed to "yes"
    t.accept('A', text, {evidence: ' '}),
    t.accept('A', text, {actor: 'nobody'}),
    t.accept('A', 'Another text.'),
    t.accept('Q', text),
    t.apply('A', text),
  ];
  assert.deepEqual(refused.map(r => r.reason), ['only a person can make this decision',
    'the signature does not belong to this person and this decision', 'the decision is not signed',
    'the signature does not belong to this person and this decision', 'no evidence of the decision was given',
    'the actor is not on the roster', 'the review is about a text that is not in force',
    'this requirement was never extracted', 'there is no valid review of this text']);
  assert.equal(t.report().refusals.length, refused.length);
  assert.deepEqual([t.row('A').stage, t.row('A').reviewed_at, t.row('A').applied_at], ['EXTRACTED', null, null]);
  t.accept('A', text, {decision: 'rejected'});
  assert.match(t.apply('A', text).reason, /rejected/);
});

test('fixture 7: the same input again changes nothing, also in a saved ledger', () => {
  const receipts = runDemo();
  const first = JSON.stringify(receipts.events);
  runDemo(receipts);
  assert.equal(JSON.stringify(receipts.events), first);
  const reloaded = runDemo(createReceipts({roster, events: JSON.parse(first)}));
  assert.equal(JSON.stringify(reloaded.events), first);
  assert.equal(JSON.stringify(runDemo().events), first, 'a new ledger gets the same identifiers');
  // The same page, found again on another day, is the same observation.
  const t = tender(), b = base(t, ['A', 'Close on 2 June.']);
  const n = t.receipts.events.length;
  assert.equal(t.page(b, 'p1', 'base page', ['A', 'Close on 2 June.']).replayed, true);
  assert.equal(t.close(b).replayed, true);
  assert.equal(t.receipts.events.length, n);
});

test('a person can take an approval back: the row, the output and the queue show it', () => {
  const t = tender();
  base(t, ['A', 'two']);
  t.accept('A', 'two');
  t.apply('A', 'two', 'calendar');
  assert.equal(t.report().ready, true);
  assert.equal(t.accept('A', 'two', {decision: 'rejected', evidence: 'wrong sheet'}).ok, true);
  const {stage, stale_outputs, applied_at} = t.row('A');
  assert.deepEqual([stage, stale_outputs, applied_at, t.report().ready], ['REJECTED', ['calendar'], null, false]);
  assert.deepEqual(t.report().queue.map(q => q.what), ['review', 'redo']);
  assert.match(t.apply('A', 'two').reason, /rejected/);
});

test('a decision holds for its document, its kind and its time, and may be handed in later', () => {
  const t = tender(), other = tender();
  base(t, ['A', 'two']);
  other.version('Other base', ['p1']);
  const text = {requirement_id: 'A', fingerprint: fingerprintOf('two'), decision: 'accepted', actor: 'reviewer-1', evidence: 'sheet 1'};
  const hand = (...args) => t.receipts.review(signed(...args)).reason;
  assert.match(hand('review', other.receipts.document, {at: t.now(), ...text}), /not signed for this document/);
  assert.match(hand('resolve', t.receipts.document, {at: t.now(), ...text, kind: 'resolve'}), /does not belong to this person and this decision/);
  assert.match(hand('review', t.receipts.document, {at: t.now(), ...text, signed_at: undefined}), /does not say when/);
  assert.match(hand('review', t.receipts.document, {at: t.now(), ...text, signed_at: '2031-04-01T07:00:00Z'}), /before the latest evidence/);
  assert.match(hand('review', t.receipts.document, {at: t.now(), ...text, signed_at: '2031-04-01T23:00:00Z'}), /after it was handed in/);
  assert.equal(t.report().refusals.length, 5, 'each of them left a trace');
  // Signed, then something else is written down, then handed in. The receipt shows the time of signing.
  const early = signed('review', t.receipts.document, {at: t.now(), ...text});
  t.apply('A', 'two');
  assert.equal(t.receipts.review({...early, at: t.now()}).ok, true);
  assert.equal(t.row('A').reviewed_at, early.signed_at);
  // The same paper again is no second approval, not even after new evidence has ended the first one.
  t.page(t.version('Addendum 1', ['n1'], {follows: 'Base'}), 'n1', 'x', ['A', 'nine']);
  t.resolve(t.holds()[0].hold, {keep: fingerprintOf('two')});
  assert.equal(t.receipts.review({...early, at: t.now()}).replayed, true);
  assert.equal(t.row('A').stage, 'EXTRACTED');
  // An answer that was signed before the question was asked, and a second document in the same ledger.
  t.page(t.version('Addendum 2', ['n2'], {follows: 'Addendum 1'}), 'n2', 'y', ['A', 'ten']);
  assert.match(t.resolve(t.holds()[0].hold, {keep: fingerprintOf('ten'), signed_at: early.signed_at}).reason, /before the question was asked/);
  assert.match(t.receipts.discover({at: t.now(), source_id: 'pier', version_id: 'Base', bytes: 'x', pages: ['p1'], authority: 'cover'}).reason,
    /this ledger follows another document: berth/);
});

test('the report shows who settled a text, where it stands and on what evidence', () => {
  const t = tender();
  base(t, ['A', 'two'], ['B', 'bolts']);
  const a1 = t.version('Addendum 1', ['p1'], {follows: 'Base'});
  t.page(a1, 'p1', 'again', ['A', 'nine', 'supersedes', 'item 1']);
  t.close(a1);
  const asked = t.kinds('hold_opened')[0].at;
  t.resolve(t.holds()[0].hold, {keep: REPEALED, evidence: 'owner letter 7 says deleted'});
  const b = t.row('B');
  assert.deepEqual([b.evidence, b.decided_by, b.where, b.discovered_at, b.extracted_at],
    ['owner letter 7 says deleted', 'reviewer-1', [{version: a1, page_id: null}], t.kinds('version_discovered')[1].at, asked]);
  assert.deepEqual(b.links.map(l => [l.type, l.to, l.evidence]), [['resolved', REPEALED, 'owner letter 7 says deleted']]);
  const text = toMarkdown(t.report());
  assert.match(text, /\| A \| IN_FORCE \| EXTRACTED \| nine \| Addendum 1 p1 \| item 1 \| "two" \(Base p1\) \|/);
  assert.match(text, /\| B \| REPEALED \| EXTRACTED \| REPEALED \| Addendum 1 \| owner letter 7 says deleted; decided by reviewer-1 \|/);
  assert.match(text, /hold resolved \| B \| Addendum 1 \| reviewer-1 \| keep REPEALED; evidence: owner letter 7 says deleted/);
});

test('two files with one label, and one file with two labels, can be told apart in the report', () => {
  const t = tender();
  t.version('Base', ['p1']);
  t.version('Base', ['p1'], {bytes: 'other file'});
  t.version('Copy', ['p1'], {bytes: 'Base file', follows: 'Base'});
  const text = toMarkdown(t.report()), names = t.report().versions.map(v => v.name);
  assert.match(names[0], /^Base \[[0-9a-f]{8}\]$/);
  assert.equal(new Set(names).size, 3);
  assert.ok(text.includes(`| decide | - | ${names[1]} | same_label_different_bytes`));
  assert.ok(text.includes(`duplicate found | - | Copy | - | the same bytes as ${names[0]}`));
});

test('nothing is ready before a document was recorded', () => {
  assert.equal(buildReport([]).ready, false);
  assert.match(toMarkdown(buildReport([])), /Not ready: no document was recorded yet/);
});

test('new evidence ends a review and marks the output that was built on it', () => {
  const t = tender();
  base(t, ['A', 'Close on 2 June.']);
  t.accept('A', 'Close on 2 June.');
  t.apply('A', 'Close on 2 June.', 'calendar');
  const {discovered_at, extracted_at, reviewed_at, applied_at, stage} = t.row('A');
  assert.equal(stage, 'APPLIED');
  assert.equal(new Set([discovered_at, extracted_at, reviewed_at, applied_at]).size, 4, 'four receipts, four times');
  const a1 = t.version('Addendum 1', ['n1'], {follows: 'Base'});
  t.page(a1, 'n1', 'new', ['A', 'Close on 9 June.', 'supersedes', 'item 1']);
  t.close(a1);
  assert.deepEqual([t.row('A').stage, t.row('A').reviewed_at, t.row('A').stale_outputs], ['EXTRACTED', null, ['calendar']]);
  assert.match(t.apply('A', 'Close on 9 June.').reason, /no valid review/);
  t.accept('A', 'Close on 9 June.');
  assert.equal(t.apply('A', 'Close on 9 June.', 'calendar').ok, true);
  assert.equal(t.kinds('review_invalidated').length, 1);
  assert.deepEqual([t.row('A').stale_outputs, t.report().ready], [[], true], 'the calendar was made again');
});

test('an open hold stops the review of its requirement and every output', () => {
  const t = tender();
  const b = base(t, ['A', 'two'], ['B', 'bolts']);
  t.accept('A', 'two');
  t.accept('B', 'bolts');
  t.page(b, 'p1', 'the page again', ['A', 'nine'], ['B', 'bolts']);
  t.close(b);
  assert.equal(t.row('A').reviewed_at, null);
  assert.match(t.accept('A', 'two').reason, /open hold on this requirement/);
  assert.match(t.apply('B', 'bolts').reason, /2 open hold\(s\)/, 'B itself is clean, but the reading is not');
  const [page, text] = t.holds();
  assert.match(t.resolve(text.hold, {keep: fingerprintOf('ten')}).reason, /known text/);
  assert.match(t.resolve(page.hold, {keep: fingerprintOf('two')}).reason, /about a document/);
  assert.equal(t.resolve(page.hold).ok && t.resolve(text.hold, {keep: fingerprintOf('two')}).ok, true);
  assert.match(t.resolve(page.hold).reason, /no such open hold/);
  assert.equal(t.apply('B', 'bolts').ok, true);
  // The person kept the old text, but the old review was made without knowing the other one.
  assert.match(t.apply('A', 'two').reason, /no valid review/);
  const claimed = structuredClone(t.report());
  claimed.requirements[0].stage = 'REVIEWED';
  assert.deepEqual(auditReport(t.receipts.events, claimed, {roster}).map(p => p.code), ['NOT_REVIEWED']);
  assert.equal(t.accept('A', 'two').ok && t.apply('A', 'two').ok, true);
});

test('an addendum that arrives late, or claims a change without evidence, never wins by itself', () => {
  const t = tender();
  base(t, ['A', 'two'], ['B', 'two']);
  const a2 = t.version('Addendum 2', ['n2'], {follows: 'Addendum 1'}); // Addendum 1 is not there yet
  assert.match(t.holds()[0].reason, /unknown_order: it follows "Addendum 1", which is not one known version/);
  const a1 = t.version('Addendum 1', ['n1'], {follows: 'Base'});
  assert.equal(t.resolve(t.holds()[0].hold, {follows: a2}).ok, false);
  assert.equal(t.resolve(t.holds()[0].hold, {follows: a1}).ok, true);
  t.page(a2, 'n2', 'second', ['A', 'sixteen', 'supersedes', 'item 1'], ['B', 'nine', 'supersedes']);
  t.page(a1, 'n1', 'first', ['A', 'nine', 'supersedes', 'item 1']);
  assert.equal(t.row('A').in_force, fingerprintOf('sixteen'));
  const [noEvidence, late] = t.holds();
  assert.deepEqual([noEvidence, late].map(h => [h.requirement_id, h.reason.split(': ')[1].split(';')[0]]),
    [['B', 'it names no evidence for the change'], ['A', 'it does not come after the text in force']]);
  assert.equal(t.resolve(late.hold, {keep: fingerprintOf('nine')}).ok, false, 'an old question must not undo a newer text');
  assert.equal(t.resolve(late.hold, {keep: fingerprintOf('sixteen')}, agentKey).ok, false);
  assert.equal(t.resolve(late.hold, {keep: fingerprintOf('sixteen')}).ok, true);
  assert.equal(t.resolve(noEvidence.hold, {keep: fingerprintOf('nine')}).ok, true);
  assert.deepEqual([t.row('A').in_force, t.row('B').in_force], [fingerprintOf('sixteen'), fingerprintOf('nine')]);
});

test('one version that says two things about a requirement is a conflict, in either order', () => {
  for (const order of [[0, 1], [1, 0]]) {
    const t = tender();
    base(t, ['A', 'two']);
    const a1 = t.version('Addendum 1', ['n1', 'n2'], {follows: 'Base'});
    const pages = [() => t.page(a1, 'n1', 'x', ['A', 'nine', 'supersedes', 'item 1']), () => t.page(a1, 'n2', 'y', ['A', 'two'])];
    order.forEach(i => pages[i]());
    assert.deepEqual(t.holds().map(h => h.requirement_id), ['A']);
    assert.equal(t.kinds('requirement_superseded').length, order[0] ? 0 : 1, 'the first text of a version is not replaced by its second');
  }
});

test('120 random tenders lose nothing: every text fed in is in the report, and the audit agrees', () => {
  let seed = 20260101;
  const pick = (...list) => list[(seed = (seed * 48271) % 2147483647) % list.length]; // the same "random" on every machine
  const totals = {texts: 0, holds: 0, outputs: 0};
  for (let round = 0; round < 120; round++) {
    const t = tender(), fed = new Set(), versions = [], tidy = round % 2 === 0; // every second tender is in good order
    for (let step = 0; step < 10; step++) {
      if (!versions.length || pick(true, false, false, false)) {
        const labels = versions.map((_, i) => `V${i}`);
        versions.push(t.version(`V${versions.length}`, ['p1', 'p2'], {follows: (tidy ? labels.at(-1) : pick(null, ...labels)) ?? null, scope: pick('partial', 'full')}));
      }
      const v = tidy ? versions.at(-1) : pick(...versions);
      for (const page_id of tidy ? ['p1', 'p2'] : [pick('p1', 'p2', 'p3')]) {
        const lines = pick([1], [1, 2], []).map(() => {
          const change = pick(undefined, 'supersedes', 'repeals');
          return [pick('A', 'B', 'C'), change === 'repeals' ? undefined : pick('one', 'two', 'three'), change, tidy ? 'item 1' : pick('item 1', '')];
        });
        t.page(v, page_id, `${tidy ? `${v} ${page_id}` : ''} bytes ${pick(1, 2, 3)}`, ...lines);
        for (const [id, text] of lines) if (text) fed.add(`${id} ${text}`);
      }
      if (tidy || pick(true, false)) t.close(v);
      const {queue, requirements} = t.report();
      for (const {hold, requirement_id} of queue.filter(q => q.hold && (tidy || pick(true, false)))) {
        const row = requirements.find(r => r.requirement_id === requirement_id);
        t.resolve(hold, row ? {keep: tidy ? row.in_force ?? REPEALED : pick(REPEALED, ...row.readings.map(r => r.fingerprint))} : {});
      }
      for (const {requirement_id, in_force, readings} of requirements.slice(0, 1)) {
        t.accept(requirement_id, readings.find(r => r.fingerprint === in_force)?.text ?? REPEALED);
        totals.outputs += t.receipts.apply({at: t.now(), requirement_id, fingerprint: in_force ?? REPEALED, output: 'plan', by: 'reading-agent', evidence: 'x'}).ok;
      }
    }
    const kept = new Set(t.report().requirements.flatMap(r => r.readings.map(x => `${r.requirement_id} ${x.text}`)));
    assert.deepEqual([...kept].sort(), [...fed].sort(), `round ${round}`);
    const saved = JSON.stringify(t.receipts.events);
    assert.deepEqual(buildReport(createReceipts({roster, events: JSON.parse(saved)}).events), t.report());
    totals.texts += kept.size;
    totals.holds += t.kinds('hold_opened').length;
  }
  assert.ok(totals.texts > 500 && totals.holds > 500 && totals.outputs > 50, `the tenders were too plain: ${JSON.stringify(totals)}`);
});

test('240 random tenders ask the same questions, in whatever order the versions arrive', () => {
  let seed = 4711;
  const below = n => (seed = (seed * 48271) % 2147483647) % n;
  const pick = (...list) => list[below(list.length)];
  const changes = {settled: 0, held: 0};
  for (let round = 0; round < 240; round++) {
    const plan = Array.from({length: 4}, (_, i) => ({label: `V${i}`, follows: i ? `V${i - 1}` : null, scope: pick('partial', 'full'),
      pages: ['p1', 'p2'].map(page_id => [page_id, ['A', 'B', 'C'].filter(() => below(3)).map(id => {
        const change = pick('supersedes', 'repeals', ...Array(round % 24)); // from tenders full of changes to quiet ones
        return [id, change === 'repeals' ? undefined : change ? 'two' : 'one', change, 'item 1'];
      })])}));
    // In both runs a person only settles the order. Everything about a text stays open.
    const run = order => {
      const t = tender(), version = {};
      for (const {label, follows, scope, pages} of order) {
        version[label] = t.version(label, ['p1', 'p2'], {follows, scope});
        for (const [page_id, list] of pages) t.page(version[label], page_id, `${label} ${page_id}`, ...list);
        t.close(version[label]);
      }
      for (const {hold, version: v} of t.holds().filter(h => h.reason.startsWith('unknown_order')))
        assert.equal(t.resolve(hold, {follows: version[plan.find(p => version[p.label] === v).follows]}).ok, true);
      const rank = v => plan.findIndex(p => version[p.label] === v);
      return new Map(t.report().requirements.map(r => [r.requirement_id, {...r, last: Math.max(...r.where.map(w => rank(w.version))),
        gone: t.holds().filter(h => h.requirement_id === r.requirement_id).map(h => (h.reason.startsWith('gone') ? rank(h.version) : Infinity))}]));
    };
    const straight = run(plan), mixed = run(plan.map(p => [below(1000), p]).sort((a, b) => a[0] - b[0]).map(([, p]) => p));
    assert.deepEqual([...mixed.keys()], [...straight.keys()]);
    for (const [id, row] of mixed) {
      const {status, in_force, gone} = straight.get(id), about = `round ${round}, ${id}`;
      if (row.status === 'HELD') { changes.held++; continue; }
      changes.settled++;
      assert.equal(row.in_force, in_force, about);
      // One question may be missing: a version dropped it, and a later one, known by now, says the same words again.
      if (status !== row.status) assert.ok(status === 'HELD' && gone.every(v => v < row.last), about);
    }
  }
  assert.ok(changes.settled > 100 && changes.held > 300, JSON.stringify(changes));
});

test('the audit catches a report in which the last text wins', () => {
  const {events} = runDemo();
  const honest = buildReport(events);
  // The usual shortcut: one map, the newest page overwrites, a full reissue drops what it does not repeat.
  const last = new Map();
  for (const {kind, body} of events) if (kind === 'page_extracted') for (const r of body.requirements) {
    if (r.change === 'repeals') last.delete(r.requirement_id);
    else last.set(r.requirement_id, {requirement_id: r.requirement_id, status: 'IN_FORCE', stage: 'EXTRACTED', in_force: fingerprintOf(r.text),
      readings: [{fingerprint: fingerprintOf(r.text), text: r.text, seen: [{version: body.version, page_id: body.page_id}]}]});
  }
  const shortcut = {ready: true, queue: [], chain: honest.chain, requirements: [...last.values()],
    versions: honest.versions.map(v => ({...v, scan: 'COMPLETE'}))};
  const found = auditReport(events, shortcut, {roster}).map(p => `${p.code} ${p.about.split('/')[1] ?? p.about}`).sort();
  assert.deepEqual(found, ['HIDDEN_HOLD R-01', 'HIDDEN_HOLD R-04', 'LOST_LINK R-01', 'LOST_LINK R-02', 'LOST_LINK R-03', 'LOST_LINK R-04',
    'LOST_LINK R-06', 'LOST_LOG_ENTRY report', 'LOST_PLACE R-02', 'LOST_PLACE R-04', 'LOST_REFUSAL report', 'LOST_REQUIREMENT R-05',
    'LOST_TEXT R-01', 'LOST_TEXT R-01', 'LOST_TEXT R-03', 'LOST_TEXT R-06', 'NOT_READY report', 'STALE_OUTPUT_HIDDEN R-01',
    'UNREAD_PAGES_HIDDEN Addendum 2', 'WRONG_STATUS R-01', 'WRONG_STATUS R-04', 'WRONG_TEXT_IN_FORCE R-01']);
});

test('the audit catches a row, a text, a stage or a decision that the evidence does not carry', () => {
  const {events} = runDemo();
  const codes = (change, list = events) => {
    const report = structuredClone(buildReport(events));
    change(report);
    return auditReport(list, report, {roster}).map(p => p.code);
  };
  assert.deepEqual(codes(() => {}), []);
  assert.deepEqual(codes(r => r.requirements.push(r.requirements[1])), ['COUNTED_TWICE']);
  assert.deepEqual(codes(r => { r.requirements[1].readings[0].text = 'Close every berth.'; }), ['LOST_TEXT']);
  assert.deepEqual(codes(r => { r.requirements[2].stage = 'REVIEWED'; }), ['NOT_REVIEWED']);
  assert.deepEqual(codes(r => { r.requirements[1].stage = 'APPLIED'; }), ['NOT_APPLIED']);
  assert.deepEqual(codes(r => { r.requirements.push({requirement_id: 'R-99', readings: []}); }), ['INVENTED']);
  assert.deepEqual(codes(r => { r.versions.pop(); }), ['LOST_VERSION', 'UNREAD_PAGES_HIDDEN']);
  // What stands in the way of "ready", or was decided on the way, may not be left out either.
  assert.deepEqual(codes(r => { r.ready = true; }), ['NOT_READY']);
  assert.deepEqual(codes(r => { r.requirements[0].stale_outputs = []; }), ['STALE_OUTPUT_HIDDEN']);
  assert.deepEqual(codes(r => { r.requirements[3].status = 'IN_FORCE'; }), ['WRONG_STATUS']);
  assert.deepEqual(codes(r => { r.requirements[4].links = []; }), ['LOST_LINK']);
  assert.deepEqual(codes(r => { r.requirements[1].readings[0].seen.pop(); }), ['LOST_PLACE']);
  assert.deepEqual(codes(r => { r.refusals.pop(); }), ['LOST_REFUSAL']);
  assert.deepEqual(codes(r => { r.log = r.log.filter(l => l.what !== 'hold_resolved'); }), ['LOST_LOG_ENTRY']);
  assert.deepEqual(codes(r => { r.log.find(l => l.what === 'requirement_repealed').detail = 'deleted'; }), ['LOST_LOG_ENTRY']);
  // Without the reviewer on the roster the recorded answer and the recorded reviews count for nothing.
  assert.deepEqual(auditReport(events, buildReport(events), {roster: []}).map(p => p.code), ['NOT_A_PERSON', 'NOT_A_PERSON', 'NOT_REVIEWED']);
  // Everything was read and nothing was asked, but nobody has reviewed anything.
  const t = tender();
  base(t, ['A', 'two'], ['B', 'bolts']);
  assert.equal(t.report().ready, false);
  assert.match(auditReport(t.receipts.events, {...t.report(), ready: true}, {roster})[0].detail, /A has no accepted review; B has no accepted review/);
});

test('the audit finds a question that was never asked, although the ledger itself is silent about it', () => {
  const t = tender();
  const b = t.version('Base', ['p1'], {scope: 'full'});
  t.page(b, 'p1', 'one', ['A', 'two'], ['B', 'bolts'], ['C', 'berth']);
  t.close(b);
  const a1 = t.version('Addendum 1', ['p1'], {follows: 'Base'});
  t.page(a1, 'p1', 'two', ['A', 'nine'], ['C', 'berth 2', 'supersedes', 'item 1']); // A differs, B is gone
  t.unreadable(a1, 'p9', 'black scan');
  t.close(a1);
  const a2 = t.version('Addendum 2', ['m1'], {follows: 'Addendum 1'});
  t.page(a2, 'm1', 'memo', ['W', 'Addendum 1 is withdrawn.', undefined, undefined, 'Addendum 1']);
  t.close(a2);
  t.version('Loose sheet', ['s1']);
  assert.deepEqual(reasons(t).sort(), [[null, 'undeclared_page'], [null, 'unknown_order'], ['A', 'conflicting_text'], ['B', 'gone_without_repeal'], ['C', 'source_withdrawn']]);
  // The same ledger as a program would write it that asks nothing.
  const silent = createLedger();
  for (const e of t.receipts.events) if (!['hold_opened', 'review_invalidated'].includes(e.kind)) silent.append(e.kind, e.at, e.cause, e.body);
  const found = auditReport(silent.events, buildReport(silent.events), {roster}).map(p => `${p.code} ${p.about.split('/')[1] ?? p.about}`).sort();
  assert.deepEqual(found, ['CHANGE_UNASKED A', 'CHANGE_UNASKED C', 'DROP_UNASKED B',
    'ORDER_UNASKED Loose sheet', 'PAGE_UNASKED Addendum 1']);
  // Two versions behind one, and nobody asked.
  const fork = tender();
  ['Base', 'Addendum 1', 'Addendum 2'].forEach((label, i) => fork.version(label, ['p1'], i ? {follows: 'Base'} : {}));
  const mute = createLedger();
  for (const e of fork.receipts.events) if (e.kind !== 'hold_opened') mute.append(e.kind, e.at, e.cause, e.body);
  assert.deepEqual(auditReport(mute.events, buildReport(mute.events), {roster}).map(p => p.code), ['ORDER_UNASKED', 'ORDER_UNASKED']);
});

test('the chain shows a changed, removed or reordered event, and a cut only against a noted anchor', () => {
  const {events} = runDemo();
  assert.equal(verifyChain(events).ok, true);
  const changed = structuredClone(events);
  changed[4].body.requirement_id = 'R-77';
  assert.deepEqual([verifyChain(changed).ok, verifyChain(changed).at], [false, 5]);
  assert.equal(verifyChain(events.filter((_, i) => i !== 6)).at, 7);
  assert.equal(verifyChain([events[1], events[0], ...events.slice(2)]).ok, false);
  const other = tender();
  base(other, ['A', 'two'], ['B', 'bolts']);
  assert.deepEqual(verifyChain([...events.slice(0, 2), ...other.receipts.events.slice(2)]),
    {ok: false, at: 3, reason: 'the link to the previous event is broken'});
  assert.throws(() => createReceipts({roster, events: changed}), /Ledger refused at event 5/);
  const anchor = {seq: events.length, hash: events.at(-1).hash};
  const cut = events.slice(0, -3);
  assert.equal(verifyChain(cut).ok, true, 'the chain alone cannot see a cut');
  assert.equal(verifyChain(cut, anchor).ok, false);
  assert.deepEqual(auditReport(cut, buildReport(cut), {roster, anchor}).map(p => p.code), ['BROKEN_LEDGER']);
  assert.throws(() => { events[0].body.version = 'x'; }, TypeError);
});

test('malformed input throws and records nothing', () => {
  const t = tender();
  const b = base(t, ['A', 'two']);
  const n = t.receipts.events.length;
  assert.throws(() => t.version('Empty', []), /every page/);
  assert.throws(() => t.page(b, 'p1', 'x', ['A', '']), /"text" is required/);
  assert.throws(() => t.page(b, 'p1', 'x', ['A', 'x', 'replaces']), /Unknown change/);
  assert.throws(() => t.page(b, 'p1', 'x', ['A', 'A is deleted', 'repeals', 'item 1']), /A repeal has no "text"/); // else its words would be lost
  assert.throws(() => t.receipts.extract({at: t.now(), version: b, page_id: 'p1', bytes: 'x', requirements: [{requirement_id: 'A', text: 'x', changes: 'repeals'}]}), /Unknown field "changes"/);
  assert.throws(() => t.page(b, 'p1', 'x', ['A', 'x', undefined, {item: 1}]), /"evidence" must be text/);
  assert.throws(() => t.page('berth/none/0', 'p1', 'x'), /Unknown version/);
  assert.throws(() => t.receipts.extract({at: 'yesterday', version: b, page_id: 'p9', bytes: '', requirements: []}), /"at" must look like/);
  assert.throws(() => t.receipts.extract({at: '2030-01-01T00:00:00Z', version: b, page_id: 'p9', bytes: '', requirements: []}), /Time runs backwards/);
  assert.equal(t.receipts.events.length, n);
});

test('the committed sample report is what the demo writes', () => {
  const sample = readFileSync(new URL('../pilots/evidence-receipts/sample-report.md', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  assert.equal(toMarkdown(buildReport(runDemo().events)), sample);
});
