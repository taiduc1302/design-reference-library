// The seven fixtures of docs/CHANMENG666_PILOT_ACCEPTANCE_2026-11-17.md (pilot A), the guards, and an audit that must
// catch a report in which the last text wins. All names, dates and texts are invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createReceipts, fingerprintOf} from '../pilots/evidence-receipts/receipts.mjs';
import {verifyChain} from '../pilots/evidence-receipts/ledger.mjs';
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
      requirements: requirements.map(([requirement_id, text, change, evidence]) => ({requirement_id, text, change, evidence}))}),
    close: version => receipts.closeScan({at: now(), version}),
    accept: (requirement_id, text, more = {}, key) => receipts.review(signed('review', {at: now(), requirement_id,
      fingerprint: text === REPEALED ? text : fingerprintOf(text), decision: 'accepted', actor: 'reviewer-1', evidence: 'review sheet 1', ...more}, key)),
    resolve: (hold, more = {}, key) => receipts.resolve(signed('resolve', {at: now(), hold, actor: 'reviewer-1', evidence: 'minutes, item 2', ...more}, key)),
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
  assert.equal(t.holds()[0].reason.split(':')[0], 'extraction_mismatch');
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

test('fixture 6: an approval that is not a signed decision of a person is refused and recorded', () => {
  const t = tender();
  const text = 'Close on 2 June.';
  base(t, ['A', text]);
  const refused = [
    t.accept('A', text, {actor: 'reading-agent'}, agentKey),
    t.accept('A', text, {}, agentKey), // the agent writes the reviewer's name and signs with its own key
    t.receipts.review({at: t.now(), requirement_id: 'A', fingerprint: fingerprintOf(text), decision: 'accepted', actor: 'reviewer-1', evidence: 'x'}),
    t.receipts.review({...signed('review', {at: t.now(), requirement_id: 'A', fingerprint: fingerprintOf(text), decision: 'rejected',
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
  assert.deepEqual([noEvidence, late].map(h => [h.requirement_id, h.reason.split(':')[1].trim()]),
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

test('the audit catches a report in which the last text wins', () => {
  const {events} = runDemo();
  const honest = buildReport(events);
  // The usual shortcut: one map, the newest page overwrites, a full reissue drops what it does not repeat.
  const last = new Map();
  for (const {kind, body} of events) if (kind === 'page_extracted') for (const r of body.requirements) {
    if (r.change === 'repeals') last.delete(r.requirement_id);
    else last.set(r.requirement_id, {requirement_id: r.requirement_id, stage: 'EXTRACTED', in_force: fingerprintOf(r.text),
      readings: [{fingerprint: fingerprintOf(r.text), text: r.text}]});
  }
  const shortcut = {ready: true, queue: [], chain: honest.chain, requirements: [...last.values()],
    versions: honest.versions.map(v => ({...v, scan: 'COMPLETE'}))};
  const found = auditReport(events, shortcut, {roster}).map(p => `${p.code} ${p.about.split('/')[1] ?? p.about}`).sort();
  assert.deepEqual(found, ['HIDDEN_HOLD R-01', 'HIDDEN_HOLD R-04', 'LOST_REQUIREMENT R-05', 'LOST_TEXT R-01', 'LOST_TEXT R-01',
    'LOST_TEXT R-03', 'READY_WITH_HOLDS report', 'UNREAD_PAGES_HIDDEN Addendum 2', 'WRONG_TEXT_IN_FORCE R-01']);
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
  // Without the reviewer on the roster the recorded review counts for nothing.
  assert.deepEqual(auditReport(events, buildReport(events), {roster: []}).map(p => p.code), ['NOT_A_PERSON']);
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
  assert.throws(() => t.page('berth/none/0', 'p1', 'x'), /Unknown version/);
  assert.throws(() => t.receipts.extract({at: 'yesterday', version: b, page_id: 'p9', bytes: '', requirements: []}), /"at" must look like/);
  assert.throws(() => t.receipts.extract({at: '2030-01-01T00:00:00Z', version: b, page_id: 'p9', bytes: '', requirements: []}), /Time runs backwards/);
  assert.equal(t.receipts.events.length, n);
});

test('the committed sample report is what the demo writes', () => {
  const sample = readFileSync(new URL('../pilots/evidence-receipts/sample-report.md', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  assert.equal(toMarkdown(buildReport(runDemo().events)), sample);
});
