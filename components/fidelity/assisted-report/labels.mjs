/**
 * The words, units and languages the Assisted Report port writes itself. The source fixes them in its scripts; here each
 * can be replaced through `options.labels`, and every default is the text of the source (or of this port's additions).
 * One list serves the page, the charts, the briefing, the check of the option and the table in USAGE.md.
 */

import { counterText } from './motion.mjs';

/* [name, text of the source, where it stands]. {name} in a text is filled in; only the places a text has here may be used. */
const LIST = [
  ['currency', '$', 'Before every amount the page writes. Empty where the sign belongs behind the number: put it into `billions` and `millions` then'],
  ['billions', 'B', 'After amounts in billions: segment cards, bars, first chart, waterfall axis. A space before a unit is part of it. On a phone a long unit takes its room from the charts (see "the room" below)'],
  ['millions', 'M', 'After amounts in millions: receivables. A cell has room for about 5 characters at 390 px; it may be empty, the panel names the unit'],
  ['percent', '%', 'After percentages: segment cards, margin chart, regions'],
  ['cardGrowth', '{value} YoY', 'Segment card, left'],
  ['cardMargin', '{value} margin', 'Segment card, right'],
  ['tipRevenue', 'Revenue', 'Tooltip of the first chart'],
  ['tipMargin', 'Adj. EBITDA margin', 'Tooltip of the margin chart'],
  ['tipSegment', '{year} revenue', 'Tooltip of the bars'],
  ['skip', 'Skip to the briefing transcript', 'Skip link'],
  ['sections', 'Report sections', 'Name of the navigation'],
  ['transcript', 'Briefing transcript', 'Heading of the transcript'],
  ['transcriptText', 'Briefing', 'Transcript, before the text of a chapter'],
  ['transcriptDetail', 'In detail', 'Transcript, before its longer text'],
  ['currencyName', 'USD', 'Fills {currency} in the three alternatives below that name a unit. Change it together with `currency`'],
  ['altRevenue', 'Quarterly revenue, {currency} billions, {first} to {last}', 'Text alternative of the first chart'],
  ['altMargin', 'Adjusted EBITDA margin by year: {list}', 'Text alternative of the margin chart'],
  ['altSegments', '{year} revenue by segment: {list}', 'Text alternative of the bars'],
  ['altRegions', 'Revenue by region, share of {year} revenue: {list}', 'Text alternative of the ring'],
  ['altWaterfall', '{year} financial waterfall, {currency} billions: {list}', 'Text alternative of the waterfall'],
  ['altAging', 'Receivables aging, {currency} millions, by invoice value band and days overdue. {list}', 'Text alternative of the receivables'],
  ['altSparkRevenue', '{year} monthly revenue: {first} to {last}', 'Name of the sparkline `spark-revenue`'],
  ['altSparkEbitda', '{year} monthly adjusted EBITDA: {first} to {last}', 'Name of the sparkline `spark-ebitda`'],
  ['altSparkFcf', '{year} monthly free cash flow: {first} to {last}', 'Name of the sparkline `spark-fcf`'],
  ['altSparkEps', 'Trailing diluted EPS: {first} to {last}', 'Name of the sparkline `spark-eps`'],
  ['menu', '[ The Briefing ]', 'Briefing menu, above its heading'],
  ['full', 'Full briefing', 'Briefing menu, first button; said aloud, it is understood as well'],
  ['answer', 'Answer by voice', 'Briefing menu, switch'],
  ['listening', 'Listening · say {examples}…', 'The same switch while it listens'],
  ['example', '“{text}”', 'One of its examples'],
  ['noMicrophone', 'No microphone available · please choose below or try again', 'The same switch without a microphone'],
  ['readAloud', 'Read aloud with the browser voice', 'Briefing menu, switch'],
  ['captions', 'CC', 'Small button beside the round one'],
  ['captionsName', 'Toggle captions', 'Name of that button'],
  ['start', 'Start the voice-guided tour', 'Name of the round button'],
  ['stop', 'Stop the voice-guided tour', 'Name of the round button while the briefing runs'],
  ['resume', 'Resume the voice-guided tour', 'Name of the round button while it is paused'],
  ['pause', 'Pause the briefing', 'Name of the small pause button'],
  ['goOn', 'Resume the briefing', 'Name of the small pause button while it is paused'],
  ['stateIdle', 'Guided tour', 'Label at the round button'],
  ['stateMenu', 'At your service', 'The same, menu open'],
  ['stateChapter', 'Briefing · {n}/{count}', 'The same, full briefing ("03/09")'],
  ['stateDetail', '{title} · in detail', 'The same, one chapter'],
  ['statePaused', 'Paused', 'The same, paused with the button'],
  ['stateWaiting', 'Paused · resumes when you step away', 'The same, paused by looking at a chart or by scrolling'],
  ['stateDone', 'Briefing complete', 'The same, after the last chapter'],
  ['sayMenu', '{text} Choose the full briefing or a section.', 'Status line for screen readers: menu open, after its greeting'],
  ['sayChapter', 'Chapter {n} of {count}: {title}.', 'Status line: a chapter begins'],
  ['sayDetail', '{title}, in detail.', 'Status line: a single chapter begins'],
  ['sayPaused', 'Briefing paused.', 'Status line'],
  ['sayResumed', 'Briefing resumed.', 'Status line'],
  ['sayDone', 'Briefing complete.', 'Status line'],
  ['sayStopped', 'Briefing stopped.', 'Status line'],
  ['lang', 'en-US', 'Language of the browser voice and of the speech recognition. In a language other than English a spoken answer is matched with the chapter titles and `full` only'],
];
const MAY_BE_EMPTY = ['currency', 'billions', 'millions', 'percent'];
const PLACE = /\{(\w+)\}/g;

/** The list as records, for the table in USAGE.md. */
export const LABEL_LIST = Object.freeze(LIST.map(([name, text, where]) => Object.freeze({ name, text, where })));
export const LABELS = Object.freeze(Object.fromEntries(LIST.map(([name, text]) => [name, text])));

/** `text` with its {places} filled in, in one pass: a value that looks like a place stays as it is. */
export const fill = (text, values) => text.replace(PLACE, (place, name) => (Object.hasOwn(values, name) ? values[name] : place));

const isLanguage = (tag) => { try { return Intl.getCanonicalLocales(tag).length === 1; } catch { return false; } };

/** Defaults with the caller's texts over them; null is the same as leaving one out. `fail(field, why)` throws. */
export function readLabels(given, fail) {
  if (given === undefined || given === null) return LABELS;
  if (Object.prototype.toString.call(given) !== '[object Object]') fail('options.labels', 'must be an object');
  const labels = { ...LABELS };
  for (const [name, text] of Object.entries(given)) {
    const at = `options.labels.${name}`;
    if (!Object.hasOwn(LABELS, name)) fail(at, `is not a label; use ${Object.keys(LABELS).join(', ')}`);
    if (text === undefined || text === null) continue;
    const empty = MAY_BE_EMPTY.includes(name);
    if (typeof text !== 'string' || (!empty && !text.trim())) fail(at, `must be a ${empty ? '' : 'non-empty '}string`);
    if (name === 'lang' && !isLanguage(text)) fail(at, 'must be a language tag such as "en-US"');
    const places = LABELS[name].match(PLACE) ?? [];
    for (const place of text.match(PLACE) ?? []) if (!places.includes(place)) fail(at, `must not contain ${place}; ${places.length ? `it can use ${places.join(', ')}` : 'nothing is filled in here'}`);
    labels[name] = text;
  }
  return Object.freeze(labels);
}

/** The ways the page writes a figure: amounts of the texts with one decimal, of the axes and the receivables as they are. */
export function figures({ currency, billions, millions, percent }) {
  const plain = (v, unit) => `${v < 0 ? '\u2212' : ''}${currency}${Math.abs(v)}${unit}`;
  return {
    billions: (v) => counterText(v, { prefix: currency, suffix: billions }),
    millions: (v) => plain(v, millions),
    axisBillions: (v) => plain(v, billions),
    percent: (v) => `${v}${percent}`,
  };
}
