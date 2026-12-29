// The commands: discover a version, extract a page, close the scan, review, resolve a hold, apply.
// Rule of the whole file: when the evidence does not settle a question, both sides are kept and a
// person is asked. Nothing is ever replaced only because it came later.
import {verify} from 'node:crypto';
import {canonical, createLedger, isTime, sha256} from './ledger.mjs';
import {REPEALED, isLater, openHolds, stateOf, step} from './state.mjs';

const filled = v => typeof v === 'string' && v.trim() !== '';
const need = (input, ...names) => {
  for (const n of names) if (!filled(input[n])) throw new TypeError(`"${n}" is required`);
};
const FIELDS = ['requirement_id', 'text', 'change', 'evidence', 'withdraws'];

/** The same words give the same fingerprint, however the lines were broken. */
export const fingerprintOf = text => sha256(text.normalize('NFC').replace(/\s+/g, ' ').trim());

/** One reading of a page, whatever the order in which its requirements were listed. */
const readingOf = requirements => sha256(requirements.map(canonical).sort().join()).slice(0, 12);

/**
 * The exact bytes a person signs. `kind` is "review" or "resolve"; `decision` is everything the person decides.
 * `at` is not part of it: that is when the decision is written into the ledger, which may be later.
 */
export const decisionBytes = (kind, {signature, at, ...decision}) => Buffer.from(canonical({kind, decision}));

/**
 * One ledger follows one document (`source_id`).
 * `roster`: [{id, kind: 'person' | 'agent', publicKey}], Ed25519 public keys in PEM.
 * `events`: the events of a saved ledger, or nothing for a new one.
 * Malformed input throws and records nothing. A decision that is not allowed is refused, and the refusal is recorded.
 */
export function createReceipts({roster, events = []}) {
  const ledger = createLedger(events);
  const state = stateOf(ledger.events);

  // One command has one cause. A command that is already in the ledger adds nothing.
  function run(command, at, input, work) {
    const cause = sha256(canonical({command, input}));
    const known = ledger.events.filter(e => e.cause === cause);
    const written = [];
    const add = (kind, body) => {
      const event = ledger.append(kind, at, cause, body);
      step(state, event);
      written.push(event);
    };
    if (!known.length) {
      const reason = work(add);
      if (reason) add('refused', {command, reason, input});
      else askAcrossVersions(add);
    }
    const list = known.length ? known : written;
    const refusal = list.find(e => e.kind === 'refused');
    return {ok: !refusal, reason: refusal?.body.reason ?? null, replayed: known.length > 0, events: list};
  }

  function outputsAreStale(add, requirement_id, because) {
    for (const {fingerprint, output} of state.requirements.get(requirement_id).applied.filter(a => !a.stale))
      add('applied_output_stale', {requirement_id, fingerprint, output, because});
  }

  // A review covers the evidence the reviewer saw. New evidence ends it, and marks what was built on it.
  function endReview(add, requirement_id, because) {
    const {review} = state.requirements.get(requirement_id);
    if (review?.valid) add('review_invalidated', {requirement_id, fingerprint: review.fingerprint, because});
    outputsAreStale(add, requirement_id, because);
  }

  function hold(add, reason, where, explain) {
    const id = sha256(canonical({reason, ...where})).slice(0, 12);
    if (state.holds.has(id)) return;
    add('hold_opened', {hold: id, reason, ...where, explain});
    if (where.requirement_id) endReview(add, where.requirement_id, `hold ${id}: ${reason}`);
  }

  /** `scope` is "full" when the version restates the whole document, "partial" when it holds only the pages it names. */
  function discover({at, source_id, version_id, bytes, pages, follows = null, scope = 'partial', authority}) {
    need({at, source_id, version_id, authority}, 'at', 'source_id', 'version_id', 'authority');
    if (!Array.isArray(pages) || !pages.length || new Set(pages).size !== pages.length || !pages.every(filled))
      throw new TypeError('"pages" must list every page of the version once');
    if (!['partial', 'full'].includes(scope)) throw new TypeError('"scope" is "partial" or "full"');
    const source_sha256 = sha256(bytes);
    const version = `${source_id}/${version_id}/${source_sha256.slice(0, 8)}`;
    const input = {version, source_id, version_id, source_sha256, pages, follows, scope, authority};
    const result = run('discover', at, input, add => {
      if (state.versions.has(version)) return 'this version is already known with another page list, order or authority';
      const others = [...state.versions.values()];
      if (others.some(v => v.source_id !== source_id)) return `this ledger follows another document: ${others[0].source_id}`;
      const named = others.filter(v => v.version_id === follows);
      const before = named.length === 1 ? named[0].version : null;
      add('version_discovered', {...input, follows: before, follows_as_stated: follows});
      for (const v of others) if (v.source_sha256 === source_sha256)
        add('duplicate_found', {what: 'version', version, same_bytes_as: v.version});
      if (others.some(v => v.version_id === version_id))
        hold(add, 'same_label_different_bytes', {version}, `"${version_id}" exists with other bytes; both are kept`);
      if (follows ? !before : others.length)
        hold(add, 'unknown_order', {version}, follows ? `it follows "${follows}", which is not one known version`
          : 'it does not say which version it follows');
    });
    return {...result, version};
  }

  /** Give `bytes` and `requirements` for a page that was read, or `unreadable` with the reason. */
  function extract({at, version, page_id, bytes, unreadable, requirements}) {
    need({at, page_id}, 'at', 'page_id');
    const declared = state.versions.get(version)?.pages;
    if (!declared) throw new RangeError(`Unknown version: ${version}`);
    const earlier = state.pages.filter(p => p.readable);
    const samePlace = p => p.version === version && p.page_id === page_id;
    if (unreadable !== undefined) {
      need({unreadable}, 'unreadable');
      return run('extract', at, {version, page_id, unreadable}, add => {
        add('page_unreadable', {version, page_id, reason: unreadable});
        const doubt = !declared.includes(page_id) ? ['undeclared_page', 'the version does not list this page']
          : earlier.some(samePlace) ? ['unreadable_delivery', 'this page was read before, and now it came again'] : null;
        if (doubt) hold(add, doubt[0], {version, page_id}, `${doubt[1]}, and it could not be read: ${unreadable}`);
      });
    }
    checkRequirements(requirements);
    const page = {version, page_id, page_sha256: sha256(bytes)};
    return run('extract', at, {...page, requirements}, add => {
      const read_as = readingOf(requirements), missing = new Set();
      add('page_extracted', {...page, requirements});
      if (!declared.includes(page_id)) hold(add, 'undeclared_page', page, 'the version does not list this page');
      for (const p of earlier) {
        const sameBytes = p.page_sha256 === page.page_sha256;
        if (samePlace(p) && !sameBytes)
          hold(add, 'same_page_different_bytes', page, 'two different pages carry this number; both are kept');
        else if (!samePlace(p) && p.page_id === page_id && isLater(state, version, p.version))
          add('page_reissued', {...page, earlier: p.version, changed: !sameBytes});
        else if (!samePlace(p) && sameBytes)
          add('duplicate_found', {what: 'page', ...page, same_bytes_as: `${p.version} ${p.page_id}`});
        if (sameBytes && readingOf(p.requirements) !== read_as)
          hold(add, 'extraction_mismatch', {...page, read_as}, `the same bytes were read differently as ${p.version} ${p.page_id}`);
        if (sameBytes || samePlace(p)) for (const {requirement_id: id} of p.requirements)
          if (!requirements.some(r => r.requirement_id === id)) missing.add(id);
      }
      for (const r of requirements) place(add, page, r);
      for (const requirement_id of missing) hold(add, 'missing_in_second_reading', {requirement_id, ...page},
        'an earlier reading of this page shows it, this one does not');
    });
  }

  function checkRequirements(requirements) {
    if (!Array.isArray(requirements)) throw new TypeError('"requirements" must be a list, empty when the page has none');
    for (const r of requirements) {
      need(r, 'requirement_id');
      for (const [name, value] of Object.entries(r)) {
        if (!FIELDS.includes(name)) throw new TypeError(`Unknown field "${name}"`);
        if (value !== undefined && typeof value !== 'string') throw new TypeError(`"${name}" must be text`);
      }
      if (![undefined, 'supersedes', 'repeals'].includes(r.change)) throw new TypeError(`Unknown change: ${r.change}`);
      if (r.change !== 'repeals') need(r, 'text');
      else if (r.text !== undefined) throw new TypeError('A repeal has no "text": the words of the notice are its "evidence"');
      if (r.withdraws !== undefined) need(r, 'withdraws', 'text');
    }
  }

  // One requirement on one page: new, restated, superseded, repealed or in conflict. Only evidence decides.
  function place(add, {version, page_id}, {requirement_id, text, change, evidence, withdraws}) {
    const row = state.requirements.get(requirement_id);
    const inForce = row?.current ?? null;
    const later = inForce !== null && isLater(state, version, row.since);
    const proven = later && filled(evidence);
    const doubt = later ? 'it names no evidence for the change' : 'it does not come after the text in force';
    const where = {requirement_id, version, page_id}, says = `it says: ${evidence || 'nothing'}`;
    if (withdraws && ![...state.versions.values()].some(v => v.version_id === withdraws))
      hold(add, 'unknown_withdrawal', {version, page_id}, `it withdraws "${withdraws}", which is not a known version`);
    if (change === 'repeals') {
      if (inForce === REPEALED) return add('duplicate_found', {what: 'repeal', ...where, evidence});
      if (!proven) return hold(add, 'unproven_repeal', where,
        `${inForce ? doubt : 'it repeals a requirement that was never seen'}; ${says}`);
      add('requirement_repealed', {...where, evidence, replaces: inForce});
      return endReview(add, requirement_id, `repealed by ${version}`);
    }
    const seen = {...where, fingerprint: fingerprintOf(text), text, evidence};
    if (inForce === null) return add('requirement_extracted', seen);
    // An old text in an old version is no news. The same old text in a new version is, and so is a claim to replace.
    const before = row.readings.get(seen.fingerprint)?.seen ?? [];
    const noNews = before.length > 0 && isLater(state, row.since, version)
      || change !== 'supersedes' && before.some(s => s.version === version);
    if (seen.fingerprint === inForce || noNews) return add('requirement_restated', seen);
    if (change === 'supersedes' && proven) {
      add('requirement_superseded', {...seen, replaces: inForce});
      return endReview(add, requirement_id, `superseded by ${version}`);
    }
    add('requirement_conflict', {...seen, conflicts_with: inForce});
    hold(add, 'conflicting_text', {...where, fingerprint: seen.fingerprint},
      change === 'supersedes' ? `${doubt}; ${says}` : 'it differs from the text in force and does not say that it replaces it');
  }

  // Questions that need more than one version. They are looked at after every command, because the order of the versions,
  // or an earlier page, may become known long after a version was read. Each is asked once for a requirement and a version.
  function askAcrossVersions(add) {
    const after = (a, b) => isLater(state, a, b);
    const pages = state.pages.filter(p => p.readable), versions = [...state.versions.values()];
    // Two versions that follow the same one have no order between them. Either may have to move.
    for (const v of versions) for (const other of versions) if (v !== other && v.follows && v.follows === other.follows)
      hold(add, 'unknown_order', {version: v.version, beside: other.version}, `"${other.version_id}" follows the same version; which of the two comes first?`);
    // It comes after the other one, or a person was asked for the order and could not give it.
    const orderAsked = v => openHolds(state).some(h => h.reason === 'unknown_order' && h.version === v);
    const mayFollow = (v, other) => after(v, other) || !(after(other, v) || orderAsked(v) || orderAsked(other));
    for (const row of [...state.requirements.values()].filter(r => r.current !== null)) {
      const ask = (reason, version, explain, more) => {
        if (![...state.holds.values()].some(h => h.requirement_id === row.id && h.version === version))
          hold(add, reason, {requirement_id: row.id, version, ...more}, explain);
      };
      const lines = pages.flatMap(p => p.requirements.filter(r => r.requirement_id === row.id).map(r => ({...r, version: p.version, page_id: p.page_id})));
      const words = l => (l.text ? fingerprintOf(l.text) : REPEALED);
      // A claim to replace or to repeal, and nothing older is known that it could change. Is the id right?
      for (const l of lines) if (l.change && !lines.some(o => after(l.version, o.version) && words(o) !== words(l)))
        ask('nothing_to_change', l.version, `it ${l.change} something, and no older text of this id is known; it says: ${l.evidence || 'nothing'}`, {page_id: l.page_id});
      // A version that is not known to be older says something else than the text in force.
      for (const {fingerprint, seen} of row.readings.values()) for (const {version, page_id} of seen)
        if (fingerprint !== row.current && !after(row.since, version))
          ask('conflicting_text', version, 'it differs from the text in force and is not known to be older', {page_id, fingerprint});
      // The version that settled what is in force was withdrawn as a whole.
      for (const p of pages) for (const {withdraws} of p.requirements)
        if (withdraws && state.versions.get(row.since).version_id === withdraws)
          ask('source_withdrawn', p.version, `"${withdraws}" settled what is in force here, and this version withdraws it`);
      // A version was read to the end and does not mention it, nor does any version after that.
      if (row.current === REPEALED) continue;
      for (const v of versions.filter(x => x.scan === 'COMPLETE')) {
        if (lines.some(l => l.version === v.version || after(l.version, v.version))) continue;
        const reissues = id => v.scope === 'full' || pages.some(p => p.version === v.version && p.page_id === id);
        if (lines.some(l => mayFollow(v.version, l.version) && reissues(l.page_id)))
          ask('gone_without_repeal', v.version, 'it stands on what this version reissues, but not in this version, and no repeal is stated');
      }
    }
  }

  /** Ends the reading of a version. COMPLETE only when every declared page was read. */
  function closeScan({at, version}) {
    need({at}, 'at');
    const v = state.versions.get(version);
    if (!v) throw new RangeError(`Unknown version: ${version}`);
    const mine = state.pages.filter(p => p.version === version);
    const read = new Set(mine.filter(p => p.readable).map(p => p.page_id));
    const unreadable = v.pages.filter(id => !read.has(id) && mine.some(p => p.page_id === id));
    const missing = v.pages.filter(id => !read.has(id) && !unreadable.includes(id));
    const result = missing.length || unreadable.length ? 'INCOMPLETE' : 'COMPLETE';
    return run('closeScan', at, {version, based_on: mine.map(p => p.hash)}, add =>
      add('scan_closed', {version, result, missing, unreadable}));
  }

  // Why this is not a signed decision of a person on the roster about this document, or null when it is.
  function notAPerson(kind, decision, at) {
    const who = roster.find(p => p.id === decision.actor);
    if (!who) return 'the actor is not on the roster';
    if (who.kind !== 'person') return 'only a person can make this decision';
    if (!filled(decision.evidence)) return 'no evidence of the decision was given';
    if (!filled(decision.signature)) return 'the decision is not signed';
    if (!verify(null, decisionBytes(kind, decision), who.publicKey, Buffer.from(decision.signature, 'base64')))
      return 'the signature does not belong to this person and this decision';
    if (decision.document !== ledger.events[0]?.hash) return 'the decision was not signed for this document';
    if (!isTime(decision.signed_at)) return 'the decision does not say when it was signed';
    return decision.signed_at > at ? 'the decision was signed after it was handed in' : null;
  }

  // `at` stays outside the cause: a signed decision that is handed in twice is the same decision.
  const decide = (command, {at, ...decision}, work) =>
    run(command, at, decision, add => notAPerson(command, decision, at) ?? work(add, decision));

  function review(input) {
    need(input, 'at', 'requirement_id', 'fingerprint', 'decision');
    if (!['accepted', 'rejected'].includes(input.decision)) throw new TypeError('"decision" is "accepted" or "rejected"');
    return decide('review', input, (add, decision) => {
      const row = state.requirements.get(decision.requirement_id);
      if (!row) return 'this requirement was never extracted';
      if (openHolds(state, row.id).length) return 'an open hold on this requirement must be resolved first';
      if (row.current !== decision.fingerprint) return 'the review is about a text that is not in force';
      if (decision.signed_at < row.news) return 'the review was signed before the latest evidence on this requirement';
      add('reviewed', decision);
      if (decision.decision === 'rejected') outputsAreStale(add, row.id, 'the reviewer rejected this text');
    });
  }

  /**
   * On a requirement `keep` names the text that is in force from now on: a known fingerprint, or REPEALED.
   * For an unknown order `follows` may name the version it comes after; without it the order stays as it is.
   */
  function resolve(input) {
    need(input, 'at', 'hold');
    return decide('resolve', input, (add, decision) => {
      const {keep, follows} = decision;
      const held = state.holds.get(decision.hold), row = state.requirements.get(held?.requirement_id);
      if (!held?.open) return 'there is no such open hold';
      if (decision.signed_at < held.at) return 'the answer was signed before the question was asked';
      if (row && keep !== REPEALED && !row.readings.has(keep)) return 'the decision must name a known text to keep';
      if (row && isLater(state, row.since, held.version) && keep !== row.current)
        return 'the text in force is newer than this hold; the decision must keep it';
      if (!row && keep !== undefined) return 'this hold is about a document, not about a text';
      if (follows !== undefined && (held.reason !== 'unknown_order' || !state.versions.has(follows)
        || follows === held.version || isLater(state, follows, held.version))) return 'this order is not possible';
      add('hold_resolved', decision);
    });
  }

  /** Records that a reviewed requirement went into an output. An agent may do this; the review it needs is a person's. */
  function apply(input) {
    need(input, 'at', 'requirement_id', 'fingerprint', 'output', 'by', 'evidence');
    return run('apply', input.at, input, add => {
      const row = state.requirements.get(input.requirement_id);
      const unread = [...state.versions.values()].filter(v => v.scan !== 'COMPLETE');
      if (row?.current !== input.fingerprint) return 'this text is not in force';
      if (!row.review?.valid) return 'there is no valid review of this text';
      if (row.review.decision !== 'accepted') return 'the review rejected this text';
      if (openHolds(state).length) return `${openHolds(state).length} open hold(s) must be resolved first`;
      if (unread.length) return `the reading is not complete: ${unread.map(v => v.version_id).join(', ')}`;
      add('applied', {...input, review: row.review.hash});
    });
  }

  return {discover, extract, closeScan, review, resolve, apply,
    get events() { return ledger.events; },
    /** What a signed decision must name as its `document`: the hash of the first event. */
    get document() { return ledger.events[0]?.hash ?? null; }};
}
