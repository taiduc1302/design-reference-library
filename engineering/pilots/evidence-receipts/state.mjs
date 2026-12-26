// What the ledger says now. Nothing here decides anything: each event moves the state one step.

/** Stands in the place of a fingerprint when the requirement was repealed and no text is in force. */
export const REPEALED = 'REPEALED';

// `since` is the version that last settled the text in force, `news` the time of the last event a reviewer must know.
const newRow = id => ({id, readings: new Map(), current: null, since: null, news: null, review: null, applied: []});

export function step(state, {seq, at, kind, body, hash}) {
  const version = state.versions.get(body.version);
  const row = state.requirements.get(body.requirement_id);
  const rowOrNew = () => {
    if (!row) state.requirements.set(body.requirement_id, newRow(body.requirement_id));
    return state.requirements.get(body.requirement_id);
  };
  // Every text ever seen for a requirement stays in `readings`, with every place where it was seen.
  const sight = () => {
    const r = rowOrNew();
    if (!r.readings.has(body.fingerprint)) r.readings.set(body.fingerprint, {fingerprint: body.fingerprint, text: body.text, seen: []});
    r.readings.get(body.fingerprint).seen.push({version: body.version, page_id: body.page_id, at, seq});
    return r;
  };
  switch (kind) {
    case 'version_discovered':
      state.versions.set(body.version, {...body, at, scan: 'OPEN', missing: [], unreadable: []});
      break;
    case 'page_extracted':
    case 'page_unreadable':
      state.pages.push({...body, readable: kind === 'page_extracted', at, seq, hash});
      version.scan = 'OPEN';
      break;
    case 'scan_closed':
      Object.assign(version, {scan: body.result, missing: body.missing, unreadable: body.unreadable});
      break;
    case 'requirement_extracted':
    case 'requirement_superseded':
      Object.assign(sight(), {current: body.fingerprint, since: body.version, news: at});
      break;
    case 'requirement_restated': {
      const r = sight();
      if (r.current === body.fingerprint && isLater(state, body.version, r.since)) r.since = body.version;
      break;
    }
    case 'requirement_conflict':
      sight().news = at;
      break;
    case 'requirement_repealed':
      Object.assign(row, {current: REPEALED, since: body.version, news: at});
      break;
    case 'hold_opened':
      state.holds.set(body.hold, {...body, at, seq, open: true});
      if (body.requirement_id) rowOrNew().news = at;
      break;
    case 'hold_resolved': {
      const held = state.holds.get(body.hold), r = state.requirements.get(held.requirement_id);
      held.open = false;
      if (body.follows) state.versions.get(held.version).follows = body.follows;
      if (r) Object.assign(r, {current: body.keep, since: isLater(state, r.since, held.version) ? r.since : held.version,
        news: r.news > body.signed_at ? r.news : body.signed_at});
      break;
    }
    case 'reviewed':
      row.review = {...body, at, seq, hash, valid: true};
      break;
    case 'review_invalidated':
      row.review.valid = false;
      break;
    case 'applied':
      row.applied.push({...body, at, seq, stale: false});
      break;
    case 'applied_output_stale':
      row.applied.find(a => a.output === body.output && !a.stale).stale = true;
      break;
    case 'duplicate_found':
    case 'page_reissued':
    case 'refused':
      break; // recorded; they change nothing
    default:
      throw new Error(`Unknown event kind: ${kind}`);
  }
  return state;
}

export const stateOf = events =>
  events.reduce(step, {versions: new Map(), pages: [], requirements: new Map(), holds: new Map()});

/** True when `a` comes after `b` along the "follows" links. Without a link two versions have no order. */
export function isLater(state, a, b) {
  for (let v = state.versions.get(a)?.follows; v; v = state.versions.get(v).follows) if (v === b) return true;
  return false;
}

export const openHolds = (state, requirement_id) =>
  [...state.holds.values()].filter(h => h.open && (requirement_id === undefined || h.requirement_id === requirement_id));
