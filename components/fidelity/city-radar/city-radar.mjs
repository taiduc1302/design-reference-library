/**
 * City Performance Radar - source adaptation (VF-04).
 *
 * Adapted from "City Sustainability Scorecard" by Gus Bavia (MIT License,
 * Copyright (c) 2026 Gus Bavia): gusbavia/city-sustainability-scorecard at
 * 87020be37c73b8b5e34c91407919987e55e75780, measure "Page 2 - City Performance
 * Radar Elegant HTML" (dax/06-html-visuals/Page-2---City-Performance-Radar-Elegant-HTML.dax):
 * a five-axis SVG radar (500 x 500 viewBox) with 25/50/75/100 % rings, a dashed
 * outer pentagon, a gradient data polygon with a soft glow, value dots and labels.
 */
import { CITY_SOURCE, idStem, escapeXml, formatDax, requireNumber, replaceWithHtml } from '../city-shared/city-shared.mjs';

export const SOURCE = Object.freeze({
  ...CITY_SOURCE,
  paths: Object.freeze(['dax/06-html-visuals/Page-2---City-Performance-Radar-Elegant-HTML.dax']),
  /** Visual container "16000_Spider Chart" on page "Performance". */
  referenceSize: Object.freeze({ width: 515, height: 508 }),
});

/** Axis order and angles of the measure (degrees, SVG y down), with its label copy and anchors. */
export const RADAR_AXES = Object.freeze([
  Object.freeze({ key: 'transit', var: 'Transit', deg: 270, label: ['Transit', 'Quality'], value: { dx: 0, dy: -12, anchor: 'middle' }, labelAnchor: 'middle', labelDx: 0, begin: '0.3s' }),
  Object.freeze({ key: 'livability', var: 'Livability', deg: 342, label: ['Livability', 'Index'], value: { dx: 14, dy: 4, anchor: 'start' }, labelAnchor: 'start', labelDx: 0, begin: '0.4s' }),
  Object.freeze({ key: 'greenSpace', var: 'Green', deg: 54, label: ['Green', 'Space %'], value: { dx: 14, dy: 4, anchor: 'start' }, labelAnchor: 'start', labelDx: 0, begin: '0.5s' }),
  Object.freeze({ key: 'affordability', var: 'Housing', deg: 126, label: ['Housing', 'Affordability'], value: { dx: -14, dy: 4, anchor: 'end' }, labelAnchor: 'end', labelDx: 0, begin: '0.6s' }),
  Object.freeze({ key: 'emissions', var: 'Emissions', deg: 198, label: ['Emissions', 'Index'], value: { dx: -14, dy: 4, anchor: 'end' }, labelAnchor: 'end', labelDx: 5, begin: '0.7s' }),
]);

/**
 * Mirror of the measure VARs. The source converts degrees with π ≈ 3.14159.
 * @param {object} input
 * @param {string|null} [input.city]  only used for the accessible name (the measure reads but never prints it); a value that is
 *   neither a string nor null throws, an empty or blank string means no city
 * @param {{livability, affordability, transit, emissions, greenSpace}} input.scores  0-100 (not clamped, as in the source)
 */
export function computeRadarModel(input) {
  if (!input || typeof input !== 'object') throw new TypeError('input must be an object');
  if (input.city != null && typeof input.city !== 'string') throw new TypeError('city must be a string or null');
  const scores = input.scores;
  if (!scores || typeof scores !== 'object') throw new TypeError('scores must be an object');
  const CenterX = 250;
  const CenterY = 250;
  const MaxRadius = 180;
  const LabelOffset = 210;
  const axes = RADAR_AXES.map((a) => {
    const score = requireNumber(scores[a.key], `scores.${a.key}`);
    const angle = a.deg * 3.14159 / 180;
    return {
      ...a, score, angle,
      outerX: CenterX + MaxRadius * Math.cos(angle), outerY: CenterY + MaxRadius * Math.sin(angle),
      dataX: CenterX + (MaxRadius * score / 100) * Math.cos(angle), dataY: CenterY + (MaxRadius * score / 100) * Math.sin(angle),
      labelX: CenterX + LabelOffset * Math.cos(angle), labelY: CenterY + LabelOffset * Math.sin(angle),
      valueText: formatDax(score, '0') + '%',
    };
  }).map((a) => {
    // Room of the two-line label, from its anchor to the nearer edge of the 500-unit drawing (not in the measure:
    // its labels fit in Segoe UI by 1 to 2 units; fitRadarLabels uses this for other fonts).
    const x = a.labelX + a.labelDx;
    return { ...a, labelRoom: a.labelAnchor === 'start' ? 500 - x : a.labelAnchor === 'end' ? x : 2 * Math.min(x, 500 - x) };
  });
  const pts = (x, y) => axes.map((a) => `${a[x]},${a[y]}`).join(' ');
  return {
    city: input.city == null || input.city.trim() === '' ? null : input.city,
    CenterX, CenterY, MaxRadius, LabelOffset, axes,
    rings: [0.25, 0.5, 0.75, 1].map((f) => ({ r: f === 1 ? MaxRadius : MaxRadius * f, labelY: CenterY - (f === 1 ? MaxRadius : MaxRadius * f) - 5, text: `${f * 100}%` })),
    OuterPentagon: pts('outerX', 'outerY'),
    DataPolygon: pts('dataX', 'dataY'),
  };
}

let counter = 0;

/**
 * @param {object} input  see computeRadarModel
 * @param {{idPrefix?:string, animate?:boolean, fit?:'source'|'contain'}} [options]  animate=false omits the SMIL entry animation
 *   (reduced motion). fit: 'source' (default) is the measure's box: the chart is as wide as the host and the box, 95 % of the
 *   host's height, cuts what does not fit (a host wider than tall loses the top and bottom). 'contain' scales the chart to
 *   the smaller side of the host, so nothing is cut.
 */
export function renderRadar(input, options = {}) {
  const { idPrefix, animate = true, fit } = options ?? {};
  if (fit != null && fit !== 'source' && fit !== 'contain') throw new RangeError('fit must be "source" or "contain"');
  const m = computeRadarModel(input);
  const id = idStem(idPrefix, `crd-${++counter}`);
  const n = (v) => escapeXml(String(v));
  const anim = (s) => (animate ? s : '');
  const ringStroke = ['#e8e8e8', '#e0e0e0', '#d8d8d8', '#d0d0d0'];
  // The colours stay as attributes (the look of the string without the stylesheet); the classes let city-radar.css
  // replace them with the --crd-* custom properties.
  const rings = m.rings.map((ring, i) => `<circle class='crd-ring crd-ring-${i + 1}' cx='${m.CenterX}' cy='${m.CenterY}' r='${n(ring.r)}' fill='none' stroke='${ringStroke[i]}' stroke-width='${i === 3 ? '1.5' : '1'}' />`
    + `<text class='crd-ring-label${i === 3 ? ' crd-ring-label-4' : ''}' x='${m.CenterX}' y='${n(ring.labelY)}' text-anchor='middle' font-size='8'${i === 3 ? " font-weight='600'" : ''} fill='${i === 3 ? '#666666' : '#999999'}'>${ring.text}</text>`).join('');
  const spokes = m.axes.map((a) => `<line class='crd-spoke' x1='${m.CenterX}' y1='${m.CenterY}' x2='${n(a.outerX)}' y2='${n(a.outerY)}' stroke='#d8d8d8' stroke-width='1' />`).join('');
  const dots = m.axes.map((a) => `<circle class='crd-dot' cx='${n(a.dataX)}' cy='${n(a.dataY)}' r='5' fill='#0066CC' stroke='white' stroke-width='2'>${anim(`<animate attributeName='r' from='0' to='5' dur='0.5s' begin='${a.begin}' fill='freeze' />`)}</circle>`
    + `<text class='crd-value' x='${n(a.value.dx === 0 ? a.dataX : a.dataX + a.value.dx)}' y='${n(a.dataY + a.value.dy)}' text-anchor='${a.value.anchor}' font-size='10' font-weight='600' fill='#0066CC'>${escapeXml(a.valueText)}</text>`).join('');
  const labels = m.axes.map((a) => `<g transform='translate(${n(a.labelDx ? a.labelX + a.labelDx : a.labelX)},${n(a.labelY)})' data-room='${n(Math.round(a.labelRoom * 10) / 10)}'>`
    + `<text class='crd-name' x='0' y='0' text-anchor='${a.labelAnchor}' font-size='12' font-weight='600' fill='#1a1a1a'>${escapeXml(a.label[0])}</text>`
    + `<text class='crd-sub' x='0' y='14' text-anchor='${a.labelAnchor}' font-size='9' font-weight='400' fill='#666666'>${escapeXml(a.label[1])}</text></g>`).join('');
  const summary = m.axes.map((a) => `${a.label.join(' ')} ${a.valueText}`).join(', ');
  const title = `${m.city ? `${m.city}: ` : ''}performance by dimension — ${summary}`;
  return `<div class="crd"${fit === 'contain' ? ' data-fit="contain"' : ''}><div class="crd-box">`
    + `<svg class="crd-svg" viewBox='0 0 500 500' role='img' aria-labelledby='${id}-t'><title id='${id}-t'>${escapeXml(title)}</title>`
    + '<defs>'
    + `<linearGradient id='${id}-grad' x1='0%' y1='0%' x2='0%' y2='100%'>`
    + "<stop offset='0%' class='crd-stop-a' />"
    + "<stop offset='100%' class='crd-stop-b' />"
    + '</linearGradient>'
    + `<filter id='${id}-glow'>`
    + "<feGaussianBlur stdDeviation='2' result='coloredBlur'/>"
    + "<feMerge><feMergeNode in='coloredBlur'/><feMergeNode in='SourceGraphic'/></feMerge>"
    + '</filter>'
    + '</defs>'
    + rings + spokes
    + `<polygon class='crd-outline' points='${n(m.OuterPentagon)}' fill='none' stroke='#c0c0c0' stroke-width='1.5' stroke-dasharray='4,3' />`
    + `<polygon class='crd-data' points='${n(m.DataPolygon)}' fill='url(#${id}-grad)' stroke='#0066CC' stroke-width='2.5' stroke-linejoin='round' filter='url(#${id}-glow)'>`
    + anim("<animate attributeName='opacity' from='0' to='1' dur='0.8s' fill='freeze' />")
    + '</polygon>'
    + dots + labels
    + '</svg></div></div>';
}

/**
 * Squeeze every axis label that is wider than its room (`data-room` on its group) so that it stays inside the drawing.
 * The measure's labels fit in Segoe UI with 1 to 2 units to spare; in a wider fallback font "Livability" and "Emissions"
 * were cut at the image edge. Labels that fit are not touched. Needs a browser (it measures the text): call it after
 * inserting renderRadar markup; mountRadar calls it for you. Returns the number of labels it squeezed.
 * @param {Element|null} root  an element that contains the radar
 */
export function fitRadarLabels(root) {
  let fitted = 0;
  for (const text of root?.querySelectorAll?.('.crd-name, .crd-sub') ?? []) {
    if (typeof text.getComputedTextLength !== 'function') continue;
    text.removeAttribute('textLength');
    text.removeAttribute('lengthAdjust');
    const room = Number(text.parentNode?.getAttribute?.('data-room'));
    if (!(room > 0) || text.getComputedTextLength() <= room) continue;
    // 1.5 units less than the room: the ink of the outer letters reaches about 1 unit beyond the text length (measured).
    text.setAttribute('textLength', String(Math.round((room - 1.5) * 10) / 10));
    text.setAttribute('lengthAdjust', 'spacingAndGlyphs');
    fitted += 1;
  }
  return fitted;
}

/** Mount into a host; follows prefers-reduced-motion (no SMIL entry animation when reduced) and keeps the axis labels inside the drawing. */
export function mountRadar(target, input, options = {}) {
  if (!target || typeof target.replaceChildren !== 'function') throw new TypeError('target must be a DOM element');
  const media = target.ownerDocument.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)');
  let current = input;
  const render = (data) => {
    current = data;
    replaceWithHtml(target, renderRadar(data, { ...options, animate: options.animate ?? !media?.matches }));
    fitRadarLabels(target);
  };
  const onChange = () => render(current);
  render(input);
  // A web font that arrives later changes the widths: measure once more.
  target.ownerDocument.fonts?.ready?.then?.(() => fitRadarLabels(target));
  media?.addEventListener?.('change', onChange);
  return { update: render, destroy() { media?.removeEventListener?.('change', onChange); target.replaceChildren(); } };
}

