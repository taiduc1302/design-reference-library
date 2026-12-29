/**
 * When a document is due and in which state it is. Days are texts such as "2027-02-26" and are counted in UTC, so a time zone or summer time moves nothing.
 *
 * A sender: { name, kind?, document?, rhythm, grace?, from?, until? }
 *   rhythm  { every: "month", day }          day 1 to 31 or "last". A day that a month does not have is its last day: 31 is 30 April and 28 or 29 February.
 *           { every: "quarter", month, day } month 1, 2 or 3 of the quarter
 *           { every: "year", month, day }    month 1 to 12
 *           { every: "once", date }
 *   grace   days after the due day in which nothing is late yet (0)
 *   from, until  the first and the last day on which something can be due: the agreement. A last statement that comes after the end needs the day of that statement.
 *
 * The states, by the first line that fits:
 *   processed  a day of processing is known, today or earlier
 *   arrived    a day of arrival is known, today or earlier
 *   none       nothing falls due in this month
 *   expected   today is before the due day
 *   due        today is the due day or one of the days of grace after it
 *   late       the days of grace are over
 * Weekends and holidays are days like all others. Original code.
 */
export const STATES = Object.freeze(['late', 'due', 'arrived', 'expected', 'processed', 'none']);
const FIELDS = { month: ['every', 'day'], quarter: ['every', 'month', 'day'], year: ['every', 'month', 'day'], once: ['every', 'date'] };
const fail = (message) => { throw new TypeError(`${message}.`); }; const pad = (n) => String(n).padStart(2, '0'); const show = (v) => JSON.stringify(v) ?? String(v);
const whole = (v, least, most) => Number.isInteger(v) && v >= least && v <= most; const HALF = 183; const NEAR = 5; // days: half a year, and what is close to a due day

// ------------------------------------------------------------------ days and months
const number = (day) => Date.parse(`${day}T00:00:00Z`) / 864e5; const text = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
/** Whether a text is a real day: 2028-02-29 is one, 2027-02-29 is none. */
export const isDay = (v) => typeof v === 'string' && /^[12]\d{3}-\d\d-\d\d$/.test(v) && !Number.isNaN(number(v)) && text(number(v)) === v;
export const isMonth = (v) => typeof v === 'string' && isDay(`${v}-01`);
export const addDays = (day, n) => text(number(day) + n);
/** Days from a to b; below 0 when b comes first. */
export const daysBetween = (a, b) => number(b) - number(a);
export const lastDay = (month) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
export const addMonths = (month, n) => { const all = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + n; return `${Math.floor(all / 12)}-${pad((all % 12) + 1)}`; };
/** `count` months in a row. */
export const monthsFrom = (first, count) => Array.from({ length: count }, (_, i) => addMonths(first, i));
/** The day that is named, or the day on the reader's own clock: at 23:30 in Vancouver it is still that evening's day, not the next one in UTC. */
export function todayOf(named, now = new Date()) {
  if (named === undefined || named === null) return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return isDay(named) ? named : fail(`today must be a day such as "2027-02-26", or be left out for the reader's clock, not ${show(named)}`);
}

// ------------------------------------------------------------------ the rules
/** Refuses a sender whose rule cannot be followed, with the place of the mistake. */
export function checkSender(sender, path = 'sender') {
  const { rhythm, grace, from, until } = sender; if (typeof rhythm !== 'object' || rhythm === null || !Object.hasOwn(FIELDS, rhythm.every)) fail(`${path}.rhythm.every must be ${Object.keys(FIELDS).join(', ')}, not ${show(rhythm?.every)}`);
  for (const k of Object.keys(rhythm)) if (!FIELDS[rhythm.every].includes(k)) fail(`${path}.rhythm.${k} is not a field of a rhythm "${rhythm.every}"; there are ${FIELDS[rhythm.every].join(', ')}`);
  if (rhythm.every === 'once') { if (!isDay(rhythm.date)) fail(`${path}.rhythm.date must be a day such as "2027-03-31", not ${show(rhythm.date)}`); } else {
    if (rhythm.day !== 'last' && !whole(rhythm.day, 1, 31)) fail(`${path}.rhythm.day must be 1 to 31 or "last", not ${show(rhythm.day)}`);
    const most = { quarter: 3, year: 12 }[rhythm.every]; if (most && !whole(rhythm.month, 1, most)) fail(`${path}.rhythm.month must be 1 to ${most}${most === 3 ? ', the month of the quarter' : ''}, not ${show(rhythm.month)}`);
  }
  if (grace !== undefined && !whole(grace, 0, 366)) fail(`${path}.grace must be a whole number of days from 0 to 366, not ${show(grace)}`);
  for (const [k, v] of [['from', from], ['until', until]]) if (v !== undefined && !isDay(v)) fail(`${path}.${k} must be a day such as "2027-03-31", not ${show(v)}`);
  if (from && until && from > until) fail(`${path}.until ${until} is before ${path}.from ${from}`);
  return sender;
}
/** The day on which a sender's document is due in this month, or null. There is one at most. */
export function dueIn(sender, month) {
  const { rhythm, from, until } = sender; const m = Number(month.slice(5, 7)); let day = null;
  if (rhythm.every === 'once') day = rhythm.date.startsWith(month) ? rhythm.date : null;
  else if (rhythm.every === 'month' || (rhythm.every === 'quarter' ? (m - 1) % 3 === rhythm.month - 1 : m === rhythm.month)) day = `${month}-${pad(rhythm.day === 'last' ? lastDay(month) : Math.min(rhythm.day, lastDay(month)))}`;
  return day && !(from && day < from) && !(until && day > until) ? day : null;
}
/** The state on the day `today`. due and last (the last day of grace) are days or null, as are arrived and processed. */
export function stateOf({ due, last = due, arrived, processed }, today) {
  if (processed && processed <= today) return 'processed'; if (arrived && arrived <= today) return 'arrived'; if (!due) return 'none';
  return today < due ? 'expected' : today <= last ? 'due' : 'late';
}

// ------------------------------------------------------------------ all of them
export const keyOf = (sender, month) => `${sender}\n${month}`;
/** One item for every sender and month. records: a Map from keyOf(name, month) to { arrived, processed }. `days`: from the due day to today, below 0 while it is still to come. */
export function itemsOf(senders, months, records, today) {
  return senders.flatMap((sender) => months.map((month) => {
    const due = dueIn(sender, month); const { arrived = null, processed = null } = records.get(keyOf(sender.name, month)) ?? {}; const last = due && addDays(due, sender.grace ?? 0);
    return { sender, month, due, last, arrived: arrived && arrived <= today ? arrived : null, processed: processed && processed <= today ? processed : null, state: stateOf({ due, last, arrived, processed }, today), days: due && daysBetween(due, today) };
  }));
}
/**
 * What is strange about a line of the file, or null. A line belongs to the month in which its document was due. Written by hand it often has the month in which the document came,
 * or a wrong year; then the document stays late although it is here.
 *   nothing  nothing falls due in the month of the line
 *   other    the document came nearer to another due day, for which the file has no line, and it came more than two weeks before its own day, or more than half a year after it,
 *            or it arrived after its days of grace and at most five days before or after that other day. One that really came that late is asked about until the other line is there
 *   early    it came more than half a year before its day (what is due only once may come as early as it likes)
 * → { why, other: the month that was probably meant, or null }. has(month): whether the file has a line of this sender for that month.
 */
export function oddLine(sender, month, { arrived, processed }, has) {
  const came = arrived ?? processed; if (!came) return null; const due = dueIn(sender, month); const after = due && daysBetween(due, came); if (due && after >= -14 && after <= (sender.grace ?? 0)) return null; // in time
  const away = (m) => Math.abs(daysBetween(dueIn(sender, m), came)); const near = monthsFrom(addMonths(came.slice(0, 7), -12), 25).filter((m) => dueIn(sender, m)).reduce((a, m) => (a === null || away(m) < away(a) ? m : a), due ? month : null); const other = near !== null && near !== month && !has(near) ? near : null; if (due && after >= -14 && after <= HALF && !(arrived && other && away(other) <= NEAR)) return null; // late: only the day of arrival says how late
  return !due || other ? { why: due ? 'other' : 'nothing', other } : after < -HALF && sender.rhythm.every !== 'once' ? { why: 'early', other } : null;
}
/** What has not arrived although its day has come: late first, then due, each with the oldest day first. */
export const missingOf = (items) => ['late', 'due'].flatMap((state) => items.filter((i) => i.state === state).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0)));
/**
 * What comes next, by day, from today to `end`: { day, what, sender, item? }. Today, whatever `end` is: ask for what is late, see to what is due, process what has arrived.
 * Later: the last day of grace of what is due (today it stands for "due now"), the day on which something is due, the end of an agreement.
 */
export function stepsOf(items, senders, today, end) {
  const order = ['ask', 'now', 'process', 'grace', 'due', 'end']; const step = (what, day, item) => ({ day, what, sender: item.sender, item });
  const waits = (i) => { const grace = i.last > i.due; return [...(grace && i.last === today ? [] : [step('now', today, i)]), ...(grace ? [step('grace', i.last, i)] : [])]; };
  const steps = [...missingOf(items).flatMap((i) => (i.state === 'late' ? [step('ask', today, i)] : waits(i))), ...items.filter((i) => i.state === 'arrived').sort((a, b) => (a.arrived < b.arrived ? -1 : a.arrived > b.arrived ? 1 : 0)).map((i) => step('process', today, i)),
    ...items.filter((i) => i.state === 'expected').map((i) => step('due', i.due, i)), ...senders.filter((s) => s.until && s.until >= today).map((s) => ({ day: s.until, what: 'end', sender: s }))];
  return steps.filter((s) => s.day <= end).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : order.indexOf(a.what) - order.indexOf(b.what)));
}
