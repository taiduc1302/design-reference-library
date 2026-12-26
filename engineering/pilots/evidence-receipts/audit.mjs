// A second opinion on a report. It works everything out again from the raw events and shares no logic with receipts.mjs,
// state.mjs or report.mjs, so a fault there does not hide itself here. An empty list of problems means: nothing that was
// read is missing, nothing that stands in the way is hidden, and every question that the pages raise was asked.
import {createHash, verify} from 'node:crypto';
import {canonical, verifyChain} from './ledger.mjs';

const print = text => createHash('sha256').update(text.normalize('NFC').split(/\s+/).filter(Boolean).join(' ')).digest('hex');
const short = fingerprint => String(fingerprint).slice(0, 8);
const LINKED = ['requirement_restated', 'requirement_superseded', 'requirement_repealed', 'requirement_conflict'];
const LOGGED = ['duplicate_found', 'page_reissued', 'page_unreadable', 'requirement_superseded', 'requirement_repealed',
  'requirement_conflict', 'hold_opened', 'hold_resolved', 'reviewed', 'review_invalidated', 'applied_output_stale'];

export function auditReport(events, report, {roster, anchor} = {}) {
  const problems = [];
  const say = (code, about, detail) => problems.push({code, about, detail});
  const of = kind => events.filter(e => e.kind === kind);

  const chain = verifyChain(events, anchor);
  if (!chain.ok) return [{code: 'BROKEN_LEDGER', about: `event ${chain.at}`, detail: chain.reason}]; // it proves nothing any more
  if (report.chain?.hash !== events.at(-1)?.hash) say('OTHER_LEDGER', 'report', 'the report was not made from these events');

  // Everything that the pages said, straight from the reading events.
  const read = of('page_extracted').map(e => ({...e.body, seq: e.seq}));
  const lines = read.flatMap(p => p.requirements.map(r => ({...r, version: p.version, page_id: p.page_id, print: r.text && print(r.text)})));
  const ids = new Set(lines.map(l => l.requirement_id));
  const places = list => list.map(l => `${l.version} ${l.page_id}`).join(', ');
  const versions = of('version_discovered').map(e => e.body);
  const unread = v => v.pages.filter(p => !read.some(r => r.version === v.version && r.page_id === p));

  // What may be in force: the first text, then only what evidence or a person put in its place. `changed` is the last
  // event that a review must come after, `ended` the last one that an output must come after.
  const follows = new Map(), holds = new Map(), open = new Set(), inForce = new Map(), changed = new Map(), ended = new Map();
  const isAfter = (a, b) => {
    const passed = new Set([a]);
    for (let v = follows.get(a); v && !passed.has(v); v = follows.get(v)) { if (v === b) return true; passed.add(v); }
    return false;
  };
  for (const {seq, at, kind, body} of events) {
    let id = body.requirement_id;
    if (kind === 'version_discovered') follows.set(body.version, body.follows);
    else if (kind === 'requirement_extracted') inForce.set(id, {text: body.fingerprint, version: body.version});
    else if (kind === 'requirement_superseded' || kind === 'requirement_repealed') {
      if (!body.evidence) say('NO_EVIDENCE', id, `event ${seq} replaces a text without evidence`);
      inForce.set(id, {text: body.fingerprint ?? 'REPEALED', version: body.version});
    } else if (kind === 'hold_opened') { holds.set(body.hold, body); open.add(body.hold); } else if (kind === 'hold_resolved') {
      const held = holds.get(body.hold), old = inForce.get(held.requirement_id);
      id = held.requirement_id;
      open.delete(body.hold);
      checkPerson('resolve', body, seq, at);
      if (body.follows) follows.set(held.version, body.follows);
      if (id) inForce.set(id, {text: body.keep, version: old && isAfter(old.version, held.version) ? old.version : held.version});
    } else if (kind === 'reviewed') { if (body.decision !== 'accepted') ended.set(id, seq); continue; } else continue;
    changed.set(id, seq);
    ended.set(id, seq);
  }
  const asked = (id, version) => [...holds.values()].some(h => h.requirement_id === id && h.version === version);
  const openOn = id => [...open].some(h => holds.get(h).requirement_id === id);

  // Every requirement and every text, once, with the state that the events give it.
  const left = []; // what stands between this ledger and "ready"
  for (const id of ids) {
    const own = lines.filter(l => l.requirement_id === id);
    const review = of('reviewed').findLast(e => e.body.requirement_id === id && e.body.fingerprint === inForce.get(id)?.text && e.seq > changed.get(id));
    const accepted = review?.body.decision === 'accepted' && checkPerson('review', review.body, review.seq, review.at);
    const outputs = new Map(of('applied').filter(e => e.body.requirement_id === id).map(e => [e.body.output, e.seq]));
    const stale = [...outputs].filter(([, seq]) => seq < ended.get(id)).map(([output]) => output);
    if (!accepted) left.push(`${id} has no accepted review`);
    if (stale.length) left.push(`${id} has outputs to redo`);

    const rows = report.requirements.filter(r => r.requirement_id === id), row = rows[0];
    if (!row) { say('LOST_REQUIREMENT', id, `it was seen on ${places(own)}`); continue; }
    if (rows.length > 1) say('COUNTED_TWICE', id, `${rows.length} rows`);
    for (const p of new Set(own.filter(l => l.print).map(l => l.print))) {
      const kept = row.readings?.find(r => r.fingerprint === p && print(r.text) === p);
      const lost = own.filter(l => l.print === p && !kept?.seen?.some(s => s.version === l.version && s.page_id === l.page_id));
      if (lost.length) say(kept ? 'LOST_PLACE' : 'LOST_TEXT', id, `the text ${short(p)} is not shown for ${places(lost)}`);
    }
    const text = inForce.get(id)?.text ?? null, status = openOn(id) ? 'HELD' : text === 'REPEALED' ? 'REPEALED' : 'IN_FORCE';
    if ((row.in_force ?? null) !== text) say('WRONG_TEXT_IN_FORCE', id, `the report says ${short(row.in_force)}, the evidence says ${short(text)}`);
    if (row.status !== status) say('WRONG_STATUS', id, `the report says ${row.status}, the evidence says ${status}`);
    if (['REVIEWED', 'APPLIED'].includes(row.stage) && !accepted) say('NOT_REVIEWED', id, 'no accepted review of what is in force after its last change');
    if (row.stage === 'APPLIED' && ![...outputs.values()].some(seq => seq > ended.get(id))) say('NOT_APPLIED', id, 'no output was made from the text in force');
    for (const output of stale) if (!row.stale_outputs?.includes(output)) say('STALE_OUTPUT_HIDDEN', id, output);
    const unlinked = events.filter(e => LINKED.includes(e.kind) && e.body.requirement_id === id && !row.links?.some(l => l.event === e.seq));
    if (unlinked.length) say('LOST_LINK', id, `events ${unlinked.map(e => e.seq).join(', ')}`);
  }
  for (const r of report.requirements) if (!ids.has(r.requirement_id)) say('INVENTED', r.requirement_id, 'no page says this');

  // Every version and every page: read, reported as not read, or put to a person.
  for (const v of versions) {
    const row = report.versions?.find(x => x.version === v.version), gaps = unread(v);
    if (!row) say('LOST_VERSION', v.version, 'the report does not show it');
    if (gaps.length) left.push(`${v.version} is not completely read`);
    if (gaps.length && (!row || row.scan === 'COMPLETE')) say('UNREAD_PAGES_HIDDEN', v.version, gaps.join(', '));
  }
  for (const {seq, body: {version, page_id}} of [...of('page_extracted'), ...of('page_unreadable')]) {
    const listed = versions.find(v => v.version === version).pages.includes(page_id);
    const readLater = read.some(r => r.version === version && r.page_id === page_id && r.seq >= seq);
    if (listed && (readLater || unread(versions.find(v => v.version === version)).includes(page_id))) continue;
    if (![...holds.values()].some(h => h.version === version && h.page_id === page_id)) say('PAGE_UNASKED', version, `${page_id}: ${listed ? 'a second delivery could not be read' : 'the version does not list it'}`);
  }

  // The questions that the versions and the pages raise, whether receipts.mjs asked them or not.
  for (const [i, v] of versions.entries()) {
    const before = follows.get(v.version), beside = versions.filter(o => before && o !== v && follows.get(o.version) === before);
    const questions = [...holds.values()].filter(h => h.version === v.version && h.reason === 'unknown_order');
    if (beside.some(o => !questions.some(h => h.beside === o.version)) || (!before && (i > 0 || v.follows_as_stated) && !questions.length))
      say('ORDER_UNASKED', v.version, 'its place among the versions is not known');
  }
  const settled = v => ![...open].some(h => holds.get(h).version === v && holds.get(h).reason === 'unknown_order'); // or nobody can say
  for (const [id, {text, version: since}] of inForce) {
    const own = lines.filter(l => l.requirement_id === id);
    const again = v => own.some(l => l.print === text && isAfter(l.version, v)); // a still later version says what is in force
    for (const l of own) if (l.print && l.print !== text && !isAfter(since, l.version) && !again(l.version) && !asked(id, l.version))
      say('CHANGE_UNASKED', id, `${l.version} ${l.page_id} says something else than the text in force and is not known to be older`);
    for (const l of own) if (l.change && !own.some(o => o.print !== l.print && isAfter(l.version, o.version)) && !asked(id, l.version))
      say('CHANGE_UNASKED', id, `${l.version} ${l.page_id} ${l.change} something, and nothing older is known`);
    for (const l of lines) if (l.withdraws && versions.find(v => v.version === since).version_id === l.withdraws && !again(since) && !asked(id, l.version))
      say('CHANGE_UNASKED', id, `${l.version} withdraws ${l.withdraws}, which settled what is in force`);
    if (text === 'REPEALED') continue;
    for (const v of versions) {
      const last = events.findLast(e => ['page_extracted', 'page_unreadable', 'scan_closed'].includes(e.kind) && e.body.version === v.version);
      if (last?.kind !== 'scan_closed' || unread(v).length || asked(id, v.version)) continue;
      const reissued = own.some(l => !isAfter(l.version, v.version) && (isAfter(v.version, l.version) || (settled(v.version) && settled(l.version))) && (v.scope === 'full' || read.some(p => p.version === v.version && p.page_id === l.page_id)));
      if (reissued && !own.some(l => l.version === v.version || isAfter(l.version, v.version)))
        say('DROP_UNASKED', id, `${v.version} was read to the end and does not mention it`);
    }
  }

  // What was refused, asked, answered or found on the way.
  const missing = (list, kept) => list.filter(e => !kept(e)).map(e => e.seq).join(', ');
  const refusals = missing(of('refused'), e => report.refusals?.some(r => r.event === e.seq && r.reason === e.body.reason));
  if (refusals) say('LOST_REFUSAL', 'report', `events ${refusals}`);
  const log = missing(events.filter(e => LOGGED.includes(e.kind)), e => report.log?.some(l => l.event === e.seq && l.detail.includes(e.body.evidence ?? '')));
  if (log) say('LOST_LOG_ENTRY', 'report', `events ${log}`);
  for (const hold of open) if (!report.queue?.some(q => q.hold === hold)) say('HIDDEN_HOLD', holds.get(hold).requirement_id ?? holds.get(hold).version, `${hold}: ${holds.get(hold).reason}`);
  if (open.size) left.push(`${open.size} open hold(s)`);
  if (!versions.length) left.push('no document was recorded');
  if (report.ready && left.length) say('NOT_READY', 'report', left.join('; '));
  return problems;

  function checkPerson(kind, {signature, ...decision}, seq, at) {
    const who = roster?.find(p => p.id === decision.actor && p.kind === 'person');
    const ok = who && signature && verify(null, Buffer.from(canonical({kind, decision})), who.publicKey, Buffer.from(signature, 'base64'))
      && decision.document === events[0].hash && decision.signed_at <= at;
    if (!ok) say('NOT_A_PERSON', decision.actor, `event ${seq} is not a signed decision of a person on the roster about this document`);
    return Boolean(ok);
  }
}
