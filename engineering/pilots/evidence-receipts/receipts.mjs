// The commands: discover a version, extract a page, close the scan, review, resolve a hold, apply.
// Rule of the whole file: when the evidence does not settle a question, both sides are kept and a
// person is asked. Nothing is ever replaced only because it came later.
import {verify} from 'node:crypto';
import {canonical, createLedger, sha256} from './ledger.mjs';
import {REPEALED, isLater, openHolds, stateOf, step} from './state.mjs';

const filled = v => typeof v === 'string' && v.trim() !== '';
const need = (input, ...names) => {
  for (const n of names) if (!filled(input[n])) throw new TypeError(`"${n}" is required`);
};

/** The same words give the same fingerprint, however the lines were broken. */
export const fingerprintOf = text => sha256(text.normalize('NFC').replace(/\s+/g, ' ').trim());

/** The exact bytes a person signs. `kind` is "review" or "resolve"; `input` is the decision. */
export const decisionBytes = (kind, {signature, ...input}) => Buffer.from(canonical({kind, ...input}));

/**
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
    }
    const list = known.length ? known : written;
    const refusal = list.find(e => e.kind === 'refused');
    return {ok: !refusal, reason: refusal?.body.reason ?? null, replayed: known.length > 0, events: list};
  }

  // A review covers the evidence the reviewer saw. New evidence ends it, and marks what was built on it.
  function endReview(add, requirement_id, because) {
    const row = state.requirements.get(requirement_id);
    if (row.review?.valid) add('review_invalidated', {requirement_id, fingerprint: row.review.fingerprint, because});
    for (const {fingerprint, output} of row.applied.filter(a => !a.stale))
      add('applied_output_stale', {requirement_id, fingerprint, output, because});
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
      const others = [...state.versions.values()].filter(v => v.source_id === source_id);
      const named = others.filter(v => v.version_id === follows);
      add('version_discovered', {...input, follows: named.length === 1 ? named[0].version : null, follows_as_stated: follows});
      for (const v of [...state.versions.values()])
        if (v.version !== version && v.source_sha256 === source_sha256)
          add('duplicate_found', {what: 'version', version, same_bytes_as: v.version});
      if (others.some(v => v.version_id === version_id))
        hold(add, 'same_label_different_bytes', {version}, `"${version_id}" exists with other bytes; both are kept`);
      if (follows ? named.length !== 1 : others.length)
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
    if (unreadable !== undefined) {
      need({unreadable}, 'unreadable');
      return run('extract', at, {version, page_id, unreadable}, add =>
        add('page_unreadable', {version, page_id, reason: unreadable}));
    }
    if (!Array.isArray(requirements)) throw new TypeError('"requirements" must be a list, empty when the page has none');
    for (const r of requirements) {
      need(r, 'requirement_id');
      if (![undefined, 'supersedes', 'repeals'].includes(r.change)) throw new TypeError(`Unknown change: ${r.change}`);
      if (r.change !== 'repeals') need(r, 'text');
      else if (r.text !== undefined) throw new TypeError('A repeal has no "text": the words of the notice are its "evidence"');
    }
    const page = {version, page_id, page_sha256: sha256(bytes)};
    const read_as = sha256(canonical(requirements)).slice(0, 12);
    return run('extract', at, {...page, requirements}, add => {
      const earlier = state.pages.filter(p => p.readable);
      add('page_extracted', {...page, requirements});
      if (!declared.includes(page_id)) hold(add, 'undeclared_page', page, 'the version does not list this page');
      for (const p of earlier) {
        const sameBytes = p.page_sha256 === page.page_sha256;
        const samePlace = p.version === version && p.page_id === page_id;
        if (samePlace && !sameBytes)
          hold(add, 'same_page_different_bytes', page, 'two different pages carry this number; both are kept');
        else if (!samePlace && p.page_id === page_id && isLater(state, version, p.version))
          add('page_reissued', {...page, earlier: p.version, changed: !sameBytes});
        else if (!samePlace && sameBytes)
          add('duplicate_found', {what: 'page', ...page, same_bytes_as: `${p.version} ${p.page_id}`});
        if (sameBytes && canonical(p.requirements) !== canonical(requirements))
          hold(add, 'extraction_mismatch', {...page, read_as}, `the same bytes were read differently as ${p.version} ${p.page_id}`);
      }
      for (const r of requirements) place(add, page, r);
    });
  }

  // One requirement on one page: new, restated, superseded, repealed or in conflict. Only evidence decides.
  function place(add, {version, page_id}, {requirement_id, text, change, evidence}) {
    const row = state.requirements.get(requirement_id);
    const inForce = row?.current ?? null;
    const later = inForce !== null && isLater(state, version, row.since);
    const proven = later && filled(evidence);
    const doubt = later ? 'it names no evidence for the change' : 'it does not come after the text in force';
    if (change === 'repeals') {
      const where = {requirement_id, version, page_id};
      if (inForce === REPEALED) return add('duplicate_found', {what: 'repeal', ...where});
      if (!proven) return hold(add, 'unproven_repeal', where,
        `${inForce ? doubt : 'it repeals a requirement that was never seen'}; it says: ${evidence || 'nothing'}`);
      add('requirement_repealed', {...where, evidence, replaces: inForce});
      return endReview(add, requirement_id, `repealed by ${version}`);
    }
    const seen = {requirement_id, fingerprint: fingerprintOf(text), text, version, page_id};
    if (inForce === null) return add('requirement_extracted', seen);
    // An old text in an old version is no news. The same old text in a new version is.
    const before = row.readings.get(seen.fingerprint)?.seen ?? [];
    const noNews = before.some(s => s.version === version) || (before.length > 0 && isLater(state, row.since, version));
    if (seen.fingerprint === inForce || noNews) return add('requirement_restated', seen);
    if (change === 'supersedes' && proven) {
      add('requirement_superseded', {...seen, evidence, replaces: inForce});
      return endReview(add, requirement_id, `superseded by ${version}`);
    }
    add('requirement_conflict', {...seen, evidence, conflicts_with: inForce});
    hold(add, 'conflicting_text', {requirement_id, version, page_id, fingerprint: seen.fingerprint},
      change === 'supersedes' ? doubt : 'it differs from the text in force and does not say that it replaces it');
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
    return run('closeScan', at, {version, based_on: mine.map(p => p.hash)}, add => {
      add('scan_closed', {version, result, missing, unreadable});
      if (result === 'COMPLETE') holdWhatIsGone(add, v, read);
    });
  }

  // A reissue that no longer shows a requirement has not repealed it.
  function holdWhatIsGone(add, v, read) {
    for (const row of [...state.requirements.values()]) {
      const seen = [...row.readings.values()].flatMap(r => r.seen);
      if (row.current === null || row.current === REPEALED || seen.some(s => s.version === v.version)) continue;
      const expected = row.readings.get(row.current).seen.some(s =>
        isLater(state, v.version, s.version) && (v.scope === 'full' || read.has(s.page_id)));
      if (expected) hold(add, 'gone_without_repeal', {requirement_id: row.id, version: v.version},
        'it stood on what this version reissues, is not there any more, and no repeal is stated');
    }
  }

  // Why this is not a signed decision of a person on the roster, or null when it is.
  function notAPerson(kind, input) {
    const who = roster.find(p => p.id === input.actor);
    if (!who) return 'the actor is not on the roster';
    if (who.kind !== 'person') return 'only a person can make this decision';
    if (!filled(input.evidence)) return 'no evidence of the decision was given';
    if (!filled(input.signature)) return 'the decision is not signed';
    return verify(null, decisionBytes(kind, input), who.publicKey, Buffer.from(input.signature, 'base64')) ? null
      : 'the signature does not belong to this person and this decision';
  }

  function review(input) {
    need(input, 'at', 'requirement_id', 'fingerprint', 'decision');
    if (!['accepted', 'rejected'].includes(input.decision)) throw new TypeError('"decision" is "accepted" or "rejected"');
    return run('review', input.at, input, add => {
      const row = state.requirements.get(input.requirement_id);
      const refusal = notAPerson('review', input);
      if (refusal) return refusal;
      if (!row) return 'this requirement was never extracted';
      if (openHolds(state, row.id).length) return 'an open hold on this requirement must be resolved first';
      if (row.current !== input.fingerprint) return 'the review is about a text that is not in force';
      add('reviewed', input);
    });
  }

  /**
   * On a requirement `keep` names the text that is in force from now on: a known fingerprint, or REPEALED.
   * For an unknown order `follows` may name the version it comes after; without it the version stays unordered.
   */
  function resolve(input) {
    need(input, 'at', 'hold');
    return run('resolve', input.at, input, add => {
      const held = state.holds.get(input.hold), row = state.requirements.get(held?.requirement_id);
      const refusal = notAPerson('resolve', input);
      if (refusal) return refusal;
      if (!held?.open) return 'there is no such open hold';
      if (row && input.keep !== REPEALED && !row.readings.has(input.keep)) return 'the decision must name a known text to keep';
      if (row && isLater(state, row.since, held.version) && input.keep !== row.current)
        return 'the text in force is newer than this hold; the decision must keep it';
      if (!row && input.keep !== undefined) return 'this hold is about a document, not about a text';
      if (input.follows !== undefined && (held.reason !== 'unknown_order' || !state.versions.has(input.follows)
        || input.follows === held.version || isLater(state, input.follows, held.version))) return 'this order is not possible';
      add('hold_resolved', input);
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

  return {discover, extract, closeScan, review, resolve, apply, get events() { return ledger.events; }};
}
