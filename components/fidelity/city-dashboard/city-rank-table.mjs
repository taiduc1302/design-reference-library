// Executive Summary "Ranking" view: the tableEx (214e0) with all six columns of the report.
// Config (catalog/visual-fidelity/report-layouts/city.json + the container's config.json):
//   columns in projection order Rank | City | Value | 10y Trend | Yoy | Gap (columnProperties.displayName),
//   columnWidth 51 / 103.69 / 73.21 / 115.41 / 89.80 / 91.58 px, grid imageWidth 77 × imageHeight 22,
//   rowPadding 2.5, values 9 pt, headers 9 pt #252423 on #F3F3F3.
// The three image columns are the ported measures in ../city-ranking-cells/ (Ranking Display Sparkline,
// Ranking YoY Display, Ranking Display Gap), fed with the selected metric's series of every city.
import { escapeHtml } from './city-page-html.mjs';
import { formatDax, isBlank, selectedMetric, allCities, years } from './city-data.mjs';
import { renderSparklineCellImage, renderYoyCellImage, renderGapCellImage } from '../city-ranking-cells/city-ranking-cells.mjs';

export const RANK_TABLE_COLUMNS = [
  { key: 'rank', label: 'Rank', width: 51 },
  { key: 'city', label: 'City', width: 103.69 },
  { key: 'value', label: 'Value', width: 73.21 },
  { key: 'trend', label: '10y Trend', width: 115.41 },
  { key: 'yoy', label: 'Yoy', width: 89.8 },
  { key: 'gap', label: 'Gap', width: 91.58 },
];

/** { city: [{year, value}] } of [Selected Metric] for every city (the cells' input shape). */
export function metricSeriesByCity(data, ctx) {
  const ys = years(data);
  return Object.fromEntries(allCities(data).map((c) => [c, ys
    .map((y) => ({ year: y, value: selectedMetric(data, { city: c, year: y, metricOrder: ctx.metricOrder }) }))
    .filter((p) => !isBlank(p.value))]));
}

export function renderRankTableWithCells(rows, data, ctx, { decimal = '.', metricName = 'Selected metric', animate = true } = {}) {
  const fmt = (v) => (isBlank(v) ? '' : formatDax(v, '0.0').replace('.', decimal));
  const cities = metricSeriesByCity(data, ctx);
  const selectedYear = ctx.year ?? null;
  const cell = (fn, city) => {
    try { return fn({ city, cities, selectedYear }, { metric: metricName, animate }); } catch { return ''; }
  };
  const cols = RANK_TABLE_COLUMNS.map((c) => `<col style='width:${c.width}px'>`).join('');
  return `<table class='cty-table cty-table--cells'><colgroup>${cols}</colgroup><thead><tr>${RANK_TABLE_COLUMNS.map((c) => `<th scope='col'>${c.label}</th>`).join('')}</tr></thead><tbody>` +
    rows.map((row) => `<tr${row.city === ctx.city ? " class='is-selected'" : ''}>` +
      `<td>${escapeHtml(row.rank)}</td><td>${escapeHtml(row.city)}</td><td>${escapeHtml(fmt(row.value))}</td>` +
      `<td class='cty-table__img'>${cell(renderSparklineCellImage, row.city)}</td>` +
      `<td class='cty-table__img'>${cell(renderYoyCellImage, row.city)}</td>` +
      `<td class='cty-table__img'>${cell(renderGapCellImage, row.city)}</td></tr>`).join('') +
    '</tbody></table>';
}
