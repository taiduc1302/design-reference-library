// City Sustainability Scorecard — native Power BI visuals of the Temporal Analysis, Ranking and
// 10 Year Overview pages, rebuilt from their visual configuration (VF-05 city pages).
// Source: gusbavia/city-sustainability-scorecard@87020be37c73b8b5e34c91407919987e55e75780 (MIT),
// src/Report/sections/{003_Ranking,004_Temporal Analysis,005_10 Year Overview}/visualContainers/*/config.json
// (extracted to catalog/visual-fidelity/report-layouts/city.json). Constants name the config property they
// come from; geometry Power BI computes itself was measured on docs/screenshots/temporal-analysis.png and is
// marked MEASURED. Theme: CY25SU11 (foreground #252423, secondary #605E5C, gridlines dotted).
import { escapeHtml } from './city-page-html.mjs';
import { formatDax, isBlank } from './city-data.mjs';
import { monotonePath } from './city-native.mjs';
import { renderYoyPillImage } from '../city-yoy-pill/city-yoy-pill.mjs';
import { renderSparklineImage } from '../city-trend-sparkline/city-trend-sparkline.mjs';

const r = (v) => Math.round(v * 100) / 100;

// ------------------------------------------------------------------ value axis
/** d3-style tick increment: 1, 2 or 5 × 10^k for about `count` ticks. */
export function tickStep(span, count) {
  const raw = span / Math.max(1, count);
  const power = 10 ** Math.floor(Math.log10(raw));
  const err = raw / power;
  return (err >= Math.sqrt(50) ? 10 : err >= Math.sqrt(10) ? 5 : err >= Math.sqrt(2) ? 2 : 1) * power;
}

/**
 * Auto value axis (start/end not set, or set to a BLANK measure). Power BI's own algorithm is not public;
 * this approximation floors the minimum to the tick step and leaves 10 % headroom (SOURCE.md DT2). The
 * replica fixture passes the axes MEASURED on the author's screenshot instead.
 */
export function autoAxis(values) {
  const vals = values.filter((v) => !isBlank(v) && Number.isFinite(v));
  if (!vals.length) return null;
  let lo = Math.min(...vals);
  let hi = Math.max(...vals);
  if (hi === lo) { lo -= 1; hi += 1; }
  const step = tickStep(hi - lo, 3);
  return { min: Math.floor(lo / step) * step, max: hi + (hi - lo) * 0.1, step };
}

export const axisTicks = (axis) => {
  const out = [];
  for (let v = Math.ceil(axis.min / axis.step - 1e-9) * axis.step; v <= axis.max + 1e-9; v += axis.step) out.push(r(v));
  return out;
};

// ------------------------------------------------------------------ Temporal Analysis line charts
// lineChart 12016 / 962ff / fa5e9 / 2ec97 / 6cd26 (464 × 174):
//   title  = [Page 2 - … - Title] Segoe UI Semibold 11pt, colour = [Page 2 - … - Color]; titleWrap
//   subTitle = [… Subtitle] 8pt italic, white −60 % (#666666); spacing below title 4, below subtitle 3–6, area 10
//   padding top 16, left 20, bottom 6, right 20; categoryAxis Categorical 9pt; valueAxis right, 8pt #b3b3b3,
//   gridlines #C8C6C4 (theme: dotted); city line #0A1628, smooth, markers size 4, stroke 1 (Housing base 2,
//   series 1); benchmark dashed, stroke 2, white −30 % (#B3B3B3) at 26 % transparency (Transit 23 %);
//   legend and data labels off. Livability's base style also sets areaShow (white area under the benchmark at
//   75 % transparency on a white card — invisible, not drawn).
export const TEMPORAL_CHART = {
  ref: { width: 464, height: 174 },
  // MEASURED on temporal-analysis.png (visual-relative px):
  titleTop: 14, titleLeft: 20, subtitleGap: 4, plotTop: 66, plotBottom: 142.5, bandLeft: 14.7, bandRight: 424.5,
  gridLeft: 19, valueLabelX: 430, viewTop: 56, categoryLabelY: 154, markerRadius: 3.5, dash: '5 3',
  colors: { city: '#0A1628', bench: '#B3B3B3', grid: '#C8C6C4', value: '#B3B3B3', category: '#605E5C', subtitle: '#666666' },
  benchOpacity: { default: 0.74, transit: 0.77 },
  subtitleSpacing: { livability: 3, affordability: 6, transit: 4, emissions: 5, greenSpace: 5 },
};

/**
 * One Temporal Analysis chart. `chart` = an entry of temporalMeasures().charts; `axis` = {min,max,step}
 * (default autoAxis of both series). Returns the visual's HTML (title, subtitle, SVG plot).
 */
export function renderTemporalChart(chart, { axis, decimal = '.' } = {}) {
  const C = TEMPORAL_CHART;
  const { width, height } = C.ref;
  const pts = chart.series;
  const ax = axis ?? autoAxis(pts.flatMap((p) => [p.city, p.bench]));
  const n = Math.max(1, pts.length);
  const band = (C.bandRight - C.bandLeft) / n;
  const sx = (i) => C.bandLeft + band * (i + 0.5);
  const sy = (v) => (!ax || ax.max === ax.min ? (C.plotTop + C.plotBottom) / 2 : C.plotBottom - ((v - ax.min) / (ax.max - ax.min)) * (C.plotBottom - C.plotTop));
  const fmt = (v) => formatDax(v, '0.0').replace('.', decimal);
  const ticks = ax ? axisTicks(ax) : [];
  const cityPts = pts.map((p, i) => [sx(i), isBlank(p.city) ? null : sy(p.city), p]).filter((p) => p[1] !== null);
  const benchPts = pts.map((p, i) => [sx(i), isBlank(p.bench) ? null : sy(p.bench)]).filter((p) => p[1] !== null);
  const opacity = chart.dim === 'transit' ? C.benchOpacity.transit : C.benchOpacity.default;
  const desc = pts.map((p) => `${p.year}: ${isBlank(p.city) ? 'no data' : fmt(p.city)} (all cities ${isBlank(p.bench) ? 'no data' : fmt(p.bench)})`).join('; ');
  const label = `${chart.title}. ${chart.subtitle}`;
  return `<figure class='cty-tc' data-dim='${escapeHtml(chart.dim)}' style='--cty-tc-sub-gap:${C.subtitleSpacing[chart.dim] ?? 4}px'>` +
    `<figcaption class='cty-tc__head'><span class='cty-tc__title' style='color:${escapeHtml(chart.color)}'>${escapeHtml(chart.title)}</span>` +
    `<span class='cty-tc__sub'>${escapeHtml(chart.subtitle)}</span></figcaption>` +
    // The SVG starts below the title area (y = viewTop) so the stacked layout can put the HTML title above it.
    `<svg class='cty-tc__plot' viewBox='0 ${C.viewTop} ${width} ${height - C.viewTop}' width='${width}' height='${height - C.viewTop}' role='img' aria-label='${escapeHtml(label)}'><desc>${escapeHtml(desc)}</desc>` +
      ticks.map((v) => `<line class='cty-tc__grid' x1='${C.gridLeft}' x2='${C.bandRight}' y1='${r(sy(v))}' y2='${r(sy(v))}'/>` +
        `<text class='cty-tc__value' x='${C.valueLabelX}' y='${r(sy(v))}'>${escapeHtml(fmt(v).replace(/[.,]0$/, ''))}</text>`).join('') +
      pts.map((p, i) => `<text class='cty-tc__cat' x='${r(sx(i))}' y='${C.categoryLabelY}'>${escapeHtml(String(p.year))}</text>`).join('') +
      `<path class='cty-tc__bench' d='${monotonePath(benchPts)}' stroke-dasharray='${C.dash}' stroke-opacity='${opacity}'/>` +
      `<path class='cty-tc__city' d='${monotonePath(cityPts)}'/>` +
      cityPts.map(([x, y, p]) => `<circle class='cty-tc__dot' cx='${r(x)}' cy='${r(y)}' r='${C.markerRadius}'><title>${escapeHtml(String(p.year))}: ${escapeHtml(fmt(p.city))}</title></circle>`).join('') +
    '</svg></figure>';
}

// ------------------------------------------------------------------ Ranking: clustered bar charts
// clusteredBarChart (180 × 362): title text (literal) Segoe UI Semibold 11pt centred, subTitle = [Subtitle - X]
// 9pt #666666 centred, divider white −10 %, spacing 4 / 10 / 10, padding 5; Y = [Bar Chart - X] by City Slicer,
// sorted by the measure descending; fill = [Bar Chart Color - X] at 46 % transparency with matching border;
// categoryAxis 8pt (theme foreground), innerPadding 75, maxMarginFactor 50; valueAxis hidden, gridlines on;
// labels on 8pt; y1 reference line "Benchmark" = [All Cities Benchmark] (BLANK on this page: no Parameter
// selection — not drawn, N-R1).
export const BAR_CHART = { ref: { width: 180, height: 362 }, pad: 5, innerPadding: 0.75, labelGap: 4, valueLabelWidth: 26, charWidth: 5.4 };

/** `chart` = an entry of rankingMeasuresPage(). Bars, gridlines and labels are laid out in CSS (percentages of the
 *  value track) so the chart also works at the stacked layout's widths. Value labels use "0.0" (ASSUMED: the
 *  [Bar Chart - X] measures have no format string; Power BI's automatic label precision is not reproduced). */
export function renderBarChart(chart, { decimal = '.', benchmark = null } = {}) {
  const B = BAR_CHART;
  const rows = chart.bars;
  const fmt = (v) => formatDax(v, '0.0').replace('.', decimal);
  const head = `<figcaption class='cty-bc__head'><span class='cty-bc__title'>${escapeHtml(chart.title)}</span><span class='cty-bc__sub'>${escapeHtml(chart.subtitleText)}</span></figcaption>`;
  if (!rows.length) return `<figure class='cty-bc'>${head}<p class='cty-bc__empty'>No data</p></figure>`;
  const w = B.ref.width - 2 * B.pad;
  const longest = Math.max(...rows.map((row) => row.city.length));
  const catWidth = Math.min(w * 0.5, longest * B.charWidth + 6); // categoryAxis maxMarginFactor 50
  const max = Math.max(...rows.map((row) => row.value), isBlank(benchmark) ? 0 : benchmark);
  const step = max > 0 ? tickStep(max, 3) : 1; // no positive value: the step would be 0 or NaN and the grid loop endless
  const top = Math.ceil(max / step) * step || 1;
  const p = (v) => r(Math.max(0, v) / top);
  const ticks = [];
  for (let v = step; v <= top + 1e-9; v += step) ticks.push(v);
  return `<figure class='cty-bc' style='--cat:${r(catWidth)}px;--gap:${B.labelGap}px;--vl:${B.valueLabelWidth}px;--inner:${B.innerPadding}'>${head}` +
    "<div class='cty-bc__plot'>" +
      ticks.map((v) => `<span class='cty-bc__grid' style='--p:${p(v)}' aria-hidden='true'></span>`).join('') +
      (isBlank(benchmark) ? '' : `<span class='cty-bc__ref' style='--p:${p(benchmark)}' aria-hidden='true'></span>`) +
      `<ol class='cty-bc__rows' aria-label='${escapeHtml(`${chart.label} by city`)}'>` + rows.map((row) =>
        `<li class='cty-bc__row'${row.color === '#0066CC' ? " data-selected='true'" : ''}><span class='cty-bc__cat' title='${escapeHtml(row.city)}'>${escapeHtml(row.city)}</span>` +
        `<span class='cty-bc__track'><span class='cty-bc__bar' style='--p:${p(row.value)};--fill:${row.color}'></span>` +
        `<span class='cty-bc__val' style='--p:${p(row.value)}'>${escapeHtml(fmt(row.value))}</span></span></li>`).join('') +
      '</ol></div></figure>';
}

// ------------------------------------------------------------------ 10 Year Overview: Historical Performance Data (tableEx)
// tableEx 41b7a05f (1009 × 402): title "Historical Performance Data" Segoe UI Semibold 10pt; padding 14/16/16/16;
// spaceBelowTitleArea 10; values 8pt; column headers 8pt bold, black +10 %; grid imageWidth 76, imageHeight 22,
// rowPadding 2, horizontal grid white 5 px; totals off; rows = Year, ordered descending; columnWidth and
// columnFormatting (alignment, back colour #F7F7F9, styleHeader) per column below; displayName from columnProperties.
export const HISTORY_COLUMNS = Object.freeze([
  { key: 'year', head: 'Year', width: 66.72, align: 'left', bg: '#F7F7F9', styleHeader: false },
  { key: 'livability', head: 'Livability', width: 76.86, align: 'center' },
  { key: 'livability', pill: true, head: 'Liv. YoY', width: 84.34, align: 'center', bg: '#F7F7F9', styleHeader: true },
  { blank: true, head: ' ', width: 4.71 },
  { key: 'affordability', head: 'Affordability', width: 78, align: 'center' },
  { key: 'affordability', pill: true, head: 'Aff. YoY', width: 85.5, align: 'center', bg: '#F7F7F9', styleHeader: true },
  { blank: true, head: ' ', width: 4.71 },
  { key: 'transit', head: 'Transit', width: 59.31, align: 'center', bg: '#F7F7F9', styleHeader: true },
  { key: 'transit', pill: true, head: 'Tra. YoY', width: 84, align: 'center', bg: '#F7F7F9', styleHeader: true },
  { blank: true, head: ' ', width: 4.71 },
  { key: 'emissions', head: 'Emissions', width: 71, align: 'center' },
  { key: 'emissions', pill: true, head: 'Emi. YoY', width: 79, align: 'center', bg: '#F7F7F9', styleHeader: true },
  { blank: true, head: ' ', width: 4.71 },
  { key: 'greenSpace', head: 'Green Space', width: 74.52, align: 'center' },
  { key: 'greenSpace', pill: true, head: 'Gree. YoY', width: 83.37, align: 'center', bg: '#F7F7F9', styleHeader: true },
  { blank: true, head: ' ', width: 4.71 },
  { spark: true, head: ' Combined Trend', width: 99.59, align: 'left', bg: '#F7F7F9', styleHeader: false },
]);

/**
 * `rows` = historyRows(); `series` = citySeries() (pills and sparkline read every year of the city);
 * `city` = SELECTEDVALUE(City) (the sparkline is BLANK without one). Pills use the VF-04 `highlight` option.
 */
export function renderHistoryTable(rows, { city, series, highlight = 'top3', animate = true, decimal = '.' }) {
  const fmt = (v) => (isBlank(v) ? '' : formatDax(v, '0.0').replace('.', decimal));
  const cols = HISTORY_COLUMNS.map((c) => `<col style='width:${c.width}px'>`).join('');
  const th = HISTORY_COLUMNS.map((c) => {
    const style = c.styleHeader && c.bg ? ` style='background:${c.bg}'` : '';
    return c.blank ? `<td class='cty-ht__gap' aria-hidden='true'></td>` : `<th scope='col' class='cty-ht__h' data-align='${c.align}'${style}>${escapeHtml(c.head.trim())}</th>`;
  }).join('');
  const body = rows.map((row) => '<tr>' + HISTORY_COLUMNS.map((c) => {
    const style = c.bg ? ` style='background:${c.bg}'` : '';
    if (c.blank) return "<td class='cty-ht__gap' aria-hidden='true'></td>";
    if (c.key === 'year') return `<th scope='row' class='cty-ht__c' data-align='left'${style}>${escapeHtml(String(row.year))}</th>`;
    if (c.pill) {
      const s = series[c.key];
      const ok = s.some((p) => p.year === row.year);
      return `<td class='cty-ht__c cty-ht__img' data-align='center'${style}>${ok ? renderYoyPillImage({ dimension: c.key, series: s, year: row.year, highlight }) : ''}</td>`;
    }
    if (c.spark) {
      // The sparkline measure has no picture without a year between 2015 and the row's year (a city without rows): the cell stays empty.
      const drawable = Object.values(series).some((s) => s.some((p) => p.year >= 2015 && p.year <= row.year));
      const img = drawable ? renderSparklineImage({ city: city ?? null, year: row.year, series }, { animate }) : '';
      return `<td class='cty-ht__c cty-ht__img' data-align='left'${style}>${img}</td>`;
    }
    return `<td class='cty-ht__c' data-align='center'${style}>${escapeHtml(fmt(row.values[c.key]))}</td>`;
  }).join('') + '</tr>').join('');
  return "<div class='cty-ht'><h2 class='cty-ht__title' id='cty-ht-title'>Historical Performance Data</h2>" +
    `<div class='cty-ht__scroll' tabindex='0' role='region' aria-labelledby='cty-ht-title'><table class='cty-ht__table' aria-labelledby='cty-ht-title'><colgroup>${cols}</colgroup><thead><tr>${th}</tr></thead><tbody>${body}</tbody></table></div></div>`;
}

// ------------------------------------------------------------------ image buttons (image visuals, sourceUrl)
/** "10 Year Overview Page Nav Button" image (default = hover = press), decoded from its sourceUrl. */
export const NAV_BUTTON_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="40" viewBox="0 0 200 40"><defs><linearGradient id="btnGrad" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" style="stop-color:#0066CC;stop-opacity:1"/><stop offset="100%" style="stop-color:#0052A3;stop-opacity:1"/></linearGradient></defs><rect x="0" y="0" width="200" height="40" rx="6" fill="url(#btnGrad)"/><text x="100" y="25" font-family="Segoe UI,system-ui,sans-serif" font-size="13" font-weight="600" fill="white" text-anchor="middle">10-Year Overview</text><g transform="translate(172,15)"><polyline points="0,0 6,5 0,10" fill="none" stroke="white" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></g></svg>';

/** Neutral replacement for the author's "CONNECT LINKEDIN" image button (DW4): same 200 × 40 dark-gradient
 *  shape, chevron and type; no third-party mark, no profile link. */
export const LINK_BUTTON_SVG = (label) => `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="40" viewBox="0 0 200 40"><defs><linearGradient id="btnGradDark" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" style="stop-color:#004b73;stop-opacity:1"/><stop offset="100%" style="stop-color:#00334d;stop-opacity:1"/></linearGradient></defs><rect x="0" y="0" width="200" height="40" rx="6" fill="url(#btnGradDark)"/><text x="94" y="25" font-family="Segoe UI,system-ui,sans-serif" font-size="12" font-weight="600" fill="white" text-anchor="middle" letter-spacing="0.5">${escapeHtml(label)}</text><g transform="translate(172,15)"><polyline points="0,0 6,5 0,10" fill="none" stroke="white" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></g></svg>`;

/** Image visual, scaling "Normal": the image keeps its aspect ratio and is centred in the box. */
export function renderImageButton(svg, { label, page, action, href } = {}) {
  const img = `<img class='cty-imgbtn__img' alt='' src='data:image/svg+xml;charset=utf-8,${escapeHtml(encodeURIComponent(svg))}'>`;
  if (href) return `<a class='cty-imgbtn' href='${escapeHtml(href)}'>${img}<span class='cty-sr'>${escapeHtml(label)}</span></a>`;
  return `<button type='button' class='cty-imgbtn'${page ? ` data-page='${escapeHtml(page)}'` : ''}${action ? ` data-action='${escapeHtml(action)}'` : ''}>${img}<span class='cty-sr'>${escapeHtml(label)}</span></button>`;
}

/** actionButton "Back Button": icon shapeType back, lineWeight 2, theme black at 13 % transparency. */
export function renderBackButton(page = 'Temporal Analysis') {
  return `<button type='button' class='cty-back' data-page='${escapeHtml(page)}' aria-label='Back to ${escapeHtml(page)}'>` +
    "<svg viewBox='0 0 24 24' width='20' height='20' fill='none' stroke='#000' stroke-opacity='0.87' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M20 12H4M10 6l-6 6 6 6'/></svg></button>";
}

/** Close actionButtons of the filter pane and notification groups: the author's raster "X" icons are replaced by a vector X (DP2). */
export function renderCloseButton(label) {
  return `<button type='button' class='cty-close' data-action='close' aria-label='${escapeHtml(label)}'>` +
    "<svg viewBox='0 0 24 24' width='18' height='18' fill='none' stroke='currentColor' stroke-width='2.2' stroke-linecap='round' aria-hidden='true'><path d='M6 6l12 12M18 6L6 18'/></svg></button>";
}
