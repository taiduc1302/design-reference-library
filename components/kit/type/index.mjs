/**
 * Type kit: Inter, vendored, with a small text scale. The work is in type.css; this module holds what a script needs:
 * the names, a wait for the font before text is measured or drawn on a canvas, and a specimen.
 */
export const SOURCE = { repository: 'https://github.com/google/fonts', path: 'ofl/inter', commit: '1179807583d55291a13604e30b6affd988d08bb4', licence: 'OFL-1.1', notice: 'OFL-Inter.txt' };
export const FONT_FAMILY = 'Inter';
export const FONT_STACK = "'Inter', 'Inter Fallback', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif";

/** The steps of the scale: class of type.css and what it is for. */
export const TYPE_STEPS = Object.freeze([
  { name: 'display', className: 'kt-display', use: 'One headline figure or page title' },
  { name: 'title', className: 'kt-title', use: 'Section title' },
  { name: 'heading', className: 'kt-heading', use: 'Card or chart title' },
  { name: 'body', className: 'kt-body', use: 'Running text' },
  { name: 'small', className: 'kt-small', use: 'Table cells, notes' },
  { name: 'label', className: 'kt-label', use: 'Axis, unit and field labels' },
]);

/**
 * Resolves to true when Inter can be measured and drawn, to false when it did not load in `timeout` ms (the fallback
 * face is used then). Call it before text is measured or painted on a canvas, with that `text` when it holds other letters
 * than A to Z: Polish or Cyrillic ones are in files of their own, which load only when they are asked for.
 */
export async function whenFontReady(doc = globalThis.document, { timeout = 3000, text = 'AZaz09' } = {}) {
  if (!doc?.fonts?.load) return false;
  let timer;
  const late = new Promise((resolve) => { timer = setTimeout(() => resolve(false), timeout); });
  const loads = Promise.all([400, 700].map((weight) => doc.fonts.load(`${weight} 16px ${FONT_FAMILY}`, text)))
    .then((faces) => faces.every((list) => list.length > 0), () => false);
  const ready = await Promise.race([loads, late]);
  clearTimeout(timer);
  return ready;
}

const escapeHtml = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The scale with your own text: { samples: { display?, title?, heading?, body?, small?, label? } }. Steps without a sample are left out. */
export function renderTypeSpecimen(input) {
  if (!input || typeof input !== 'object' || !input.samples || typeof input.samples !== 'object' || Array.isArray(input.samples)) throw new TypeError('input.samples must be an object');
  const unknown = Object.keys(input.samples).filter((k) => !TYPE_STEPS.some((s) => s.name === k));
  if (unknown.length) throw new RangeError(`samples.${unknown[0]} is not a step of the scale (${TYPE_STEPS.map((s) => s.name).join(', ')})`);
  const rows = TYPE_STEPS.filter((s) => input.samples[s.name] !== undefined).map((s) => {
    const sample = input.samples[s.name];
    if (typeof sample !== 'string') throw new TypeError(`samples.${s.name} must be a string`);
    return `<div class="kt-specimen__row"><dt>${s.name}</dt><dd class="${s.className} kt-num">${escapeHtml(sample)}</dd></div>`;
  });
  return `<dl class="kt kt-specimen">${rows.join('')}</dl>`;
}

export { measureText, wrapText } from './measure.mjs';

export const EXAMPLE_SPECIMEN = {
  samples: {
    display: '94.2\u00a0% on time',
    title: 'Harbourline Ferry Network, winter season',
    heading: 'Departures by quay',
    body: 'North Quay carried 1,204,870 passengers, 3.1\u00a0% more than the season before.',
    small: 'Updated 14:05. Figures are fictional.',
    label: 'Passengers per day',
  },
};
