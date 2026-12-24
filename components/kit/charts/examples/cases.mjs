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

  // ---------------------------------------------------------------- bar / column chart
  { id: 'bar-city-column', group: 'Bar and column chart', chart: 'BarChart', style: 'city', title: 'Emissions against target by route', note: 'Columns grow from the reference line; grey ramp by gap, one route highlighted.',
    data: FERRY.emissionsGap, options: { style: 'city', orientation: 'vertical', title: 'Emissions per crossing against the fleet target of 400 kg CO2e, by route', reference: { value: 0, label: 'Target' }, highlight: 'Harbour Loop', rampStep: 50, format: { decimals: 0, sign: true }, table: true } },
  { id: 'bar-city-column-ref', group: 'Bar and column chart', chart: 'BarChart', style: 'city', title: 'Fleet availability against 92 %', note: 'Absolute values around a non-zero reference.',
    data: FERRY.availability, options: { style: 'city', orientation: 'vertical', title: 'Fleet availability by vessel against the 92 % target', reference: { value: 92, label: 'Target 92 %' }, highlight: 'MV Gannet', rampStep: 4, format: pct } },
  { id: 'bar-city-column-plain', group: 'Bar and column chart', chart: 'BarChart', style: 'city', title: 'Emissions per crossing', note: 'One-sided data: the baseline moves to the bottom.',
    data: FERRY.emissions, options: { style: 'city', orientation: 'vertical', title: 'Emissions per crossing by route, kg CO2e', rampStep: 250, format: { decimals: 0 } } },
  { id: 'bar-city-ranking', group: 'Bar and column chart', chart: 'BarChart', style: 'city', title: 'Fleet availability ranking', note: 'Horizontal ranking bars with a reference line.',
    data: FERRY.availability, options: { style: 'city', orientation: 'horizontal', title: 'Fleet availability', subtitle: 'MV Gannet is 0.6 points above target', highlight: 'MV Gannet', reference: { value: 92, label: 'Target' }, format: pct, table: true } },
  { id: 'bar-city-column-long', group: 'Bar and column chart', chart: 'BarChart', style: 'city', title: 'Stress: long labels (columns)', note: 'Labels are fitted to their band; full text in the tooltip.',
    data: { categories: S.longLabels.categories, series: [S.longLabels.series[0]] }, options: { style: 'city', orientation: 'vertical', title: 'On-time departures by route', reference: { value: 90.3, label: 'Network average' }, format: pct } },
  { id: 'bar-city-ranking-long', group: 'Bar and column chart', chart: 'BarChart', style: 'city', title: 'Stress: long labels (ranking)', note: 'The label column takes at most half of the chart and ends in an ellipsis.',
    data: { categories: S.longLabels.categories, series: [S.longLabels.series[0]] }, options: { style: 'city', orientation: 'horizontal', title: 'On-time departures of the scheduled sailings by route', subtitle: 'Lighthouse Line is 5.6 points below the network average', highlight: S.longLabels.categories[2], format: pct } },
  { id: 'bar-city-column-many', group: 'Bar and column chart', chart: 'BarChart', style: 'city', title: 'Stress: 26 columns, negative and large values', note: 'Labels thin out; value labels stay on the extremes.',
    data: { categories: FERRY.weekly.categories, series: [{ name: 'Weekly change', values: FERRY.weekly.series[0].values.map((v, i, a) => (i ? (v - a[i - 1]) * 125000 : 0)) }] }, options: { style: 'city', orientation: 'vertical', title: 'Week-on-week change in passenger-kilometres', rampStep: 400000, format: { decimals: 1, compact: true, sign: true } } },
  { id: 'bar-city-ranking-negative', group: 'Bar and column chart', chart: 'BarChart', style: 'city', title: 'Stress: negative values (ranking)', note: 'Ranking bars start at zero: negative values keep their label and draw no bar.',
    data: FERRY.emissionsGap, options: { style: 'city', orientation: 'horizontal', title: 'Gap to target', sort: 'desc', format: { decimals: 0, sign: true } } },
  { id: 'bar-city-single', group: 'Bar and column chart', chart: 'BarChart', style: 'city', title: 'Stress: single value', data: { categories: ['Harbour Loop'], series: [{ name: 'Trips', values: [182] }] }, options: { style: 'city', orientation: 'vertical', title: 'Trips in January, thousand', format: { decimals: 0 } } },
  { id: 'bar-city-empty', group: 'Bar and column chart', chart: 'BarChart', style: 'city', title: 'Stress: no data', data: S.empty, options: { style: 'city', orientation: 'horizontal', title: 'Fleet availability' } },

  // ---------------------------------------------------------------- sparkline
  { id: 'spark-city', group: 'Sparkline and delta pill', chart: 'Sparkline', style: 'city', title: 'Weekly ridership', note: 'Low and peak bullets (Overall Trend Sparkline), shown at 228 × 66.',
    data: FERRY.weekly, options: { style: 'city', width: 228, height: 66, format: { decimals: 0 } } },
  { id: 'spark-city-card', group: 'Sparkline and delta pill', chart: 'Sparkline', style: 'city', title: 'On-time departures, card variant', note: 'Axis captions and one dot for the selected month, coloured by its change (dimension card); fluid width.',
    data: { categories: FERRY.months, series: [FERRY.punctuality.series[0]] }, options: { style: 'city', fluid: true, axisLabels: true, selected: 'Jul', format: pct } },
  { id: 'spark-city-table', group: 'Sparkline and delta pill', chart: 'Sparkline', style: 'city', title: 'Table size (76 × 22), negative values', data: { categories: S.negative.categories, series: [S.negative.series[0]] }, options: { style: 'city', format: { decimals: 0, sign: true } } },
  { id: 'spark-city-single', group: 'Sparkline and delta pill', chart: 'Sparkline', style: 'city', title: 'Stress: single point, flat, empty', note: 'One point draws no bullets; see the next cards.', data: { categories: ['Jan'], series: [{ name: 'Ridership', values: [182] }] }, options: { style: 'city', width: 152, height: 44 } },
  { id: 'spark-city-flat', group: 'Sparkline and delta pill', chart: 'Sparkline', style: 'city', title: 'Stress: flat series and 500 points', data: { categories: Array.from({ length: 500 }, (_, i) => i), series: [{ name: 'Sensor reading', values: Array.from({ length: 500 }, (_, i) => (i < 250 ? 5 : 5 + Math.sin(i / 9) * 3e6)) }] }, options: { style: 'city', width: 228, height: 66, format: { decimals: 1, compact: true } } },
  { id: 'spark-city-empty', group: 'Sparkline and delta pill', chart: 'Sparkline', style: 'city', title: 'Stress: no data', data: S.empty, options: { style: 'city', title: 'Weekly ridership' } },
  // ---------------------------------------------------------------- delta pill
  { id: 'pill-city-good', group: 'Sparkline and delta pill', chart: 'DeltaPill', style: 'city', title: 'Month-on-month change, March', note: 'One of the three largest rises of the year: blue.',
    data: { categories: FERRY.months, series: [FERRY.punctuality.series[0]] }, options: { style: 'city', at: 'Mar', width: 114, height: 33 } },
  { id: 'pill-city-bad', group: 'Sparkline and delta pill', chart: 'DeltaPill', style: 'city', title: 'Month-on-month change, June', note: 'One of the three largest falls: red. The sign is always printed.',
    data: { categories: FERRY.months, series: [FERRY.punctuality.series[0]] }, options: { style: 'city', at: 'Jun', width: 114, height: 33 } },
  { id: 'pill-city-neutral', group: 'Sparkline and delta pill', chart: 'DeltaPill', style: 'city', title: 'Neutral change and first period', note: 'April is neither; the next card (January) has no previous value.',
    data: { categories: FERRY.months, series: [FERRY.punctuality.series[0]] }, options: { style: 'city', at: 'Apr', width: 114, height: 33 } },
  { id: 'pill-city-first', group: 'Sparkline and delta pill', chart: 'DeltaPill', style: 'city', title: 'No previous value', data: { categories: FERRY.months, series: [FERRY.punctuality.series[0]] }, options: { style: 'city', at: 'Jan', width: 114, height: 33 } },
  { id: 'pill-city-scalar', group: 'Sparkline and delta pill', chart: 'DeltaPill', style: 'city', title: 'Scalar shape, lower is better, large value', note: 'Emissions fell: good. Compact format keeps large numbers inside the pill.',
    data: { value: 1182000, previous: 1420000 }, options: { style: 'city', title: 'Fleet emissions, kg CO2e', lowerIsBetter: true, format: { decimals: 1, compact: true, sign: true }, width: 114, height: 33 } },
  { id: 'pill-city-empty', group: 'Sparkline and delta pill', chart: 'DeltaPill', style: 'city', title: 'Stress: no data', data: { value: null }, options: { style: 'city', title: 'Ridership change' } },
];
