// The readable result: what is in force, what needs a decision, and everything that was not taken as it came.
import {REPEALED, openHolds, stateOf} from './state.mjs';

const LINKS = {requirement_superseded: 'supersedes', requirement_repealed: 'repeals',
  requirement_restated: 'duplicates', requirement_conflict: 'conflicts_with'};

export function buildReport(events) {
  const state = stateOf(events);
  const versions = [...state.versions.values()].map(v => ({
    version: v.version, version_id: v.version_id, follows: v.follows, authority: v.authority, discovered_at: v.at,
    pages: v.pages.length, scan: v.scan, missing: v.missing, unreadable: v.unreadable}));

  const requirements = [...state.requirements.values()].map(row => {
    const about = events.filter(e => e.body.requirement_id === row.id);
    const from = row.readings.get(row.current)?.seen[0] ?? about.findLast(e => e.kind === 'requirement_repealed')?.body;
    const review = row.review?.valid ? row.review : null;
    const applied = row.applied.findLast(a => !a.stale);
    return {
      requirement_id: row.id,
      status: openHolds(state, row.id).length ? 'HELD' : row.current === REPEALED ? 'REPEALED' : 'IN_FORCE',
      stage: applied ? 'APPLIED' : review ? (review.decision === 'accepted' ? 'REVIEWED' : 'REJECTED') : 'EXTRACTED',
      in_force: row.current,
      // Four receipts, four times. None of them stands for another.
      discovered_at: state.versions.get(from?.version)?.at ?? null,
      extracted_at: about.find(e => e.body.version === from?.version && e.body.page_id === from?.page_id)?.at ?? null,
      reviewed_at: review?.at ?? null,
      applied_at: applied?.at ?? null,
      readings: [...row.readings.values()].map(r => ({fingerprint: r.fingerprint, text: r.text,
        seen: r.seen.map(s => ({version: s.version, page_id: s.page_id}))})),
      links: about.filter(e => LINKS[e.kind]).map(e => ({type: LINKS[e.kind], from: e.body.fingerprint ?? null,
        to: e.body.replaces ?? e.body.conflicts_with ?? e.body.fingerprint, evidence: e.body.evidence ?? null, event: e.seq})),
      stale_outputs: row.applied.filter(a => a.stale).map(a => a.output),
    };
  }).sort((a, b) => (a.requirement_id < b.requirement_id ? -1 : 1));

  const queue = [
    ...versions.filter(v => v.scan !== 'COMPLETE').map(v => ({what: 'read', version: v.version, reason: v.scan === 'OPEN'
      ? 'the reading of this version was not closed'
      : [v.missing.length && `missing: ${v.missing.join(', ')}`, v.unreadable.length && `unreadable: ${v.unreadable.join(', ')}`].filter(Boolean).join('; ')})),
    ...openHolds(state).map(h => ({what: 'decide', hold: h.hold, reason: `${h.reason}: ${h.explain}`,
      requirement_id: h.requirement_id ?? null, version: h.version, page_id: h.page_id ?? null})),
  ];
  const count = kind => events.filter(e => e.kind === kind).length;
  return {
    ready: queue.length === 0 && requirements.every(r => ['REVIEWED', 'APPLIED'].includes(r.stage)),
    totals: {versions: versions.length, requirements: requirements.length,
      texts: requirements.reduce((n, r) => n + r.readings.length, 0), duplicates: count('duplicate_found'),
      restated: count('requirement_restated'), superseded: count('requirement_superseded'), repealed: count('requirement_repealed'),
      conflicts: count('requirement_conflict'), reviews_invalidated: count('review_invalidated'), refusals: count('refused')},
    queue, versions, requirements,
    refusals: events.filter(e => e.kind === 'refused').map(e => ({at: e.at, event: e.seq, command: e.body.command,
      by: e.body.input.actor ?? e.body.input.by ?? null, about: e.body.input.requirement_id ?? e.body.input.hold ?? e.body.input.version, reason: e.body.reason})),
    chain: {seq: events.length, hash: events.at(-1)?.hash ?? null},
  };
}

const cell = v => String(v ?? '-').replaceAll('|', '\\|').replace(/\s+/g, ' ');
const table = (head, rows) => rows.length
  ? [head, head.map(() => '---'), ...rows].map(r => `| ${r.map(cell).join(' | ')} |`).join('\n') : 'None.';

export function toMarkdown(report) {
  const name = Object.fromEntries(report.versions.map(v => [v.version, v.version_id]));
  const text = (r, fingerprint) => r.readings.find(x => x.fingerprint === fingerprint)?.text ?? fingerprint;
  const places = x => x.seen.map(s => `${name[s.version]} ${s.page_id}`).join(', ');
  const other = r => r.readings.filter(x => x.fingerprint !== r.in_force).map(x => `"${x.text}" (${places(x)})`).join('; ');
  const t = report.totals;
  return `# Evidence report

**${report.ready ? 'Ready: everything was read, decided and reviewed.' : `Not ready: ${report.queue.length} item(s) need a person.`}**

${t.requirements} requirements in ${t.texts} texts from ${t.versions} versions. Recorded on the way: ${t.duplicates} duplicates, ${t.restated} restatements, ${t.superseded} supersessions, ${t.repealed} repeals, ${t.conflicts} conflicts, ${t.reviews_invalidated} invalidated reviews, ${t.refusals} refusals.

## Needs a person

${table(['To do', 'Requirement', 'Where', 'Why', 'Hold'],
    report.queue.map(q => [q.what, q.requirement_id, `${name[q.version]} ${q.page_id ?? ''}`.trim(), q.reason, q.hold]))}

## Requirements

${table(['Id', 'Status', 'Stage', 'In force', 'Other texts seen, all kept', 'Outputs to redo'],
    report.requirements.map(r => [r.requirement_id, r.status, r.stage, text(r, r.in_force), other(r) || '-', r.stale_outputs.join(', ') || '-']))}

## Receipts

${table(['Id', 'Discovered', 'Extracted', 'Reviewed', 'Applied'],
    report.requirements.map(r => [r.requirement_id, r.discovered_at, r.extracted_at, r.reviewed_at, r.applied_at]))}

## Versions

${table(['Version', 'Follows', 'Authority', 'Pages', 'Scan', 'Missing', 'Unreadable'],
    report.versions.map(v => [v.version_id, name[v.follows], v.authority, v.pages, v.scan, v.missing.join(', ') || '-', v.unreadable.join(', ') || '-']))}

## Refused

${table(['At', 'By', 'Asked for', 'About', 'Why it was refused'], report.refusals.map(r => [r.at, r.by, r.command, r.about, r.reason]))}

Ledger: ${report.chain.seq} events, last hash \`${report.chain.hash}\`.
`;
}
