// The readable result: what is left to do, what is in force and on what evidence, and a log of every event that was
// more than plain reading.
import {REPEALED, openHolds, stateOf} from './state.mjs';

const LINKS = {requirement_superseded: 'supersedes', requirement_repealed: 'repeals', requirement_restated: 'duplicates',
  requirement_conflict: 'conflicts_with', hold_opened: 'unresolved', hold_resolved: 'resolved'};
const SETTLES = ['requirement_extracted', 'requirement_superseded', 'requirement_repealed', 'hold_resolved'];

// The log: one line for each of these events, with the words that explain it.
const LOG = {
  duplicate_found: b => (b.what === 'repeal' ? `a repeal that was stated before: ${b.evidence ?? 'no evidence'}` : `the same bytes as ${b.same_bytes_as}`),
  page_reissued: b => `${b.changed ? 'other bytes than' : 'the same bytes as'} in ${b.earlier}`,
  page_unreadable: b => b.reason,
  requirement_superseded: b => b.evidence,
  requirement_repealed: b => b.evidence,
  requirement_conflict: b => b.evidence || 'it states no evidence for a change',
  hold_opened: b => `${b.reason}: ${b.explain}`,
  hold_resolved: (b, words) => `${b.keep ? `keep ${words(b.keep)}` : b.follows ? `it follows ${b.follows}` : 'answered'}; evidence: ${b.evidence}`,
  reviewed: b => `${b.decision}; evidence: ${b.evidence}`,
  review_invalidated: b => b.because,
  applied_output_stale: b => `"${b.output}": ${b.because}`,
};

export function buildReport(events) {
  const state = stateOf(events);
  // An answer names only its hold. Here it also gets what the hold was about.
  const facts = events.map(e => (e.kind === 'hold_resolved' ? {...e, body: {...state.holds.get(e.body.hold), ...e.body}} : e));
  const labels = [...state.versions.values()].map(v => v.version_id);
  const versions = [...state.versions.values()].map(v => ({
    version: v.version, version_id: v.version_id, follows: v.follows, authority: v.authority, discovered_at: v.at,
    // Two files may carry one label. Then the start of the file's hash tells them apart.
    name: labels.filter(l => l === v.version_id).length > 1 ? `${v.version_id} [${v.source_sha256.slice(0, 8)}]` : v.version_id,
    pages: v.pages.length, scan: v.scan, missing: v.missing, unreadable: v.unreadable}));

  const requirements = [...state.requirements.values()].map(row => {
    const about = facts.filter(e => e.body.requirement_id === row.id);
    const settled = about.findLast(e => SETTLES.includes(e.kind));
    const stands = row.readings.get(row.current)?.seen; // nowhere, when a repeal or a person ended it
    const from = stands?.[0] ?? settled?.body;
    const review = row.review?.valid ? row.review : null;
    const applied = row.applied.findLast(a => !a.stale);
    return {
      requirement_id: row.id,
      status: openHolds(state, row.id).length ? 'HELD' : row.current === REPEALED ? 'REPEALED' : 'IN_FORCE',
      stage: !review ? 'EXTRACTED' : review.decision !== 'accepted' ? 'REJECTED' : applied ? 'APPLIED' : 'REVIEWED',
      in_force: row.current,
      where: (stands ?? (settled ? [settled.body] : [])).map(s => ({version: s.version, page_id: s.page_id ?? null})),
      evidence: settled?.body.evidence ?? null,
      decided_by: settled?.body.actor ?? null,
      // Four receipts, four times. None of them stands for another.
      discovered_at: state.versions.get(from?.version)?.at ?? null,
      extracted_at: from?.at ?? settled?.at ?? null, // for a person's answer: when the question came up
      reviewed_at: review?.signed_at ?? null,
      applied_at: applied?.at ?? null,
      readings: [...row.readings.values()].map(r => ({fingerprint: r.fingerprint, text: r.text,
        seen: r.seen.map(s => ({version: s.version, page_id: s.page_id}))})),
      links: about.filter(e => LINKS[e.kind] && (e.kind !== 'hold_opened' || state.holds.get(e.body.hold).open))
        .map(e => ({type: LINKS[e.kind], from: e.body.fingerprint ?? null, evidence: e.body.evidence ?? null, event: e.seq,
          to: e.body.replaces ?? e.body.conflicts_with ?? e.body.keep ?? e.body.fingerprint ?? null})),
      // Outputs whose last version was made from a text that is no longer valid.
      stale_outputs: [...new Map(row.applied.map(a => [a.output, a.stale]))].filter(([, stale]) => stale).map(([output]) => output),
    };
  }).sort((a, b) => (a.requirement_id < b.requirement_id ? -1 : 1));

  const queue = [
    ...versions.filter(v => v.scan !== 'COMPLETE').map(v => ({what: 'read', version: v.version, reason: v.scan === 'OPEN'
      ? 'the reading of this version was not closed'
      : [v.missing.length && `missing: ${v.missing.join(', ')}`, v.unreadable.length && `unreadable: ${v.unreadable.join(', ')}`].filter(Boolean).join('; ')})),
    ...openHolds(state).map(h => ({what: 'decide', hold: h.hold, reason: `${h.reason}: ${h.explain}`,
      requirement_id: h.requirement_id ?? null, version: h.version, page_id: h.page_id ?? null})),
    ...requirements.filter(r => r.status !== 'HELD' && ['EXTRACTED', 'REJECTED'].includes(r.stage)).map(r => ({what: 'review',
      requirement_id: r.requirement_id, reason: r.stage === 'REJECTED' ? 'the reviewer rejected what is in force' : 'nobody has reviewed what is in force'})),
    ...requirements.flatMap(r => r.stale_outputs.map(output => ({what: 'redo', requirement_id: r.requirement_id, output,
      reason: `"${output}" was made from a text that is no longer valid`}))),
  ];
  const words = fingerprint => {
    const text = requirements.flatMap(r => r.readings).find(r => r.fingerprint === fingerprint)?.text;
    return text ? `"${text}"` : fingerprint;
  };
  const count = kind => events.filter(e => e.kind === kind).length;
  return {
    ready: versions.length > 0 && queue.length === 0,
    document: events[0]?.hash ?? null,
    totals: {versions: versions.length, requirements: requirements.length,
      texts: requirements.reduce((n, r) => n + r.readings.length, 0), duplicates: count('duplicate_found'),
      restated: count('requirement_restated'), superseded: count('requirement_superseded'), repealed: count('requirement_repealed'),
      conflicts: count('requirement_conflict'), reviews_invalidated: count('review_invalidated'), refusals: count('refused')},
    queue, versions, requirements,
    log: facts.filter(e => LOG[e.kind]).map(({seq, at, kind, body}) => ({event: seq, at, what: kind, requirement_id: body.requirement_id ?? null,
      version: body.version ?? null, page_id: body.page_id ?? null, by: body.actor ?? null, detail: LOG[kind](body, words)})),
    refusals: events.filter(e => e.kind === 'refused').map(e => ({at: e.at, event: e.seq, command: e.body.command,
      by: e.body.input.actor ?? e.body.input.by ?? null, about: e.body.input.requirement_id ?? e.body.input.hold ?? e.body.input.version, reason: e.body.reason})),
    chain: {seq: events.length, hash: events.at(-1)?.hash ?? null},
  };
}

const cell = v => String(v ?? '-').replaceAll('|', '\\|').replace(/\s+/g, ' ').trim() || '-';
const table = (head, rows) => rows.length
  ? [head, head.map(() => '---'), ...rows].map(r => `| ${r.map(cell).join(' | ')} |`).join('\n') : 'None.';

export function toMarkdown(report) {
  const name = Object.fromEntries(report.versions.map(v => [v.version, v.name]));
  const named = s => report.versions.reduce((t, v) => t.replaceAll(v.version, v.name), s);
  const place = s => `${name[s.version] ?? ''} ${s.page_id ?? ''}`;
  const places = list => list.map(s => place(s).trim()).join(', ');
  const text = (r, fingerprint) => r.readings.find(x => x.fingerprint === fingerprint)?.text ?? fingerprint;
  const other = r => r.readings.filter(x => x.fingerprint !== r.in_force).map(x => `"${x.text}" (${places(x.seen)})`).join('; ');
  const t = report.totals;
  return `# Evidence report

**${report.ready ? 'Ready: everything was read, decided and reviewed, and no output is out of date.'
    : t.versions ? `Not ready: ${report.queue.length} thing(s) left to do.` : 'Not ready: no document was recorded yet.'}**

${t.requirements} requirements in ${t.texts} texts from ${t.versions} versions. Recorded on the way: ${t.duplicates} duplicates, ${t.restated} restatements, ${t.superseded} supersessions, ${t.repealed} repeals, ${t.conflicts} conflicts, ${t.reviews_invalidated} invalidated reviews, ${t.refusals} refusals.

## Left to do

${table(['To do', 'Requirement', 'Where', 'Why', 'Hold'],
    report.queue.map(q => [q.what, q.requirement_id, place(q), named(q.reason), q.hold]))}

## Requirements

${table(['Id', 'Status', 'Stage', 'In force', 'Where it stands', 'Why it is in force', 'Other texts seen, all kept'],
    report.requirements.map(r => [r.requirement_id, r.status, r.stage, text(r, r.in_force), places(r.where),
      [r.evidence, r.decided_by && `decided by ${r.decided_by}`].filter(Boolean).join('; '), other(r)]))}

## Receipts

${table(['Id', 'Discovered', 'Extracted', 'Reviewed', 'Applied'],
    report.requirements.map(r => [r.requirement_id, r.discovered_at, r.extracted_at, r.reviewed_at, r.applied_at]))}

## Versions

${table(['Version', 'Follows', 'Authority', 'Pages', 'Scan', 'Missing', 'Unreadable'],
    report.versions.map(v => [v.name, name[v.follows], v.authority, v.pages, v.scan, v.missing.join(', '), v.unreadable.join(', ')]))}

## Log: every event that was more than plain reading

${table(['Event', 'At', 'What', 'Requirement', 'Where', 'By', 'Detail'],
    report.log.map(l => [l.event, l.at, l.what.replaceAll('_', ' '), l.requirement_id, place(l), l.by, named(l.detail)]))}

## Refused

${table(['At', 'By', 'Asked for', 'About', 'Why it was refused'], report.refusals.map(r => [r.at, r.by, r.command, named(r.about), r.reason]))}

A decision about this document is signed for \`${report.document}\`. Ledger: ${report.chain.seq} events, last hash \`${report.chain.hash}\`.
`;
}
