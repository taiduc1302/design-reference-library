/**
 * Equivalence cases for scripts/qa_kit_dashboard.py and components/tests/kit-dashboard.test.mjs.
 *
 * Each case renders the SOURCE REPORT'S content twice: `port(state)` with the fidelity port's own function in
 * the port's reference container, and `kit(state)` through the kit's generic API (plain JSON built by the
 * presets). The QA script screenshots both at the port's reference size and requires 0.00 % differing pixels;
 * the port side loads only the port's stylesheets, the kit side only the kit's.
 */
import * as H from '../../../fidelity/city-dashboard/city-page-html.mjs';
import { computeExecutiveModel, renderExecutiveSummary } from '../../../fidelity/city-dashboard/city-dashboard.mjs';
import { BASE, REPLICA, STATES } from '../../../fidelity/city-dashboard/fixtures.mjs';
import * as P from '../presets/city.mjs';
import { renderStatCard, statCardBody } from '../stat-card.mjs';
import { renderPageHeader, pageHeaderBody, renderChartHeader, chartHeaderBody } from '../page-header.mjs';
import { renderReportShell } from '../report-shell.mjs';
import { renderPanel } from '../../../fidelity/city-dashboard/city-report.mjs';
import { renderFilterPanel as portFilterMeasure } from '../../../fidelity/city-dashboard/city-report-html.mjs';
import { filterPanelValues } from '../../../fidelity/city-dashboard/city-report-data.mjs';
import { renderFilterOverlay, filterPanelBody } from '../filter-panel.mjs';
import * as N from '../../../fidelity/city-notifications-panel/city-notifications-panel.mjs';
import { INSIGHTS_STATES, COMPLETE_STATES, PAGE2_STATES } from '../../../fidelity/city-notifications-panel/fixtures.mjs';
import { contextScores } from '../../../fidelity/city-dashboard/city-report-data.mjs';
import { renderNotificationPanel, notificationPanelBody, renderNotificationOverlay } from '../notification-panel.mjs';
import { renderPerformanceInsight } from '../../../fidelity/city-performance-insight/city-performance-insight.mjs';
import { BASE_INSIGHT, INSIGHT_STATES } from '../../../fidelity/city-performance-insight/fixtures.mjs';
import { renderInsightPanel, insightPanelBody } from '../insight-panel.mjs';
import { renderDataTable } from '../data-table.mjs';
import { renderKitItem } from '../items.mjs';
import { FERRY_TABLES, FERRY_BAR_LISTS, FERRY_STATUSES, FERRY_TRACKERS, FERRY_RINGS, FERRY_TIMELINES, FERRY_EMPTY_STATES } from '../examples/ferry.mjs';

const CITY_CSS = ['/components/fidelity/city-dashboard/city-dashboard.css', '/components/fidelity/city-dashboard/city-report.css'];
const KIT_CSS = ['/components/kit/dashboard/kit-dashboard.css'];
export const CITY_FIXTURES = { base: BASE, replica: REPLICA, ...STATES };
const CITY_STATES = ['base', 'housing', 'emissions', 'allCities', 'longLabels', 'sparse'];
const model = (state) => { const v = CITY_FIXTURES[state]; return computeExecutiveModel(v.data, v); };

/** The port's reference container, as in scripts/qa_fidelity_city_dashboard.py. */
const cityVisual = (key, [w, h], html, card = false) =>
  `<div class='cty' style='position:relative;width:1280px;height:720px'><div class='cty-v' data-visual='${key}' style='--x:0;--y:0;--w:${w};--h:${h}'>${card ? `<div class='cty-card' tabindex='0'>${html}</div>` : html}</div></div>`;
// A neutral host of the reference width (a custom element, so host-page rules for `div` cannot resize it).
const at = (w, html) => `<kit-host style='display:block;width:${w}px'>${html}</kit-host>`;
const O = P.CITY_OPTIONS;
// The ranking table draws its sparklines for 1.5 s (SVG animation, also under reduced motion): wait for the end state.
const RANKING_DRAWN = { ranking: 2000 };

function statCase(key, portFn, kitInput) {
  const size = [222, 173];
  return {
    item: 'stat-card', size, states: CITY_STATES, portCss: CITY_CSS, kitCss: KIT_CSS, disclose: '.cty-card',
    port: (s) => cityVisual(key, size, portFn(model(s).summary), true),
    kit: (s) => at(size[0], renderStatCard(kitInput(model(s).summary), O)),
    portBody: (s) => portFn(model(s).summary),
    kitBody: (s) => statCardBody(kitInput(model(s).summary), O),
  };
}

function headerCase(key, size, portFn, kitInput) {
  return {
    item: 'chart-header', size, states: CITY_STATES, portCss: CITY_CSS, kitCss: KIT_CSS, settle: 1000, motion: 'no-preference',
    port: (s) => { const m = model(s); return cityVisual(key, size, portFn(m)); },
    kit: (s) => at(size[0], renderChartHeader(kitInput(model(s)), O)),
    portBody: (s) => portFn(model(s)),
    kitBody: (s) => chartHeaderBody(kitInput(model(s)), O),
  };
}

const pageHeaderArgs = (s, title) => { const m = model(s); return { title, city: m.ctx.city, metricOrder: m.ctx.metricOrder, year: m.ctx.year }; };

/** A page-sized canvas for a pane laid over the report (the dim covers it; the page itself is not drawn). */
const canvas = (cls, html) => `<div class='${cls}' style='position:relative;width:1280px;height:720px'>${html}</div>`;
const filterState = (s) => ({ data: CITY_FIXTURES[s].data, city: CITY_FIXTURES[s].city ?? null, year: CITY_FIXTURES[s].year ?? null });
/**
 * The filter measure for string comparison: without the controls the kit puts into it and without the
 * attributes that only behaviour and assistive technology read. One declared difference in the root box:
 * the author's is 700 px high and clips; the kit's is at least 700 px and grows (kit-panels.css clips it
 * sideways), so that a panel with more groups scrolls in its frame instead of losing its end.
 */
export const filterMeasureOnly = (html) => html
  .replace(/<label class='cty-slicer[^>]*>.*?<\/label>/g, '')
  .replace(/ (id|class|role|aria-[a-z]+|data-[a-z-]+)='[^']*'/g, '')
  .replace('min-height:700px', 'height:700px')
  .replace('overflow:hidden!important;', '');

const NOTES_CSS = ['/components/fidelity/city-notifications-panel/city-notifications-panel.css'];
/** One of the port's three notification measures against the kit's panel fed by the preset. */
function notesCase(compute, fixtures) {
  const states = Object.keys(fixtures).filter((s) => compute(fixtures[s]).empty === undefined);
  const view = (s) => compute(fixtures[s]);
  return {
    item: 'notification-panel', size: [280, 720], states, portCss: NOTES_CSS, kitCss: KIT_CSS,
    port: (s) => at(280, N.renderNotificationsPanel(view(s), { idPrefix: 'eq' })),
    kit: (s) => at(280, renderNotificationPanel(P.cityNotifications(view(s)), { idPrefix: 'eq' })),
    portBody: (s) => N.renderNotificationsPanel(view(s), { idPrefix: 'eq' }),
    kitBody: (s) => notificationPanelBody(P.cityNotifications(view(s)), { idPrefix: 'eq' }),
  };
}
/** The view the port's report computes for its Performance page (renderPanel → renderPage2Notifications). */
const page2View = (s) => { const { data, city, year } = filterState(s); return N.computePage2NotificationsModel({ city, year, current: contextScores(data, { city, year }), previous: contextScores(data, { city, year: year - 1 }) }); };

const INSIGHTS = { base: BASE_INSIGHT, ...INSIGHT_STATES };
const TABLE_STATES = { base: [620, 420], wide: [620, 460], cards: [390, 900] };

/** An original block without a port, wide and narrow. */
const blockCase = (item, inputs, size, state = 'base') => ({ item, kitOnly: true, size, states: [state], kitCss: KIT_CSS, kit: (s) => at(size[0], renderKitItem(item, inputs[s], { idPrefix: 'eq' })) });

export const CASES = {
  // Original item without a port: nothing to compare with (`kitOnly`), but host-page CSS must not change it.
  'data-table/ferry': {
    item: 'data-table', kitOnly: true, size: [620, 460], states: ['wide', 'base'], kitCss: KIT_CSS,
    kit: (s) => at(TABLE_STATES[s][0], renderDataTable(FERRY_TABLES[s], { idPrefix: 'eq' })),
  },
  'data-table/ferry-cards': {
    item: 'data-table', kitOnly: true, size: [390, 900], states: ['cards'], kitCss: KIT_CSS,
    kit: () => at(390, renderDataTable(FERRY_TABLES.base, { idPrefix: 'eq' })),
  },
  'bar-list/ferry': blockCase('bar-list', FERRY_BAR_LISTS, [340, 400]),
  'bar-list/ferry-links': blockCase('bar-list', FERRY_BAR_LISTS, [340, 200], 'topThree'),
  'status-dot/ferry': blockCase('status-dot', FERRY_STATUSES, [340, 130], 'list'),
  'tracker/ferry': blockCase('tracker', FERRY_TRACKERS, [420, 170]),
  'progress-ring/ferry': blockCase('progress-ring', FERRY_RINGS, [300, 200]),
  'timeline/ferry': blockCase('timeline', FERRY_TIMELINES, [480, 240], 'byDay'),
  'timeline/ferry-narrow': blockCase('timeline', FERRY_TIMELINES, [320, 320]),
  'empty-state/ferry': blockCase('empty-state', FERRY_EMPTY_STATES, [340, 200], 'error'),
  'skeleton/table': blockCase('skeleton', { base: { item: 'data-table' } }, [620, 320]),
  'skeleton/card': blockCase('skeleton', { base: { item: 'stat-card' } }, [222, 180]),
  // The insight card in its container on the Performance page (471 × 210).
  'insight-panel/performance': {
    item: 'insight-panel', size: [471, 210], states: Object.keys(INSIGHTS), portCss: ['/components/fidelity/city-performance-insight/city-performance-insight.css'], kitCss: KIT_CSS,
    port: (s) => `<kit-host style='display:block;width:471px;height:210px'>${renderPerformanceInsight(INSIGHTS[s])}</kit-host>`,
    kit: (s) => at(471, renderInsightPanel(P.cityPerformanceInsight(INSIGHTS[s]), { height: 210 })),
    portBody: (s) => renderPerformanceInsight(INSIGHTS[s]),
    kitBody: (s) => insightPanelBody(P.cityPerformanceInsight(INSIGHTS[s])),
  },
  'notification-panel/complete': notesCase(N.computeNotificationsModel, COMPLETE_STATES),
  'notification-panel/page-2': notesCase(N.computePage2NotificationsModel, PAGE2_STATES),
  'notification-panel/insights': notesCase(N.computeInsightsPanelModel, INSIGHTS_STATES),
  // The notification pane as the report lays it over a page (dimmed page, panel at the right edge, close button).
  'notification-panel/city-pane': {
    item: 'notification-panel', size: [1280, 720], states: ['base', 'allCities'], portCss: CITY_CSS, kitCss: KIT_CSS,
    port: (s) => canvas('cty', renderPanel({ ...filterState(s), panel: 'notifications' }, 'Performance', { idPrefix: 'eq' })),
    kit: (s) => canvas('cty kd', renderNotificationOverlay(P.cityNotifications(page2View(s)), { idPrefix: 'eq-cnp-report' })),
  },
  // The filter pane as the report lays it over a page: dimmed page, backdrop, measure, two slicers, close button.
  'filter-panel/city-pane': {
    item: 'filter-panel', size: [1280, 720], states: ['base', 'allCities', 'longLabels'], portCss: CITY_CSS, kitCss: KIT_CSS, focus: "select[data-filter='city']",
    port: (s) => canvas('cty', renderPanel({ ...filterState(s), panel: 'filter' }, 'Executive Summary')),
    kit: (s) => canvas('cty kd', renderFilterOverlay(P.cityFilterPanel(filterState(s)), { idPrefix: 'eq' })),
    portBody: (s) => filterMeasureOnly(portFilterMeasure(filterPanelValues(filterState(s)))),
    kitBody: (s) => filterMeasureOnly(filterPanelBody(P.cityFilterPanel(filterState(s)), { idPrefix: 'eq', layout: 'sheet' })),
  },
  'stat-card/livability': statCase('livability', H.renderLivabilityCard, P.cityLivabilityCard),
  'stat-card/rank': statCase('rank', H.renderRankCard, P.cityRankCard),
  'stat-card/strongest': statCase('strongest', (m) => H.renderDimensionCard(m.strongest, 'strongest'), (m) => P.cityDimensionCard(m.strongest, 'strongest')),
  'stat-card/weakest': statCase('weakest', (m) => H.renderDimensionCard(m.weakest, 'weakest'), (m) => P.cityDimensionCard(m.weakest, 'weakest')),
  ...Object.fromEntries(Object.keys(H.HEADER_VARIANTS).map((title) => [`page-header/${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, {
    item: 'page-header', size: [817, 63.33], states: title === 'Executive Summary' ? CITY_STATES : ['base', 'longLabels'], portCss: CITY_CSS, kitCss: KIT_CSS,
    port: (s) => cityVisual('header', [817, 63.33], H.renderPageHeader(pageHeaderArgs(s, title))),
    kit: (s) => at(817, renderPageHeader(P.cityPageHeader(pageHeaderArgs(s, title)), O)),
    portBody: (s) => H.renderPageHeader(pageHeaderArgs(s, title)),
    kitBody: (s) => pageHeaderBody(P.cityPageHeader(pageHeaderArgs(s, title)), O),
  }])),
  'chart-header/line': headerCase('lineHeader', [560, 158.75], (m) => H.renderLineHeader(m.trend, m.ctx), (m) => P.cityLineHeader(m.trend, m.ctx)),
  'chart-header/bar': headerCase('barHeader', [541.43, 128.57], (m) => H.renderBarHeader(m.compare, m.ctx), (m) => P.cityBarHeader(m.compare, m.ctx)),
  // The whole Executive Summary page: the port's page function against the generic shell fed by the preset.
  'report-shell/executive-summary': {
    item: 'report-shell', size: [1280, 720], states: ['base', 'replica', 'compare', 'ranking', 'housing', 'emissions', 'allCities', 'longLabels', 'sparse'], portCss: CITY_CSS, kitCss: KIT_CSS, settle: 300, settleFor: RANKING_DRAWN,
    port: (s) => renderExecutiveSummary(CITY_FIXTURES[s]),
    kit: (s) => renderReportShell(P.cityExecutiveShell(CITY_FIXTURES[s]), O),
  },
  // Scaled to a 1024 px container (k = 0.8, as each mount's fit would set it).
  'report-shell/executive-summary-scaled': {
    item: 'report-shell', size: [1024, 576], states: ['base', 'ranking'], portCss: CITY_CSS, kitCss: KIT_CSS, settle: 300, settleFor: RANKING_DRAWN,
    port: (s) => at(1024, renderExecutiveSummary(CITY_FIXTURES[s]).replace("<div class='cty'", "<div style='--cty-k:0.8' class='cty'")),
    kit: (s) => at(1024, renderReportShell(P.cityExecutiveShell(CITY_FIXTURES[s]), O).replace("<div class='cty kd kd-shell'", "<div style='--cty-k:0.8' class='cty kd kd-shell'")),
  },
  'chart-header/table': headerCase('tableHeader', [567.25, 161.25], (m) => H.renderTableHeader(m.ranking, m.ctx), (m) => P.cityTableHeader(m.ranking, m.ctx)),
};

/**
 * Normalise markup for string comparison of kit and port output: entity form of the apostrophe, order and
 * spacing of inline style declarations, and one author variance (the table header sets the second line's
 * colour on the div, the line and bar headers do not; the kit always sets it — no visible difference).
 */
export function normaliseMarkup(html) {
  return html
    .replace(/&#39;/g, "'")
    .replace(/font-size:17px;font-weight:700;color:#1a1a1a;margin-bottom:10px/g, 'font-size:17px;font-weight:700;margin-bottom:10px')
    .replace(/style='([^']*)'/g, (_, s) => `style='${s.split(';').map((d) => d.trim().replace(/\s*:\s*/, ':')).filter(Boolean).sort().join(';')}'`);
}
