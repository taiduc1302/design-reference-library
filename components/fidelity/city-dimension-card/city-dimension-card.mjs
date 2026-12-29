/**
 * City Dimension Card - source adaptation (VF-04).
 *
 * Adapted from "City Sustainability Scorecard" by Gus Bavia (MIT License,
 * Copyright (c) 2026 Gus Bavia): gusbavia/city-sustainability-scorecard at
 * 87020be37c73b8b5e34c91407919987e55e75780, the six "Page 2 - Card - * HTML"
 * measures (dax/05-html-cards/Page-2---Card---{Livability,Housing-Affordability,
 * Transit-Score,Emissions,Green-Space,Overall-Baseline}-HTML.dax). They share one
 * markup: icon, large value, caption, a 2015-2024 sparkline image with a
 * selected-year dot, and a blue "Quick Guide" that slides up on hover.
 */
import { CITY_SOURCE, idStem, CITY_DIMENSIONS, escapeHtml, escapeXml, formatDax, requireInput, requireText, requireYear, scaleWarnings, svgDataUri, daxInt, yearSeries, wireDisclosure, replaceWithHtml } from '../city-shared/city-shared.mjs';

export const SOURCE = Object.freeze({
  ...CITY_SOURCE,
  paths: Object.freeze([
    'dax/05-html-cards/Page-2---Card---Livability-HTML.dax',
    'dax/05-html-cards/Page-2---Card---Housing-Affordability-HTML.dax',
    'dax/05-html-cards/Page-2---Card---Transit-Score-HTML.dax',
    'dax/05-html-cards/Page-2---Card---Emissions-HTML.dax',
    'dax/05-html-cards/Page-2---Card---Green-Space-HTML.dax',
    'dax/05-html-cards/Page-2---Card---Overall-Baseline-HTML.dax',
  ]),
  /** Visual containers "14xxx_* Card" / "15000_Overall Baseline Card" on page "Performance" (222.2 x 191). */
  referenceSize: Object.freeze({ width: 222, height: 191 }),
});

const icon = (body) => `<svg class="cdc-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#999999" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;

/** Per-measure strings, copied from the six DAX files. `lowerIsBetter` flips BulletColor (Diff <= 0 is blue). */
export const CARD_DIMENSIONS = Object.freeze({
  livability: Object.freeze({ grad: 'gradLiv', caption: 'Avg Livability Score', unit: '', lowerIsBetter: false,
    icon: icon("<path d='M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2'></path><circle cx='9' cy='7' r='4'></circle><path d='M23 21v-2a4 4 0 0 0-3-3.87'></path><path d='M16 3.13a4 4 0 0 1 0 7.75'></path>"),
    guide: ['This score represents the overall ', { strong: 'quality of life' }, '. It combines safety, healthcare, and culture. ', { strong: 'Higher values indicate better livability' }, '.'] }),
  affordability: Object.freeze({ grad: 'grad', caption: 'Avg Housing Affordability', unit: '', lowerIsBetter: true,
    icon: icon("<path d='M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'></path><polyline points='9 22 9 12 15 12 15 22'></polyline>"),
    guide: ['This index measures housing costs relative to income. ', { strong: 'Lower values indicate better affordability' }, '.'] }),
  transit: Object.freeze({ grad: 'gradTransit', caption: 'Avg Transit Score', unit: '', lowerIsBetter: false,
    icon: icon("<path d='M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2'></path><circle cx='7' cy='17' r='2'></circle><path d='M9 17h6'></path><circle cx='17' cy='17' r='2'></circle>"),
    guide: ['This score measures public transportation availability and convenience. ', { strong: 'Higher values indicate better transit access' }, '.'] }),
  emissions: Object.freeze({ grad: 'gradEmissions', caption: 'Avg Emissions Index', unit: '', lowerIsBetter: true,
    icon: icon("<path d='M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z'></path><path d='M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12'></path>"),
    guide: ['This index indicates air pollution and greenhouse gas emissions. ', { strong: 'Lower values indicate better air quality' }, '.'] }),
  greenSpace: Object.freeze({ grad: 'gradGreen', caption: 'Green Space %', unit: '%', lowerIsBetter: false,
    icon: icon("<path d='M12 19V5M5 11l7-7 7 7M8 15l4-4 4 4M12 19h-1m1 0h1'></path>"),
    guide: ['This percentage shows city land dedicated to parks and green areas. ', { strong: 'Higher values indicate more green space' }, '.'] }),
  overall: Object.freeze({ grad: 'gradBase', caption: 'Overall Baseline', unit: '', lowerIsBetter: false,
    icon: icon("<polygon points='12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2'></polygon>"),
    guide: ['This is the ', { strong: 'average score across all 5 dimensions' }, ". It represents the city's overall urban performance baseline. ", { strong: 'Higher values indicate comprehensive urban development' }, '.'] }),
});

const X_MIN = 2015;
const X_MAX = 2024;
const MID_YEAR = 2020;
const xOf = (year) => 5 + daxInt(74 * ((year - X_MIN) / (X_MAX - X_MIN)));

/**
 * The year labels under the line. The measure prints three literals: 2015 and 2020 at their places on the axis, and "2024" at
 * the last point (LastX), whatever year that point has. With 'data' the last label names its year, and a label that it
 * would touch is left out (a label is 9 units wide).
 */
function yearLabels(mode, lastYear, LastX) {
  const first = { x: 5, text: String(X_MIN), anchor: 'start', fill: '#9E9E9E' };
  const mid = { x: xOf(MID_YEAR), text: String(MID_YEAR), anchor: 'middle', fill: '#B0B0B0' };
  if (mode === 'source') return [first, mid, { ...first, x: LastX, text: String(X_MAX), anchor: 'end' }];
  if (lastYear === X_MIN) return [first];
  return [...(LastX - first.x >= 19 ? [first] : []), ...(LastX - mid.x >= 14 ? [mid] : []), { ...first, x: LastX, text: String(lastYear), anchor: 'end' }];
}

/**
 * @param {object} input
 * @param {keyof CARD_DIMENSIONS} input.dimension  'overall' is the mean of the five raw dimension values
 * @param {string} input.city  the selected city (the source sparkline needs one)
 * @param {number|null} [input.year]  SELECTEDVALUE('City Metrics'[Year]); null: no dot, value = mean over the years
 * @param {{livability, affordability, transit, emissions, greenSpace}} input.series  yearly series per dimension
 * @param {'source'|'data'} [input.yearLabels='source']  'source': the measure's literal "2024" under the last point;
 *   'data': the year of the last point
 * @returns {object} the measure VARs, the headline text, and `warnings`: sentences about input that is drawn as the source draws it
 *   but is probably not meant (data that ends before 2024, a selected year without a place on the axis, a value outside 0 to 100). Never printed.
 */
export function computeDimensionCardModel(input) {
  requireInput(input);
  const dim = Object.hasOwn(CARD_DIMENSIONS, input.dimension) ? CARD_DIMENSIONS[input.dimension] : null; // not an inherited key such as "constructor"
  if (!dim) throw new RangeError(`dimension must be one of ${Object.keys(CARD_DIMENSIONS).join(', ')}`);
  const CurrentCity = requireText(input.city, 'city');
  const SelectedYear = input.year == null ? null : requireYear(input.year, 'year');
  const HasYearFilter = SelectedYear !== null;
  const labelMode = input.yearLabels ?? 'source';
  if (labelMode !== 'source' && labelMode !== 'data') throw new RangeError('yearLabels must be "source" or "data"');
  let series;
  if (input.dimension === 'overall') {
    const all = Object.fromEntries(CITY_DIMENSIONS.map((d) => [d, yearSeries(input.series?.[d], `series.${d}`)]));
    const years = all.livability.map((r) => r.year).filter((y) => CITY_DIMENSIONS.every((d) => all[d].some((r) => r.year === y)));
    const v = (d, y) => all[d].find((r) => r.year === y).value;
    series = years.map((year) => ({ year, value: (v('livability', year) + v('affordability', year) + v('transit', year) + v('greenSpace', year) + v('emissions', year)) / 5 }));
  } else {
    series = yearSeries(input.series?.[input.dimension], `series.${input.dimension}`);
  }
  const rows = series.filter((r) => r.year >= X_MIN && r.year <= X_MAX);
  if (rows.length === 0) throw new RangeError('series has no year between 2015 and 2024');
  const valueAt = (y) => series.find((r) => r.year === y)?.value;
  const YMinValue = Math.min(...rows.map((r) => r.value));
  const YMaxValue = Math.max(...rows.map((r) => r.value));
  const SafeRange = YMaxValue - YMinValue === 0 ? 1 : YMaxValue - YMinValue;
  const withY = rows.map((r) => ({ ...r, x: xOf(r.year), y: 4 + daxInt(16 * ((r.value - YMinValue) / SafeRange)) }));
  const Points = withY.map((r) => `${r.x},${24 - r.y}`).join(' ');
  const LastX = Math.max(...withY.map((r) => r.x));
  const MidX = xOf(MID_YEAR);
  let ValCurrent = null;
  let dot = null;
  if (HasYearFilter) {
    ValCurrent = valueAt(SelectedYear);
    if (ValCurrent === undefined) throw new RangeError(`series has no row for ${SelectedYear}`);
    const ValPrev = valueAt(SelectedYear - 1) ?? 0; // BLANK counts as 0
    const Diff = ValCurrent - ValPrev;
    dot = {
      Diff,
      BulletColor: (dim.lowerIsBetter ? Diff <= 0 : Diff >= 0) ? '#0066CC' : '#C75B5B',
      SelectedX: xOf(SelectedYear),
      SelectedY: 24 - (4 + daxInt(16 * ((ValCurrent - YMinValue) / SafeRange))),
      /** false: the year is outside the axis, so the dot lies outside the image (as in the source) and marks nothing. */
      visible: SelectedYear >= X_MIN && SelectedYear <= X_MAX,
    };
  }
  const FirstDataYear = rows[0].year;
  const LastDataYear = rows.at(-1).year;
  const warnings = [];
  if (labelMode === 'source' && LastDataYear < X_MAX) {
    warnings.push(`the last label is the literal ${X_MAX} of the source, but the data ends in ${LastDataYear}: "${X_MAX}" stands under the point of ${LastDataYear}. Pass yearLabels: "data".`);
  }
  if (dot && !dot.visible) warnings.push(`year ${SelectedYear} is outside ${X_MIN} to ${X_MAX}, the years of the sparkline: its value is printed, but no dot marks it.`);
  warnings.push(...scaleWarnings(series.map((r) => [`${input.dimension === 'overall' ? 'the mean of the five series' : `series.${input.dimension}`} for ${r.year}`, r.value])));
  // [Avg …] in the card's filter context: the selected year, or every year when no year is selected.
  const headline = HasYearFilter ? ValCurrent : series.reduce((s, r) => s + r.value, 0) / series.length;
  return {
    dimension: input.dimension, CurrentCity, SelectedYear, HasYearFilter, rows: withY, YMinValue, YMaxValue, Points, LastX, MidX, dot,
    FirstDataYear, LastDataYear, labels: yearLabels(labelMode, LastDataYear, LastX), warnings,
    GradID: dim.grad + CurrentCity.replace(/[ -]/g, '').replace(/[^A-Za-z0-9_.]/g, ''),
    valueText: formatDax(headline, '0.0') + dim.unit,
  };
}

/** SVG_Raw of the measures (`animate: false` draws the end state for reduced motion). `options` may be null or left out. */
export function dimensionSparklineSvg(input, options = {}) {
  const { animate = true } = options ?? {};
  const m = computeDimensionCardModel(input);
  const x = escapeXml;
  const anim = (s) => (animate ? s : '');
  const font = "font-family='Segoe UI, system-ui, sans-serif' font-size='4'";
  return "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 84 28'>"
    + '<defs>'
    + `<linearGradient id='${x(m.GradID)}' x1='0' y1='0' x2='0' y2='24' gradientUnits='userSpaceOnUse'>`
    + "<stop stop-color='#0066CC' offset='0' />"
    + "<stop stop-color='transparent' offset='1' />"
    + '</linearGradient>'
    + '</defs>'
    + `<polyline fill='url(#${x(m.GradID)})' fill-opacity='0.18' `
    + "stroke='none' "
    + `points='0 24 ${m.Points} ${m.LastX} 24'>`
    + anim("<animate attributeName='fill-opacity' from='0' to='0.18' dur='0.5s' begin='1s' fill='freeze' />")
    + '</polyline>'
    + "<polyline fill='none' "
    + "stroke='#B8B8B8' stroke-width='0.9' stroke-linecap='round' stroke-linejoin='round' "
    + `points='${m.Points}' `
    + (animate ? "stroke-dasharray='500' stroke-dashoffset='500'>" : '>')
    + anim("<animate attributeName='stroke-dashoffset' from='500' to='0' dur='1.2s' begin='0s' fill='freeze' />")
    + '</polyline>'
    + m.labels.map((l) => `<text x='${l.x}' y='28' ${font} fill='${l.fill}' text-anchor='${l.anchor}'>${l.text}</text>`).join('')
    + (m.dot ? `<circle cx='${m.dot.SelectedX}' cy='${m.dot.SelectedY}' r='2.8' fill='${m.dot.BulletColor}' stroke='white' stroke-width='1.5'>`
      + anim("<animate attributeName='opacity' from='0' to='1' dur='0.5s' begin='1s' fill='freeze' />") + '</circle>' : '')
    + '</svg>';
}

let counter = 0;

/** Returns escaped HTML. `options` may be null or left out. */
export function renderDimensionCard(input, options = {}) {
  const { idPrefix, animate = true } = options ?? {};
  const m = computeDimensionCardModel(input);
  const d = CARD_DIMENSIONS[m.dimension];
  const e = escapeHtml;
  const id = idStem(idPrefix, `cdc-${++counter}`);
  const guide = d.guide.map((s) => (typeof s === 'string' ? e(s) : `<strong>${e(s.strong)}</strong>`)).join('');
  // The years that have data and a place on the axis; "marked" only when the dot is inside the image.
  const alt = `${d.caption} ${m.FirstDataYear}${m.LastDataYear === m.FirstDataYear ? '' : `–${m.LastDataYear}`}${m.dot?.visible ? `, ${m.SelectedYear} marked` : ''}`;
  return `<article class="cdc" data-dimension="${e(m.dimension)}" tabindex="0" aria-labelledby="${id}-v ${id}-c" aria-describedby="${id}-d">`
    + '<div class="cdc-box"><div class="cdc-content">'
    + `<div class="cdc-icon-row">${d.icon}</div>`
    + `<div class="cdc-value" id="${id}-v">${e(m.valueText)}</div>`
    + `<div class="cdc-caption" id="${id}-c">${e(d.caption)}</div>`
    + `<div class="cdc-spark"><img class="cdc-img" src="${e(svgDataUri(dimensionSparklineSvg(input, { animate })))}" alt="${e(alt)}" /></div>`
    + '</div>'
    + `<div class="cdc-tip" id="${id}-d"><div class="cdc-tip-title">Quick Guide</div><p class="cdc-tip-text">${guide}</p></div>`
    + '</div></article>';
}

/** Hover (as source), keyboard focus or touch tap reveal the Quick Guide; Esc dismisses; reduced motion → still sparkline. */
export function mountDimensionCard(target, input, options = {}) {
  if (!target || typeof target.replaceChildren !== 'function') throw new TypeError('target must be a DOM element');
  const media = target.ownerDocument.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)');
  const render = (data) => replaceWithHtml(target, renderDimensionCard(data, { ...options, animate: options?.animate ?? !media?.matches }));
  render(input);
  const unwire = wireDisclosure(target, '.cdc');
  return { update: render, destroy() { unwire(); target.replaceChildren(); } };
}
