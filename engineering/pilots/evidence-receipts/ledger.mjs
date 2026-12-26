// An append-only list of events in which every event carries the hash of the one before it.
// Changing, removing or reordering an event breaks the chain from that point on.
import {createHash} from 'node:crypto';

export const sha256 = data => createHash('sha256').update(data).digest('hex');

/** JSON with sorted keys and without undefined values: equal data always gives equal text. */
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(v => canonical(v ?? null)).join(',')}]`;
  if (value && typeof value === 'object') {
    const keys = Object.keys(value).filter(k => value[k] !== undefined).sort();
    return `{${keys.map(k => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

const freeze = value => {
  if (value && typeof value === 'object') Object.values(Object.freeze(value)).forEach(freeze);
  return value;
};

const hashOf = ({hash, ...rest}) => sha256(canonical(rest));

/**
 * Checks every link. `anchor` ({seq, hash}) is an event noted down earlier, outside the ledger:
 * without it a ledger that was cut short or written anew from the start still looks intact.
 */
export function verifyChain(events, anchor) {
  let previous = null;
  for (const [i, event] of events.entries()) {
    if (event.seq !== i + 1) return {ok: false, at: i + 1, reason: 'an event is missing or out of order'};
    if (event.previous !== previous) return {ok: false, at: i + 1, reason: 'the link to the previous event is broken'};
    if (event.hash !== hashOf(event)) return {ok: false, at: i + 1, reason: 'the event was changed after it was written'};
    previous = event.hash;
  }
  if (anchor && events[anchor.seq - 1]?.hash !== anchor.hash)
    return {ok: false, at: anchor.seq, reason: 'the event noted down earlier is not in this ledger'};
  return {ok: true, count: events.length, head: previous};
}

/** Every time is a UTC text of one form, so comparing the texts compares the times. */
export const isTime = value => /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(value);

/** `at` always comes from the caller, never from the clock, so a replay gives the same bytes. */
export function createLedger(saved = []) {
  const chain = verifyChain(saved);
  if (!chain.ok) throw new Error(`Ledger refused at event ${chain.at}: ${chain.reason}`);
  const events = saved.map(event => freeze(structuredClone(event)));
  return {
    get events() { return [...events]; },
    append(kind, at, cause, body) {
      if (!isTime(at)) throw new TypeError(`"at" must look like 2031-04-05T09:00:00Z, not ${at}`);
      const last = events.at(-1);
      if (last && at < last.at) throw new RangeError(`Time runs backwards: ${at} is before ${last.at}`);
      const event = {seq: events.length + 1, at, kind, cause, body: JSON.parse(canonical(body)), previous: last?.hash ?? null};
      events.push(freeze({...event, hash: hashOf(event)}));
      return events.at(-1);
    },
  };
}
