/**
 * City Tutorial - source adaptation (VF-04).
 *
 * Adapted from "City Sustainability Scorecard" by Gus Bavia (MIT License,
 * Copyright (c) 2026 Gus Bavia): gusbavia/city-sustainability-scorecard at
 * 87020be37c73b8b5e34c91407919987e55e75780.
 *
 * - The 23 step cards are the measures dax/02-tutorial-walkthrough/Tutorial-Page-{1..4}---*.dax
 *   (static HTML strings; markup, copy and every inline style kept, styles moved to ctu-* classes).
 * - The report behaviour around them is rebuilt from src/Report/sections/<page>/visualContainers
 *   and src/Report/bookmarks (extracted to catalog/visual-fidelity/report-layouts/city.json):
 *   each step is a hidden group "Tutorial 0N" holding a "Background Filter" shape (#002F49 at 53 %
 *   transparency, 30 px corners), the HTML Content visual, a "triangleRight" arrow shape and image
 *   buttons whose sourceUrl SVGs (CLOSE, NEXT, Start Tutorial, Close Tutorial and Explore) are drawn
 *   inside real <button> elements. Next/Start buttons open the next group's bookmark, Close hides all.
 */
import { CITY_SOURCE, escapeHtml, idStem } from '../city-shared/city-shared.mjs';

const DIR = 'dax/02-tutorial-walkthrough/';

/** Canvas of every City report page (section width/height). */
export const CANVAS = Object.freeze({ width: 1280, height: 720 });

// ------------------------------------------------------------------ the 23 measures
// Block types mirror the measures' markup one to one (see renderBlock).
const K = (n, of = 7) => `Tutorial · Step ${n} of ${of}`;
const TEXT_STEP = (file, name, kicker, title, lead, progress) => ({ file, name, kicker, title, titleSize: 17, lead, leadGap: 12, blocks: [{ type: 'spacer', height: 28, gap: 0 }], progress });
const FILTERS = (file, name, progress) => ({
  file, name, kicker: K(2), title: 'Using the Filter Panel', titleSize: 16, lead: 'Begin by selecting your filters:', leadGap: 8,
  blocks: [{ type: 'filterSteps' }, { type: 'note', text: 'Visuals update automatically.' }], progress,
});
const COMPLETE = (file, name, title, lead, items, proTip) => ({
  file, name, kicker: K(7), title, titleSize: 17, lead, leadGap: 12,
  blocks: [{ type: 'takeaways', items, gap: 10 }, { type: 'proTip', text: proTip }, { type: 'spacer', height: 50, gap: 9 }, { type: 'footnote', text: 'Click Tutorial button anytime to revisit' }],
  progress: '100%',
});
const BELL_TIP = 'Click the notification bell icon in the top menu to access city insights and alerts';

const MEASURE_DEFS = {
  'P1-01': TEXT_STEP('Tutorial-Page-1---01-Welcome', 'Tutorial Page 1 - 01 Welcome', K(1), 'Welcome to the Urban Livability Dashboard',
    'This tutorial will guide you through the key features of the Executive Summary page.', '14%'),
  'P1-02': FILTERS('Tutorial-Page-1---02-Filters', 'Tutorial Page 1 - 02 Filters', '28%'),
  'P1-03': {
    file: 'Tutorial-Page-1---03-KPI-Cards', name: 'Tutorial Page 1 - 03 KPI Cards', kicker: K(3), title: 'Understanding KPI Cards', titleSize: 16,
    lead: 'Four cards provide an executive summary:', leadGap: 10,
    blocks: [
      { type: 'kpiTiles', tiles: [['Livability Score', 'Overall index'], ['City Rank', 'Position'], ['Strongest', 'Best metric'], ['Weakest', 'Needs improvement']] },
      { type: 'tip', emoji: '💡', label: 'Tip:', text: 'Hover for tooltips' },
    ],
    progress: '42%',
  },
  'P1-04': {
    file: 'Tutorial-Page-1---04-Metric-Selection', name: 'Tutorial Page 1 - 04 Metric Selection', kicker: K(4), title: 'Selecting a Metric', titleSize: 16,
    lead: 'Click any metric card to dive deeper:', leadGap: 10,
    blocks: [
      { type: 'metricTiles', names: ['Livability', 'Housing', 'Transit', 'Emissions'] },
      { type: 'callout', text: 'The visualization panel updates automatically for your selected metric.' },
    ],
    progress: '56%',
  },
  'P1-05': {
    file: 'Tutorial-Page-1---05-Visualization-Modes', name: 'Tutorial Page 1 - 05 Visualization Modes', kicker: K(5), title: 'Switching Visualization Modes', titleSize: 16,
    wide: true, lead: 'Use view mode buttons to explore:', leadGap: 10,
    blocks: [
      { type: 'pills', items: ['Trend', 'Compare', 'Ranking'], active: 0 },
      { type: 'modes', items: [['📈', 'Trend', '10-year historical vs benchmark.'], ['📊', 'Compare', 'Bar chart with your city in blue tag.'],
        ['🏆', 'Ranking', 'Table with Rank, Value, Trend, YoY, Gap. Use pagination (1-5, 6-10, 11-12).']] },
    ],
    progress: '70%',
  },
  'P1-06': {
    file: 'Tutorial-Page-1---06-Navigation', name: 'Tutorial Page 1 - 06 Navigation', kicker: K(6), title: 'Page Navigation', titleSize: 16,
    lead: 'Navigate between analysis pages:', leadGap: 10,
    blocks: [
      { type: 'pageList', items: [['📊', 'Executive Summary', 'Multi-dimensional overview'], ['🎯', 'Performance', 'Detailed dimension cards'],
        ['🏆', 'Ranking', 'Comparative city positions'], ['📈', 'Temporal Analysis', 'Trends over time']] },
      { type: 'hint', text: 'Use page navigation controls to explore each analysis view.' },
    ],
    progress: '85.7%',
  },
  'P1-07': {
    file: 'Tutorial-Page-1---07-Complete', name: 'Tutorial Page 1 - 07 Complete', kicker: K(7), title: "You're Ready to Explore!", titleSize: 17,
    lead: 'You now have all the knowledge to navigate and analyze the dashboard.', leadGap: 12,
    blocks: [
      { type: 'takeaways', gap: 12, items: ['Use filters to select scope', 'Explore KPI cards', 'Select metrics to dive deeper', 'Switch Trend/Compare/Ranking', 'Navigate via left sidebar', 'Hover for tooltips'] },
      { type: 'spacer', height: 28, gap: 9 },
      { type: 'footnote', text: 'Click Tutorial button anytime to revisit' },
    ],
    progress: '100%',
  },
  'P2-01': TEXT_STEP('Tutorial-Page-2---01-Welcome', 'Tutorial Page 2 - 01 Welcome', K(1), 'City Performance Metrics Overview',
    'This page provides a comprehensive multi-dimensional view of urban performance across five key areas simultaneously.', '20%'),
  'P2-02': TEXT_STEP('Tutorial-Page-2---02-Radar-Chart', 'Tutorial Page 2 - 02 Radar Chart', K(3), 'Pentagon Radar Chart',
    'The radar chart displays five dimensions at once: Livability, Housing, Transit, Green Space, and Emissions. Larger shapes indicate stronger overall performance.', '40%'),
  'P2-03': TEXT_STEP('Tutorial-Page-2---03-Performance-Insight', 'Tutorial Page 2 - 03 Performance Insight', K(4), 'Performance Analysis Insight',
    "The insight box provides a dynamic narrative analyzing the city's strongest dimension, weakest dimension, and overall balance across all metrics.", '50%'),
  'P2-04': TEXT_STEP('Tutorial-Page-2---04-Performance-Cards', 'Tutorial Page 2 - 04 Performance Cards', K(5, 6), 'Dimension Performance Cards',
    'Each card shows the current score and 10-year trend via sparklines. Hover over cards to view detailed explanations of each dimension.', '67%'),
  'P2-07': COMPLETE('Tutorial-Page-2---07-Complete', 'Tutorial Page 2 - 07 Complete', "You're Ready to Explore!",
    'You now have all the knowledge to analyze multi-dimensional city performance.',
    ['Radar shows all 5 dimensions', 'Review performance insights', 'Check dimension cards & sparklines', 'Monitor overall baseline', 'Hover cards for explanations'], BELL_TIP),
  'P3-01': TEXT_STEP('Tutorial-Page-3---01-Welcome', 'Tutorial Page 3 - 01 Welcome', K(1), 'City Rankings Dashboard',
    'This page provides comparative rankings across all cities for each of the five key urban performance dimensions, allowing you to see how your selected city performs relative to others.', '14.3%'),
  'P3-02': FILTERS('Tutorial-Page-3---02-Filters', 'Tutorial Page 3 - 02 Filters', '28.6%'),
  'P3-03': TEXT_STEP('Tutorial-Page-3---03-City-Highlight', 'Tutorial Page 3 - 03 City Highlight', K(3), 'Understanding the Rankings',
    ['Each section displays all cities ranked by their performance in one specific dimension. Your selected city is ', { strong: 'highlighted in blue' },
      ', making it easy to identify its position among all competitors.'], '42.9%'),
  'P3-04': TEXT_STEP('Tutorial-Page-3---04-Rank-Details', 'Tutorial Page 3 - 04 Rank Details', K(4), 'Ranking Position Details',
    "At the bottom of each dimension section, you'll see the selected city's current rank position (e.g., #8, #12) and year-over-year change indicators showing improvement or decline. Hover over each rank to understand how the ranking is calculated.", '57.1%'),
  'P3-05': TEXT_STEP('Tutorial-Page-3---05-Analysis', 'Tutorial Page 3 - 05 Analysis', K(5), 'Comparative Analysis',
    "Use this page to identify competitive strengths and weaknesses. Compare your city's ranking across all five dimensions to understand where it excels and where opportunities for improvement exist relative to peer cities.", '71.4%'),
  'P3-06': COMPLETE('Tutorial-Page-3---06-Complete', 'Tutorial Page 3 - 06 Complete', "You're Ready to Compare!",
    'You now have all the knowledge to analyze competitive city rankings across dimensions.',
    ['Each section shows one dimension ranking', 'Blue highlights your selected city', 'Compare positions across all 5 areas', 'Track YoY changes at bottom', 'Identify strengths & opportunities'],
    'Use the notification bell to track when cities move up or down in rankings'),
  'P4-01': TEXT_STEP('Tutorial-Page-4---01-Welcome', 'Tutorial Page 4 - 01 Welcome', K(1), 'Temporal Analysis',
    "This page reveals how your selected city's performance has evolved over time across all five key dimensions, highlighting trends, patterns, and year-over-year changes from 2015 to 2024.", '14.3%'),
  'P4-02': TEXT_STEP('Tutorial-Page-4---02-Line-Chart', 'Tutorial Page 4 - 02 Line Chart', K(3), 'Trend Line Chart',
    "The line chart shows trends from 2015 to 2024, comparing your selected city's performance against the overall average of all cities in the analysis across each dimension.", '28.6%'),
  'P4-03': TEXT_STEP('Tutorial-Page-4---03-Trend-Classification', 'Tutorial Page 4 - 03 Trend Classification', K(4), 'Trend Classification Logic',
    'Each metric is classified as improving ↗ (+5% or more), declining ↘ (-5% or more), or stable → (between -5% and +5%) by comparing the first year (2015) against the last year (2024) values.', '42.9%'),
  'P4-04': TEXT_STEP('Tutorial-Page-4---04-Overall-Performance', 'Tutorial Page 4 - 04 Overall Performance', K(5), 'Overall Performance Score',
    'This card shows a weighted composite score tracking overall city progress from 2015 to 2024, highlighting the strongest performer and the metric needing attention. Hover over the card for detailed weights and methodology.', '57.1%'),
  'P4-07': COMPLETE('Tutorial-Page-4---07-Complete', 'Tutorial Page 4 - 07 Complete', "You're Ready to Explore!",
    'You now have all the knowledge to analyze temporal performance trends across all city dimensions.',
    ['Track trends from 2015-2024', 'Compare city vs overall average', 'Understand improving/declining/stable logic', 'Review overall performance score', 'Hover cards for methodology details'], BELL_TIP),
};

const plain = (parts) => (Array.isArray(parts) ? parts.map((p) => (typeof p === 'string' ? p : p.strong)).join('') : parts);

function blockText(b) {
  switch (b.type) {
    case 'filterSteps': return '① Click the Filter icon ② Select Year and City';
    case 'note': case 'callout': case 'hint': case 'footnote': return b.text;
    case 'kpiTiles': return b.tiles.map(([l, s]) => `${l}: ${s}`).join('. ');
    case 'tip': return `${b.label} ${b.text}`;
    case 'metricTiles': return b.names.join(', ');
    case 'pills': return b.items.join(' / ');
    case 'modes': case 'pageList': return b.items.map(([, n, t]) => `${n}: ${t}`).join(' ');
    case 'takeaways': return 'Key Takeaways: ' + b.items.join('; ');
    case 'proTip': return `Pro tip: ${b.text}`;
    default: return '';
  }
}

/** The 23 measures: source path, measure name, step label, title, plain-text body, progress width. */
export const MEASURES = Object.freeze(Object.fromEntries(Object.entries(MEASURE_DEFS).map(([key, m]) => [key, Object.freeze({
  key, source: DIR + m.file + '.dax', measureName: m.name, kicker: m.kicker, title: m.title, titleSize: m.titleSize, wide: Boolean(m.wide),
  lead: plain(m.lead), body: [plain(m.lead), ...m.blocks.map(blockText).filter(Boolean)].join(' '), progress: m.progress,
})])));

// ------------------------------------------------------------------ report geometry
// One entry per bookmark group "Tutorial 0N" (folder name), in sequence. Boxes are absolute canvas px
// [x, y, w, h, z] from report-layouts/city.json (group children are stored relative to their group upstream).
// arrow = shape "triangleRight" [x, y, w, h, rotation angle, z]; buttons = image visuals by their SVG text.
const step = (group, measure, visual, arrow, buttons, target = null) => ({ group, measure, visual, arrow, buttons, target });
const FILTER_TARGET = ['filter-icon', 'Filter icon', [1148.82, 28.57, 21.18, 34.71]];
const NAV_TARGET = ['page-navigator', 'Page navigator', [46.78, 131.07, 150.36, 161.07]];
const TRIGGER = [28.89, 591.11, 100, 40];
const DIM = { color: '#002F49', transparency: 53, radius: 30 };

const PAGE_DEFS = {
  'executive-summary': {
    name: 'Executive Summary', section: '001_Executive Summary', trigger: TRIGGER, dim: DIM, reachable: true,
    steps: [
      step('07000_Tutorial 01', 'P1-01', [507.78, 283, 361.11, 221.11, 1000], null, { start: [570, 440, 98.89, 30, 2000], close: [772.22, 321, 38.24, 14.71, 3000] }),
      step('06000_Tutorial 02', 'P1-02', [819.43, 50, 361, 238, 1000], [1101.11, 58.89, 43.33, 41.11, 180, 3000], { close: [1080, 101, 38.24, 14.71, 2000], next: [1080, 121, 38.67, 14.67, 2000] }, FILTER_TARGET),
      step('05000_Tutorial 03', 'P1-03', [381.11, 273.33, 361.11, 298.89, 1000], [416.67, 284.44, 43.33, 41.11, 90, 3000], { close: [644, 304, 38.24, 14.71, 2000], next: [644, 324, 38.67, 14.67, 2000] },
        ['kpi-cards', 'KPI cards', [243, 114.44, 984.56, 173]]),
      step('04000_Tutorial 04', 'P1-04', [566.67, 127.78, 361.11, 298.89, 1000], [605, 352.22, 43.33, 41.11, 0, 3000], { close: [823.67, 159.22, 38.24, 14.71, 2000], next: [823.67, 179.22, 38.67, 14.67, 2000] },
        ['metric-tiles', 'Metric tiles', [254, 326, 369, 345]]),
      step('03000_Tutorial 05', 'P1-05', [667.78, 354.44, 342.22, 321.11, 1000], [947.78, 364.44, 43.33, 41.11, 180, 2000], { close: [925.44, 544.44, 38.24, 14.71, 3000], next: [925.44, 564.44, 38.67, 14.67, 3000] },
        ['view-toggle', 'Trend / Compare / Ranking toggle', [996, 336, 220, 25]]),
      step('02000_Tutorial 06', 'P1-06', [197.78, 203.33, 326.67, 355.56, 1000], [216.67, 211.11, 43.33, 41.11, 90, 3000], { close: [440, 240, 38.24, 14.71, 2000], next: [440, 260, 38.67, 14.67, 2000] }, NAV_TARGET),
      step('01000_Tutorial 07', 'P1-07', [556.67, 217.78, 326.67, 368.89, 1000], null, { finish: [611.11, 491.1, 222.22, 32.22, 2000] }),
    ],
  },
  performance: {
    name: 'Performance', section: '002_Performance', trigger: TRIGGER, dim: DIM, reachable: true,
    steps: [
      step('06000_Tutorial 01 - Page 01', 'P2-01', [521.11, 254.44, 361.11, 256.67, 1000], null, { start: [585.56, 426.67, 98.89, 30, 2000], close: [775.56, 289.11, 38.24, 14.71, 3000] }),
      step('05000_Tutorial 02 - Page 01', 'P1-02', [819.43, 50, 361, 238, 1000], [1101.11, 58.89, 43.33, 41.11, 180, 3000], { close: [1080, 101, 38.24, 14.71, 2000], next: [1080, 121, 38.67, 14.67, 2000] }, FILTER_TARGET),
      step('04000_Tutorial 03 - Page 01', 'P2-02', [638.89, 421.11, 361.11, 298.89, 1000], [674.44, 432.22, 43.33, 41.11, 90, 3000], { close: [901.78, 451.78, 38.24, 14.71, 2000], next: [901.78, 471.78, 38.67, 14.67, 2000] },
        ['radar', 'Radar chart', [215, 201, 515, 508]]),
      step('03000_Tutorial 04 - Page 01', 'P2-03', [674.44, 164.44, 361.11, 298.89, 1000], [706, 173, 43.33, 41.11, 90, 3000], { close: [932, 314, 38.24, 14.71, 2000], next: [932, 334, 38.67, 14.67, 2000] },
        ['insight', 'Performance insight', [238, 98.89, 471.11, 210]]),
      step('02000_Tutorial 05 - Page 01', 'P2-04', [410.78, 352, 342.22, 321.11, 1000], [685.56, 364.44, 43.33, 41.11, 180, 2000], { close: [668, 520, 38.24, 14.71, 3000], next: [668, 540, 38.67, 14.67, 3000] },
        ['dimension-cards', 'Dimension cards', [748.89, 99, 479.11, 598.67]]),
      step('01000_Tutorial 06 - Page 01', 'P1-06', [197.78, 203.33, 326.67, 355.56, 1000], [216.67, 211.11, 43.33, 41.11, 90, 3000], { close: [440, 240, 38.24, 14.71, 2000], next: [440, 260, 38.67, 14.67, 2000] }, NAV_TARGET),
      step('00000_Tutorial 07 - Page 01', 'P2-07', [556.67, 152.22, 326.67, 458.89, 1000], null, { finish: [611.11, 495, 222.22, 32.22, 2000] }),
    ],
  },
  ranking: {
    name: 'Ranking', section: '003_Ranking', trigger: TRIGGER, dim: DIM, reachable: true,
    steps: [
      step('-06001_Tutorial 01 - Page 01', 'P3-01', [521.11, 254.44, 361.11, 256.67, 1000], null, { start: [585.56, 440, 98.89, 30, 2000], close: [775.56, 289.11, 38.24, 14.71, 3000] }),
      step('-00001_Tutorial 02 - Page 01', 'P3-02', [845.83, 52.5, 300, 223.33, 2500], [1101.11, 58.89, 43.33, 41.11, 180, 3000], { close: [1080, 101, 38.24, 14.71, 2750], next: [1080, 121, 38.67, 14.67, 2750] }, FILTER_TARGET),
      step('-01001_Tutorial 03 - Page 01', 'P3-03', [638.89, 421.11, 361.11, 298.89, 1000], [674.44, 432.22, 43.33, 41.11, 90, 3000], { close: [906, 588, 38.24, 14.71, 2000], next: [906, 608, 38.67, 14.67, 2000] },
        ['ranking-bars', 'Ranking bar charts', [238, 148, 992, 362]]),
      step('-02001_Tutorial 04 - Page 01', 'P3-04', [746.94, 280.69, 361.11, 298.89, 1000], [781, 501, 43.33, 41.11, 0, 3000], { close: [1013, 466, 38.24, 14.71, 2000], next: [1013, 486, 38.67, 14.67, 2000] },
        ['rank-cards', 'Rank cards', [237.78, 505.67, 993, 186]]),
      step('-03001_Tutorial 05 - Page 01', 'P3-05', [920.78, 17, 342.22, 321.11, 1000], [946, 237, 43.33, 41.11, 0, 2000], { close: [1178, 201, 38.24, 14.71, 3000], next: [1178, 221, 38.67, 14.67, 3000] },
        ['ranking-sections', 'All five ranking sections', [237.78, 113, 993.64, 578.67]]),
      step('-04001_Tutorial 06 - Page 01', 'P1-06', [197.78, 203.33, 326.67, 355.56, 1000], [216.67, 211.11, 43.33, 41.11, 90, 3000], { close: [440, 240, 38.24, 14.71, 2000], next: [440, 260, 38.67, 14.67, 2000] }, NAV_TARGET),
      step('-05001_Tutorial 07 - Page 01', 'P3-06', [556.67, 152.22, 326.67, 458.89, 1000], null, { finish: [611.11, 485, 222.22, 32.22, 2000] }),
    ],
  },
  'temporal-analysis': {
    name: 'Temporal Analysis', section: '004_Temporal Analysis', trigger: TRIGGER, dim: DIM, reachable: true,
    steps: [
      step('06000_Tutorial 01 - Page 01', 'P4-01', [521.11, 254.44, 361.11, 256.67, 1000], null, { start: [585.56, 436, 98.89, 30, 2000], close: [775.56, 289.11, 38.24, 14.71, 3000] }),
      step('05000_Tutorial 02 - Page 01', 'P1-02', [819.43, 50, 361, 238, 1000], [1101.11, 58.89, 43.33, 41.11, 180, 3000], { close: [1080, 101, 38.24, 14.71, 2000], next: [1080, 121, 38.67, 14.67, 2000] }, FILTER_TARGET),
      step('04000_Tutorial 03 - Page 01', 'P4-02', [640, 421.82, 360.91, 298.18, 1000], [674.44, 432.22, 43.33, 41.11, 90, 3000], { close: [901.78, 451.78, 38.24, 14.71, 2000], next: [901.78, 471.78, 38.67, 14.67, 2000] },
        ['line-charts', 'Trend line charts', [256, 106, 969, 580]]),
      step('03000_Tutorial 04 - Page 01', 'P4-03', [674.44, 164.44, 361.11, 298.89, 1000], [706, 173, 43.33, 41.11, 90, 3000], { close: [937, 333, 38.24, 14.71, 2000], next: [937, 353, 38.67, 14.67, 2000] },
        ['trend-classification', 'First trend chart and its classification', [256, 106, 464, 174]]),
      step('02000_Tutorial 05 - Page 01', 'P4-04', [467.92, 290.57, 342.22, 321.11, 1000], [743, 510, 43, 41, 270, 2000], { close: [721, 472.57, 38.24, 14.71, 3000], next: [721, 492.57, 38.67, 14.67, 3000] },
        ['overall-performance', 'Overall performance card', [756, 510, 461, 149]]),
      step('01000_Tutorial 06 - Page 01', 'P1-06', [197.78, 203.33, 326.67, 355.56, 1000], [216.67, 211.11, 43.33, 41.11, 90, 3000], { close: [440, 240, 38.24, 14.71, 2000], next: [440, 260, 38.67, 14.67, 2000] }, NAV_TARGET),
      step('00000_Tutorial 07 - Page 01', 'P4-07', [556.67, 152.22, 326.67, 458.89, 1000], null, { finish: [611.11, 512, 222.22, 32.22, 2000] }),
    ],
  },
};
// Page "10 Year Overview" carries copies of the Temporal groups (Background Filter without rounded corners) but no
// Tutorial button, and its buttons open the Temporal page's bookmarks (SOURCE.md N4). Kept for completeness.
PAGE_DEFS['ten-year-overview'] = {
  name: '10 Year Overview', section: '005_10 Year Overview', trigger: null, dim: { ...DIM, radius: 0 }, reachable: false,
  steps: PAGE_DEFS['temporal-analysis'].steps.map((s) => ({ ...s, target: null })),
};

const box = ([x, y, w, h, z]) => Object.freeze({ x, y, w, h, z });
const BUTTON_TEXT = Object.freeze({ close: 'CLOSE', next: 'NEXT', start: 'Start Tutorial', finish: 'Close Tutorial and Explore', back: 'BACK' });
const BUTTON_LABEL = Object.freeze({ close: 'Close tutorial', next: 'Next step', start: 'Start Tutorial', finish: 'Close Tutorial and Explore', back: 'Back to previous step' });
const BUTTON_ACTION = Object.freeze({ close: 'close', next: 'next', start: 'next', finish: 'close', back: 'prev' });

function pageEntry([key, p]) {
  const count = p.steps.length;
  const steps = p.steps.map((s, i) => {
    const m = MEASURES[s.measure];
    const buttons = Object.entries(s.buttons).map(([kind, b]) => Object.freeze({ kind, text: BUTTON_TEXT[kind], label: BUTTON_LABEL[kind], action: BUTTON_ACTION[kind], ...box(b) }))
      .sort((a, b) => a.y - b.y || a.x - b.x);
    return Object.freeze({
      n: i + 1, group: s.group, measure: s.measure, source: m.source, measureName: m.measureName,
      kicker: m.kicker, title: m.title, body: m.body, progress: m.progress,
      visual: box(s.visual),
      arrow: s.arrow ? Object.freeze({ x: s.arrow[0], y: s.arrow[1], w: s.arrow[2], h: s.arrow[3], angle: s.arrow[4], z: s.arrow[5] }) : null,
      buttons: Object.freeze(buttons),
      target: s.target ? Object.freeze({ key: s.target[0], label: s.target[1], ...box(s.target[2]) }) : null,
    });
  });
  return [key, Object.freeze({
    key, page: p.name, section: 'src/Report/sections/' + p.section, reachable: p.reachable, count,
    trigger: p.trigger ? Object.freeze({ x: p.trigger[0], y: p.trigger[1], w: p.trigger[2], h: p.trigger[3] }) : null,
    dim: Object.freeze({ ...p.dim }), steps: Object.freeze(steps),
  })];
}

/** Per report page: its 7 steps (source measure, copy, card visual box, arrow, buttons, target box). */
export const TUTORIALS = Object.freeze(Object.fromEntries(Object.entries(PAGE_DEFS).map(pageEntry)));

export const SOURCE = Object.freeze({
  ...CITY_SOURCE,
  paths: Object.freeze(Object.values(MEASURES).map((m) => m.source)),
  layout: Object.freeze(['src/Report/sections/00{1..5}_*/visualContainers (groups "Tutorial 0N")', 'src/Report/bookmarks/*Tutorial*']),
  canvas: CANVAS,
});

// ------------------------------------------------------------------ model
/** The page's tutorial; only own keys count, so "constructor" or "toString" are unknown pages like any other. */
function tutorialFor(page) {
  if (typeof page !== 'string' || !Object.hasOwn(TUTORIALS, page)) throw new RangeError(`page must be one of ${Object.keys(TUTORIALS).join(', ')}`);
  return TUTORIALS[page];
}

/**
 * @param {{page: keyof TUTORIALS, step?: number}} input  step is 1-based (default 1)
 */
export function computeTutorialStep(input) {
  if (!input || typeof input !== 'object') throw new TypeError('input must be an object');
  const t = tutorialFor(input.page);
  const n = input.step ?? 1;
  if (!Number.isInteger(n) || n < 1 || n > t.count) throw new RangeError(`step must be an integer from 1 to ${t.count}`);
  const s = t.steps[n - 1];
  const buttons = [...s.buttons];
  if (n > 1) {
    // Added control (D4): the source has no way back. Placed left of the top button, revealed on keyboard focus.
    const ref = buttons[0];
    const h = 14.71;
    buttons.unshift(Object.freeze({ kind: 'back', text: BUTTON_TEXT.back, label: BUTTON_LABEL.back, action: 'prev',
      x: Math.round((ref.x - 4 - 38.24) * 100) / 100, y: Math.round((ref.y + (ref.h - h) / 2) * 100) / 100, w: 38.24, h, z: ref.z, added: true }));
  }
  return {
    page: t.key, pageName: t.page, reachable: t.reachable, count: t.count, step: n, dim: t.dim,
    ...s, buttons, isFirst: n === 1, isLast: n === t.count, prev: n > 1 ? n - 1 : null, next: n < t.count ? n + 1 : null,
  };
}

// ------------------------------------------------------------------ markup
const e = escapeHtml;
const vars = (b) => `--x:${b.x};--y:${b.y};--w:${b.w};--h:${b.h};--z:${b.z}`;
// Emoji and bullets stay plain text inside the run, as in the measures (a wrapping span shifts glyph positions).
const emoji = (glyph) => glyph;
const rich = (parts) => (Array.isArray(parts) ? parts.map((p) => (typeof p === 'string' ? e(p) : `<strong class="ctu-blue">${e(p.strong)}</strong>`)).join('') : e(parts));

/** The measure's filter icon (data-URI SVG upstream), inline so forced colours can recolour it. */
const FILTER_ICON = '<svg class="ctu-ico ctu-ico--filter" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">'
  + '<path d="M22 3H2l8 9.46V19l4 2v-8.54L22 3z" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
/** The measure's bell with its 6 s "calmPulse" dot (data-URI SVG upstream); the pulse stops under reduced motion. */
const BELL_ICON = '<svg class="ctu-ico ctu-ico--bell" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">'
  + '<path d="M18 8C18 4.686 15.314 2 12 2S6 4.686 6 8v5.5L4 17h16l-2-3.5V8z" stroke="#ffffff" stroke-width="2" stroke-linejoin="round"/>'
  + '<path d="M10 20c0 1.105.895 2 2 2s2-.895 2-2" stroke="#ffffff" stroke-width="2" stroke-linecap="round"/>'
  + '<circle class="ctu-ico__dot" cx="18" cy="6" r="4" fill="#E67E22"/></svg>';

function renderBlock(b) {
  switch (b.type) {
    case 'spacer':
      return `<div class="ctu-spacer" data-h="${b.height}" data-gap="${b.gap}" aria-hidden="true"></div>`;
    case 'filterSteps':
      return '<div class="ctu-callout ctu-callout--steps">'
        + `<div class="ctu-steps__line ctu-steps__line--icon"><span class="ctu-num">①</span> Click the <strong>Filter icon</strong> ${FILTER_ICON}</div>`
        + '<div class="ctu-steps__line"><span class="ctu-num">②</span> Select <strong>Year</strong> and <strong>City</strong></div></div>';
    case 'note':
      return `<p class="ctu-note">${e(b.text)}</p>`;
    case 'kpiTiles':
      return '<ul class="ctu-grid" role="list">' + b.tiles.map(([label, sub]) => `<li class="ctu-tile"><div class="ctu-tile__label">${e(label)}</div><div class="ctu-tile__sub">${e(sub)}</div></li>`).join('') + '</ul>';
    case 'tip':
      return `<p class="ctu-tip">${emoji(b.emoji)} <strong>${e(b.label)}</strong> ${e(b.text)}</p>`;
    case 'metricTiles':
      return '<ul class="ctu-grid" role="list">' + b.names.map((name) => `<li class="ctu-tile ctu-tile--metric"><div class="ctu-tile__name">${e(name)}</div></li>`).join('') + '</ul>';
    case 'callout':
      return `<p class="ctu-callout ctu-callout--text">${e(b.text)}</p>`;
    case 'pills':
      return '<ul class="ctu-pills" role="list">' + b.items.map((item, i) => `<li class="ctu-pill" data-active="${i === b.active}">${e(item)}</li>`).join('') + '</ul>';
    case 'modes':
      return '<ul class="ctu-modes" role="list">' + b.items.map(([glyph, name, text]) => `<li class="ctu-mode"><div class="ctu-mode__name">${emoji(glyph)} ${e(name)}</div><div class="ctu-mode__text">${e(text)}</div></li>`).join('') + '</ul>';
    case 'pageList':
      return '<ul class="ctu-pages" role="list">' + b.items.map(([glyph, name, text]) => `<li class="ctu-pages__item"><div class="ctu-pages__name">${emoji(glyph)} ${e(name)}</div>${e(text)}</li>`).join('') + '</ul>';
    case 'hint':
      return `<p class="ctu-hint">${e(b.text)}</p>`;
    case 'takeaways':
      return `<div class="ctu-takeaways" data-gap="${b.gap}"><p class="ctu-takeaways__title">${emoji('✨')} Key Takeaways:</p><ul class="ctu-takeaways__list" role="list">`
        + b.items.map((item) => `<li>• ${e(item)}</li>`).join('') + '</ul></div>';
    case 'proTip':
      return `<div class="ctu-protip">${BELL_ICON}<p class="ctu-protip__text"><span class="ctu-protip__label">Pro tip:</span> ${e(b.text)}</p></div>`;
    case 'footnote':
      return `<p class="ctu-footnote">${e(b.text)}</p>`;
    default:
      throw new RangeError(`unknown block ${b.type}`);
  }
}

let counter = 0;

/** One measure's card (the HTML Content visual's content): step label, title, lead, blocks, progress bar. */
export function renderTutorialCard(measureKey, options = {}) {
  const { idPrefix } = options ?? {};
  const def = Object.hasOwn(MEASURE_DEFS, measureKey) ? MEASURE_DEFS[measureKey] : null;
  if (!def) throw new RangeError(`unknown measure ${measureKey}`);
  const id = idStem(idPrefix, `ctu-${++counter}`);
  return `<div class="ctu-card${def.wide ? ' ctu-card--wide' : ''}" data-measure="${e(measureKey)}">`
    + `<p class="ctu-kicker" id="${id}-kicker">${e(def.kicker)}</p>`
    + `<h2 class="ctu-title" id="${id}-title" data-size="${def.titleSize}">${e(def.title)}</h2>`
    + `<p class="ctu-lead" id="${id}-lead" data-gap="${def.leadGap}">${rich(def.lead)}</p>`
    + def.blocks.map(renderBlock).join('')
    + `<div class="ctu-progress" aria-hidden="true"><div class="ctu-progress__fill" style="--ctu-progress:${e(def.progress)}"></div></div>`
    + '</div>';
}

/**
 * Button art: the image visuals' report sourceUrl SVGs, byte for byte (default, and hover = press), drawn as the image
 * visual draws them (an <img> fitted with object-fit: contain). BACK is original art in the same style (D4).
 */
const BUTTON_IMAGES = Object.freeze({
  close: Object.freeze(['data:image/svg+xml;charset=utf-8,%3Csvg%20width%3D%2260%22%20height%3D%2224%22%20viewBox%3D%220%200%2060%2024%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3Crect%20x%3D%220.5%22%20y%3D%220.5%22%20width%3D%2259%22%20height%3D%2223%22%20rx%3D%223.5%22%20fill%3D%22transparent%22%20stroke%3D%22%23ffffff%22%20stroke-opacity%3D%220.3%22%2F%3E%3Ctext%20x%3D%2210%22%20y%3D%2216%22%20font-family%3D%22Segoe%20UI%2C%20sans-serif%22%20font-size%3D%2211%22%20font-weight%3D%22600%22%20fill%3D%22%23ffffff%22%3ECLOSE%3C%2Ftext%3E%3Cpath%20d%3D%22M48%208l4%204m-4%200l4-4%22%20stroke%3D%22%23ffffff%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%2F%3E%3C%2Fsvg%3E',
    'data:image/svg+xml;charset=utf-8,%3Csvg%20width%3D%2260%22%20height%3D%2224%22%20viewBox%3D%220%200%2060%2024%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3Crect%20x%3D%220.5%22%20y%3D%220.5%22%20width%3D%2259%22%20height%3D%2223%22%20rx%3D%223.5%22%20fill%3D%22%23ffffff%22%20fill-opacity%3D%220.1%22%20stroke%3D%22%23ffffff%22%20stroke-opacity%3D%220.5%22%2F%3E%3Ctext%20x%3D%2210%22%20y%3D%2216%22%20font-family%3D%22Segoe%20UI%2C%20sans-serif%22%20font-size%3D%2211%22%20font-weight%3D%22600%22%20fill%3D%22%23ffffff%22%3ECLOSE%3C%2Ftext%3E%3Cpath%20d%3D%22M48%208l4%204m-4%200l4-4%22%20stroke%3D%22%23ffffff%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%2F%3E%3C%2Fsvg%3E']),
  next: Object.freeze(['data:image/svg+xml;charset=utf-8,%3Csvg%20width%3D%2260%22%20height%3D%2224%22%20viewBox%3D%220%200%2060%2024%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3Crect%20width%3D%2260%22%20height%3D%2224%22%20rx%3D%224%22%20fill%3D%22%234A9B9B%22%2F%3E%3Ctext%20x%3D%2212%22%20y%3D%2216%22%20font-family%3D%22Segoe%20UI%2C%20sans-serif%22%20font-size%3D%2211%22%20font-weight%3D%22600%22%20fill%3D%22%23ffffff%22%3ENEXT%3C%2Ftext%3E%3Cpath%20d%3D%22M48%208l4%204-4%204%22%20stroke%3D%22%23ffffff%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E',
    'data:image/svg+xml;charset=utf-8,%3Csvg%20width%3D%2260%22%20height%3D%2224%22%20viewBox%3D%220%200%2060%2024%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3Crect%20width%3D%2260%22%20height%3D%2224%22%20rx%3D%224%22%20fill%3D%22%233d8282%22%2F%3E%3Ctext%20x%3D%2212%22%20y%3D%2216%22%20font-family%3D%22Segoe%20UI%2C%20sans-serif%22%20font-size%3D%2211%22%20font-weight%3D%22600%22%20fill%3D%22%23ffffff%22%3ENEXT%3C%2Ftext%3E%3Cpath%20d%3D%22M48%208l4%204-4%204%22%20stroke%3D%22%23ffffff%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E']),
  start: Object.freeze(['data:image/svg+xml;charset=utf-8,%3Csvg%20width%3D%22120%22%20height%3D%2228%22%20viewBox%3D%220%200%20120%2028%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3Crect%20width%3D%22120%22%20height%3D%2228%22%20rx%3D%225%22%20fill%3D%22%234A9B9B%22%2F%3E%3Ctext%20x%3D%2260%22%20y%3D%2218%22%20font-family%3D%22Segoe%20UI%2C%20sans-serif%22%20font-size%3D%2212%22%20font-weight%3D%22600%22%20fill%3D%22%23ffffff%22%20text-anchor%3D%22middle%22%3EStart%20Tutorial%3C%2Ftext%3E%3C%2Fsvg%3E',
    'data:image/svg+xml;charset=utf-8,%3Csvg%20width%3D%22120%22%20height%3D%2228%22%20viewBox%3D%220%200%20120%2028%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3Crect%20width%3D%22120%22%20height%3D%2228%22%20rx%3D%225%22%20fill%3D%22%233d8282%22%2F%3E%3Ctext%20x%3D%2260%22%20y%3D%2218%22%20font-family%3D%22Segoe%20UI%2C%20sans-serif%22%20font-size%3D%2212%22%20font-weight%3D%22600%22%20fill%3D%22%23ffffff%22%20text-anchor%3D%22middle%22%3EStart%20Tutorial%3C%2Ftext%3E%3C%2Fsvg%3E']),
  finish: Object.freeze(['data:image/svg+xml;charset=utf-8,%3Csvg%20width%3D%22180%22%20height%3D%2228%22%20viewBox%3D%220%200%20180%2028%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3Crect%20width%3D%22180%22%20height%3D%2228%22%20rx%3D%225%22%20fill%3D%22%234A9B9B%22%2F%3E%3Ctext%20x%3D%2290%22%20y%3D%2218%22%20font-family%3D%22Segoe%20UI%2C%20sans-serif%22%20font-size%3D%2212%22%20font-weight%3D%22600%22%20fill%3D%22%23ffffff%22%20text-anchor%3D%22middle%22%3EClose%20Tutorial%20and%20Explore%3C%2Ftext%3E%3C%2Fsvg%3E',
    'data:image/svg+xml;charset=utf-8,%3Csvg%20width%3D%22180%22%20height%3D%2228%22%20viewBox%3D%220%200%20180%2028%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3Crect%20width%3D%22180%22%20height%3D%2228%22%20rx%3D%225%22%20fill%3D%22%233d8282%22%2F%3E%3Ctext%20x%3D%2290%22%20y%3D%2218%22%20font-family%3D%22Segoe%20UI%2C%20sans-serif%22%20font-size%3D%2212%22%20font-weight%3D%22600%22%20fill%3D%22%23ffffff%22%20text-anchor%3D%22middle%22%3EClose%20Tutorial%20and%20Explore%3C%2Ftext%3E%3C%2Fsvg%3E']),
  back: Object.freeze(['data:image/svg+xml;charset=utf-8,%3Csvg%20width%3D%2260%22%20height%3D%2224%22%20viewBox%3D%220%200%2060%2024%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3Crect%20x%3D%220.5%22%20y%3D%220.5%22%20width%3D%2259%22%20height%3D%2223%22%20rx%3D%223.5%22%20fill%3D%22transparent%22%20stroke%3D%22%23ffffff%22%20stroke-opacity%3D%220.3%22%2F%3E%3Cpath%20d%3D%22M12%208l-4%204%204%204%22%20stroke%3D%22%23ffffff%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3Ctext%20x%3D%2218%22%20y%3D%2216%22%20font-family%3D%22Segoe%20UI%2C%20sans-serif%22%20font-size%3D%2211%22%20font-weight%3D%22600%22%20fill%3D%22%23ffffff%22%3EBACK%3C%2Ftext%3E%3C%2Fsvg%3E',
    'data:image/svg+xml;charset=utf-8,%3Csvg%20width%3D%2260%22%20height%3D%2224%22%20viewBox%3D%220%200%2060%2024%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3Crect%20x%3D%220.5%22%20y%3D%220.5%22%20width%3D%2259%22%20height%3D%2223%22%20rx%3D%223.5%22%20fill%3D%22%23ffffff%22%20fill-opacity%3D%220.1%22%20stroke%3D%22%23ffffff%22%20stroke-opacity%3D%220.5%22%2F%3E%3Cpath%20d%3D%22M12%208l-4%204%204%204%22%20stroke%3D%22%23ffffff%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3Ctext%20x%3D%2218%22%20y%3D%2216%22%20font-family%3D%22Segoe%20UI%2C%20sans-serif%22%20font-size%3D%2211%22%20font-weight%3D%22600%22%20fill%3D%22%23ffffff%22%3EBACK%3C%2Ftext%3E%3C%2Fsvg%3E']),
});
const SHEET_TEXT = Object.freeze({ close: 'Close', next: 'Next', start: 'Start Tutorial', finish: 'Close Tutorial and Explore', back: 'Back' });

/**
 * Power BI "triangleRight": a right triangle whose right angle sits bottom-left at 0°; the rotation angle turns it
 * clockwise and the shape is refitted to its box (MEASURED on temporal-analysis.png: at 90° the right angle is
 * top-left, legs along the top and left edges). The 1 px outline (#357B7B) is drawn inside the box.
 */
export function arrowPoints({ w, h, angle }) {
  const i = 0.5;
  const tl = [i, i]; const tr = [w - i, i]; const bl = [i, h - i]; const br = [w - i, h - i];
  const corners = { 0: [tl, bl, br], 90: [tl, tr, bl], 180: [tl, tr, br], 270: [tr, br, bl] }[((angle % 360) + 360) % 360];
  if (!corners) throw new RangeError('arrow angle must be a multiple of 90');
  return corners.map(([x, y]) => `${+x.toFixed(2)},${+y.toFixed(2)}`).join(' ');
}

function renderStepInner(m, id) {
  const arrow = m.arrow
    ? `<svg class="ctu-arrow" style="${vars(m.arrow)}" viewBox="0 0 ${m.arrow.w} ${m.arrow.h}" preserveAspectRatio="none" aria-hidden="true" focusable="false">`
      + `<polygon points="${arrowPoints(m.arrow)}" fill="#4A9B9B" stroke="#357B7B" stroke-width="1"/></svg>`
    : '';
  const buttons = m.buttons.map((b) => `<button type="button" class="ctu-btn" data-kind="${b.kind}" data-action="${b.action}" aria-label="${e(b.label)}" style="${vars(b)}">`
    + `<img class="ctu-btn__img" src="${BUTTON_IMAGES[b.kind][0]}" alt=""><img class="ctu-btn__img ctu-btn__img--hover" src="${BUTTON_IMAGES[b.kind][1]}" alt="">`
    + `<span class="ctu-btn__label">${e(SHEET_TEXT[b.kind])}</span></button>`).join('');
  return `<div class="ctu-v" style="${vars(m.visual)}">${renderTutorialCard(m.measure, { idPrefix: id })}</div>`
    + arrow + `<div class="ctu-actions">${buttons}</div>`;
}

const KEYS_HINT = 'Tutorial dialog. Right and left arrow keys move between steps; Escape closes the tutorial.';

/**
 * Static markup of one step: page dimming, the step card at its report position, arrow and buttons.
 * @param {{page: string, step?: number}} input
 * @param {{idPrefix?: string, layout?: 'canvas' | 'sheet'}} [options]
 */
export function renderTutorialStep(input, options = {}) {
  const { idPrefix, layout = 'canvas' } = options ?? {};
  const m = computeTutorialStep(input);
  if (layout !== 'canvas' && layout !== 'sheet') throw new RangeError('layout must be canvas or sheet');
  const id = idStem(idPrefix, `ctu-${++counter}`);
  return `<div class="ctu" data-layout="${layout}" data-page="${e(m.page)}" data-step="${m.step}">`
    + '<div class="ctu__layer">'
    + `<div class="ctu__dim" data-radius="${m.dim.radius}" aria-hidden="true"></div>`
    + `<div class="ctu-dialog" role="dialog" aria-modal="true" aria-labelledby="${id}-title" aria-describedby="${id}-kicker ${id}-lead ${id}-keys" aria-keyshortcuts="ArrowRight ArrowLeft Escape" tabindex="-1">`
    + `<div class="ctu-dialog__step">${renderStepInner(m, id)}</div>`
    + `<p class="ctu-sr" id="${id}-keys">${KEYS_HINT}</p>`
    + `<p class="ctu-sr" id="${id}-status" role="status" aria-live="polite"></p>`
    + '</div></div></div>';
}

// ------------------------------------------------------------------ behaviour
const FOCUS_ALIAS = { start: 'next' };
const mounted = new WeakSet(); // tutorial layers that a live mount owns
const holding = []; // layers that hold the focus of their document, the last one entered at the end

/**
 * Opens the tutorial of a report page over `target` (an element covering the 1280 x 720 canvas; it is made
 * position: relative if static). At 1000 px visual width and above the steps sit at their report positions,
 * scaled with the target; below, each step is a bottom sheet (SOURCE.md D6).
 * Other content of the target stays; a server-rendered step in it (renderTutorialStep) is replaced.
 * With `focus: false` the step is shown without taking the focus: keys and focus stay with the page until the reader
 * enters it. Of several open tutorials the last one entered holds the focus.
 * @param {Element} target
 * @param {{page: string, step?: number, onClose?: Function, onStep?: Function, targetsFor?: Function,
 *          trigger?: Element, layout?: 'auto'|'canvas'|'sheet', idPrefix?: string, focus?: boolean}} options
 */
export function mountTutorial(target, options = {}) {
  if (!target || typeof target.append !== 'function' || !target.ownerDocument) throw new TypeError('target must be a DOM element');
  const t = tutorialFor(options.page);
  const layoutOption = options.layout ?? 'auto';
  if (!['auto', 'canvas', 'sheet'].includes(layoutOption)) throw new RangeError('layout must be auto, canvas or sheet');
  const doc = target.ownerDocument;
  const win = doc.defaultView;
  const id = idStem(options.idPrefix, `ctu-${++counter}`);
  const active = doc.activeElement;
  const trigger = options.trigger ?? (active && active !== doc.body ? active : null);
  const reduced = () => Boolean(win?.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  let index = options.step ?? 1;
  computeTutorialStep({ page: options.page, step: index }); // validates
  let restorePosition = null;
  if (win?.getComputedStyle(target).position === 'static') { restorePosition = target.style.position; target.style.position = 'relative'; }

  const tpl = doc.createElement('template');
  tpl.innerHTML = renderTutorialStep({ page: options.page, step: index }, { idPrefix: id });
  const root = tpl.content.firstElementChild;
  const served = [...target.children].find((el) => el.classList.contains('ctu') && !mounted.has(el));
  if (served) served.replaceWith(root); else target.append(root);
  mounted.add(root);
  const dialog = root.querySelector('.ctu-dialog');
  const stepEl = root.querySelector('.ctu-dialog__step');
  const status = root.querySelector('.ctu-sr[role="status"]');
  let marked = null;
  let open = true;
  const leave = () => { const i = holding.indexOf(root); if (i >= 0) holding.splice(i, 1); };
  const enter = () => { leave(); holding.push(root); dialog.setAttribute('aria-modal', 'true'); };
  const holds = () => open && holding.filter((layer) => layer.ownerDocument === doc).at(-1) === root;

  function fit() {
    const visual = target.getBoundingClientRect().width;
    const k = target.clientWidth / CANVAS.width;
    root.dataset.layout = layoutOption === 'auto' ? (visual < 1000 ? 'sheet' : 'canvas') : layoutOption;
    root.style.setProperty('--ctu-k', String(k || 1));
    root.style.setProperty('--ctu-transform', Math.abs(k - 1) < 1e-6 || !k ? 'none' : `scale(${k})`);
  }

  function mark(model) {
    if (marked) { marked.removeAttribute('data-tutorial-target'); marked = null; }
    const el = options.targetsFor?.(model) ?? null;
    if (el && typeof el.setAttribute === 'function') {
      marked = el;
      el.setAttribute('data-tutorial-target', model.target?.key ?? 'true');
      if (root.dataset.layout === 'sheet') el.scrollIntoView?.({ block: 'start', behavior: reduced() ? 'auto' : 'smooth' });
    }
  }

  function show(n, { focusKind = null, announce = false } = {}) {
    const model = computeTutorialStep({ page: options.page, step: n });
    index = n;
    root.dataset.step = String(n);
    stepEl.innerHTML = renderStepInner(model, id);
    status.textContent = '';
    const kind = focusKind && (FOCUS_ALIAS[focusKind] ?? focusKind);
    const same = kind ? stepEl.querySelector(`.ctu-btn[data-kind="${kind}"]`) : null;
    if (same) {
      same.focus({ preventScroll: true });
      if (announce) status.textContent = `${model.kicker}: ${model.title}`;
    } else if (holds()) { // the page may turn the steps of a tutorial that the reader has not entered
      dialog.focus({ preventScroll: true });
    }
    mark(model);
    options.onStep?.(model);
    return model;
  }

  function teardown() {
    if (!open) return false;
    open = false;
    leave();
    ro?.disconnect();
    doc.removeEventListener('keydown', onKey, true);
    doc.removeEventListener('focusin', onFocusIn);
    root.removeEventListener('click', onClick);
    if (marked) { marked.removeAttribute('data-tutorial-target'); marked = null; }
    root.remove();
    if (restorePosition !== null) target.style.position = restorePosition;
    return true;
  }

  function close(reason = 'api') {
    const n = index;
    const held = holds(); // without it the focus is somewhere in the page and stays there
    if (!teardown()) return;
    options.onClose?.({ reason, page: options.page, step: n });
    if (held && trigger && trigger.isConnected && typeof trigger.focus === 'function') trigger.focus();
  }

  const api = {
    next(how = {}) { return open && index < t.count ? show(index + 1, how) : null; },
    prev(how = {}) { return open && index > 1 ? show(index - 1, how) : null; },
    goTo(n) {
      if (!open) return null;
      if (!Number.isInteger(n) || n < 1 || n > t.count) throw new RangeError(`step must be an integer from 1 to ${t.count}`);
      return show(n);
    },
    close,
    destroy() { teardown(); },
    get step() { return index; },
    get isOpen() { return open; },
    get element() { return root; },
  };

  function onClick(event) {
    const btn = event.target.closest?.('.ctu-btn');
    if (!btn || !root.contains(btn)) return;
    enter(); // Safari does not focus a clicked button
    const { action, kind } = btn.dataset;
    if (action === 'close') close(kind === 'finish' ? 'finish' : 'close');
    else if (action === 'next') api.next({ focusKind: kind, announce: true });
    else if (action === 'prev') api.prev({ focusKind: kind, announce: true });
  }

  function focusables() {
    return [...dialog.querySelectorAll('.ctu-btn')].filter((b) => !b.disabled && b.getClientRects().length > 0);
  }

  function onKey(event) {
    if (!holds() || event.altKey || event.ctrlKey || event.metaKey) return; // Alt+Left is the browser's way back
    const inside = root.contains(doc.activeElement) || doc.activeElement === doc.body || doc.activeElement == null;
    if (!inside) return;
    const focusKind = doc.activeElement?.dataset?.kind ?? null;
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close('escape'); return; }
    if (event.key === 'ArrowRight' || event.key === 'PageDown') {
      event.preventDefault();
      if (index < t.count) api.next({ focusKind, announce: true });
      return;
    }
    if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
      event.preventDefault();
      if (index > 1) api.prev({ focusKind, announce: true });
      return;
    }
    if (event.key === 'Tab') {
      const list = focusables();
      if (!list.length) { event.preventDefault(); dialog.focus(); return; }
      const first = list[0];
      const last = list[list.length - 1];
      const current = doc.activeElement;
      if (event.shiftKey && (current === first || current === dialog || !root.contains(current))) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (current === last || !root.contains(current))) { event.preventDefault(); first.focus(); }
    }
  }

  function onFocusIn(event) {
    if (!open) return;
    if (root.contains(event.target)) enter();
    else if (holds()) dialog.focus({ preventScroll: true });
  }

  const ro = typeof win?.ResizeObserver === 'function' ? new win.ResizeObserver(() => fit()) : null;
  ro?.observe(target);
  fit();
  root.addEventListener('click', onClick);
  doc.addEventListener('keydown', onKey, true);
  doc.addEventListener('focusin', onFocusIn);
  const first = computeTutorialStep({ page: options.page, step: index });
  if (options.focus !== false) { enter(); dialog.focus({ preventScroll: true }); }
  else dialog.setAttribute('aria-modal', 'false'); // until it is entered, screen readers may read the page around it
  mark(first);
  options.onStep?.(first);
  return api;
}
