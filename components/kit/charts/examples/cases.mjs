/**
 * Gallery cases: every finished kit chart in each available style, drawn from the fictional Harbourline Ferry
 * Network data (../ferry.mjs), plus the stress cases. Used by gallery.mjs (browser), scripts/qa_kit_charts.py
 * and components/tests/kit-charts.test.mjs (SSR of every case).
 * { id, group, chart, style, title, note?, data, options } — chart is the suffix of render…/mount… in ../index.mjs.
 */
import { FERRY } from '../ferry.mjs';

const pct = { decimals: 1, suffix: '%' };
const S = FERRY.stress;

export const CASES = [
  // ---------------------------------------------------------------- line chart
  { id: 'line-city', group: 'Line chart', chart: 'LineChart', style: 'city', title: 'On-time departures by month', note: 'Benchmark series dashed; labels on first, last and turning points; smart axis.',
    data: FERRY.punctuality, options: { style: 'city', title: 'On-time departures, Harbour Loop versus the network average, 2025', axis: 'smart', table: true } },
  { id: 'line-city-years', group: 'Line chart', chart: 'LineChart', style: 'city', title: 'On-time departures by year', note: 'Numeric categories: continuous axis with nice ticks; decimal comma (locale pt-BR).',
    data: FERRY.punctualityByYear, options: { style: 'city', title: 'On-time departures by year, Harbour Loop versus the network average', locale: 'pt-BR' } },
  { id: 'line-city-temporal', group: 'Line chart', chart: 'LineChart', style: 'city-temporal', title: 'Ridership against plan', note: 'Title, subtitle and right-hand value axis.',
    data: FERRY.ridership, options: { style: 'city-temporal', title: 'Ridership is above plan ↗', subtitle: ' in 9 of 12 months • thousand trips', titleColor: '#4A9B9B', format: { decimals: 0 } } },
  { id: 'line-city-negative', group: 'Line chart', chart: 'LineChart', style: 'city', title: 'Stress: negative values', note: 'Ridership minus plan; signed labels.',
    data: S.negative, options: { style: 'city', title: 'Ridership minus plan by month, thousand trips', format: { decimals: 0, sign: true } } },
  { id: 'line-city-large', group: 'Line chart', chart: 'LineChart', style: 'city', title: 'Stress: large values', note: 'Compact number format (K / M / B).',
    data: S.large, options: { style: 'city', title: 'Passenger-kilometres by month', format: { decimals: 2, compact: true } } },
  { id: 'line-city-long', group: 'Line chart', chart: 'LineChart', style: 'city', title: 'Stress: long labels', note: 'Category labels truncate with the full text in a tooltip; the legend wraps.',
    data: S.longLabels, options: { style: 'city', title: 'On-time departures by route', format: pct } },
  { id: 'line-city-many', group: 'Line chart', chart: 'LineChart', style: 'city', title: 'Stress: 36 points with a gap', note: 'Markers only where a label marks the point; overlapping labels are dropped by prominence.',
    data: S.manyPoints, options: { style: 'city', title: 'Monthly ridership 2023–2025, thousand trips', format: { decimals: 0 } } },
  { id: 'line-city-series', group: 'Line chart', chart: 'LineChart', style: 'city', title: 'Stress: four lines and two benchmarks', note: 'The series limit of the style.',
    data: S.manySeries, options: { style: 'city', title: 'On-time departures by route, 2025', format: pct } },
  { id: 'line-city-single', group: 'Line chart', chart: 'LineChart', style: 'city', title: 'Stress: single point', data: S.single, options: { style: 'city', title: 'Ridership in January against plan', format: { decimals: 0 } } },
  { id: 'line-city-empty', group: 'Line chart', chart: 'LineChart', style: 'city', title: 'Stress: no data', data: S.empty, options: { style: 'city', title: 'Ridership' } },
  { id: 'line-temporal-many', group: 'Line chart', chart: 'LineChart', style: 'city-temporal', title: 'Stress: 36 points, temporal style', data: S.manyPoints, options: { style: 'city-temporal', title: 'Monthly ridership 2023–2025', subtitle: 'thousand trips; March 2024 missing (strike)', format: { decimals: 0 } } },
];
