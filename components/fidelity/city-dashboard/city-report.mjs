// City Sustainability Scorecard — the report: Welcome, Executive Summary, Performance, Ranking,
// Temporal Analysis and the hidden 10 Year Overview page, with page navigation, the filter pane and the
// notification panels (VF-05 city pages).
// Source: gusbavia/city-sustainability-scorecard@87020be37c73b8b5e34c91407919987e55e75780 (MIT).
// Geometry: src/Report/sections/{000_Welcome,002_Performance,003_Ranking,004_Temporal Analysis,
//   005_10 Year Overview}/visualContainers/* (catalog/visual-fidelity/report-layouts/city.json, `abs` boxes, z);
// page backgrounds: src/StaticResources/RegisteredResources/Page_{28484639000939793,307821296436392078,
//   45182024128923196,6040743503529796055}.svg — vector parts only (no embedded rasters, no event logo).
// The Executive Summary page is the existing VF-05 port (city-dashboard.mjs), reused unchanged.
import { executiveSummaryPage, nextMountPrefix, VIEWS, ownIds } from './city-dashboard.mjs';
import { renderPageHeader, escapeHtml } from './city-page-html.mjs';
import { renderPageNavigator, renderNavIcons, renderTutorialButton, FILTER_ICON, BELL_ICON, PAGES } from './city-native.mjs';
import { SIDEBAR_ART, EMBLEM } from './city-art.mjs';
import { checkCityState, cityStateWarnings, years as dataYears, isBlank } from './city-data.mjs';
import { temporalMeasures, rankingMeasuresPage, rankCardInput, citySeries, contextScores, historyRows, filterPanelValues, DIM_KEYS } from './city-report-data.mjs';
import { renderOverallPerformanceCard, renderIconMeasure, renderFilterPanel, renderWelcomeCover } from './city-report-html.mjs';
import { renderTemporalChart, renderBarChart, renderHistoryTable, renderImageButton, renderBackButton, renderCloseButton, NAV_BUTTON_SVG, LINK_BUTTON_SVG } from './city-report-native.mjs';
import { renderPerformanceInsight } from '../city-performance-insight/city-performance-insight.mjs';
import { renderRadar } from '../city-radar/city-radar.mjs';
import { renderDimensionCard } from '../city-dimension-card/city-dimension-card.mjs';
import { renderRankCard, countUp } from '../city-rank-card/city-rank-card.mjs';
import { renderPeakCard } from '../city-peak-card/city-peak-card.mjs';
import { renderNotificationsComplete, renderPage2Notifications, renderInsightsPanel } from '../city-notifications-panel/city-notifications-panel.mjs';
import { wireDisclosure, toggleExplanation, wireDismissReset } from '../city-shared/city-shared.mjs';

export const REPORT_PAGES = ['Welcome', 'Executive Summary', 'Performance', 'Ranking', 'Temporal Analysis', '10 Year Overview'];

export const PAGE_SOURCES = {
  Welcome: { section: 'src/Report/sections/000_Welcome', background: null },
  'Executive Summary': { section: 'src/Report/sections/001_Executive Summary', background: 'src/StaticResources/RegisteredResources/Page_17161849696096181.svg' },
  Performance: { section: 'src/Report/sections/002_Performance', background: 'src/StaticResources/RegisteredResources/Page_28484639000939793.svg' },
  Ranking: { section: 'src/Report/sections/003_Ranking', background: 'src/StaticResources/RegisteredResources/Page_307821296436392078.svg' },
  'Temporal Analysis': { section: 'src/Report/sections/004_Temporal Analysis', background: 'src/StaticResources/RegisteredResources/Page_45182024128923196.svg' },
  '10 Year Overview': { section: 'src/Report/sections/005_10 Year Overview', background: 'src/StaticResources/RegisteredResources/Page_6040743503529796055.svg' },
};

// ---------------------------------------------------------------- geometry (abs boxes + z from report-layouts/city.json)
const SHELL = {
  nav: { x: 46.78, y: 131.07, w: 150.36, h: 161.07, z: 25001, src: 'Choose a Page' },
  navIcons: { x: 19.56, y: 161.1, w: 20, h: 129.58, z: 25001, src: '25001_Navigation Icons' },
  tutorial: { x: 28.89, y: 591.11, w: 100, h: 40, z: 2000, src: 'Button Tutorial' },
  header: { x: 266, y: 17, w: 817, h: 63, z: 3000, src: 'Page Title and Context' },
  filter: { x: 1148.82, y: 28.57, w: 21.18, h: 34.71, z: 4000, src: 'Filter Icon' },
  bell: { x: 1181.9, y: 28.57, w: 21.43, h: 35.24, z: 5000, src: 'Notifications Icon' },
};

export const REPORT_LAYOUT = {
  Performance: {
    ...SHELL,
    header: { ...SHELL.header, z: 2000, src: '20000_Page Title and Context' },
    filter: { ...SHELL.filter, z: 3000, src: '19000_Filter Icon' },
    bell: { ...SHELL.bell, z: 4000, src: '18000_Notifications Icon' },
    tutorial: { ...SHELL.tutorial, z: 1000, src: '21000_Button Tutorial' },
    insight: { x: 238, y: 98.89, w: 471.11, h: 210, z: 5000, pad: 5, src: '17000_Insight Card' },
    radar: { x: 215, y: 201, w: 515, h: 508, z: 6000, src: '16000_Spider Chart' },
    overall: { x: 749, y: 99, w: 222, h: 191, z: 7000, src: '15000_Overall Baseline Card' },
    livability: { x: 1004, y: 99, w: 224, h: 191, z: 7500, src: '14500_Livability Score Card' },
    affordability: { x: 748.89, y: 308.89, w: 222.22, h: 191, z: 8000, src: '14250_Housing Affordability Card' },
    transit: { x: 1004.44, y: 308.89, w: 222.22, h: 191, z: 8500, src: '14125_Transit Score Card' },
    emissions: { x: 748.89, y: 506.67, w: 222.22, h: 191, z: 9000, src: '14062_Emissions Card' },
    greenSpace: { x: 1004.44, y: 506.67, w: 222.22, h: 191, z: 12000, src: '14031_Green Space Card' },
    navButton: { x: 238, y: 658, w: 168, h: 46, z: 12500, src: '14000_10 Year Overview Page Nav Button' },
  },
  Ranking: {
    ...SHELL,
    livabilityIcon: { x: 238, y: 113, w: 180, h: 39.23, z: 6000, pad: 5, src: '14000_Livability Icon' },
    livabilityBars: { x: 238, y: 148, w: 180, h: 362, z: 7000, src: '13000_Livability Bar Chart' },
    livabilityRank: { x: 237.78, y: 505.67, w: 180, h: 186, z: 8000, pad: 5, src: '12000_Livability Card Rank' },
    affordabilityIcon: { x: 440.31, y: 113.43, w: 180, h: 38.89, z: 9000, pad: 5, src: '11000_Affordability Icon' },
    affordabilityBars: { x: 440, y: 148, w: 180, h: 362, z: 10000, src: '10000_Affordability Bar Chart' },
    affordabilityRank: { x: 439.78, y: 505.67, w: 180, h: 184, z: 11000, pad: 5, src: '09000_Affordability Card Rank' },
    transitIcon: { x: 644.75, y: 113.43, w: 180, h: 38.89, z: 12000, pad: 5, src: '08000_Transit Icon' },
    transitBars: { x: 644, y: 148, w: 180, h: 362, z: 13000, src: '07000_Transit Bar Chart' },
    transitRank: { x: 639.78, y: 505.67, w: 180, h: 184, z: 14000, pad: 5, src: '06000_Transit Card Rank' },
    emissionsIcon: { x: 845.86, y: 113.43, w: 180, h: 38.89, z: 15000, pad: 5, src: '05000_Emissions Icon' },
    emissionsBars: { x: 845.56, y: 148, w: 180, h: 362, z: 16000, src: '04000_Emissions Bar Chart' },
    emissionsRank: { x: 845.78, y: 505.67, w: 180, h: 184, z: 16500, pad: 5, src: '03000_Emissions Card Rank' },
    greenSpaceIcon: { x: 1051.42, y: 113.43, w: 180, h: 38.89, z: 16750, pad: 5, src: '02000_Green Space Icon' },
    greenSpaceBars: { x: 1050, y: 148, w: 180, h: 362, z: 16875, src: '01000_Green Space Bar Chart' },
    greenSpaceRank: { x: 1050.78, y: 505.67, w: 180, h: 184, z: 16937, pad: 5, src: '00000_Green Space Card Rank' },
  },
  'Temporal Analysis': {
    ...SHELL,
    livability: { x: 256, y: 106, w: 464, h: 174, z: 6000, src: '13000_lineChart (12016)' },
    affordability: { x: 761, y: 106, w: 464, h: 174, z: 7000, src: '12000_lineChart (962ff)' },
    transit: { x: 256, y: 308, w: 464, h: 174, z: 8000, src: '11000_lineChart (fa5e9)' },
    emissions: { x: 761, y: 308, w: 464, h: 174, z: 9000, src: '10000_lineChart (2ec97)' },
    greenSpace: { x: 256, y: 512, w: 464, h: 174, z: 10000, src: '09000_lineChart (6cd26)' },
    insight: { x: 756, y: 510, w: 461, h: 149, z: 11000, src: '08000_Insight Card' },
    navButton: { x: 776, y: 646, w: 137, h: 29, z: 12000, src: '07000_10 Year Overview Page Nav Button' },
  },
  '10 Year Overview': {
    nav: SHELL.nav, navIcons: SHELL.navIcons,
    header: { x: 261, y: 17, w: 842, h: 63, z: 3000, src: '17000_Page Title and Context' },
    back: { x: 1144.38, y: 32.5, w: 28.75, h: 26.88, z: 3500, src: '16000_Back Button' },
    bell: { ...SHELL.bell, z: 4000, src: '15000_Notifications Icon' },
    table: { x: 243, y: 82, w: 1009, h: 402, z: 4500, src: '14000_Historical Performance Data' },
    livability: { x: 242.09, y: 480, w: 184, h: 213, z: 4750, src: '13000_Livability Insight Card' },
    affordability: { x: 445.34, y: 480, w: 184, h: 213, z: 4875, src: '12000_Affordability Insight Card' },
    transit: { x: 648.59, y: 480, w: 184, h: 213, z: 4937, src: '11000_Transit Insight Card' },
    emissions: { x: 851.84, y: 480, w: 184, h: 213, z: 4968, src: '10000_Emissions Insight Card' },
    greenSpace: { x: 1055.09, y: 480, w: 184, h: 213, z: 4984, src: '09000_Green Space Insight Card' },
  },
  Welcome: {
    cover: { x: 0, y: 0, w: 1280, h: 720, z: 0, src: '01000_Welcome Custom Page' },
    navigator: { x: 206.24, y: 622.36, w: 868.75, h: 86, z: 1000, src: '02000_Select an area to explore' },
    link: { x: 1009, y: 61, w: 197, h: 38, z: 2000, src: '00000_Linkedin Button' },
  },
};

/** Hidden groups shown by the filter / notification bookmarks (same boxes on every page, ±1 px). */
export const PANEL_LAYOUT = {
  filter: {
    dim: { x: 438.12, y: 0, w: 842.5, h: 720, src: 'Background Filter (#002F49, 53 % transparency)' },
    backdrop: { x: 192.5, y: 0, w: 246.25, h: 720, src: 'image (Navigation Menu Background: #002D48 at 30 % transparency, left radius 35)' },
    panel: { x: 204.17, y: 0, w: 234.44, h: 720, pad: 5, src: 'htmlContent [Filter Panel - Complete]' },
    city: { x: 222.5, y: 144.44, w: 183.33, h: 43.33, src: 'slicer City Lookup.City' },
    year: { x: 222.5, y: 243.33, w: 183, h: 43, src: 'slicer City Metrics.Year' },
    close: { x: 386.15, y: 26.15, w: 30, h: 30.77, src: 'actionButton (close)' },
  },
  notifications: {
    dim: { x: 0, y: 0, w: 1280, h: 720, src: 'Background Filter' },
    panel: { x: 1006.54, y: 0, w: 273.76, h: 720, src: 'htmlContent [notifications measure of the page]' },
    close: { x: 1220, y: 26, w: 30, h: 31.25, src: 'actionButton (close)' },
  },
};

// ---------------------------------------------------------------- page frames (vector parts of the page SVGs)
const chevron = (d) => `<path d='${d}' stroke='white' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/>`;
const card = (x, y, w, h) => `<rect x='${x}' y='${y}' width='${w}' height='${h}' rx='15' fill='white' stroke='#F5F5F5' stroke-width='2'/>`;
const PANEL = "<rect x='236' y='104' width='467' height='588' rx='15' stroke='#F5F5F5' stroke-width='2'/>";
const FRAME_PARTS = {
  Performance: PANEL + [[743, 104, '946.5 262.5L949.5 259.5L946.5 256.5'], [743, 307, '946.5 465.5L949.5 462.5L946.5 459.5'], [743, 510, '946.5 668.5L949.5 665.5L946.5 662.5'],
    [1000, 104, '1203.5 262.5L1206.5 259.5L1203.5 256.5'], [1000, 307, '1203.5 465.5L1206.5 462.5L1203.5 459.5'], [1000, 510, '1203.5 668.5L1206.5 665.5L1203.5 662.5']]
    .map(([x, y, d]) => card(x, y, 234, 182) + chevron(`M${d}`)).join(''),
  Ranking: PANEL + [236, 439, 642, 845, 1048].map((x) => card(x, 104, 183, 581)).join('') + chevron('M330.781 608.373L332.186 598.868L330.781 589.362'),
  'Temporal Analysis': PANEL + [[254, 104, '497.367 262.5L500.952 259.5L497.367 256.5'], [254, 307, '662.07 465.5L668.07 462.5L662.07 459.5'], [254, 510, '662.07 668.5L668.07 665.5L662.07 662.5'],
    [754, 104, '997.367 262.5L1000.95 259.5L997.367 256.5'], [754, 307, '1162.07 465.5L1168.07 462.5L1162.07 459.5'], [754, 510, '1162.07 668.5L1168.07 665.5L1162.07 662.5']]
    .map(([x, y, d]) => card(x, y, 470, 182) + chevron(`M${d}`)).join(''),
  '10 Year Overview': PANEL,
};

export function pageFrameSvg(page) {
  return shellFrameSvg({ support: page === '10 Year Overview' ? null : 'SUPPORT', parts: FRAME_PARTS[page] ?? '' });
}

/** The page frame for any content: sidebar band with its art, content panel, header pill, then `parts`
 *  (frame shapes, see FRAME_SHAPES) and the emblem. `support` is the sidebar section label (escaped by the
 *  caller; null = none). `height` other than the author's 720 stretches the sidebar art.
 *  Exported for components/kit/dashboard (additive). */
export function shellFrameSvg({ support = 'SUPPORT', supportY = 580.4, parts = '', emblem = EMBLEM, height = 720 } = {}) {
  const h = Number(height);
  const r3 = (v) => Math.round(v * 1000) / 1000;
  const clip = h === 720 ? 'cty-clip' : `cty-clip-${h}`; // two frames of different heights on one page
  const label = support == null ? '' : `<text x='29' y='${Number(supportY)}' fill='white' font-family='Segoe UI, system-ui, sans-serif' font-size='12.3'>${support}</text>`;
  return `<svg class='cty__frame' viewBox='0 0 1280 ${h}' width='1280' height='${h}' fill='none' aria-hidden='true' focusable='false'>
<defs><clipPath id='${clip}'><rect width='1280' height='${h}' rx='32'/></clipPath></defs>
<g clip-path='url(#${clip})'>
<rect width='1280' height='${h}' rx='32' fill='#EFEDED'/>
<rect width='281' height='${h}' fill='black'/>
<g opacity='0.77'${h === 720 ? '' : ` transform='scale(1 ${r3(h / 720)})'`}>${SIDEBAR_ART}</g>
<path d='M197 32C197 14.3269 211.327 0 229 0H1280V${h}H229C211.327 ${h} 197 ${r3(h - 14.327)} 197 ${h - 32}V32Z' fill='#F7F7F9'/>
${label}
<rect x='235.5' y='14.5' width='999' height='65' rx='32.5' fill='white' stroke='#F5F5F5'/>
${parts}
${emblem}
</g></svg>`;
}

/** Frame shapes of the page SVGs: `card(x, y, w, h)` white rounded panel, `PANEL` the outline, `chevron(d)`. */
export const FRAME_SHAPES = Object.freeze({ card, chevron, PANEL });

// ---------------------------------------------------------------- assembly helpers
const box = (b) => `style='--x:${b.x};--y:${b.y};--w:${b.w};--h:${b.h};--z:${b.z ?? 0}'`;
// `pad`: the HTML Content visual's padding (5 px on every side not set in vcObjects — VF-05 finding).
const visual = (key, b, html, attrs = '') => `<div class='cty-v' data-visual='${key}' ${box(b)}${b.pad ? ` data-pad='${b.pad}'` : ''}${attrs}>${html}</div>`;
const safe = (fn, fallback = '') => { try { return fn(); } catch { return fallback; } };

/** Year filter seen by a page. The Temporal Analysis and 10 Year Overview pages show the whole period
 *  ("Period: 2015-2024"); their own filter pane sets `periodYear` (N-S1: slicer sync is not in the export). */
export const pageYear = (state, page) => (page === 'Temporal Analysis' || page === '10 Year Overview' ? state.periodYear ?? null : state.year ?? null);

function shell(page, L, state, { hrefFor, headerTitle, headerYear }) {
  const activeNav = PAGES.includes(page) ? page : null;
  return visual('navIcons', L.navIcons, renderNavIcons(activeNav)) +
    visual('nav', L.nav, renderPageNavigator(activeNav, { hrefFor })) +
    (L.tutorial ? visual('tutorial', L.tutorial, renderTutorialButton()) : '') +
    visual('header', L.header, renderPageHeader({ title: headerTitle, city: state.city, year: headerYear ?? null, allYearsLabel: state.allYearsLabel }), " role='banner'") +
    (L.filter ? visual('filter', L.filter, `<button type='button' class='cty-ico' data-action='filter' aria-haspopup='dialog' aria-label='Filters: choose a city or year'>${FILTER_ICON}</button>`) : '') +
    (L.bell ? visual('bell', L.bell, `<button type='button' class='cty-ico' data-action='notifications' aria-haspopup='dialog' aria-label='Notifications'>${BELL_ICON}</button>`) : '');
}

const wrap = (page, inner, panel = '') => `<div class='cty' data-page='${escapeHtml(page)}' data-report-page='${escapeHtml(page)}'>` +
  `<div class='cty__stage'><div class='cty__canvas'>${inner}${panel}</div></div></div>`;

// ---------------------------------------------------------------- pages
/** Ids of the cards start with `opts.idPrefix`, so two reports on one page do not share them. */
const idStart = (opts) => (opts?.idPrefix ? `${opts.idPrefix}-` : '');

export function renderPerformancePage(state, options = {}) {
  const opts = options ?? {};
  const L = REPORT_LAYOUT.Performance;
  const year = pageYear(state, 'Performance');
  const city = state.city ?? null;
  const scores = contextScores(state.data, { city, year });
  const series = citySeries(state.data, city);
  const cardYear = year ?? null;
  const dimCard = (dim) => safe(() => renderDimensionCard({ dimension: dim, city: city ?? 'All Cities', year: cardYear, series }, { idPrefix: `${idStart(opts)}cdc-${dim}`, animate: opts.animate ?? true }));
  const complete = DIM_KEYS.every((d) => !isBlank(scores[d]));
  return shell('Performance', L, state, { ...opts, headerTitle: 'City Performance', headerYear: year ?? undefined }) +
    visual('insight', L.insight, complete ? renderPerformanceInsight({ city, scores }) : '') +
    visual('radar', L.radar, complete ? renderRadar({ city, scores }, { idPrefix: `${idStart(opts)}crd-page`, animate: opts.animate ?? true }) : '') +
    visual('dc-overall', L.overall, dimCard('overall')) +
    ['livability', 'affordability', 'transit', 'emissions', 'greenSpace'].map((d) => visual(`dc-${d}`, L[d], dimCard(d))).join('') +
    visual('navButton', L.navButton, renderImageButton(NAV_BUTTON_SVG, { label: '10-Year Overview', page: '10 Year Overview' }));
}

export function renderRankingPage(state, options = {}) {
  const opts = options ?? {};
  const L = REPORT_LAYOUT.Ranking;
  const year = pageYear(state, 'Ranking');
  const ctx = { city: state.city ?? null, year };
  const charts = rankingMeasuresPage(state.data, ctx);
  return shell('Ranking', L, state, { ...opts, headerTitle: 'City Rankings', headerYear: year ?? undefined }) +
    charts.map((c) => visual(`${c.dim}Icon`, L[`${c.dim}Icon`], renderIconMeasure(c.dim)) +
      visual(`${c.dim}Bars`, L[`${c.dim}Bars`], renderBarChart(c, { decimal: state.decimal ?? '.' })) +
      visual(`${c.dim}Rank`, L[`${c.dim}Rank`], ctx.city === null ? '' : safe(() => renderRankCard(rankCardInput(state.data, c.dim, ctx), { idPrefix: `${idStart(opts)}crk-${c.dim}` })))).join('');
}

export function renderTemporalPage(state, options = {}) {
  const opts = options ?? {};
  const L = REPORT_LAYOUT['Temporal Analysis'];
  const t = temporalMeasures(state.data, { city: state.city ?? null, year: pageYear(state, 'Temporal Analysis') });
  return shell('Temporal Analysis', L, state, { ...opts, headerTitle: 'Temporal Analysis' }) +
    t.charts.map((c) => visual(`tc-${c.dim}`, L[c.dim], renderTemporalChart(c, { axis: state.axes?.[c.dim], decimal: state.decimal ?? '.' }))).join('') +
    visual('insight', L.insight, `<div class='cty-disclose' tabindex='0' role='group' aria-label='Overall performance'>${renderOverallPerformanceCard(t.overall, { animate: opts.animate ?? true })}</div>`) +
    visual('navButton', L.navButton, renderImageButton(NAV_BUTTON_SVG, { label: '10-Year Overview', page: '10 Year Overview' }));
}

export function renderOverviewPage(state, options = {}) {
  const opts = options ?? {};
  const L = REPORT_LAYOUT['10 Year Overview'];
  const year = pageYear(state, '10 Year Overview');
  const city = state.city ?? null;
  const series = citySeries(state.data, city);
  const rows = historyRows(state.data, { city, year });
  return shell('10 Year Overview', L, state, { ...opts, headerTitle: '10-Year Overview' }) +
    visual('back', L.back, renderBackButton('Temporal Analysis')) +
    visual('history', L.table, renderHistoryTable(rows, { city, series, highlight: state.pillHighlight ?? 'top3', animate: opts.animate ?? true, decimal: state.decimal ?? '.' })) +
    ['livability', 'affordability', 'transit', 'emissions', 'greenSpace'].map((d) =>
      visual(`pk-${d}`, L[d], safe(() => renderPeakCard({ dimension: d, city, series: series[d] }, { idPrefix: `${idStart(opts)}cpk-${d}` })))).join('');
}

/** http(s) and relative addresses; the check sees the address as a browser does, without control characters and spaces. */
function isWebHref(href) {
  if (typeof href !== 'string' || !href) return false;
  const scheme = /^([a-z][a-z\d+.-]*):/i.exec(href.replace(/[\u0000-\u0020]/g, ''));
  return !scheme || /^https?$/i.test(scheme[1]);
}

/** `opts.coverArt` replaces the drawing: SVG markup written by the author of the page. It is inserted as it is, scripts included, so
 *  never pass text that comes from a user or from data. The texts and the link of `state` are escaped and checked. */
export function renderWelcomePage(state, options = {}) {
  const opts = options ?? {};
  if (opts.coverArt != null && typeof opts.coverArt !== 'string') throw new TypeError('coverArt must be a string of SVG markup');
  const L = REPORT_LAYOUT.Welcome;
  const link = state.welcomeLink;
  return visual('cover', L.cover, renderWelcomeCover({ text: state.welcomeText, art: opts.coverArt ?? WELCOME_ART })) +
    (isWebHref(link?.href) ? visual('link', L.link, renderImageButton(LINK_BUTTON_SVG(link.label ?? 'LEARN MORE'), { label: link.label ?? 'Learn more', href: link.href })) : '');
}

/** Original placeholder art where the cover video was: navy field, two teal waves, a particle drift (DW1). */
export const WELCOME_ART = "<svg viewBox='0 0 1280 720' width='1280' height='720' preserveAspectRatio='xMidYMid slice' aria-hidden='true' focusable='false'>" +
  "<defs><radialGradient id='cty-wc-glow' cx='.18' cy='.35' r='.6'><stop offset='0' stop-color='#0E4A6E' stop-opacity='.55'/><stop offset='1' stop-color='#041628' stop-opacity='0'/></radialGradient></defs>" +
  "<rect width='1280' height='720' fill='#06213A'/><rect width='1280' height='720' fill='url(#cty-wc-glow)'/>" +
  "<path d='M0 470C220 380 420 560 640 470S1040 360 1280 430' fill='none' stroke='#1C7FA6' stroke-opacity='.35' stroke-width='2'/>" +
  "<path d='M0 520C260 450 470 600 700 520S1080 430 1280 480' fill='none' stroke='#1C7FA6' stroke-opacity='.22' stroke-width='1.5'/>" +
  "<g fill='#5FC8EC' fill-opacity='.35'><circle cx='150' cy='210' r='2'/><circle cx='182' cy='236' r='1.5'/><circle cx='120' cy='260' r='1.8'/><circle cx='205' cy='190' r='1.2'/><circle cx='240' cy='250' r='2.2'/><circle cx='96' cy='200' r='1.3'/><circle cx='168' cy='282' r='1.6'/><circle cx='260' cy='214' r='1.1'/></g></svg>";

// ---------------------------------------------------------------- panels (filter pane, notifications)
function notificationsHtml(state, page, idPrefix) {
  const data = state.data;
  const city = state.city ?? null;
  const year = pageYear(state, page) ?? dataYears(data).at(-1);
  return safe(() => {
    if (page === 'Executive Summary') {
      const pick = (c, y) => Object.fromEntries(['emissions', 'affordability', 'livability', 'transit'].map((d) => [d, contextScores(data, { city: c, year: y })[d]]));
      return renderNotificationsComplete({ year, cities: data.cities.map((c) => ({ name: c.city, current: pick(c.city, year), previous: pick(c.city, year - 1) })) }, { idPrefix });
    }
    if (page === 'Performance' || page === 'Ranking') {
      return renderPage2Notifications({ city, year, current: contextScores(data, { city, year }), previous: contextScores(data, { city, year: year - 1 }) }, { idPrefix });
    }
    return renderInsightsPanel({ city, series: citySeries(data, city) }, { idPrefix });
  }, "<p class='cnp-empty'>No notifications available</p>");
}

export function renderPanel(state, page, options = {}) {
  const opts = options ?? {};
  if (state.panel === 'filter') {
    const P = PANEL_LAYOUT.filter;
    const year = pageYear(state, page);
    const cities = state.data.cities.map((c) => c.city);
    const opt = (v, label, sel) => `<option value='${escapeHtml(v)}'${sel ? ' selected' : ''}>${escapeHtml(label)}</option>`;
    return "<div class='cty-panel' data-panel='filter' role='dialog' aria-modal='true' aria-labelledby='cty-fp-title'>" +
      visual('dim', P.dim, "<div class='cty-panel__dim' data-action='close'></div>") +
      visual('backdrop', P.backdrop, "<div class='cty-panel__backdrop'></div>") +
      visual('panel', P.panel, `<span class='cty-sr' id='cty-fp-title'>Filters and settings</span>${renderFilterPanel(filterPanelValues({ city: state.city ?? null, year }))}`) +
      visual('city', P.city, `<label class='cty-slicer'><span class='cty-sr'>City</span><select data-filter='city'>${opt('', 'All', state.city == null)}${cities.map((c) => opt(c, c, c === state.city)).join('')}</select></label>`) +
      visual('year', P.year, `<label class='cty-slicer'><span class='cty-sr'>Year</span><select data-filter='year'>${opt('', 'All', year == null)}${dataYears(state.data).map((y) => opt(String(y), String(y), y === year)).join('')}</select></label>`) +
      visual('close', P.close, renderCloseButton('Close filters')) +
    '</div>';
  }
  if (state.panel === 'notifications') {
    const P = PANEL_LAYOUT.notifications;
    return "<div class='cty-panel' data-panel='notifications' role='dialog' aria-modal='true' aria-label='Notifications'>" +
      visual('dim', P.dim, "<div class='cty-panel__dim' data-action='close'></div>") +
      visual('panel', P.panel, notificationsHtml(state, page, `${idStart(opts)}cnp-report`)) +
      visual('close', P.close, renderCloseButton('Close notifications')) +
    '</div>';
  }
  return '';
}

// ---------------------------------------------------------------- report
const RENDER = {
  Performance: renderPerformancePage,
  Ranking: renderRankingPage,
  'Temporal Analysis': renderTemporalPage,
  '10 Year Overview': renderOverviewPage,
  Welcome: renderWelcomePage,
};

/**
 * One report page as HTML. `state` = { data, page, city, year, periodYear, metricOrder, view, decimal, axes?,
 * panel?: 'filter'|'notifications', welcomeText?, welcomeLink?: {href,label}, tileImages?, pillHighlight?, allYearsLabel? }.
 * `options` = { hrefFor?, animate?, idPrefix?, coverArt? }, or null; `coverArt` is trusted markup, see renderWelcomePage.
 */
export function renderCityReport(state, options = {}) {
  const opts = options ?? {}; // null like undefined
  const page = checkedPage(state);
  if (page === 'Executive Summary') {
    // The VF-05 Executive Summary markup, with the open panel added inside its canvas.
    const html = executiveSummaryPage({ ...state, view: VIEWS.includes(state.view) ? state.view : 'Trend' }, { ...opts, idPrefix: undefined });
    const panel = renderPanel(state, page, opts);
    return ownIds(panel ? html.replace(/<\/div><\/div><\/div>$/, `${panel}</div></div></div>`) : html, opts.idPrefix);
  }
  const inner = page === 'Welcome' ? RENDER.Welcome(state, opts) : pageFrameSvg(page) + RENDER[page](state, opts);
  // The frame, the sidebar and cover art and the panel titles carry fixed ids: with a prefix they become this report's own.
  return ownIds(wrap(page, inner, page === 'Welcome' ? '' : renderPanel(state, page, opts)), opts.idPrefix);
}

/** The page a state shows, after the check of the state. The Welcome page draws no data and no panel; every other page reads the
 *  model. A city that is not listed and a year without rows are no errors: the pages draw their frames without values. */
function checkedPage(state) {
  if (!state || typeof state !== 'object') throw new TypeError('state must be an object');
  const page = REPORT_PAGES.includes(state.page) ? state.page : 'Welcome';
  if (page !== 'Welcome') checkCityState(state, { prefix: 'state.', strict: false });
  return page;
}

/** Sentences about what the page of `state` draws as the source draws it although it is probably not meant.
 *  They name the calendar year in the header without a year filter, the fixed period 2015 to 2024, a city or year without rows, rows of cities that are not listed, several rows
 *  for one city and year, scores outside 0 to 100. Empty for ordinary input. Throws like renderCityReport. */
export function computeReportWarnings(state) {
  const page = checkedPage(state);
  if (page === 'Welcome') return [];
  const printsYear = page !== 'Temporal Analysis' && page !== '10 Year Overview';
  return cityStateWarnings({ data: state.data, city: state.city, year: pageYear(state, page), allYearsLabel: state.allYearsLabel }, { printsYear });
}

/** Mounts the report with navigation, filters, panels and the pages' interactions; returns { update, state, destroy }.
 *  The second and later City pages of a document get their own ids; `options.idPrefix` sets the prefix yourself. */
export function mountCityReport(target, input, options = {}) {
  if (!target || typeof target.replaceChildren !== 'function') throw new TypeError('target must be a DOM element');
  options = options ?? {}; // null like undefined
  let state = { page: 'Welcome', view: 'Trend', metricOrder: 0, periodYear: null, panel: null, ...input };
  checkedPage(state);
  const idPrefix = options.idPrefix ?? nextMountPrefix();
  const win = target.ownerDocument.defaultView;
  const media = win?.matchMedia?.('(prefers-reduced-motion: reduce)');
  const ro = typeof win?.ResizeObserver === 'function' ? new win.ResizeObserver(() => fit()) : null;
  let opener = null;
  let stopCounts = [];
  function fit() {
    const root = target.querySelector('.cty');
    if (!root) return;
    const w = root.clientWidth;
    root.dataset.layout = w >= 1000 ? 'canvas' : 'stack';
    root.style.setProperty('--cty-k', String(Math.min(w / 1280, 1.5)));
    root.toggleAttribute('data-scaled', w !== 1280); // see city-dashboard.css: SVG text in a scaled canvas
  }
  function set(next, { focus } = {}) {
    const merged = { ...state, ...next };
    checkedPage(merged); // a state that is refused leaves the page as it is
    const pageChanged = next?.page && next.page !== state.page;
    state = merged;
    render(focus ?? (pageChanged ? 'page' : null));
    options.onChange?.(state);
  }
  function render(focus) {
    const active = target.ownerDocument.activeElement;
    const keep = active && target.contains(active) ? selectorFor(active) : null;
    stopCounts.forEach((s) => s());
    const tpl = target.ownerDocument.createElement('template');
    tpl.innerHTML = renderCityReport(state, { hrefFor: options.hrefFor ?? (() => null), animate: options.animate ?? !media?.matches, idPrefix });
    target.replaceChildren(tpl.content);
    fit();
    stopCounts = media?.matches || options.animate === false ? [] : [...target.querySelectorAll('.crk-number')].map((el) => countUp(el, Number.parseInt(el.dataset.target, 10)));
    if (focus === 'page') {
      // Move focus to the new page's title so keyboard and screen-reader users land on the page.
      const h = target.querySelector("[data-visual='header'] > div, .cty-wc h1");
      h?.setAttribute('tabindex', '-1');
      h?.focus({ preventScroll: true });
    } else if (focus === 'panel') target.querySelector('.cty-panel select, .cty-panel .cty-close')?.focus();
    else if (focus === 'opener' && opener) target.querySelector(`[data-action='${opener}']`)?.focus();
    else if (keep) target.querySelector(keep)?.focus();
  }
  function selectorFor(el) {
    // With the tag: the page root carries data-page and data-view too, and it cannot take the focus.
    for (const attr of ['data-filter', 'data-view', 'data-order', 'data-page', 'data-action']) {
      if (el.hasAttribute(attr)) return `${el.localName}[${attr}='${el.getAttribute(attr)}']`;
    }
    const v = el.closest('[data-visual]');
    return v ? `[data-visual='${v.dataset.visual}'] [tabindex='0']` : null;
  }
  function close() {
    if (!state.panel) return false;
    set({ panel: null }, { focus: 'opener' });
    return true;
  }
  function onClick(e) {
    const t = e.target.closest('button, a, .cty-card, .cty-disclose, [data-action]');
    if (!t || !target.contains(t)) return;
    if (t.tagName === 'A' && t.dataset.page && !t.getAttribute('href')?.startsWith('#')) return; // real links navigate
    if (t.dataset.action === 'close') { close(); return; }
    if (t.dataset.action === 'filter' || t.dataset.action === 'notifications') { opener = t.dataset.action; set({ panel: t.dataset.action }, { focus: 'panel' }); return; }
    if (t.dataset.page) { e.preventDefault(); set({ page: t.dataset.page, panel: null }); return; }
    if (t.dataset.view) { set({ view: t.dataset.view }); return; }
    if (t.dataset.order) { set({ metricOrder: Number(t.dataset.order) }); return; }
    if ((t.classList.contains('cty-card') || t.classList.contains('cty-disclose')) && e.pointerType !== 'mouse') {
      // A second tap closes it although :hover stays on the tapped tile (touch screens).
      toggleExplanation(target.querySelectorAll('.cty-card[data-open], .cty-card[data-dismissed], .cty-disclose[data-open], .cty-disclose[data-dismissed]'), t, 'data-open');
      return;
    }
    if (t.dataset.action) options.onAction?.(t.dataset.action, state);
  }
  function onChangeEvent(e) {
    const sel = e.target.closest?.('select[data-filter]');
    if (!sel) return;
    const v = sel.value === '' ? null : sel.value;
    const yearKey = state.page === 'Temporal Analysis' || state.page === '10 Year Overview' ? 'periodYear' : 'year';
    set(sel.dataset.filter === 'city' ? { city: v } : { [yearKey]: v === null ? null : Number(v) }, { focus: null });
    target.querySelector(`select[data-filter='${sel.dataset.filter}']`)?.focus();
  }
  function onKey(e) {
    if (e.key === 'Escape') {
      if (close()) { e.preventDefault(); return; }
      target.querySelectorAll("[data-open='true']").forEach((c) => { c.dataset.open = 'false'; });
      const a = target.ownerDocument.activeElement;
      if (a?.classList?.contains('cty-card') || a?.classList?.contains('cty-disclose')) a.blur();
      return;
    }
    if (e.key === 'Tab' && state.panel) {
      // Modal panel: keep focus inside it.
      const items = [...target.querySelectorAll('.cty-panel select, .cty-panel button, .cty-panel [tabindex="0"]')];
      if (!items.length) return;
      const i = items.indexOf(target.ownerDocument.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); items.at(-1).focus(); } else if (!e.shiftKey && i === items.length - 1) { e.preventDefault(); items[0].focus(); }
      return;
    }
    const tile = e.target.closest?.('.cty-tile');
    if (tile && ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.key)) {
      e.preventDefault();
      const all = [...target.querySelectorAll('.cty-tile')];
      const next = all[(all.indexOf(tile) + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length];
      set({ metricOrder: Number(next.dataset.order) });
      target.querySelector(`.cty-tile[data-order='${next.dataset.order}']`)?.focus();
    }
  }
  const onMotion = () => render(null);
  target.addEventListener('click', onClick);
  target.addEventListener('change', onChangeEvent);
  target.addEventListener('keydown', onKey);
  media?.addEventListener?.('change', onMotion);
  const unwire = [...['.cdc', '.cpk', '.crk'].map((s) => wireDisclosure(target, s)), wireDismissReset(target, '.cty-card, .cty-disclose')];
  render(null);
  ro?.observe(target);
  return {
    update(next) { set(next); },
    get state() { return state; },
    destroy() {
      stopCounts.forEach((s) => s());
      unwire.forEach((u) => u());
      ro?.disconnect();
      media?.removeEventListener?.('change', onMotion);
      target.removeEventListener('click', onClick);
      target.removeEventListener('change', onChangeEvent);
      target.removeEventListener('keydown', onKey);
      target.replaceChildren();
    },
  };
}
