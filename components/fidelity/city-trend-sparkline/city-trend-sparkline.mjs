/**
 * City Overall Trend Sparkline - source adaptation (VF-04).
 *
 * Adapted from "City Sustainability Scorecard" by Gus Bavia (MIT License,
 * Copyright (c) 2026 Gus Bavia): gusbavia/city-sustainability-scorecard at
 * 87020be37c73b8b5e34c91407919987e55e75780, measure "Page 4 - Overall Trend
 * Sparkline" (dax/06-html-visuals/Page-4---Overall-Trend-Sparkline.dax): an SVG
 * data URI for the last image column of the "Historical Performance Data" table.
 * Each row draws the city's overall score from 2015 up to that row's year.
 */
import { CITY_SOURCE, CITY_DIMENSIONS, escapeHtml, escapeXml, requireInput, requireText, requireYear, scaleWarnings, svgDataUri, daxInt, yearSeries, replaceWithHtml } from '../city-shared/city-shared.mjs';

export const SOURCE = Object.freeze({
  ...CITY_SOURCE,
  paths: Object.freeze(['dax/06-html-visuals/Page-4---Overall-Trend-Sparkline.dax']),
  /** viewBox 0 0 84 28; shown at the table's image size 76 x 22. */
  intrinsicSize: Object.freeze({ width: 84, height: 28 }),
  referenceSize: Object.freeze({ width: 76, height: 22 }),
});

/**
 * @param {object} input
 * @param {string|null} input.city  SELECTEDVALUE('City Lookup'[City]); null → no image (BLANK()). Leaving the member out throws, so
 *   that an empty cell is never an accident.
 * @param {number} input.year  the row's year (CurrentYear); before startYear → no image
 * @param {{livability, affordability, transit, emissions, greenSpace}} input.series  yearly series per dimension
 * @param {number} [input.startYear=2015]  XMinYear, hard-coded 2015 in the source
 * @returns {object} the measure VARs and `warnings`: sentences about input that is drawn as the source draws it but is probably
 *   not meant. Never printed.
 */
export function computeSparklineModel(input) {
  requireInput(input);
  if (input.city === undefined) throw new TypeError('city is required: pass the name, or null when no city is selected (nothing is then drawn)');
  const CurrentCity = input.city === null ? null : requireText(input.city, 'city');
  const CurrentYear = requireYear(input.year, 'year');
  const XMinYear = input.startYear === undefined ? 2015 : requireYear(input.startYear, 'startYear');
  const dims = Object.fromEntries(CITY_DIMENSIONS.map((d) => [d, yearSeries(input.series?.[d], `series.${d}`)]));
  const visible = CurrentCity !== null && CurrentYear >= XMinYear;
  if (!visible) return { visible, CurrentCity, CurrentYear, warnings: [] };

  // FILTER(ALL(Year), Year >= 2015 && Year <= CurrentYear): every year present in the data.
  const years = [...new Set(CITY_DIMENSIONS.flatMap((d) => dims[d].map((r) => r.year)))]
    .filter((y) => y >= XMinYear && y <= CurrentYear).sort((a, b) => a - b);
  if (years.length === 0) throw new RangeError('series has no year in the sparkline range');
  // A missing value is BLANK, which DAX arithmetic treats as 0 (so a missing emissions year adds 100).
  const at = (d, y) => dims[d].find((r) => r.year === y)?.value ?? 0;
  const span = CurrentYear - XMinYear;
  const SparklineTable = years.map((year) => ({
    year,
    score: (at('livability', year) + at('affordability', year) + at('transit', year) + (100 - at('emissions', year)) + at('greenSpace', year)) / 5,
    // DIVIDE(..., 0) is BLANK and 74 * BLANK stays BLANK, so the single 2015 point sits at x = 5.
    x: 5 + (span === 0 ? 0 : daxInt(74 * ((year - XMinYear) / span))),
  }));
  const YMinValue = Math.min(...SparklineTable.map((r) => r.score));
  const YMaxValue = Math.max(...SparklineTable.map((r) => r.score));
  const SafeRange = YMaxValue - YMinValue === 0 ? 1 : YMaxValue - YMinValue;
  const rows = SparklineTable.map((r) => ({ ...r, y: 4 + daxInt(16 * ((r.score - YMinValue) / SafeRange)) }));
  const Points = rows.map((r) => `${r.x},${24 - r.y}`).join(' ');
  const LastX = Math.max(...rows.map((r) => r.x));
  const LowYear = Math.min(...rows.filter((r) => r.score === YMinValue).map((r) => r.year));
  const PeakYear = Math.max(...rows.filter((r) => r.score === YMaxValue).map((r) => r.year));
  const low = rows.find((r) => r.year === LowYear);
  const peak = rows.find((r) => r.year === PeakYear);
  // The x axis is the calendar span XMinYear..CurrentYear, not the data (kept). The caller is told when the two differ at the start.
  const warnings = [];
  if (years[0] > XMinYear) {
    warnings.push(`the data starts in ${years[0]}, after startYear ${XMinYear}${input.startYear === undefined ? ' (the default of the source)' : ''}: the line starts part-way across the image. Pass startYear: ${years[0]}.`);
  }
  // BLANK counts as 0 in the measure (N2). Kept; a year that one series lacks is named, because the score then says something else.
  for (const d of CITY_DIMENSIONS) {
    const missing = years.filter((y) => !dims[d].some((r) => r.year === y));
    if (!missing.length) continue;
    const those = missing.length === 1 ? 'that year' : 'those years';
    warnings.push(`series.${d} has no row for ${missing.join(', ')}: it counts as 0${d === 'emissions' ? `, so ${those === 'that year' ? 'that year gets' : 'those years get'} the full 100 for emissions, the best possible value (the score uses 100 - emissions).` : ` in the score of ${those}.`}`);
  }
  warnings.push(...scaleWarnings(CITY_DIMENSIONS.flatMap((d) => dims[d].filter((r) => years.includes(r.year)).map((r) => [`series.${d} for ${r.year}`, r.value]))));
  return {
    visible, CurrentCity, CurrentYear, XMinYear, rows, YMinValue, YMaxValue, Points, LastX,
    LowYear, LowX: low.x, LowY: 24 - low.y, PeakYear, PeakX: peak.x, PeakY: 24 - peak.y,
    // Source: "gradBase" & SUBSTITUTE(SUBSTITUTE(city, " ", ""), "-", "") & year; other characters
    // that are unsafe in an XML id / url(#…) are also dropped here (D2).
    GradID: 'gradBase' + CurrentCity.replace(/[ -]/g, '').replace(/[^A-Za-z0-9_.]/g, '') + CurrentYear,
    showBullets: CurrentYear > XMinYear,
    warnings,
  };
}

/**
 * SVG_Raw of the measure. `animate: false` drops the SMIL <animate> elements and
 * draws the end state (used for prefers-reduced-motion; D3). `options` may be null or left out.
 */
export function sparklineSvg(input, options = {}) {
  const { animate = true } = options ?? {};
  const m = computeSparklineModel(input);
  if (!m.visible) return '';
  const x = escapeXml;
  const anim = (s) => (animate ? s : '');
  const bullet = (cx, cy, fill) => `<circle cx='${cx}' cy='${cy}' r='3' fill='${fill}' stroke='white' stroke-width='1.5'>`
    + anim("<animate attributeName='opacity' from='0' to='1' dur='0.5s' begin='1s' fill='freeze' />") + '</circle>';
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
    + (m.showBullets ? bullet(m.LowX, m.LowY, '#C75B5B') + bullet(m.PeakX, m.PeakY, '#0066CC') : '')
    + '</svg>';
}

/** The measure's return value (encoded data URI, D1), or '' where the measure returns BLANK(). */
export function renderSparkline(input, options) {
  const svg = sparklineSvg(input, options);
  return svg ? svgDataUri(svg) : '';
}

export function sparklineLabel(input) {
  const m = computeSparklineModel(input);
  if (!m.visible) return '';
  // The years that have data, not the axis: with the default startYear and data from 2018 the text must not promise 2015.
  const first = m.rows[0].year;
  const last = m.rows.at(-1).year;
  return m.showBullets && last > first
    ? `Overall score ${first}–${last}: low in ${m.LowYear}, peak in ${m.PeakYear}`
    : `Overall score ${last}: one year of data`;
}

export function renderSparklineImage(input, options) {
  const uri = renderSparkline(input, options);
  return uri ? `<img class="cts" src="${escapeHtml(uri)}" alt="${escapeHtml(sparklineLabel(input))}" width="76" height="22" decoding="sync">` : '';
}

/** Mount an <img>; follows prefers-reduced-motion (no SMIL animation when reduced). `options` may be null or left out. */
export function mountSparkline(target, input, options = {}) {
  if (!target || typeof target.replaceChildren !== 'function') throw new TypeError('target must be a DOM element');
  const media = target.ownerDocument.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)');
  let current = input;
  const render = (data) => { current = data; replaceWithHtml(target, renderSparklineImage(data, { animate: options?.animate ?? !media?.matches })); };
  const onChange = () => render(current);
  render(input);
  media?.addEventListener?.('change', onChange);
  return { update: render, destroy() { media?.removeEventListener?.('change', onChange); target.replaceChildren(); } };
}

// ------------------------------------------------------------------ kit addition (components/kit/charts)
/**
 * The sparkline of the measure for any series: the same VAR arithmetic (x = 5 + INT(74 * t),
 * y = 4 + INT(16 * (value - min) / range), range 1 for a flat series) and the same elements, attributes and
 * SMIL animations as sparklineSvg above and dimensionSparklineSvg (city-dimension-card). The functions above
 * are unchanged; components/tests/kit-charts.test.mjs checks that the three agree on the fixtures.
 * @param {{t:number, value:number}[]} rows  t = position 0..1 along the 74-unit plot, in drawing order
 * @param {object} [o]
 * @param {string} [o.gradId='gradBase']  id of the area gradient (unique per SVG document)
 * @param {boolean} [o.animate=true]
 * @param {boolean} [o.bullets=true]  low (first minimum) and peak (last maximum) bullets when there are 2+ rows
 * @param {{index:number, color:string}|null} [o.dot]  one r = 2.8 dot (dimension cards)
 * @param {{first:string, mid:string, last:string, midT:number}|null} [o.axis]  axis captions (dimension cards)
 * @param {{line?:string, area?:string, low?:string, peak?:string}} [o.colors]
 */
export function sparklineSvgFromRows(rows, { gradId = 'gradBase', animate = true, bullets = true, dot = null, axis = null, colors = {} } = {}) {
  const c = { line: '#B8B8B8', area: '#0066CC', low: '#C75B5B', peak: '#0066CC', ...colors };
  const x = escapeXml;
  const anim = (s) => (animate ? s : '');
  const xOf = (t) => 5 + daxInt(74 * t);
  const min = Math.min(...rows.map((r) => r.value));
  const max = Math.max(...rows.map((r) => r.value));
  const range = max - min === 0 ? 1 : max - min;
  const pts = rows.map((r) => ({ x: xOf(r.t), y: 24 - (4 + daxInt(16 * ((r.value - min) / range))), value: r.value }));
  // `gap: true` on a row starts a new line there (a missing value before it); a point alone gets a 1 px stroke.
  const runs = [];
  pts.forEach((p, i) => { if (i === 0 || rows[i].gap) runs.push([]); runs.at(-1).push(p); });
  const lines = runs.map((run) => (run.length === 1 && runs.length > 1 ? `${run[0].x - 0.5},${run[0].y} ${run[0].x + 0.5},${run[0].y}` : run.map((p) => `${p.x},${p.y}`).join(' ')));
  const areas = runs.map((run, i) => `${i === 0 ? 0 : run[0].x} 24 ${lines[i]} ${run.at(-1).x} 24`);
  const lastX = Math.max(...pts.map((p) => p.x));
  const low = pts.find((p) => p.value === min);
  const peak = pts.findLast((p) => p.value === max);
  const circle = (p, r, fill) => `<circle cx='${p.x}' cy='${p.y}' r='${r}' fill='${x(fill)}' stroke='white' stroke-width='1.5'>`
    + anim("<animate attributeName='opacity' from='0' to='1' dur='0.5s' begin='1s' fill='freeze' />") + '</circle>';
  const font = "font-family='Segoe UI, system-ui, sans-serif' font-size='4'";
  return "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 84 28'>"
    + '<defs>'
    + `<linearGradient id='${x(gradId)}' x1='0' y1='0' x2='0' y2='24' gradientUnits='userSpaceOnUse'>`
    + `<stop stop-color='${x(c.area)}' offset='0' />`
    + "<stop stop-color='transparent' offset='1' />"
    + '</linearGradient>'
    + '</defs>'
    + areas.map((area) => `<polyline fill='url(#${x(gradId)})' fill-opacity='0.18' `
      + "stroke='none' "
      + `points='${area}'>`
      + anim("<animate attributeName='fill-opacity' from='0' to='0.18' dur='0.5s' begin='1s' fill='freeze' />")
      + '</polyline>').join('')
    + lines.map((line) => "<polyline fill='none' "
      + `stroke='${x(c.line)}' stroke-width='0.9' stroke-linecap='round' stroke-linejoin='round' `
      + `points='${line}' `
      + (animate ? "stroke-dasharray='500' stroke-dashoffset='500'>" : '>')
      + anim("<animate attributeName='stroke-dashoffset' from='500' to='0' dur='1.2s' begin='0s' fill='freeze' />")
      + '</polyline>').join('')
    + (axis ? `<text x='5' y='28' ${font} fill='#9E9E9E' text-anchor='start'>${x(axis.first)}</text>`
      + `<text x='${xOf(axis.midT)}' y='28' ${font} fill='#B0B0B0' text-anchor='middle'>${x(axis.mid)}</text>`
      + `<text x='${lastX}' y='28' ${font} fill='#9E9E9E' text-anchor='end'>${x(axis.last)}</text>` : '')
    + (dot && pts[dot.index] ? circle(pts[dot.index], '2.8', dot.color) : '')
    + (bullets && !dot && pts.length > 1 ? circle(low, '3', c.low) + circle(peak, '3', c.peak) : '')
    + '</svg>';
}
