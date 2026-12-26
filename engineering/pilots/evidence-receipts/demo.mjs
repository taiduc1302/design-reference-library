// An invented tender of an invented ferry operator (Harbourline Ferry Network), with everything that can go wrong.
// node engineering/pilots/evidence-receipts/demo.mjs            prints the report
// node engineering/pilots/evidence-receipts/demo.mjs --write    writes sample-report.md
import {createHash, createPrivateKey, createPublicKey, sign} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {createReceipts, decisionBytes, fingerprintOf} from './receipts.mjs';
import {auditReport} from './audit.mjs';
import {buildReport, toMarkdown} from './report.mjs';

// The key comes from a phrase, so that the sample is the same on every machine. A real key is random and stays with its owner.
const demoKey = phrase => createPrivateKey({format: 'der', type: 'pkcs8', key: Buffer.concat([
  Buffer.from('302e020100300506032b657004220420', 'hex'), createHash('sha256').update(phrase).digest()])});
const publicPem = key => createPublicKey(key).export({type: 'spki', format: 'pem'});

export const reviewerKey = demoKey('invented reviewer of the Harbourline demo');
export const agentKey = demoKey('invented agent of the Harbourline demo');
export const roster = [
  {id: 'reviewer-1', kind: 'person', publicKey: publicPem(reviewerKey)},
  {id: 'reading-agent', kind: 'agent', publicKey: publicPem(agentKey)},
];
/** Signs a decision about `document`. `at` is when it is handed in; it was signed then too, unless the input says otherwise. */
export function signed(kind, document, input, key = reviewerKey) {
  const decision = {document, signed_at: input.at, ...input};
  return {...decision, signature: sign(null, decisionBytes(kind, decision), key).toString('base64')};
}

export function runDemo(receipts = createReceipts({roster})) {
  const {discover, extract, closeScan, review, resolve, apply} = receipts;
  const read = (at, version, page_id, bytes, requirements) => extract({at, version, page_id, bytes, requirements});
  const accept = (at, requirement_id, text) => review(signed('review', receipts.document, {at, requirement_id, fingerprint: fingerprintOf(text),
    decision: 'accepted', actor: 'reviewer-1', evidence: `review sheet, line ${requirement_id}`}));
  const CLOSES = 'Bids close on 2 June 2031 at 14:00.', BERTH = 'Keep one ferry berth open at all times.';
  const LIGHTS = 'Light the ramp at night.', LIGHTS_IN_FOG = 'Light the ramp at night and in fog.';
  const FENDERS = 'Fender panels are 1.2 m wide.', BOLTS = 'Test every mooring bolt to 120 kN.';
  const twoRules = [{requirement_id: 'R-03', text: FENDERS}, {requirement_id: 'R-04', text: BOLTS}];

  const base = discover({at: '2031-04-01T08:00:00Z', source_id: 'ansel-quay-berth-2', version_id: 'Base', bytes: 'base file',
    pages: ['p1', 'p2', 'p3', 'p4'], scope: 'full', authority: 'title page: issued for tender'}).version;
  read('2031-04-01T09:00:00Z', base, 'p1', 'page one', [{requirement_id: 'R-01', text: CLOSES}, {requirement_id: 'R-02', text: BERTH}]);
  read('2031-04-01T09:01:00Z', base, 'p2', 'page two', twoRules);
  read('2031-04-01T09:02:00Z', base, 'p3', 'page three', [
    {requirement_id: 'R-05', text: 'Paint the passenger shelter in the fleet colours.'}, {requirement_id: 'R-06', text: LIGHTS}]);
  read('2031-04-01T09:03:00Z', base, 'p4', 'page two', twoRules); // the same page, bound in twice
  closeScan({at: '2031-04-01T09:10:00Z', version: base});
  accept('2031-04-02T10:00:00Z', 'R-01', CLOSES);
  accept('2031-04-02T10:05:00Z', 'R-03', FENDERS);
  apply({at: '2031-04-02T11:00:00Z', requirement_id: 'R-01', fingerprint: fingerprintOf(CLOSES), output: 'bid calendar, row 1',
    by: 'reading-agent', evidence: 'calendar revision 1'});

  const first = discover({at: '2031-04-20T08:00:00Z', source_id: 'ansel-quay-berth-2', version_id: 'Addendum 1', bytes: 'first addendum',
    pages: ['a1', 'p2'], follows: 'Base', authority: 'cover: changes the tender documents'}).version;
  read('2031-04-20T09:00:00Z', first, 'a1', 'addendum one, page one', [
    {requirement_id: 'R-01', text: 'Bids close on 9 June 2031 at 14:00.', change: 'supersedes', evidence: 'item 1: "the closing date is replaced"'},
    {requirement_id: 'R-05', change: 'repeals', evidence: 'item 3: "delete the shelter painting"'},
    {requirement_id: 'R-06', text: LIGHTS_IN_FOG}]); // other words, and it does not say that they replace the first
  read('2031-04-20T09:01:00Z', first, 'p2', 'page two, reissued', [ // R-04 is gone and nobody says why
    {requirement_id: 'R-03', text: 'Fender panels are 1.5 m wide.', change: 'supersedes', evidence: 'item 2: "replace page p2"'}]);
  closeScan({at: '2031-04-20T09:10:00Z', version: first});
  const question = receipts.events.find(e => e.kind === 'hold_opened' && e.body.requirement_id === 'R-06').body.hold;
  resolve(signed('resolve', receipts.document, {at: '2031-04-22T10:00:00Z', hold: question, keep: fingerprintOf(LIGHTS_IN_FOG),
    actor: 'reviewer-1', evidence: 'answer of the owner to question 3'}));

  const second = discover({at: '2031-05-06T08:00:00Z', source_id: 'ansel-quay-berth-2', version_id: 'Addendum 2', bytes: 'second addendum',
    pages: ['a2', 'a3', 'p1'], follows: 'Addendum 1', authority: 'cover: changes the tender documents'}).version;
  read('2031-05-06T09:00:00Z', second, 'p1', 'page one, reissued', [ // a new date that does not say that it replaces the other
    {requirement_id: 'R-01', text: 'Bids close on 16 June 2031 at 14:00.'}, {requirement_id: 'R-02', text: BERTH}]);
  extract({at: '2031-05-06T09:01:00Z', version: second, page_id: 'a2', unreadable: 'the scan is black'});
  closeScan({at: '2031-05-06T09:10:00Z', version: second}); // nobody read a3

  review(signed('review', receipts.document, {at: '2031-05-07T10:00:00Z', requirement_id: 'R-02', fingerprint: fingerprintOf(BERTH), decision: 'accepted',
    actor: 'reading-agent', evidence: 'the agent is confident'}, agentKey));
  accept('2031-05-07T11:00:00Z', 'R-02', BERTH);
  apply({at: '2031-05-07T11:05:00Z', requirement_id: 'R-02', fingerprint: fingerprintOf(BERTH), output: 'work plan, row 4',
    by: 'reading-agent', evidence: 'plan revision 1'});
  return receipts;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const {events} = runDemo();
  const report = buildReport(events), problems = auditReport(events, report, {roster});
  if (process.argv.includes('--write')) writeFileSync(new URL('sample-report.md', import.meta.url), toMarkdown(report));
  else console.log(toMarkdown(report));
  console.log(problems.length ? problems : `Audit: nothing that was read is missing, hidden or unasked (${events.length} events, ${report.totals.texts} texts).`);
  process.exitCode = problems.length ? 1 : 0;
}
