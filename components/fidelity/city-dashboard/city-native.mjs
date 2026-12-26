// City Sustainability Scorecard — reconstructions of the native Power BI visuals on the pages.
// These are not HTML measures: Power BI draws them from the visual configuration recorded in
// src/Report/sections/*/visualContainers/*/config.json (extracted to
// catalog/visual-fidelity/report-layouts/city.json by scripts/extract_pbi_layout.py).
// Every constant below names the config property it comes from. Geometry Power BI computes itself
// (plot insets, label offsets, legend placement) was measured on docs/screenshots/executive-summary.png
// and is marked MEASURED.
import { escapeHtml } from './city-page-html.mjs';
import { formatDax, isBlank, barChartColor } from './city-data.mjs';

// ------------------------------------------------------------------ icons (image visuals, sourceUrl data URIs)
// Decoded from the image visuals' `image.sourceUrl` (default / hover / press states).
export const NAV_ICONS = {
  'Welcome': { viewBox: '0 0 20 20', d: 'M10 2.69l5 4.5V18h-3v-6H8v6H5V7.19l5-4.5zM10 0L0 9h3v11h14V9h3L10 0z' },
  'Executive Summary': { viewBox: '0 0 24 24', d: 'M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z' },
  'Performance': { viewBox: '0 0 24 24', d: 'M15 11V5l-3-3-3 3v2H3v14h18V11h-6zm-8 8H5v-2h2v2zm0-4H5v-2h2v2zm0-4H5V9h2v2zm6 8h-2v-2h2v2zm0-4h-2v-2h2v2zm0-4h-2V9h2v2zm0-4h-2V5h2v2zm6 12h-2v-2h2v2zm0-4h-2v-2h2v2z' },
  'Ranking': { viewBox: '0 0 24 24', d: 'M19 5h-2V3H7v2H5c-1.1 0-2 .9-2 2v1c0 2.55 1.92 4.63 4.39 4.94.63 1.5 1.98 2.63 3.61 2.96V19H7v2h10v-2h-4v-3.1c1.63-.33 2.98-1.46 3.61-2.96C19.08 12.63 21 10.55 21 8V7c0-1.1-.9-2-2-2zM5 8V7h2v3.82C5.84 10.4 5 9.3 5 8zm14 0c0 1.3-.84 2.4-2 2.82V7h2v1z' },
  'Temporal Analysis': { viewBox: '0 0 24 24', d: 'M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z' },
};

export const FILTER_ICON = "<svg viewBox='0 0 24 24' fill='none' aria-hidden='true'><path class='cty-ico__shape' d='M22 3H2l8 9.46V19l4 2v-8.54L22 3z' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/></svg>";
export const BELL_ICON = "<svg viewBox='0 0 24 24' fill='none' aria-hidden='true'><path class='cty-ico__shape' d='M18 8C18 4.686 15.314 2 12 2S6 4.686 6 8v5.5L4 17h16l-2-3.5V8z' stroke-width='2' stroke-linejoin='round'/><path class='cty-ico__shape' d='M10 20c0 1.105.895 2 2 2s2-.895 2-2' stroke-width='2' stroke-linecap='round'/><circle class='cty-ico__dot' cx='18' cy='6' r='4' fill='#E67E22'/></svg>";

// ------------------------------------------------------------------ page navigator ("Choose a Page")
// pageNavigator: title "Choose a Page" Segoe UI Semibold 9pt white; layout rowCount 5, cellPadding 1;
// text 9pt white, leftMargin 9, selected bold; fill selected white @ 82 % transparency, hover @ 95 %.
export const PAGES = ['Welcome', 'Executive Summary', 'Performance', 'Ranking', 'Temporal Analysis'];

export function renderPageNavigator(active, { hrefFor = () => null } = {}) {
  const items = PAGES.map((p) => {
    const href = hrefFor(p);
    const cur = p === active ? " aria-current='page'" : '';
    const tag = href ? `a href='${escapeHtml(href)}'` : 'button type=\'button\'';
    const end = href ? 'a' : 'button';
    return `<li><${tag} class='cty-nav__item' data-page='${escapeHtml(p)}'${cur}>${escapeHtml(p)}</${end}></li>`;
  }).join('');
  return `<nav class='cty-nav' aria-label='Report pages'><div class='cty-nav__title' id='cty-nav-title'>Choose a Page</div><ul role='list'>${items}</ul></nav>`;
}

export function renderNavIcons(active) {
  return PAGES.map((p) => {
    const ic = NAV_ICONS[p];
    return `<svg class='cty-navicon' data-page='${escapeHtml(p)}' data-active='${p === active}' viewBox='${ic.viewBox}' fill='white' aria-hidden='true'><path d='${ic.d}'/></svg>`;
  }).join('');
}

// ------------------------------------------------------------------ bookmark navigator (Trend / Compare / Ranking)
// bookmarkNavigator "Visual Toogle Button": rowCount 1, cellPadding 3, tileShape rectangleRounded,
// text 8pt; selected fill #001531 (+ outline #001531); default outline white −20 % @ 41 % transparency.
export function renderViewToggle(views, active) {
  return `<div class='cty-toggle' role='group' aria-label='Chart view'>${views.map((v) =>
    `<button type='button' class='cty-toggle__btn' data-view='${escapeHtml(v)}' aria-pressed='${v === active}'>${escapeHtml(v)}</button>`).join('')}</div>`;
}

// ------------------------------------------------------------------ metric tiles (advancedSlicerVisual, style Cards)
// layout rowCount 2 × columnCount 2, cellPadding 9, maxTiles 5; a visual-level filter excludes one
// parameter value (Green Space) so four tiles show. Image = field-parameter photo set as background,
// rest transparency 54 %, hover 70 %, selected 0 %; label 8pt white, top-aligned, selected bold;
// rectangleRoundedCurve 8. Title = [Header - Main Title], subtitle = [Header - Subtitle II] evaluated
// without the slicer's own selection (a slicer does not filter itself).
export function renderMetricTiles(tiles, activeOrder) {
  return `<div class='cty-tiles' role='radiogroup' aria-labelledby='cty-tiles-title'>` +
    "<div class='cty-tiles__title' id='cty-tiles-title'>Select a Metric Below to Begin</div>" +
    "<div class='cty-tiles__sub'>Choose from the metrics below to explore city performance trends and insights</div>" +
    "<div class='cty-tiles__grid'>" + tiles.map((t) =>
      `<button type='button' role='radio' class='cty-tile' data-order='${t.order}' aria-checked='${t.order === activeOrder}'>` +
        `<span class='cty-tile__art' aria-hidden='true'>${t.art}</span><span class='cty-tile__label'>${escapeHtml(t.name)}</span></button>`).join('') +
    '</div></div>';
}

// ------------------------------------------------------------------ action button "Tutorial"
// actionButton: icon shapeType information, white, iconSize 17, lineWeight 2; text "Tutorial" 9pt white;
// hover icon/text #cccccc, selected icon #04A8D1.
export function renderTutorialButton() {
  return "<button type='button' class='cty-tutorial' data-action='tutorial'>" +
    "<svg viewBox='0 0 24 24' width='17' height='17' fill='none' stroke='currentColor' stroke-width='2' aria-hidden='true'><circle cx='12' cy='12' r='10'/><line x1='12' y1='11' x2='12' y2='17' stroke-linecap='round'/><circle cx='12' cy='7.5' r='1.2' fill='currentColor' stroke='none'/></svg>" +
    '<span>Tutorial</span></button>';
}

// ------------------------------------------------------------------ line chart (lineChart 20caf)
// lineStyles: lineChartType smooth; Selected City strokeWidth 2, showMarker, markerSize 6;
// All Cities Benchmark strokeWidth 2, lineStyle dashed, no marker. dataPoint: city #1874CA, benchmark #B0BEC5.
// categoryAxis gridlineShow, fontSize 9; valueAxis hidden, start/end = Y Axis Min/Max Smart.
// labels: Selected City only, labelPosition Above, color #605E5C, fontSize 8, labelDensity 20.
// legend BottomRight, fontSize 8, italic. padding top 16, left 16, right 16, bottom 0.
export const LINE_CHART = {
  ref: { width: 560, height: 225 },
  padding: { top: 16, left: 16, right: 16, bottom: 0 },
  colors: { city: '#1874CA', benchmark: '#B0BEC5', label: '#605E5C', axis: '#605E5C', grid: '#C8C6C4' },
  // MEASURED on executive-summary.png (canvas px, relative to the visual box):
  plotTop: 23.5, plotBottom: 51.5, xInsetLeft: 12.4, xInsetRight: 13.6, axisLabelGap: 11.5, legendBaseline: 8.8, legendRight: 4, labelOffset: 15.7,
  markerRadius: 4.5, dash: '5 4',
};

function niceStep(span, target) {
  const raw = span / Math.max(1, target);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  return (norm >= 5 ? 5 : norm >= 2 ? 2 : 1) * mag;
}

/** Monotone cubic interpolation (d3 curveMonotoneX), used for `lineChartType: smooth`. */
export function monotonePath(pts) {
  if (pts.length < 2) return pts.length ? `M${pts[0][0]},${pts[0][1]}` : '';
  const n = pts.length;
  const dx = [], s = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) { dx[i] = pts[i + 1][0] - pts[i][0]; s[i] = (pts[i + 1][1] - pts[i][1]) / dx[i]; }
  for (let i = 1; i < n - 1; i++) {
    if (s[i - 1] * s[i] <= 0) m[i] = 0;
    else {
      const p = (s[i - 1] * dx[i] + s[i] * dx[i - 1]) / (dx[i - 1] + dx[i]);
      m[i] = (Math.sign(s[i - 1]) + Math.sign(s[i])) * Math.min(Math.abs(s[i - 1]), Math.abs(s[i]), 0.5 * Math.abs(p)) || 0;
    }
  }
  m[0] = n > 2 ? (3 * s[0] - m[1]) / 2 : s[0];
  m[n - 1] = n > 2 ? (3 * s[n - 2] - m[n - 2]) / 2 : s[0];
  // d3 clamps the end tangents the same way it treats the interior ones.
  if (n > 2) {
    if (m[0] * s[0] <= 0) m[0] = 0; else if (Math.abs(m[0]) > 3 * Math.abs(s[0])) m[0] = 3 * s[0];
    if (m[n - 1] * s[n - 2] <= 0) m[n - 1] = 0; else if (Math.abs(m[n - 1]) > 3 * Math.abs(s[n - 2])) m[n - 1] = 3 * s[n - 2];
  }
  let d = `M${r(pts[0][0])},${r(pts[0][1])}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += `C${r(pts[i][0] + h)},${r(pts[i][1] + m[i] * h)},${r(pts[i + 1][0] - h)},${r(pts[i + 1][1] - m[i + 1] * h)},${r(pts[i + 1][0])},${r(pts[i + 1][1])}`;
  }
  return d;
}
const r = (v) => Math.round(v * 100) / 100;

/** Data labels at "density 20": first, last and local extremes (MEASURED behaviour, see SOURCE.md N4). */
export function labelIndexes(values) {
  const idx = [];
  values.forEach((v, i) => {
    if (isBlank(v)) return;
    const prev = values[i - 1];
    const next = values[i + 1];
    if (i === 0 || i === values.length - 1 || isBlank(prev) || isBlank(next) || (v > prev && v >= next) || (v < prev && v <= next) || (v >= prev && v > next) || (v <= prev && v < next)) idx.push(i);
  });
  return idx;
}

export function renderLineChart({ series, axis, width = LINE_CHART.ref.width, height = LINE_CHART.ref.height, decimal = '.', title = 'Trend line chart', legend = ['Selected City', 'All Cities Benchmark'] }) {
  const C = LINE_CHART;
  const pts = series.filter((p) => !isBlank(p.year));
  if (!pts.length) return `<svg class='cty-line' viewBox='0 0 ${width} ${height}' role='img' aria-label='${escapeHtml(title)}: no data'></svg>`;
  const x0 = C.padding.left + C.xInsetLeft;
  const x1 = width - C.padding.right - C.xInsetRight;
  const top = C.plotTop;
  const bottom = height - C.plotBottom;
  const yMin = isBlank(axis.min) ? Math.min(...pts.map((p) => Math.min(p.city ?? Infinity, p.benchmark ?? Infinity))) : axis.min;
  const yMax = isBlank(axis.max) ? Math.max(...pts.map((p) => Math.max(p.city ?? -Infinity, p.benchmark ?? -Infinity))) : axis.max;
  const first = pts[0].year;
  const last = pts[pts.length - 1].year;
  const sx = (yr) => (last === first ? (x0 + x1) / 2 : x0 + ((yr - first) / (last - first)) * (x1 - x0));
  const sy = (v) => (yMax === yMin ? (top + bottom) / 2 : bottom - ((v - yMin) / (yMax - yMin)) * (bottom - top));
  // Continuous year axis: "nice" ticks (2016, 2018, …) chosen for the width, dotted vertical gridlines.
  // Power BI thins year labels to about one per 110 px (2016, 2018, … at 560 px — MEASURED).
  const step = Math.max(1, niceStep(last - first, Math.floor((x1 - x0) / 110)));
  const ticks = [];
  for (let yr = Math.ceil(first / step) * step; yr <= last; yr += step) ticks.push(yr);
  const fmt = (v) => formatDax(v, '0.0').replace('.', decimal);
  const cityPts = pts.filter((p) => !isBlank(p.city)).map((p) => [sx(p.year), sy(p.city), p]);
  const benchPts = pts.filter((p) => !isBlank(p.benchmark)).map((p) => [sx(p.year), sy(p.benchmark)]);
  const labels = labelIndexes(pts.map((p) => p.city)).map((i) => pts[i]);
  const desc = pts.map((p) => `${p.year}: ${isBlank(p.city) ? 'no data' : fmt(p.city)}${isBlank(p.benchmark) ? '' : ` (benchmark ${fmt(p.benchmark)})`}`).join('; ');
  return `<svg class='cty-line' viewBox='0 0 ${width} ${height}' width='${width}' height='${height}' role='img' aria-label='${escapeHtml(title)}'><desc>${escapeHtml(desc)}</desc>` +
    ticks.map((yr) => `<line class='cty-line__grid' x1='${r(sx(yr))}' x2='${r(sx(yr))}' y1='${r(top)}' y2='${r(bottom)}'/>`).join('') +
    ticks.map((yr) => `<text class='cty-line__tick' x='${r(sx(yr))}' y='${r(bottom + C.axisLabelGap)}'>${yr}</text>`).join('') +
    `<path class='cty-line__bench' d='${monotonePath(benchPts)}' stroke-dasharray='${C.dash}'/>` +
    `<path class='cty-line__city' d='${monotonePath(cityPts)}'/>` +
    cityPts.map(([x, y, p]) => `<circle class='cty-line__dot' cx='${r(x)}' cy='${r(y)}' r='${C.markerRadius}'><title>${escapeHtml(String(p.year))}: ${escapeHtml(fmt(p.city))}</title></circle>`).join('') +
    labels.map((p) => `<text class='cty-line__label' x='${r(sx(p.year))}' y='${r(sy(p.city) - C.labelOffset)}'>${escapeHtml(fmt(p.city))}</text>`).join('') +
    `<g class='cty-legend' transform='translate(${r(width - C.padding.right - C.legendRight)},${r(height - C.legendBaseline)})'>` +
      `<text class='cty-legend__text' text-anchor='end' x='0' y='0'>${escapeHtml(legend[1])}</text>` +
      `<circle class='cty-legend__bench' r='4.5' cx='-${r(legend[1].length * 5.05 + 8)}' cy='-3.4'/>` +
      `<text class='cty-legend__text' text-anchor='end' x='-${r(legend[1].length * 5.05 + 15)}' y='0'>${escapeHtml(legend[0])}</text>` +
      `<circle class='cty-legend__city' r='4.5' cx='-${r((legend[0].length + legend[1].length) * 5.05 + 23)}' cy='-3.4'/>` +
    '</g></svg>';
}

// ------------------------------------------------------------------ clustered column chart (Compare view)
// clusteredColumnChart 7cc4e: value = Tooltip - Gap vs Benchmark per City, fill = [Page 1 - Bar Chart Color],
// fillTransparency 46, border matches fill; labels on, 8pt; category axis 8pt; value axis hidden;
// y1 reference line "Benchmark" solid black 1px with its name above right. padding left 16, right 20.
export function renderColumnChart({ columns, selectedCity, width = 557.14, height = 212.86, decimal = '.' }) {
  const rows = columns.filter((c) => !isBlank(c.gap));
  if (!rows.length) return `<svg class='cty-cols' viewBox='0 0 ${width} ${height}' role='img' aria-label='Gap vs benchmark: no data'></svg>`;
  const left = 16, right = width - 20, top = 18, bottom = height - 34;
  const maxAbs = Math.max(...rows.map((c) => Math.abs(c.gap))) || 1;
  const zero = (top + bottom) / 2;
  const scale = (bottom - top) / 2 / maxAbs;
  const band = (right - left) / rows.length;
  const bar = band * 0.6;
  const fmt = (v) => formatDax(v, '0.0').replace('.', decimal);
  return `<svg class='cty-cols' viewBox='0 0 ${width} ${r(height)}' width='${width}' height='${r(height)}' role='img' aria-label='Gap versus benchmark by city'>` +
    `<line class='cty-cols__ref' x1='${left}' x2='${right}' y1='${r(zero)}' y2='${r(zero)}'/><text class='cty-cols__reflabel' x='${right}' y='${r(zero - 4)}'>Benchmark</text>` +
    rows.map((c, i) => {
      const x = left + band * i + (band - bar) / 2;
      const h = Math.abs(c.gap) * scale;
      const y = c.gap >= 0 ? zero - h : zero;
      const sel = c.city === selectedCity;
      const fill = barChartColor(c.gap, sel);
      return `<g class='cty-cols__bar'><rect x='${r(x)}' y='${r(y)}' width='${r(bar)}' height='${r(Math.max(h, 0.5))}' fill='${fill}' fill-opacity='0.54' stroke='${fill}'><title>${escapeHtml(c.city)}: ${escapeHtml(fmt(c.gap))}</title></rect>` +
        `<text class='cty-cols__val' x='${r(x + bar / 2)}' y='${r(c.gap >= 0 ? y - 4 : y + h + 11)}'>${escapeHtml(fmt(c.gap))}</text>` +
        `<text class='cty-cols__cat' x='${r(x + bar / 2)}' y='${r(height - 18)}'>${escapeHtml(c.city)}</text></g>`;
    }).join('') + '</svg>';
}

// ------------------------------------------------------------------ table (Ranking view)
// tableEx 214e0: columns Fixed Rank, City, Ranking Display Value; values 9pt on white, horizontal grid
// white −10 %, vertical grid on; column headers 9pt #252423 on #F3F3F3; rowPadding 2.5.
export function renderRankTable(rows, selectedCity, { decimal = '.' } = {}) {
  const fmt = (v) => (isBlank(v) ? '' : formatDax(v, '0.0').replace('.', decimal));
  return "<table class='cty-table'><thead><tr><th scope='col'>Rank</th><th scope='col'>City</th><th scope='col'>Value</th></tr></thead><tbody>" +
    rows.map((row) => `<tr${row.city === selectedCity ? " class='is-selected'" : ''}><td>${escapeHtml(row.rank)}</td><td>${escapeHtml(row.city)}</td><td>${escapeHtml(fmt(row.value))}</td></tr>`).join('') +
    '</tbody></table>';
}

// Kit addition (components/kit/charts): the year-tick step of the line chart, exported unchanged.
export { niceStep };

// ------------------------------------------------------------------ additive exports for components/kit/dashboard
// Generic forms of the navigator, navigation icons, bookmark toggle, tile slicer and action button above, for
// any list of pages / options / tiles. Nothing above this line was changed; with the report's own lists these
// return exactly what renderPageNavigator, renderNavIcons, renderViewToggle, renderMetricTiles and
// renderTutorialButton return (asserted in components/tests/kit-dashboard.test.mjs).

/** `items` = [{ id, label, href? }]; every string is escaped here. */
export function renderNavigator(items, active, { title = 'Choose a Page', ariaLabel = 'Report pages' } = {}) {
  const list = items.map(({ id, label, href }) => {
    const cur = id === active ? " aria-current='page'" : '';
    const tag = href ? `a href='${escapeHtml(href)}'` : 'button type=\'button\'';
    const end = href ? 'a' : 'button';
    return `<li><${tag} class='cty-nav__item' data-page='${escapeHtml(id)}'${cur}>${escapeHtml(label)}</${end}></li>`;
  }).join('');
  return `<nav class='cty-nav' aria-label='${escapeHtml(ariaLabel)}'><div class='cty-nav__title' id='cty-nav-title'>${escapeHtml(title)}</div><ul role='list'>${list}</ul></nav>`;
}

/** `icons` = [{ id, viewBox, d, top? }]. The stylesheet places the first five (the author's positions);
 *  `top` (px) places further ones. */
export function renderNavIconSet(icons, active) {
  return icons.map(({ id, viewBox, d, top }) =>
    `<svg class='cty-navicon' data-page='${escapeHtml(id)}' data-active='${id === active}' viewBox='${escapeHtml(viewBox)}' fill='white' aria-hidden='true'${top == null ? '' : ` style='top:${Number(top)}px'`}><path d='${escapeHtml(d)}'/></svg>`).join('');
}

/** `options` = [{ id, label }]. More or fewer than three options set their own column count. */
export function renderToggleGroup(options, active, { ariaLabel = 'Chart view' } = {}) {
  const cols = options.length === 3 ? '' : ` style='grid-template-columns:repeat(${options.length},1fr)'`;
  return `<div class='cty-toggle' role='group' aria-label='${escapeHtml(ariaLabel)}'${cols}>${options.map(({ id, label }) =>
    `<button type='button' class='cty-toggle__btn' data-view='${escapeHtml(id)}' aria-pressed='${id === active}'>${escapeHtml(label)}</button>`).join('')}</div>`;
}

/** `tiles` = [{ id, label, art }] (`art` is trusted markup, the rest is escaped here). */
export function renderTileSlicer(tiles, active, { title = 'Select a Metric Below to Begin', subtitle = 'Choose from the metrics below to explore city performance trends and insights', gridAttrs = '', titleId = 'cty-tiles-title' } = {}) {
  return `<div class='cty-tiles' role='radiogroup' aria-labelledby='${escapeHtml(titleId)}'>` +
    `<div class='cty-tiles__title' id='${escapeHtml(titleId)}'>${escapeHtml(title)}</div>` +
    `<div class='cty-tiles__sub'>${escapeHtml(subtitle)}</div>` +
    `<div class='cty-tiles__grid'${gridAttrs}>` + tiles.map((t) =>
      `<button type='button' role='radio' class='cty-tile' data-order='${escapeHtml(t.id)}' aria-checked='${t.id === active}'>` +
        `<span class='cty-tile__art' aria-hidden='true'>${t.art}</span><span class='cty-tile__label'>${escapeHtml(t.label)}</span></button>`).join('') +
    '</div></div>';
}

/** The author's information glyph of the Tutorial button. */
export const INFO_ICON = "<svg viewBox='0 0 24 24' width='17' height='17' fill='none' stroke='currentColor' stroke-width='2' aria-hidden='true'><circle cx='12' cy='12' r='10'/><line x1='12' y1='11' x2='12' y2='17' stroke-linecap='round'/><circle cx='12' cy='7.5' r='1.2' fill='currentColor' stroke='none'/></svg>";

/** The sidebar action button with any label and action name; `icon` is trusted SVG markup. */
export function renderActionButton({ action, label, icon = INFO_ICON }) {
  return `<button type='button' class='cty-tutorial' data-action='${escapeHtml(action)}'>` + icon + `<span>${escapeHtml(label)}</span></button>`;
}
