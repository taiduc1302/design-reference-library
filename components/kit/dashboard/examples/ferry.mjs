/**
 * Fictional example domain for the dashboard kit: "Harbourline Ferry Network" operations.
 * Every name and number here is invented for this repository (no real operator, route or figure).
 * The same dataset feeds every kit item, the stress states used by scripts/qa_kit_dashboard.py and
 * examples/ferry-dashboard.html.
 */

import { EXAMPLE_TRACKER } from '../tracker.mjs';

// ---------------------------------------------------------------- dataset
export const FERRY = Object.freeze({
  network: 'Harbourline Ferry Network',
  season: 'Summer 2026',
  months: ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'],
  /** punctuality: % of sailings leaving within 5 min; ridership: thousand passengers a month;
   *  availability: % of scheduled vessel-days in service; emissions: kg CO2e per crossing. `prev` = a year earlier. */
  routes: [
    { id: 'kestrel', name: 'Kestrel Sound', punctuality: 92.4, ridership: 184.2, availability: 97.1, emissions: 412, prev: { punctuality: 89.1, ridership: 171.5, availability: 95.8, emissions: 436 } },
    { id: 'marrow', name: 'Marrow Point – Old Quay', punctuality: 94.8, ridership: 96.7, availability: 98.3, emissions: 268, prev: { punctuality: 93.9, ridership: 98.1, availability: 97.9, emissions: 281 } },
    { id: 'tidewater', name: 'Tidewater Loop', punctuality: 88.2, ridership: 141.9, availability: 93.4, emissions: 351, prev: { punctuality: 90.6, ridership: 133.0, availability: 95.1, emissions: 349 } },
    { id: 'skerries', name: 'North Skerries', punctuality: 81.5, ridership: 38.4, availability: 89.7, emissions: 598, prev: { punctuality: 86.3, ridership: 41.2, availability: 92.2, emissions: 571 } },
    { id: 'lantern', name: 'Lantern Bay Express', punctuality: 91.0, ridership: 122.6, availability: 96.0, emissions: 330, prev: { punctuality: 88.7, ridership: 109.4, availability: 94.4, emissions: 362 } },
    { id: 'saltmarsh', name: 'Saltmarsh Shuttle', punctuality: 95.6, ridership: 64.3, availability: 99.0, emissions: 122, prev: { punctuality: 95.1, ridership: 60.8, availability: 98.6, emissions: 187 } },
    { id: 'gullrock', name: 'Gull Rock', punctuality: 86.9, ridership: 27.5, availability: 91.8, emissions: 475, prev: { punctuality: 85.2, ridership: 29.9, availability: 90.3, emissions: 488 } },
    { id: 'circular', name: 'Harbour Circular', punctuality: 90.3, ridership: 210.8, availability: 95.2, emissions: 204, prev: { punctuality: 91.7, ridership: 198.6, availability: 96.4, emissions: 219 } },
    { id: 'outer', name: 'Outer Banks Night Service', punctuality: 80.9, ridership: 12.1, availability: 88.5, emissions: 640, prev: { punctuality: 83.4, ridership: 13.6, availability: 90.9, emissions: 633 } },
  ],
  /** Kestrel Sound, punctuality by month (%), Jul 2025 – Jun 2026. */
  kestrelPunctuality: [89.6, 88.9, 90.4, 91.2, 90.1, 87.8, 88.4, 90.9, 91.8, 92.9, 93.1, 92.4],
});

const avg = (key) => FERRY.routes.reduce((s, r) => s + r[key], 0) / FERRY.routes.length;
const f1 = (v) => (Math.round(v * 10) / 10).toFixed(1);
const signed = (v, unit = '') => `${v >= 0 ? '+' : '−'}${f1(Math.abs(v))}${unit}`;
export const NETWORK = Object.freeze({ punctuality: avg('punctuality'), ridership: avg('ridership'), availability: avg('availability'), emissions: avg('emissions') });
const K = FERRY.routes[0];

// ---------------------------------------------------------------- icons (custom path data, drawn for this example)
export const FERRY_ICONS = Object.freeze({
  clock: { paths: ['M12 22a10 10 0 1 0 0-20a10 10 0 0 0 0 20z', 'M12 6v6l4 2'] },
  ferry: { paths: ['M3 17l1.5 4h15L21 17z', 'M5 17v-5h14v5', 'M8 12V8h8v4', 'M12 8V4'] },
  riders: { paths: ['M17 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2', 'M10 11a4 4 0 1 0 0-8a4 4 0 0 0 0 8z', 'M21 21v-2a4 4 0 0 0-3-3.87'] },
  wrench: { paths: ['M14.7 6.3a4 4 0 0 0 5 5L12 19l-3 1 1-3 7.7-7.7', 'M5 19l3-3'] },
  funnel: { paths: ['M8 21h8', 'M10 21V11h4v10', 'M9 11l1-6h4l1 6', 'M12 5c0-2 3-1 3-3'] },
  medal: { paths: ['M12 15a6 6 0 1 0 0-12a6 6 0 0 0 0 12z', 'M8.5 13.5L7 22l5-3 5 3-1.5-8.5'] },
});

// ---------------------------------------------------------------- stat cards
const gap = K.punctuality - NETWORK.punctuality;
export const FERRY_STAT_CARDS = Object.freeze({
  punctuality: {
    id: 'punctuality', icon: FERRY_ICONS.clock, tone: 'accent',
    value: `${f1(K.punctuality)}%`, label: 'On-time departures',
    rows: [
      { label: 'Network avg', value: `${f1(NETWORK.punctuality)}%` },
      { label: 'Gap', value: signed(gap, ' pts'), emphasis: true, tone: { delta: gap, goodWhen: 'up' } },
    ],
    explanation: {
      title: 'Quick Guide',
      body: ['Share of sailings that left the berth ', { strong: 'within five minutes' }, ' of the timetable.'],
      notes: [{ term: 'Network avg', text: 'All nine routes, same period.' }, { term: 'Gap', text: 'This route minus the network average.' }],
    },
  },
  rank: {
    id: 'rank', icon: FERRY_ICONS.medal, tone: 'accent', value: '#3', label: 'Route rank',
    rows: [{ label: 'Rank context', value: 'out of 9 routes' }, { label: 'Tier', value: 'Top third', emphasis: true }],
    explanation: {
      title: 'Rank Insights',
      body: ['Routes ordered by on-time departures. A lower number means ', { strong: 'better punctuality' }, '.'],
      notes: [{ term: 'Tier', text: 'Top, middle or bottom third of the network.' }, { term: 'Context', text: 'Routes with sailings in the period.' }],
    },
  },
  strongest: {
    id: 'strongest', icon: FERRY_ICONS.wrench, tone: { delta: K.availability - NETWORK.availability, goodWhen: 'up' },
    value: 'Fleet availability', valueKind: 'text', label: 'Strongest measure',
    rows: [{ label: 'Value', value: `${f1(K.availability)}%` }, { label: 'Gap vs avg', value: signed(K.availability - NETWORK.availability, ' pts'), emphasis: true, tone: { delta: K.availability - NETWORK.availability, goodWhen: 'up' } }],
    explanation: { title: 'Fleet availability', body: 'Vessels on this route were in service on almost every scheduled day, well above the network.', footnote: 'Scheduled vessel-days in service, planned dry-dock excluded.' },
  },
  weakest: {
    id: 'weakest', icon: FERRY_ICONS.funnel, tone: { delta: K.emissions - NETWORK.emissions, goodWhen: 'down' },
    value: 'Emissions per crossing', valueKind: 'text', label: 'Weakest measure',
    rows: [{ label: 'Value', value: `${K.emissions} kg` }, { label: 'Gap vs avg', value: signed(K.emissions - NETWORK.emissions, ' kg'), emphasis: true, tone: { delta: K.emissions - NETWORK.emissions, goodWhen: 'down' } }],
    explanation: { title: 'Emissions per crossing', body: 'The long open-water leg keeps fuel use per crossing above the network average.', footnote: 'kg CO2e per crossing; lower is better.' },
  },
});

const LONG = 'Outer Banks Night Service (seasonal, weather permitting, reduced winter timetable)';
export const FERRY_STAT_CARD_STRESS = Object.freeze({
  noExplanation: { ...FERRY_STAT_CARDS.punctuality, explanation: undefined },
  longLabels: {
    id: 'long', icon: FERRY_ICONS.ferry, tone: 'accent', value: LONG, valueKind: 'text',
    label: 'Route with the largest year-on-year change in on-time departures across the whole network',
    rows: [{ label: 'Scheduled sailings in the reporting period', value: '1,284 of 1,310 operated' }, { label: 'Gap versus the network average', value: '−8.1 percentage points', emphasis: true, tone: 'bad' }],
    explanation: {
      title: 'How to read a very long explanation',
      body: ['Night sailings are exposed to fog and tidal restrictions at the outer berth, so punctuality swings more than on any daytime route. ', { strong: 'Compare like with like' }, ': use the same months of the previous year, not the previous quarter, before drawing a conclusion about the trend.'],
      notes: [{ term: 'Scheduled sailings', text: 'Timetabled departures, including those later cancelled for weather.' }, { term: 'Gap', text: 'Route value minus the network average for the same months.' }],
    },
  },
  missing: {
    id: 'missing', icon: FERRY_ICONS.riders, value: null, label: 'Passengers carried',
    rows: [{ label: 'Network avg', value: null }, { label: 'Gap', value: undefined, emphasis: true, tone: { delta: null } }],
    explanation: { title: 'No data yet', body: 'Ticket counts for this period have not been loaded.' },
  },
  negative: {
    id: 'negative', icon: FERRY_ICONS.clock, tone: { delta: -4.8, goodWhen: 'up' }, value: '81.5%', label: 'On-time departures',
    rows: [{ label: 'Year earlier', value: '86.3%' }, { label: 'Change', value: '−4.8 pts', emphasis: true, tone: { delta: -4.8, goodWhen: 'up' } }],
    explanation: { title: 'North Skerries', body: 'Punctuality fell after the spare vessel was withdrawn in the autumn.', footnote: 'Change against the same season a year earlier.' },
  },
  noRows: { id: 'norows', icon: 'trophy', value: '9', label: 'Routes in service', rows: [], explanation: { title: 'Routes', body: 'Routes with at least one sailing in the period.' } },
  fourRows: {
    id: 'fourrows', icon: FERRY_ICONS.ferry, value: '412 kg', label: 'Emissions per crossing',
    rows: [{ label: 'Network avg', value: '378 kg' }, { label: 'Year earlier', value: '436 kg' }, { label: 'Change', value: '−24 kg', emphasis: true, tone: { delta: -24, goodWhen: 'down' } }, { label: 'Target', value: '390 kg' }],
    explanation: { title: 'Emissions', body: 'kg CO2e per crossing; lower is better.' },
  },
});

// ---------------------------------------------------------------- headers
export const FERRY_PAGE_HEADERS = Object.freeze({
  base: { title: 'Network Overview', context: [{ label: 'Route', value: K.name }, { label: 'Metric', value: 'Punctuality', accent: true }, { label: 'Season', value: FERRY.season }] },
  long: {
    title: 'Harbourline Ferry Network — operations review for the summer timetable',
    context: [{ label: 'Route', value: LONG }, { label: 'Metric', value: 'Emissions per crossing', accent: true }, { label: 'Season', value: FERRY.season },
      { label: 'Vessels', value: '14 in service' }, { label: 'Updated', value: '30 June 2026' }, { label: 'Source', value: 'Operations log (fictional)' }],
  },
  titleOnly: { title: 'Fleet' },
  missing: { title: 'Ridership', context: [{ label: 'Route', value: null }, { label: 'Season', value: FERRY.season }] },
});

const change = K.punctuality - K.prev.punctuality;
export const FERRY_CHART_HEADERS = Object.freeze({
  base: {
    pill: { text: K.name },
    title: ['Punctuality is improving', { icon: 'trend-up', tone: 'good' }],
    headline: [{ text: signed(change, ' pts'), tone: 'good', keep: true }, ' ', { text: 'over 12 months', tone: 'muted', weight: 500 }],
    sub: ['Last month: ', { text: `${f1(K.punctuality)}%`, tone: 'strong', weight: 600 }, ' • 9 of 12 months above the network average'],
  },
  negative: {
    pill: { text: 'North Skerries', variant: 'gradient' },
    title: ['Punctuality is declining', { icon: 'trend-down', tone: 'bad' }],
    headline: [{ text: '−4.8 pts', tone: 'bad', keep: true }, ' ', { text: 'below last summer', tone: 'muted', weight: 500 }],
    sub: ['Cancellations: ', { text: '3.1%', tone: 'ink', weight: 600 }, ' • 2 of 12 months above the network average'],
  },
  long: {
    pill: { text: LONG },
    title: ['Emissions per crossing on the longest open-water route are rising faster than anywhere else', { icon: 'trend-up', tone: 'bad' }],
    headline: [{ text: '+7 kg CO2e', tone: 'bad', keep: true }, ' ', { text: 'per crossing against the same months of the previous year', tone: 'muted', weight: 500 }],
    sub: 'Night sailings only • weather-related diversions included • figures are fictional and for layout testing',
  },
  titleOnly: { title: 'Ridership by route' },
  reserved: {
    pill: { text: 'Harbour Circular' }, reserve: 250,
    title: ['Ridership ', { text: '(210.8k / month)', tone: 'accent', weight: 600 }],
    headline: [{ text: 'Current value:', tone: 'muted', weight: 500 }, ' ', { text: '210.8', tone: 'accent' }, { text: ' k', tone: 'muted', weight: 500, size: 'small' }],
    sub: 'Space at the right is reserved for a control laid over the header',
  },
});

// ---------------------------------------------------------------- controls
export const FERRY_TOGGLES = Object.freeze({
  three: { ariaLabel: 'Chart view', active: 'trend', options: [{ id: 'trend', label: 'Trend' }, { id: 'routes', label: 'Routes' }, { id: 'fleet', label: 'Fleet' }] },
  two: { ariaLabel: 'Direction', active: 'out', options: [{ id: 'out', label: 'Outbound' }, { id: 'back', label: 'Return' }] },
  six: { ariaLabel: 'Period', active: 'q2', options: ['Q1', 'Q2', 'Q3', 'Q4', 'Year to date', 'Rolling 12 months'].map((label, i) => ({ id: `q${i + 1}`, label })) },
});

const TILE_COLORS = [['#0D2238', '#1C5D7E'], ['#24364F', '#5D6E86'], ['#1F4A44', '#5E7F7A'], ['#3F4B5C', '#8796A3'], ['#2B3946', '#6D8296'], ['#41594F', '#86A39A'], ['#36404E', '#9A8E9A'], ['#0F2E49', '#4E6070']];
const TILE_LABELS = ['Punctuality', 'Ridership', 'Fleet availability', 'Emissions per crossing', 'Cancellations', 'Crew hours', 'Fuel use', 'Complaints'];
const tiles = (n, labels = TILE_LABELS) => labels.slice(0, n).map((label, i) => ({ id: `m${i}`, label, colors: TILE_COLORS[i] }));
export const FERRY_TILES = Object.freeze({
  four: { title: 'Select a Metric Below to Begin', subtitle: 'Choose a measure to explore how the network is running', active: 'm0', tiles: tiles(4) },
  two: { title: 'Direction', subtitle: 'Outbound or return sailings', active: 'm1', tiles: tiles(2, ['Outbound', 'Return']) },
  eight: { title: 'Select a Metric Below to Begin', subtitle: 'Eight measures share the same block in four columns', active: 'm5', tiles: tiles(8) },
  long: {
    title: 'Select one of the operational measures below to begin exploring the network', active: 'm2',
    subtitle: 'Choose from the measures below to explore how each route performed over the summer timetable, compared with the network average and with the same months of the previous year',
    tiles: tiles(4, ['On-time departures within five minutes', 'Passengers carried per month (thousands)', 'Scheduled vessel-days in service', 'Kilograms of CO2e per crossing']),
  },
  art: { title: 'Port placeholder scenes', subtitle: 'The repository art the port ships for its own tiles', active: 'a', tiles: [{ id: 'a', label: 'Skyline', art: 'skyline' }, { id: 'b', label: 'Transit', art: 'transit' }, { id: 'c', label: 'Park', art: 'park' }] },
});

// ---------------------------------------------------------------- filter panel
const SEASONS = [{ id: 'summer-2026', label: 'Summer 2026' }, { id: 'winter-2025', label: 'Winter 2025–26' }, { id: 'summer-2025', label: 'Summer 2025' }];
const routeOptions = FERRY.routes.map((r) => ({ id: r.id, label: r.name }));
/** The dashboard's filters as filter-panel input. `values` = { season, route: [ids] } as the panel reports them. */
export function ferryFilter(values = {}) {
  return {
    title: 'Filters',
    subtitle: ['Choose routes and a season', 'to narrow every figure on the page'],
    groups: [
      { id: 'season', label: 'Season', hint: 'Timetable periods since 2025', options: SEASONS, value: values.season ?? null, none: { option: 'All seasons', summary: 'All seasons' } },
      { id: 'route', label: 'Routes', type: 'multiple', hint: 'Leave empty for the whole network', options: routeOptions, value: values.route ?? [], none: { summary: 'All routes' } },
    ],
    footnote: { label: 'Last refreshed', value: '30/06/2026' },
  };
}
export const FERRY_FILTERS = Object.freeze({
  base: ferryFilter({ season: 'summer-2026', route: ['kestrel', 'tidewater'] }),
  withApply: { ...ferryFilter({ route: ['skerries', 'outer', 'gullrock'] }), actions: { clear: 'Reset', apply: 'Apply filters', close: 'Close filters' } },
  singleOnly: {
    title: 'Period', groups: [
      { id: 'season', label: 'Season', options: SEASONS, value: 'winter-2025', none: { option: false } },
      { id: 'direction', label: 'Direction', options: [{ id: 'out', label: 'Outbound' }, { id: 'back', label: 'Return' }] },
    ], summary: false, actions: { clear: false },
  },
  long: {
    title: 'Filters and settings for the operations review of the summer timetable',
    subtitle: 'Choose from the groups below to narrow every figure on the page to the routes, vessels and timetable periods you want to compare',
    groups: [
      { id: 'route', label: 'Routes operated under the public service contract', type: 'multiple', hint: 'Night services run on the outer routes only, weather permitting', value: [routeOptions[8].id],
        options: [...routeOptions.slice(0, 8), { id: 'outer', label: LONG }] },
      { id: 'vessel', label: 'Vessel class', hint: 'Double-ended ferries, catamarans and the reserve fleet', value: 'cat', none: { option: 'Every class in service during the period', summary: 'Every class' },
        options: [{ id: 'de', label: 'Double-ended vehicle ferry (240 passengers, 60 cars)' }, { id: 'cat', label: 'Passenger catamaran' }, { id: 'res', label: 'Reserve fleet' }] },
      { id: 'season', label: 'Season', options: SEASONS, color: '#7FD1AE' },
    ],
    summary: { label: 'Filters in effect on this page', many: '{count} routes' }, footnote: { label: 'Operations log, fictional', value: null },
    actions: { apply: 'Apply' },
  },
});

// ---------------------------------------------------------------- notification panel
const NOTICES = [
  { tone: 'critical', label: 'Disruption', meta: 'Today', title: 'North Skerries suspended', body: ['Swell above ', { value: '2.5 m' }, ' at the outer berth. Next review at 14:00.'] },
  { tone: 'warning', label: 'Punctuality', meta: 'June', title: 'Tidewater Loop is slipping', body: ['On-time departures fell ', { value: '2.4 pts' }, ' against last summer.'] },
  { tone: 'info', icon: 'trend', label: 'Ridership', meta: 'June', title: 'Lantern Bay Express up', body: ['Passengers rose ', { value: '12 %' }, ' after the evening sailings were added.'] },
];
export const FERRY_NOTICES = Object.freeze({
  base: {
    title: 'Service notices', subtitle: `${FERRY.network.split(' ')[0]} • ${FERRY.season}`, badge: { text: '3 notices', tone: 'critical' }, items: NOTICES,
    footer: { label: 'Tip', title: 'Reading these notices', body: ['Open ', { strong: 'Filters' }, ' to see the notices of one route. ', { value: 'Figures are fictional.' }] },
  },
  titlesOnly: { title: 'Notices', items: [{ title: 'Gull Rock: timetable change on 1 July' }, { tone: 'warning', title: 'Old Quay ramp closed for inspection' }] },
  six: {
    title: 'Service notices', subtitle: 'All routes', badge: '6 notices',
    items: [...NOTICES, { tone: 'warning', icon: { paths: ['M3 17l1.5 4h15L21 17z', 'M5 17v-5h14v5'] }, label: 'Fleet', meta: 'This week', title: 'Reserve vessel in dry dock', body: 'No spare vessel until the 14th.' },
      { tone: 'info', label: 'Emissions', meta: 'June', title: 'Saltmarsh Shuttle on shore power', body: ['Emissions per crossing down ', { value: '65 kg' }, '.'] },
      { tone: 'critical', label: 'Safety', meta: 'Yesterday', title: 'Fog procedure in force at the outer banks', body: 'Night sailings run at reduced speed.' }],
    footer: { title: 'Six notices scroll inside the panel' },
  },
  long: {
    title: 'Service notices and operational alerts for the summer timetable', subtitle: LONG, badge: { text: '12 open notices across the network' },
    items: [{ tone: 'critical', label: 'Disruption on the longest open-water route', meta: 'Since Monday 29 June', title: `${LONG}: suspended until further notice`, body: ['The outer berth is closed while the fendering is replaced; passengers are carried by the ', { strong: 'Harbour Circular' }, ' with a connecting coach. Expected delay ', { value: 'between 35 and 50 minutes', tone: 'warning' }, '.'] }],
    footer: { label: 'How to read a very long closing card', title: 'Notices are listed by severity, then by date', body: 'A notice stays in the list until the operations desk closes it.' },
  },
  empty: { title: 'Service notices', subtitle: 'All routes', items: [], empty: 'No notices for the routes you chose.' },
});

// ---------------------------------------------------------------- insight panel
export const FERRY_INSIGHTS = Object.freeze({
  base: {
    title: `${K.name} runs ahead of the network`,
    body: ['On-time departures reached ', { value: `${f1(K.punctuality)} %` }, ', ', { value: `${f1(Math.abs(gap))} points above`, tone: 'good' }, ' the network average, while ', { value: 'emissions per crossing' }, ` (${K.emissions} kg) stay the weak point. `, { strong: '3 of 4 measures' }, ' beat the average.'],
    explanation: 'Each measure is compared with the mean of the nine routes for the same months.',
  },
  adverse: { tone: 'bad', title: 'North Skerries is falling behind', body: ['Punctuality dropped ', { value: '4.8 points', tone: 'bad' }, ' after the spare vessel was withdrawn. ', { strong: '1 of 4 measures' }, ' beats the average.'] },
  good: { tone: 'good', title: 'Saltmarsh Shuttle on shore power', body: ['Emissions per crossing fell to ', { value: '122 kg', tone: 'good' }, ', the lowest of the network.'], explanation: ['Shore power since ', { strong: 'March 2026' }, '.'] },
  plain: { title: 'Nine routes in service', body: 'No route was withdrawn during the period.' },
  long: {
    title: `${LONG}: the largest year-on-year change in on-time departures across the whole network`,
    body: ['Night sailings are exposed to fog and tidal restrictions at the outer berth, so punctuality swings more than on any daytime route: ', { value: 'between 71.2 % and 93.8 % from one month to the next', tone: 'bad' }, '. ', { strong: 'Compare like with like' }, ': use the same months of the previous year, not the previous quarter, before drawing a conclusion about the trend.'],
    explanation: 'Scheduled sailings include those later cancelled for weather; a cancelled sailing counts as late.',
  },
});

// ---------------------------------------------------------------- data table
const VESSELS = ['Double-ended', 'Catamaran', 'Double-ended', 'Catamaran', 'Catamaran', 'Electric shuttle', 'Catamaran', 'Double-ended', 'Catamaran'];
const routeRows = FERRY.routes.map((r, i) => ({
  id: r.id, route: r.name, punctuality: r.punctuality, change: Math.round((r.punctuality - r.prev.punctuality) * 10) / 10, riders: Math.round(r.ridership * 1000),
  availability: r.availability, emissions: r.emissions, emissionsChange: r.emissions - r.prev.emissions, vessel: VESSELS[i],
  sailings: 310 + ((i * 137) % 190), cancelled: (i * 7) % 11, crew: 12 + ((i * 5) % 9), fuel: Math.round(r.emissions * 0.37 * 10) / 10,
}));
const ROUTE_COLUMNS = [
  { key: 'route', label: 'Route' },
  { key: 'punctuality', label: 'On time', format: { decimals: 1, suffix: ' %' } },
  { key: 'change', label: 'Change', format: { decimals: 1, signed: true, suffix: ' pts' }, tone: { goodWhen: 'up' } },
  { key: 'riders', label: 'Passengers', format: { decimals: 0 } },
  { key: 'vessel', label: 'Vessel class', sortable: false },
];
export const FERRY_TABLES = Object.freeze({
  base: { caption: `Routes, ${FERRY.season.toLowerCase()}`, columns: ROUTE_COLUMNS, rows: routeRows, state: { sort: { key: 'punctuality', dir: 'desc' }, pageSize: 5, selected: ['kestrel', 'saltmarsh'] }, features: { selection: true } },
  wide: {
    caption: 'Every measure by route', rows: routeRows, state: { pageSize: 6 },
    columns: [...ROUTE_COLUMNS.slice(0, 4), { key: 'availability', label: 'Fleet availability', format: { decimals: 1, suffix: ' %' } }, { key: 'emissions', label: 'Emissions per crossing', format: { suffix: ' kg' } },
      { key: 'emissionsChange', label: 'Emissions change', format: { signed: true, suffix: ' kg' }, tone: { goodWhen: 'down' } }, { key: 'sailings', label: 'Sailings', format: {} }, { key: 'cancelled', label: 'Cancelled', format: {} },
      { key: 'crew', label: 'Crew', format: {}, align: 'center' }, { key: 'fuel', label: 'Fuel per crossing', format: { decimals: 1, suffix: ' l', decimal: ',', group: ' ' } }, ROUTE_COLUMNS[4]],
  },
  plain: { caption: 'Top three by passengers', columns: ROUTE_COLUMNS.slice(0, 4), rows: [...routeRows].sort((a, b) => b.riders - a.riders).slice(0, 3), features: { filter: false, pagination: false, stickyFirst: false } },
  missingAndLong: {
    caption: 'Routes with long names and gaps in the data, as a stress test for wrapping and for missing values',
    columns: [{ key: 'route', label: 'Route operated under the public service contract' }, { key: 'punctuality', label: 'On-time departures within five minutes', format: { decimals: 1, suffix: ' %' } }, { key: 'note', label: 'Note', sortable: false }],
    rows: [{ route: LONG, punctuality: 80.9, note: 'Night sailings run on the outer routes only, weather permitting' }, { route: 'Gull Rock', punctuality: null, note: null }, { route: 'Saltmarsh Shuttle', punctuality: 95.6 }],
    features: { selection: true },
  },
  noMatch: { caption: 'Routes', columns: ROUTE_COLUMNS, rows: routeRows, state: { filter: 'hovercraft' } },
  empty: { caption: 'Cancelled sailings today', columns: ROUTE_COLUMNS, rows: [], empty: { title: 'No cancellations', text: 'Every sailing of today has left or is on time.' } },
});

// ---------------------------------------------------------------- blocks: bar list, status dot, tracker, progress ring, timeline, empty state, skeleton
const byRiders = FERRY.routes.map((r) => ({ label: r.name, value: Math.round(r.ridership * 1000) }));
export const FERRY_BAR_LISTS = Object.freeze({
  base: { title: 'Passengers by route', nameLabel: 'Route', valueLabel: 'June 2026', items: byRiders },
  topThree: { title: 'Largest routes', limit: 3, items: byRiders.map((r) => ({ ...r, href: '#routes' })), more: '{count} smaller routes not shown' },
  againstGoal: { title: 'On-time departures', valueLabel: 'Share', max: 100, sort: 'asc', format: { decimals: 1, suffix: ' %' }, items: FERRY.routes.slice(0, 5).map((r) => ({ label: r.name, value: r.punctuality, tone: r.punctuality < 85 ? 'bad' : r.punctuality < 90 ? 'warning' : 'good', note: r.punctuality < 85 ? 'Below the contract level' : undefined })) },
  long: { title: 'Reasons for cancelled sailings on the longest open-water route during the summer timetable', nameLabel: 'Reason given by the operations desk', valueLabel: 'Sailings', items: [{ label: LONG, value: 12, note: 'Weather-related cancellations include those announced on the day before' }, { label: 'Vessel', value: 1, display: '1 (withdrawn for inspection)' }, { label: 'Crew', value: 0 }, { label: 'Not yet assigned', value: null }] },
  empty: { title: 'Cancelled sailings today', items: [], empty: 'Every sailing of today has left or is on time.' },
});
export const FERRY_STATUSES = Object.freeze({
  list: { title: 'Service status', items: [{ tone: 'good', label: K.name, detail: 'In service', pulse: true }, { tone: 'warning', label: 'Tidewater Loop', detail: 'Delays of 10 to 15 minutes' }, { tone: 'bad', label: 'North Skerries', detail: 'Suspended' }, { tone: 'accent', label: 'Lantern Bay Express', detail: 'Extra evening sailing' }, { tone: 'neutral', label: 'Outer Banks Night Service', detail: 'Not running today' }] },
  single: { tone: 'good', label: 'In service' },
  marksOnly: { title: 'Vessels', items: [{ tone: 'good', label: 'Vessel 1: in service', hideLabel: true }, { tone: 'good', label: 'Vessel 2: in service', hideLabel: true }, { tone: 'bad', label: 'Vessel 3: withdrawn', hideLabel: true }] },
  long: { title: 'Long wording', items: [{ tone: 'warning', label: LONG, detail: 'Runs only when the swell at the outer berth is below 1.5 metres, decided at 17:00 each day' }] },
});
const SEASON = Array.from({ length: 90 }, (_, i) => { const day = new Date(Date.UTC(2026, 3, 1 + i)); const tone = i % 41 === 17 ? 'bad' : i % 23 === 9 ? 'warning' : i % 30 === 3 ? 'neutral' : i === 88 ? 'accent' : 'good'; return { label: `${day.getUTCDate()} ${['April', 'May', 'June'][day.getUTCMonth() - 3]}`, tone, ...(tone === 'bad' ? { detail: 'east wind above 17 m/s' } : {}) }; });
export const FERRY_TRACKERS = Object.freeze({
  base: EXAMPLE_TRACKER,
  season: { title: `${K.name}, the last 90 days`, words: { good: 'In service', warning: 'Delays', bad: 'Suspended', accent: 'Extra sailings', neutral: 'No service planned' }, items: SEASON },
  few: { title: 'Trial runs', words: { good: 'Passed', bad: 'Failed' }, from: 'First', to: 'Third', items: [{ label: 'Run 1', tone: 'bad', detail: 'ramp sensor' }, { label: 'Run 2', tone: 'good' }, { label: 'Run 3', tone: 'good' }] },
  one: { title: 'Inspection', words: { neutral: 'Not done yet' }, items: [{ label: '12 June', tone: 'neutral' }] },
  long: { title: LONG, display: '8 of 14 days as in the timetable', words: { good: 'Every sailing as in the published timetable', warning: 'At least one sailing left more than fifteen minutes late' }, notes: 'What happened on these {count} days', items: Array.from({ length: 14 }, (_, i) => ({ label: `Day ${i + 1} of the open-water trial`, tone: i % 7 < 4 ? 'good' : 'warning', detail: i % 7 < 4 ? undefined : LONG })) },
});
export const FERRY_RINGS = Object.freeze({
  base: { label: 'On-time departures', value: K.punctuality, decimals: 1, target: 95, caption: `${K.name}, June 2026` },
  quarter: { label: 'Timetable changes agreed', value: 6, max: 24, display: '6 of 24', tone: 'neutral' },
  over: { label: 'Seats sold', value: 1240, max: 1000, tone: 'warning', caption: 'Two extra sailings were added' },
  almost: { label: 'Vessel-days in service', value: 99.7, tone: 'good', layout: 'row', caption: 'Rounded down: one day was lost' },
  zero: { label: 'Shore power installed', value: 0, tone: 'bad', target: 50, targetLabel: 'Planned' },
  missing: { label: 'Fuel saved', value: null, caption: 'No figure for this month yet' },
  long: { label: 'Scheduled vessel-days in service, planned dry-dock days excluded', value: 93.4, layout: 'row', caption: LONG },
});
export const FERRY_TIMELINES = Object.freeze({
  base: { title: 'North Skerries, 29 June', items: [{ time: '05:40', datetime: '2026-06-29T05:40', title: 'Swell warning for the outer berth', tone: 'warning' }, { time: '06:10', datetime: '2026-06-29T06:10', title: 'First sailing cancelled', body: ['Passengers were carried by the ', { strong: 'Harbour Circular' }, '.'], tone: 'bad' }, { time: '14:00', datetime: '2026-06-29T14:00', title: 'Review of the berth', body: 'The crew measures the swell again.', tone: 'accent', current: true }, { time: '18:30', datetime: '2026-06-29T18:30', title: 'Evening sailing, if the swell drops' }] },
  byDay: { title: 'Notices of the week', items: [{ group: 'Monday 29 June', time: '05:40', title: 'North Skerries suspended', tone: 'bad', href: '#notices' }, { group: 'Monday 29 June', time: '16:00', title: 'Two extra sailings on the Harbour Circular' }, { group: 'Wednesday 1 July', time: '06:00', title: 'New timetable for Gull Rock', tone: 'good' }] },
  long: { title: LONG, items: [{ time: 'Second week of the summer timetable', title: 'The outer berth is closed while the fendering is replaced and passengers are carried by the Harbour Circular', body: 'Night sailings are exposed to fog and tidal restrictions, so punctuality swings more than on any daytime route.', tone: 'warning', current: true }, { time: 'Later', title: 'Reopening' }] },
  empty: { title: 'Notices today', items: [], empty: 'No notices today.' },
});
export const FERRY_EMPTY_STATES = Object.freeze({
  search: { kind: 'search', title: 'No sailings match these filters', text: 'Choose another route or a longer period.', actions: [{ id: 'clear', label: 'Clear filters' }, { id: 'all', label: 'Show all routes' }] },
  empty: { title: 'No routes yet', text: 'Add the first route to see its punctuality here.', actions: [{ id: 'add', label: 'Add a route' }] },
  error: { kind: 'error', title: 'The timetable could not be loaded', text: 'The figures on this page are from 06:00.', actions: [{ id: 'retry', label: 'Try again' }, { id: 'status', label: 'Service status', href: '#status' }] },
  titleOnly: { title: 'No cancellations', icon: false },
  long: { title: `No figures for the ${LONG}`, text: 'This route runs only when the swell at the outer berth is below 1.5 metres; the operations desk decides at 17:00 each day and enters the figures on the next morning.', actions: [{ id: 'other', label: 'Show the figures of the previous summer timetable' }] },
});
/** For each kit item: its skeleton for the input the item gets a moment later (the QA script compares the two sizes). */
export const FERRY_SKELETONS = Object.freeze({
  'stat-card': FERRY_STAT_CARDS.punctuality, 'page-header': FERRY_PAGE_HEADERS.base, 'chart-header': FERRY_CHART_HEADERS.base, toggle: FERRY_TOGGLES.three, 'tile-slicer': FERRY_TILES.four,
  'filter-panel': FERRY_FILTERS.base, 'notification-panel': FERRY_NOTICES.base, 'insight-panel': FERRY_INSIGHTS.base, 'data-table': FERRY_TABLES.base,
  'bar-list': FERRY_BAR_LISTS.base, 'status-dot': FERRY_STATUSES.list, tracker: FERRY_TRACKERS.base, 'progress-ring': FERRY_RINGS.base, timeline: FERRY_TIMELINES.base, 'empty-state': FERRY_EMPTY_STATES.search,
});

// ---------------------------------------------------------------- every colour role (shown with ?contrast=aa only)
/** Inputs that put every tone in every place it can stand: what `contrast: 'aa'` promises is measured on them. */
export const FERRY_TONES = Object.freeze({
  'stat-card': { icon: 'trophy', tone: 'bad', value: '81.5%', label: 'On-time departures', rows: [{ label: 'Good', value: '+1.2', tone: 'good' }, { label: 'Bad', value: '−4.8', tone: 'bad' }, { label: 'Accent', value: '7 of 9', emphasis: true }, { label: 'Plain', value: '89.1%' }], explanation: { title: 'North Skerries', body: ['Down ', { strong: '4.8 points' }, '.'], notes: [{ term: 'Gap', text: 'Against last summer.' }], footnote: 'Five-minute rule.' } },
  'chart-header': { pill: { text: 'Every tone', variant: 'gradient' }, title: ['accent', 'good', 'bad', 'muted', 'strong', 'ink'].map((tone) => ({ text: `${tone} `, tone })), sub: ['accent', 'good', 'bad', 'muted', 'strong', 'ink'].map((tone) => ({ text: `${tone} `, tone })) },
  'insight-panel': { title: 'Every tone', body: ['accent', 'good', 'bad'].map((tone) => ({ value: `${tone} `, tone })), explanation: ['accent', 'good', 'bad'].map((tone) => ({ value: `${tone} `, tone })) },
  'notification-panel': {
    title: 'Every tone', subtitle: 'All routes', badge: { text: 'accent', tone: 'accent' },
    items: ['critical', 'warning', 'info'].map((tone) => ({ tone, label: tone, meta: 'June', title: tone, body: ['critical', 'warning', 'info', 'accent'].map((t) => ({ value: `${t} `, tone: t })) })),
    footer: { label: 'Closing card', title: 'Every tone', body: ['critical', 'warning', 'info', 'accent'].map((t) => ({ value: `${t} `, tone: t })) },
  },
  'tile-slicer': { title: 'Light pictures', subtitle: 'White wording needs a plate here', active: 'b', tiles: [{ id: 'a', label: 'White', colors: ['#FFFFFF', '#FFFFFF'] }, { id: 'b', label: 'White, chosen', colors: ['#FFFFFF', '#FFFFFF'] }, { id: 'c', label: 'Mist', colors: ['#EAF2FB', '#C9D2DA'] }, { id: 'd', label: 'Sand', colors: ['#F6E7C8', '#E9D3A2'] }] },
});

// ---------------------------------------------------------------- report shell (the dashboard page)
/** A neutral placeholder where a chart from components/kit/charts (or any chart markup) goes. */
export function chartSlot(label, w, h) {
  const safe = String(label).replace(/[&<>"']/g, '');
  return `<svg viewBox='0 0 ${w} ${h}' width='${w}' height='${h}' role='img' aria-label='Chart slot: ${safe}' style='display:block;max-width:100%;height:auto'>` +
    `<rect x='8' y='8' width='${w - 16}' height='${h - 16}' rx='10' fill='#F7F7F9' stroke='#C8C6C4' stroke-dasharray='5 5'/>` +
    `<text x='${w / 2}' y='${h / 2 - 4}' text-anchor='middle' font-family='Segoe UI, system-ui, sans-serif' font-size='13' font-weight='600' fill='#605E5C'>${safe}</text>` +
    `<text x='${w / 2}' y='${h / 2 + 14}' text-anchor='middle' font-family='Segoe UI, system-ui, sans-serif' font-size='11' fill='#605E5C'>chart slot — pass chart HTML/SVG here</text></svg>`;
}

const filterWording = (v) => { const n = v.route?.length ?? 0; return n === 0 ? 'All routes' : n === 1 ? FERRY.routes.find((r) => r.id === v.route[0]).name : `${n} routes`; };

export const FERRY_PAGES = Object.freeze([
  { id: 'overview', label: 'Overview', icon: 'home' },
  { id: 'routes', label: 'Routes', icon: { paths: ['M4 19c4-10 12-2 16-14', 'M4 19a2 2 0 1 0 0-.01z', 'M20 5a2 2 0 1 0 0-.01z'] } },
  { id: 'fleet', label: 'Fleet', icon: 'building' },
  { id: 'ridership', label: 'Ridership', icon: 'document' },
  { id: 'emissions', label: 'Emissions', icon: 'clock' },
  { id: 'notices', label: 'Service notices', icon: 'trophy' },
]);
const EXTRA_PAGES = [{ id: 'crew', label: 'Crew rosters' }, { id: 'long', label: 'Terminal and berth maintenance programme', icon: 'dot' }];

/**
 * The Overview page as report-shell input.
 * `state`: { page?, metric?: tile id, view?: toggle id, pages?: number of nav pages (1–8), actions?: 0–3,
 *            height?: canvas height, longNames?: boolean, panel?: 'filter' | 'notifications', filters?: { season, route } }.
 */
export function ferryDashboard(state = {}) {
  const view = state.view ?? 'trend';
  const metric = state.metric ?? 'm0';
  const count = state.pages ?? FERRY_PAGES.length;
  const pages = [...FERRY_PAGES, ...EXTRA_PAGES].slice(0, count);
  const actions = [
    { id: 'filter', label: 'Filters: choose a route or season', icon: 'filter', popup: true, expanded: state.panel === 'filter' },
    { id: 'notifications', label: 'Service notices', icon: 'bell', popup: true, expanded: state.panel === 'notifications' },
    { id: 'export', label: 'Export this page', icon: { paths: ['M12 3v12', 'M7 10l5 5 5-5', 'M4 21h16'] } },
  ].slice(0, state.actions ?? 2);
  const cards = FERRY_STAT_CARDS;
  const card = (key, x) => ({ id: `card-${key}`, x, y: 114.44, w: 222, h: 173, item: { type: 'stat-card', input: state.longNames && key === 'punctuality' ? FERRY_STAT_CARD_STRESS.longLabels : cards[key] } });
  const header = view === 'trend' ? FERRY_CHART_HEADERS.base : view === 'routes' ? FERRY_CHART_HEADERS.reserved : FERRY_CHART_HEADERS.negative;
  const chartLabel = { trend: 'Punctuality by month, route vs network', routes: 'Punctuality by route', fleet: 'Vessel availability by route' }[view];
  return {
    page: state.page ?? 'overview',
    canvas: state.height ? { height: state.height } : undefined,
    brand: { lines: ['HARBOUR-', 'LINE FERRY', 'NETWORK'], monogram: 'HF' },
    nav: { title: 'Choose a Page', pages },
    support: { label: 'SUPPORT', action: { id: 'guide', label: 'Guide' } },
    header: state.longNames ? FERRY_PAGE_HEADERS.long : (state.filters ? { ...FERRY_PAGE_HEADERS.base, context: [{ label: 'Routes', value: filterWording(state.filters) }, ...FERRY_PAGE_HEADERS.base.context.slice(1, 2), { label: 'Season', value: SEASONS.find((s) => s.id === state.filters.season)?.label ?? 'All seasons' }] } : FERRY_PAGE_HEADERS.base),
    actions,
    overlay: state.panel === 'filter' ? { item: { type: 'filter-panel', input: ferryFilter(state.filters) } }
      : state.panel === 'notifications' ? { item: { type: 'notification-panel', input: FERRY_NOTICES.base } } : undefined,
    frames: [
      { x: 236, y: 110, w: 234, h: 182 }, { x: 491, y: 110, w: 234, h: 182 }, { x: 746, y: 110, w: 234, h: 182 }, { x: 1001, y: 110, w: 234, h: 182 },
      { x: 236, y: 315, w: 401, h: 369 }, { x: 656, y: 315, w: 584, h: 369 },
    ],
    visuals: [
      card('punctuality', 243), card('rank', 498.15), card('strongest', 751.85), card('weakest', 1005.56),
      { id: 'metric', x: 254, y: 326, w: 369, h: 345, item: { type: 'tile-slicer', input: { ...(state.longNames ? FERRY_TILES.long : FERRY_TILES.four), active: state.longNames ? 'm2' : metric } } },
      { id: 'view', x: 996, y: 336, w: 220, h: 25, z: 12000, item: { type: 'toggle', input: { ...FERRY_TOGGLES.three, active: view } } },
      { pane: view, visuals: [
        { id: 'chart-header', x: 689, y: 328, w: 541, h: 128, item: { type: 'chart-header', input: { ...header, reserve: 250 } } },
        { id: 'chart', x: 669, y: 446, w: 560, h: 225, html: chartSlot(chartLabel, 560, 225), stack: { height: 'auto' } },
      ] },
    ],
  };
}
