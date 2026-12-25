// A second opinion on a report. It reads the raw events only and shares no logic with state.mjs or report.mjs,
// so a fault there cannot hide itself here. An empty list of problems means that nothing seen is missing.
import {createHash, verify} from 'node:crypto';
import {canonical, verifyChain} from './ledger.mjs';

const print = text => createHash('sha256').update(text.normalize('NFC').split(/\s+/).filter(Boolean).join(' ')).digest('hex');
const short = fingerprint => String(fingerprint).slice(0, 8);

export function auditReport(events, report, {roster, anchor} = {}) {
  const problems = [];
  const say = (code, about, detail) => problems.push({code, about, detail});

  const chain = verifyChain(events, anchor);
  if (!chain.ok) say('BROKEN_LEDGER', `event ${chain.at}`, chain.reason);
  if (report.chain?.hash !== events.at(-1)?.hash) say('OTHER_LEDGER', 'report', 'the report was not made from these events');

  // Everything that the pages said, straight from the extraction events.
  const seen = new Map(), read = new Map();
  for (const {kind, body} of events) if (kind === 'page_extracted') {
    read.set(body.version, (read.get(body.version) ?? new Set()).add(body.page_id));
    for (const r of body.requirements) {
      if (!seen.has(r.requirement_id)) seen.set(r.requirement_id, new Map());
      if (r.text) seen.get(r.requirement_id).set(print(r.text), `${body.version} ${body.page_id}`);
    }
  }
  // Which text may be in force: the first one, then only what evidence or a person put in its place.
  const inForce = new Map(), holds = new Map(), changed = new Map();
  for (const {seq, kind, body} of events) {
    let id = body.requirement_id;
    if (kind === 'requirement_extracted') inForce.set(id, body.fingerprint);
    else if (kind === 'requirement_superseded' || kind === 'requirement_repealed') {
      if (!body.evidence) say('NO_EVIDENCE', id, `event ${seq} replaces a text without evidence`);
      inForce.set(id, body.fingerprint ?? 'REPEALED');
    } else if (kind === 'hold_opened') holds.set(body.hold, body);
    else if (kind === 'hold_resolved') {
      id = holds.get(body.hold)?.requirement_id;
      holds.delete(body.hold);
      checkPerson('resolve', body, seq);
      if (id) inForce.set(id, body.keep);
    } else continue;
    changed.set(id, seq);
  }

  for (const [id, texts] of seen) {
    const rows = report.requirements.filter(r => r.requirement_id === id);
    if (rows.length === 0) { say('LOST_REQUIREMENT', id, `it was seen on ${[...texts.values()].join(', ') || 'a repeal notice'}`); continue; }
    if (rows.length > 1) say('COUNTED_TWICE', id, `${rows.length} rows`);
    for (const [fingerprint, place] of texts)
      if (!rows[0].readings?.some(r => r.fingerprint === fingerprint && print(r.text) === fingerprint))
        say('LOST_TEXT', id, `the text ${short(fingerprint)} from ${place} is not in the report`);
    if ((rows[0].in_force ?? null) !== (inForce.get(id) ?? null))
      say('WRONG_TEXT_IN_FORCE', id, `the report says ${short(rows[0].in_force)}, the evidence says ${short(inForce.get(id))}`);
    checkStage(rows[0]);
  }
  for (const r of report.requirements) if (!seen.has(r.requirement_id)) say('INVENTED', r.requirement_id, 'no page says this');

  for (const {kind, body} of events) if (kind === 'version_discovered') {
    const unread = body.pages.filter(p => !read.get(body.version)?.has(p));
    const row = report.versions?.find(v => v.version === body.version);
    if (!row) say('LOST_VERSION', body.version, 'the report does not show it');
    if (unread.length && (!row || row.scan === 'COMPLETE' || report.ready)) say('UNREAD_PAGES_HIDDEN', body.version, unread.join(', '));
  }
  for (const [hold, body] of holds)
    if (!report.queue?.some(q => q.hold === hold)) say('HIDDEN_HOLD', body.requirement_id ?? body.version, `${hold}: ${body.reason}`);
  if (report.ready && holds.size) say('READY_WITH_HOLDS', 'report', `${holds.size} open`);
  return problems;

  function checkPerson(kind, {signature, ...decision}, seq) {
    const who = roster?.find(p => p.id === decision.actor && p.kind === 'person');
    const ok = who && signature && verify(null, Buffer.from(canonical({kind, ...decision})), who.publicKey, Buffer.from(signature, 'base64'));
    if (!ok) say('NOT_A_PERSON', decision.actor, `event ${seq} is not a signed decision of a person on the roster`);
    return ok;
  }

  // "Reviewed" and "applied" need their own event, about the text in force, made after its last change.
  function checkStage({requirement_id: id, stage, in_force}) {
    if (!['REVIEWED', 'APPLIED'].includes(stage)) return;
    const after = kind => events.findLast(e => e.kind === kind && e.body.requirement_id === id
      && e.body.fingerprint === in_force && e.seq > (changed.get(id) ?? 0));
    const review = after('reviewed');
    if (!review || review.body.decision !== 'accepted') say('NOT_REVIEWED', id, 'no accepted review of the text in force after its last change');
    else checkPerson('review', review.body, review.seq);
    if (stage === 'APPLIED' && !after('applied')) say('NOT_APPLIED', id, 'no output was made from the text in force');
  }
}
