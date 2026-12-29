/**
 * Gallery cases: every finished kit chart in each available style, drawn from the fictional Harbourline Ferry
 * Network data (../ferry.mjs), plus the stress cases. Used by gallery.mjs (browser), scripts/qa_kit_charts.py
 * and components/tests/kit-charts.test.mjs (SSR of every case).
 * { id, group, chart, style, title, note?, data, options } — chart is the suffix of render…/mount… in ../index.mjs.
 */
import { FERRY } from '../ferry.mjs';

const pct = { decimals: 1, suffix: '%' };
const S = FERRY.stress;
const two = (rows) => ({ categories: FERRY.months, series: rows });
const CLOUD = Array.from({ length: 160 }, (_, i) => { const a = Math.sin(i * 12.9898) * 43758.5453; const b = Math.sin(i * 78.233) * 12345.678; const x = 20 + 75 * (a - Math.floor(a)); return { x: Math.round(x * 10) / 10, y: Math.round((14 - x * 0.12 + 5 * (b - Math.floor(b))) * 10) / 10 }; });
const PUNCT_GAP = FERRY.punctuality.series[0].values.map((v, i) => (i === 5 ? null : v));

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

  // ---- style "assisted" (Assisted Report)
  { id: 'line-assisted', group: 'Line chart', chart: 'LineChart', style: 'assisted', title: 'Assisted style: on-time departures', note: 'Dark surface, markers with value labels, a dashed benchmark and a legend; the axis starts at 82.',
    data: FERRY.punctualityByYear, options: { style: 'assisted', title: 'On-time departures by year, Harbour Loop versus the network average', axis: { min: 82 }, format: pct, table: true } },
  { id: 'line-assisted-area', group: 'Line chart', chart: 'LineChart', style: 'assisted', title: 'Assisted style: area with the last value marked', note: 'options.area; labels: "last".',
    data: { categories: FERRY.months, series: [FERRY.ridership.series[0]] }, options: { style: 'assisted', title: 'Monthly ridership 2025, thousand trips', area: true, markers: false, labels: 'last', format: { decimals: 0, suffix: 'K' } } },
  { id: 'line-assisted-paper', group: 'Line chart', chart: 'LineChart', style: 'assisted', title: 'Assisted style: paper surface', note: 'surface: "paper" — the accent becomes the source\'s deep green.',
    data: FERRY.ridership, options: { style: 'assisted', surface: 'paper', title: 'Ridership against plan, thousand trips', area: true, format: { decimals: 0 } } },
  { id: 'line-assisted-many', group: 'Line chart', chart: 'LineChart', style: 'assisted', title: 'Stress: 36 points with a gap (assisted)', note: 'The line and its area stop at the missing month; category labels thin out.',
    data: S.manyPoints, options: { style: 'assisted', title: 'Monthly ridership 2023–2025, thousand trips', area: true, format: { decimals: 0 } } },
  { id: 'line-assisted-series', group: 'Line chart', chart: 'LineChart', style: 'assisted', title: 'Stress: four lines and two benchmarks (assisted)', data: S.manySeries, options: { style: 'assisted', title: 'On-time departures by route, 2025', axis: { min: 70 }, markers: false, labels: 'none', format: pct } },
  { id: 'line-assisted-negative', group: 'Line chart', chart: 'LineChart', style: 'assisted', title: 'Stress: negative and large values (assisted)', note: 'Compact format on the axis and the labels.',
    data: { categories: S.negative.categories, series: [{ name: 'Passenger-km versus plan', values: S.negative.series[0].values.map((v) => v * 6412000) }] }, options: { style: 'assisted', surface: 'paper', title: 'Passenger-kilometres minus plan by month', markers: false, labels: 'last', format: { decimals: 1, compact: true, sign: true } } },
  { id: 'line-assisted-long', group: 'Line chart', chart: 'LineChart', style: 'assisted', title: 'Stress: long labels (assisted)', data: S.longLabels, options: { style: 'assisted', title: 'On-time departures by route', axis: { min: 70 }, format: pct } },
  { id: 'line-assisted-single', group: 'Line chart', chart: 'LineChart', style: 'assisted', title: 'Stress: single point (assisted)', data: S.single, options: { style: 'assisted', title: 'Ridership in January against plan', format: { decimals: 0 } } },
  { id: 'line-assisted-empty', group: 'Line chart', chart: 'LineChart', style: 'assisted', title: 'Stress: no data (assisted)', data: S.empty, options: { style: 'assisted', title: 'Ridership' } },
  // ---- style "peaches" (Peaches report trend chart)
  { id: 'line-peaches', group: 'Line chart', chart: 'LineChart', style: 'peaches', title: 'Peaches style: monthly ridership', note: 'One line; the highest and lowest month are called out, the two largest rises and falls are marked.',
    data: { categories: FERRY.months, series: [FERRY.ridership.series[0]] }, options: { style: 'peaches', title: 'Ridership by month', subtitle: 'Thousand trips, 2025', badge: 'RIDERSHIP', format: { decimals: 0, suffix: 'K' }, table: true } },
  { id: 'line-peaches-zero', group: 'Line chart', chart: 'LineChart', style: 'peaches', title: 'Peaches style: values around zero', note: 'axis: "zero" keeps zero in view and draws its line; signed labels.',
    data: { categories: S.negative.categories, series: [S.negative.series[0]] }, options: { style: 'peaches', title: 'Ridership minus plan', subtitle: 'Thousand trips by month', axis: 'zero', callouts: { high: 'BEST', low: 'WORST' }, format: { decimals: 0, sign: true } } },
  { id: 'line-peaches-many', group: 'Line chart', chart: 'LineChart', style: 'peaches', title: 'Stress: 36 points with a gap (peaches)', note: 'Labels thin out; the call-outs keep theirs.',
    data: S.manyPoints, options: { style: 'peaches', title: 'Monthly ridership 2023–2025', subtitle: 'Thousand trips; March 2024 missing (strike)', format: { decimals: 0 } } },
  { id: 'line-peaches-long', group: 'Line chart', chart: 'LineChart', style: 'peaches', title: 'Stress: long labels and large values (peaches)', data: { categories: S.longLabels.categories, series: [{ name: 'Passenger-kilometres', values: [1167000000, 913000000, 428000000, 391000000] }] }, options: { style: 'peaches', title: 'Passenger-kilometres by route', format: { decimals: 2, compact: true }, changeMarks: false } },
  { id: 'line-peaches-single', group: 'Line chart', chart: 'LineChart', style: 'peaches', title: 'Stress: single point (peaches)', data: { categories: ['Jan'], series: [{ name: 'Ridership', values: [182] }] }, options: { style: 'peaches', title: 'Ridership in January', format: { decimals: 0 } } },
  { id: 'line-peaches-empty', group: 'Line chart', chart: 'LineChart', style: 'peaches', title: 'Stress: no data (peaches)', data: S.empty, options: { style: 'peaches', title: 'Ridership' } },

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

  // ---- style "assisted": horizontal bars
  { id: 'bar-assisted', group: 'Bar and column chart', chart: 'BarChart', style: 'assisted', title: 'Assisted style: fleet availability', note: 'Paper surface; the largest bar is accented unless options.highlight names another.',
    data: FERRY.availability, options: { style: 'assisted', title: 'Fleet availability by vessel', sort: 'desc', format: pct, table: true } },
  { id: 'bar-assisted-dark', group: 'Bar and column chart', chart: 'BarChart', style: 'assisted', title: 'Assisted style: dark surface, one bar highlighted', data: FERRY.emissions, options: { style: 'assisted', surface: 'dark', title: 'Emissions per crossing by route, kg CO2e', highlight: 'Harbour Loop', format: { decimals: 0 } } },
  { id: 'bar-assisted-negative', group: 'Bar and column chart', chart: 'BarChart', style: 'assisted', title: 'Stress: negative values and a missing one (assisted)', note: 'Bars run left of the zero line; a missing value keeps its row.',
    data: { categories: FERRY.routes, series: [{ name: 'Gap to target', values: [12, -12, 55, null, -104, -39] }] }, options: { style: 'assisted', title: 'Emissions gap to target by route, kg CO2e', highlight: false, format: { decimals: 0, sign: true } } },
  { id: 'bar-assisted-long', group: 'Bar and column chart', chart: 'BarChart', style: 'assisted', title: 'Stress: long labels and large values (assisted)', note: 'Names take at most 45 % of the chart and end in an ellipsis.',
    data: { categories: S.longLabels.categories, series: [{ name: 'Passenger-kilometres', values: [1167000000, 913000000, 428000000, 391000000] }] }, options: { style: 'assisted', title: 'Passenger-kilometres by route', format: { decimals: 2, compact: true } } },
  { id: 'bar-assisted-empty', group: 'Bar and column chart', chart: 'BarChart', style: 'assisted', title: 'Stress: no data (assisted)', data: S.empty, options: { style: 'assisted', title: 'Fleet availability' } },
  // ---- style "peaches": share bars (two series)
  { id: 'bar-peaches', group: 'Bar and column chart', chart: 'BarChart', style: 'peaches', title: 'Peaches style: ticket sales by channel', note: 'Two series: each row shows how the two parts split 100 %.',
    data: FERRY.ticketChannels, options: { style: 'peaches', title: 'Ticket sales by channel', subtitle: 'Online against counter sales per route, 2025', table: true } },
  { id: 'bar-peaches-focus', group: 'Bar and column chart', chart: 'BarChart', style: 'peaches', title: 'Peaches style: one series in focus, one row highlighted', note: 'focusSeries dims the other part; highlight dims the other rows.',
    data: FERRY.ticketChannels, options: { style: 'peaches', title: 'Online share by route', subtitle: 'Share of tickets sold online', hint: 'Channel', focusSeries: 'Online', highlight: 'Harbour Loop' } },
  { id: 'bar-peaches-long', group: 'Bar and column chart', chart: 'BarChart', style: 'peaches', title: 'Stress: long labels, a missing value and an empty row (peaches)', note: 'The label column widens up to 40 % of the chart; rows without data keep an empty track.',
    data: { categories: S.longLabels.categories, series: [{ name: 'On time', values: [915, 882, null, 0] }, { name: 'Late or cancelled', values: [85, 118, 153, 0] }] }, options: { style: 'peaches', title: 'Sailings on time by route' } },
  { id: 'bar-peaches-empty', group: 'Bar and column chart', chart: 'BarChart', style: 'peaches', title: 'Stress: no data (peaches)', data: S.empty, options: { style: 'peaches', title: 'Ticket sales by channel' } },

  // ---------------------------------------------------------------- stacked bars (the kit's own chart types from here on)
  { id: 'stacked', group: 'Stacked bars', chart: 'StackedBarChart', style: 'city', title: 'Tickets by route and channel', note: 'Columns while the names fit, bars in a narrow container; the total stands at the end.',
    data: FERRY.ticketSales, options: { title: 'Tickets sold in 2025 by route and channel, thousand', format: { decimals: 0 }, table: true } },
  { id: 'stacked-share', group: 'Stacked bars', chart: 'StackedBarChart', style: 'city', title: 'Shares, as bars', note: 'mode: "share", sorted by total; a route without a counter figure has no shares.',
    data: { categories: FERRY.routes, series: FERRY.ticketSales.series.map((s, k) => (k === 1 ? { name: s.name, values: s.values.map((v, i) => (i === 3 ? null : v)) } : s)) }, options: { mode: 'share', orientation: 'horizontal', sort: 'desc', title: 'Ticket channels by route, share of tickets', format: { decimals: 0 } } },
  { id: 'stacked-negative', group: 'Stacked bars', chart: 'StackedBarChart', style: 'city', title: 'Parts of both signs', note: 'Negative parts stack below zero; the number is the net of the parts.',
    data: FERRY.changeByCause, options: { title: 'Change in ridership against 2024 by cause, thousand trips', format: { decimals: 0, sign: true } } },
  { id: 'stacked-patterns', group: 'Stacked bars', chart: 'StackedBarChart', style: 'city', title: 'Stress: six parts, a gap, textures', note: 'patterns: true — each part has a texture beside its colour. April lacks one part: its total carries an asterisk.',
    data: two(FERRY.routes.map((name, k) => ({ name, values: FERRY.ridership.series[0].values.map((v, i) => (k === 2 && i === 3 ? null : Math.round(v * [0.34, 0.22, 0.16, 0.12, 0.09, 0.07][k]))) }))), options: { orientation: 'vertical', patterns: true, title: 'Monthly ridership by route, thousand trips', format: { decimals: 0 } } },
  { id: 'stacked-long', group: 'Stacked bars', chart: 'StackedBarChart', style: 'city', title: 'Stress: long labels and large values', data: { categories: S.longLabels.categories, series: [{ name: 'Passenger-kilometres of residents with a season ticket', values: [1167000000, 913000000, 428000000, 391000000] }, { name: 'Passenger-kilometres of visitors', values: [230500000, 410000000, 12000000, 88000000] }] }, options: { title: 'Passenger-kilometres by route and kind of passenger', format: { decimals: 2, compact: true } } },
  { id: 'stacked-empty', group: 'Stacked bars', chart: 'StackedBarChart', style: 'city', title: 'Stress: no data', data: S.empty, options: { title: 'Tickets by channel' } },

  // ---------------------------------------------------------------- donut
  { id: 'donut', group: 'Donut chart', chart: 'DonutChart', style: 'city', title: 'Trips by route', note: 'Shares and values stand in the legend; the parts run clockwise in its order.',
    data: { categories: FERRY.routes, series: [{ name: 'Trips, thousand', values: [998, 646, 470, 352, 264, 205] }] }, options: { title: 'Trips in 2025 by route, thousand', format: { decimals: 0, grouping: true }, table: true } },
  { id: 'donut-missing', group: 'Donut chart', chart: 'DonutChart', style: 'city', title: 'Stress: a missing part, a sliver, textures', note: 'The missing part is named; the shares are those of the known total; a small part is never "0%".',
    data: { categories: ['Online', 'Counter', 'On board', 'Agencies'], series: [{ name: 'Tickets', values: [41200, 22100, null, 90] }] }, options: { patterns: true, title: 'Tickets by channel', format: { decimals: 0, grouping: true } } },
  { id: 'donut-long', group: 'Donut chart', chart: 'DonutChart', style: 'city', title: 'Stress: long labels, large values', data: { categories: S.longLabels.categories, series: [{ name: 'Passenger-kilometres', values: [1167000000, 913000000, 428000000, 391000000] }] }, options: { sort: 'desc', title: 'Passenger-kilometres by route', format: { decimals: 2, compact: true }, shareDecimals: 1 } },
  { id: 'donut-one', group: 'Donut chart', chart: 'DonutChart', style: 'city', title: 'Stress: one part is everything', data: { categories: ['Ferries', 'Charters'], series: [{ name: 'Sailings', values: [365, 0] }] }, options: { title: 'Sailings by kind', format: { decimals: 0 } } },
  { id: 'donut-empty', group: 'Donut chart', chart: 'DonutChart', style: 'city', title: 'Stress: no data', data: S.empty, options: { title: 'Trips by route' } },

  // ---------------------------------------------------------------- waterfall
  { id: 'waterfall', group: 'Waterfall chart', chart: 'WaterfallChart', style: 'city', title: 'Revenue from 2024 to 2025', note: 'Signed labels, the running total as a dashed link; bars instead of columns where the names do not fit.',
    data: FERRY.revenueBridge, options: { title: 'Revenue from 2024 to 2025, million', table: true } },
  { id: 'waterfall-columns', group: 'Waterfall chart', chart: 'WaterfallChart', style: 'city', title: 'Costs: lower is better', note: 'lowerIsBetter: an increase takes the colour of a bad change; the last total is computed.',
    data: { steps: [{ name: '2024', value: 31.4, type: 'total' }, { name: 'Fuel', value: 2.6 }, { name: 'Crew', value: 1.2 }, { name: 'Repairs', value: -1.9 }, { name: '2025', type: 'total' }] }, options: { orientation: 'vertical', lowerIsBetter: true, title: 'Operating cost from 2024 to 2025, million' } },
  { id: 'waterfall-negative', group: 'Waterfall chart', chart: 'WaterfallChart', style: 'city', title: 'Stress: through zero, textures', note: 'The running total falls below zero and comes back.',
    data: { steps: [{ name: 'Q1', value: 4 }, { name: 'Q2', value: -7 }, { name: 'Half year', type: 'total' }, { name: 'Q3', value: 9 }, { name: 'Q4', value: -2 }, { name: 'Year', type: 'total' }] }, options: { orientation: 'vertical', patterns: true, title: 'Result by quarter, million', format: { decimals: 0 } } },
  { id: 'waterfall-long', group: 'Waterfall chart', chart: 'WaterfallChart', style: 'city', title: 'Stress: long labels, large values', data: { steps: [{ name: 'Passenger-kilometres 2024', value: 2193000000, type: 'total' }, ...S.longLabels.categories.map((name, i) => ({ name, value: [230500000, -88000000, 12000000, -140000000][i] })), { name: 'Passenger-kilometres 2025', type: 'total' }] }, options: { title: 'Passenger-kilometres from 2024 to 2025', format: { decimals: 1, compact: true } } },
  { id: 'waterfall-empty', group: 'Waterfall chart', chart: 'WaterfallChart', style: 'city', title: 'Stress: no data', data: { steps: [] }, options: { title: 'Revenue bridge' } },

  // ---------------------------------------------------------------- calendar
  { id: 'calendar', group: 'Calendar heatmap', chart: 'CalendarChart', style: 'city', title: 'Trips per day', note: 'A year wraps into blocks in a narrow container; four days without a count are outlines. Up and Down move by a day, Left and Right by a week.',
    data: FERRY.daily, options: { title: 'Trips per day in 2025, thousand', table: true } },
  { id: 'calendar-month', group: 'Calendar heatmap', chart: 'CalendarChart', style: 'city', title: 'Stress: one month, negative values, sizes', note: 'patterns: true — the size of the square repeats the colour step. Weeks start on Sunday.',
    data: { categories: FERRY.daily.categories.slice(59, 90), series: [{ name: 'Night temperature, °C', values: [-6, -4, -3, -5, -1, 0, 2, 1, -2, -3, null, 1, 3, 4, 2, 0, -1, 2, 5, 6, 4, 3, 5, 7, 6, 4, 6, 8, 7, 9, 8] }] }, options: { patterns: true, weekStart: 'sunday', title: 'Night temperature in March 2025, °C', format: { decimals: 0 } } },
  { id: 'calendar-empty', group: 'Calendar heatmap', chart: 'CalendarChart', style: 'city', title: 'Stress: no data', data: S.empty, options: { title: 'Trips per day' } },

  // ---------------------------------------------------------------- bullet
  { id: 'bullet', group: 'Bullet chart', chart: 'BulletChart', style: 'city', title: 'On-time departures against the target', note: 'Bar: value. Cross line: target. Bands: the named ranges.',
    data: { categories: FERRY.routes, series: [{ name: 'On-time departures', values: [91.5, 88.2, 84.7, 79.3, 92.8, null] }, { name: 'Contract target', role: 'benchmark', values: [90, 90, 85, 85, 90, 88] }] }, options: { title: 'On-time departures against the contract target, by route', ranges: [80, 90], rangeLabels: ['Poor', 'Fair', 'Good'], axis: { max: 100 }, format: pct, table: true } },
  { id: 'bullet-negative', group: 'Bullet chart', chart: 'BulletChart', style: 'city', title: 'Stress: negative values', note: 'The bar runs from zero to the left.', data: { categories: ['Fares', 'Freight', 'Charters'], series: [{ name: 'Change on 2024', values: [6.4, -2.1, 0.9] }, { name: 'Budget', role: 'benchmark', values: [5, 1, -1] }] }, options: { title: 'Change of revenue against the budget, million', ranges: [0], format: { decimals: 1, sign: true } } },
  { id: 'bullet-long', group: 'Bullet chart', chart: 'BulletChart', style: 'city', title: 'Stress: long labels, large values, no target', note: 'Long names stand above their bar.', data: { categories: S.longLabels.categories, series: [{ name: 'Passenger-kilometres', values: [1167000000, 913000000, 428000000, 391000000] }] }, options: { title: 'Passenger-kilometres by route', format: { decimals: 2, compact: true } } },
  { id: 'bullet-empty', group: 'Bullet chart', chart: 'BulletChart', style: 'city', title: 'Stress: no data', data: S.empty, options: { title: 'On-time departures' } },

  // ---------------------------------------------------------------- scatter
  { id: 'scatter', group: 'Scatter chart', chart: 'ScatterChart', style: 'city', title: 'Load factor against emissions', note: 'Three groups with their own shape; one point has no emissions figure: it is counted beside the legend.',
    data: FERRY.loadAgainstEmissions, options: { title: 'Emissions per crossing against the load factor, by service', xLabel: 'Load factor, %', yLabel: 'kg CO2e per crossing', format: { decimals: 0 }, labels: 'all', table: true } },
  { id: 'scatter-many', group: 'Scatter chart', chart: 'ScatterChart', style: 'city', title: 'Stress: 160 points', note: 'The text alternative gives the number of points and their ranges.', data: { series: [{ name: 'Sailings', points: CLOUD }] }, options: { title: 'Delay against the load factor, 160 sailings', xLabel: 'Load factor, %', yLabel: 'Delay, minutes' } },
  { id: 'scatter-negative', group: 'Scatter chart', chart: 'ScatterChart', style: 'city', title: 'Stress: negative and large values, equal places', data: { series: [{ name: 'Routes', points: [{ label: 'Harbour Loop', x: -12, y: 1167000000 }, { label: 'North Quay', x: 4, y: 913000000 }, { label: 'Lighthouse Line (weekends only)', x: 4, y: 913000000 }, { label: 'Island Hopper', x: 9, y: -391000000 }] }] }, options: { title: 'Change of the fare against the change in passenger-kilometres', xLabel: 'Change of the fare, %', yLabel: 'Change in passenger-kilometres', xFormat: { decimals: 0, sign: true }, yFormat: { decimals: 1, compact: true }, labels: 'all' } },
  { id: 'scatter-empty', group: 'Scatter chart', chart: 'ScatterChart', style: 'city', title: 'Stress: no data', data: S.empty, options: { title: 'Load factor against emissions' } },

  // ---------------------------------------------------------------- sparkline
  { id: 'spark-city', group: 'Sparkline and delta pill', chart: 'Sparkline', style: 'city', title: 'Weekly ridership', note: 'Low and peak bullets (Overall Trend Sparkline), shown at 228 × 66.',
    data: FERRY.weekly, options: { style: 'city', width: 228, height: 66, format: { decimals: 0 } } },
  { id: 'spark-city-card', group: 'Sparkline and delta pill', chart: 'Sparkline', style: 'city', title: 'On-time departures, card variant', note: 'Axis captions and one dot for the selected month, coloured by its change (dimension card); fluid width.',
    data: { categories: FERRY.months, series: [FERRY.punctuality.series[0]] }, options: { style: 'city', fluid: true, axisLabels: true, selected: 'Jul', format: pct } },
  { id: 'spark-city-table', group: 'Sparkline and delta pill', chart: 'Sparkline', style: 'city', title: 'Table size (76 × 22), negative values', data: { categories: S.negative.categories, series: [S.negative.series[0]] }, options: { style: 'city', format: { decimals: 0, sign: true } } },
  { id: 'spark-city-single', group: 'Sparkline and delta pill', chart: 'Sparkline', style: 'city', title: 'Stress: single point, flat, empty', note: 'One point draws no bullets; see the next cards.', data: { categories: ['Jan'], series: [{ name: 'Ridership', values: [182] }] }, options: { style: 'city', width: 152, height: 44 } },
  { id: 'spark-city-flat', group: 'Sparkline and delta pill', chart: 'Sparkline', style: 'city', title: 'Stress: flat series and 500 points', data: { categories: Array.from({ length: 500 }, (_, i) => i), series: [{ name: 'Sensor reading', values: Array.from({ length: 500 }, (_, i) => (i < 250 ? 5 : 5 + Math.sin(i / 9) * 3e6)) }] }, options: { style: 'city', width: 228, height: 66, format: { decimals: 1, compact: true } } },
  { id: 'spark-city-empty', group: 'Sparkline and delta pill', chart: 'Sparkline', style: 'city', title: 'Stress: no data', data: S.empty, options: { style: 'city', title: 'Weekly ridership' } },
  { id: 'spark-assisted', group: 'Sparkline and delta pill', chart: 'Sparkline', style: 'assisted', title: 'Assisted style: weekly ridership', note: 'Inline SVG on the dark surface, 300 × 42 by default.',
    data: FERRY.weekly, options: { style: 'assisted', format: { decimals: 0 } } },
  { id: 'spark-assisted-paper', group: 'Sparkline and delta pill', chart: 'Sparkline', style: 'assisted', title: 'Assisted style: paper surface, a gap, fluid width', data: { categories: FERRY.months, series: [{ name: 'On-time departures', values: PUNCT_GAP }] }, options: { style: 'assisted', surface: 'paper', fluid: true, format: pct } },
  { id: 'spark-assisted-empty', group: 'Sparkline and delta pill', chart: 'Sparkline', style: 'assisted', title: 'Stress: no data (assisted)', data: S.empty, options: { style: 'assisted', title: 'Weekly ridership' } },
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

// ---------------------------------------------------------------- style "plain": the neutral look, light and dark, rules inside the chart
const G = 'Plain style';
const again = (id, more = {}, title, note) => { const c = CASES.find((x) => x.id === id); CASES.push({ ...c, id: `plain-${id}${more.theme ? `-${more.theme}` : ''}`, group: G, style: 'plain', title: title ?? c.title, note: note ?? c.note, options: { ...c.options, style: 'plain', ...more } }); };
const add = (id, chart, title, data, options, note) => CASES.push({ id: `plain-${id}`, group: G, chart, style: 'plain', title, note, data, options: { ...options, style: 'plain', title: options.title ?? title } });
const whole = { decimals: 0 };
add('line', 'LineChart', 'Ridership against plan', FERRY.ridership, { format: whole, table: true }, 'The names stand at the ends of the lines, with the last value.');
add('area', 'LineChart', 'Ridership and the capacity', { categories: FERRY.months, series: [FERRY.ridership.series[0]] }, { area: true, format: whole, reference: { value: 250, label: 'Capacity of the old berth' } }, 'area starts at zero; reference: { value, label }.');
add('line-many', 'LineChart', 'Stress: four lines and two benchmarks', S.manySeries, { format: pct }, 'The names do not fit at the ends: a legend takes over.');
add('line-gap', 'LineChart', 'Stress: 36 points with a gap', S.manyPoints, { format: whole });
add('line-labels', 'LineChart', 'Every value, through zero', { categories: FERRY.months, series: [{ name: 'Minutes late', values: [3, 1, -2, null, 4, 6, null, 5, 2, 1, -1, 0] }] }, { labels: 'all', format: whole }, 'labels: "all"; a value between two gaps is a point.');
add('line-dates', 'LineChart', 'Dates with uneven steps', { categories: ['2027-01-04', '2027-01-18', '2027-02-01', '2027-03-29', '2027-06-14'], series: [{ name: 'Piles driven', values: [0, 6, 11, 24, 24] }] }, { format: whole }, 'ISO dates and rising numbers stand on a true scale.');
add('line-empty', 'LineChart', 'Stress: no data (plain)', S.empty, {});
add('bars', 'BarChart', 'Gap to the target by route', { categories: FERRY.routes, series: [{ name: 'Gap, kg CO2e', values: [12, -12, 55, 130, -104, -39] }] }, { format: { decimals: 0, sign: true }, highlight: 'Harbour Loop', table: true }, 'One bar picked out; a value at each bar replaces the axis.');
add('bars-grouped', 'BarChart', 'Trips by quarter and year', { categories: ['Q1', 'Q2', 'Q3', 'Q4'], series: [{ name: '2023', values: [470, 717, 849, 542] }, { name: '2024', values: [513, 738, 910, null] }, { name: '2025', values: [559, 788, 967, 628] }] }, { format: whole }, 'Up to three series side by side; one value is missing.');
add('bars-long', 'BarChart', 'Stress: long names and large values', { categories: S.longLabels.categories, series: [{ name: 'Passenger-kilometres', values: S.longLabels.categories.map((_, i) => (4 - i) * 291500000) }] }, { format: { decimals: 1, compact: true }, sort: 'asc', reference: { value: 1000000000, label: 'Budget' } }, 'Bars where the names do not fit under columns.');
for (const id of ['stacked', 'stacked-patterns', 'donut', 'waterfall', 'calendar', 'bullet', 'scatter']) again(id);
add('spark', 'Sparkline', 'Sparkline (plain)', { categories: FERRY.months, series: [FERRY.ridership.series[0]] }, { format: whole, area: true });
add('pill', 'DeltaPill', 'Delta pill (plain)', { value: 90.6, previous: 94 }, {}, 'The arrow says down, the colour worse.');
for (const id of ['plain-line', 'plain-bars', 'plain-bars-grouped']) { const c = CASES.find((x) => x.id === id); CASES.push({ ...c, id: `${id}-dark`, title: `${c.title}, dark`, options: { ...c.options, theme: 'dark' } }); }
for (const id of ['stacked', 'donut', 'waterfall', 'calendar', 'bullet', 'scatter']) again(id, { theme: 'dark' }, `${CASES.find((x) => x.id === id).title}, dark`);
