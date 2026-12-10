/**
 * The four "How to read" tutorial guides of The World of Peaches, as data.
 *
 * Adapted from "The World of Peaches" by Gus Bavia (MIT License, Copyright (c)
 * 2026 Gus Bavia): gusbavia/the-world-of-peaches at
 * 0692068e53acf75550c0290824f0fc0aa6090a8a, measures "Page 1 - Tutorial Guide" …
 * "Page 4 - Tutorial Guide" (dax/Page-{1..4}---Tutorial-Guide.dax). Copy, icon
 * geometry and order are verbatim (including the measure's "region''s", see
 * SOURCE.md N3). Report geometry comes from src/Report/sections/<page>/
 * visualContainers/*\/config.json (catalog/visual-fidelity/report-layouts/peaches.json).
 */

/** Icon bodies used by the guides (24 x 24 viewBox, stroked). `round` = stroke-linecap round in the source. */
export const GUIDE_ICONS = Object.freeze({
  info: Object.freeze({ body: "<circle cx='12' cy='12' r='10'/><path d='M12 16v-4M12 8h.01'/>" }),
  book: Object.freeze({ body: "<path d='M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z'/><path d='M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z'/>", round: true, join: true }),
  plusSquare: Object.freeze({ body: "<rect x='3' y='3' width='18' height='18' rx='3'/><path d='M12 8v8M8 12h8'/>" }),
  layers: Object.freeze({ body: "<path d='M12 2L2 7l10 5 10-5-10-5z'/><path d='M2 17l10 5 10-5M2 12l10 5 10-5'/>" }),
  arrowLeft: Object.freeze({ body: "<path d='M3 12h18M3 12l7-7M3 12l7 7'/>" }),
  trend: Object.freeze({ body: "<path d='M3 3v18h18'/><path d='M7 14l4-4 4 4 5-5'/>" }),
  pulse: Object.freeze({ body: "<polyline points='22,12 18,12 15,21 9,3 6,12 2,12'/>" }),
  donut: Object.freeze({ body: "<circle cx='12' cy='12' r='10'/><path d='M12 2a10 10 0 0 1 10 10'/><path d='M12 2a10 10 0 0 0-6.5 17.5'/>" }),
  pin: Object.freeze({ body: "<path d='M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z'/><circle cx='12' cy='10' r='3'/>" }),
  podium: Object.freeze({ body: "<path d='M12 15l-3-3h6l-3 3z'/><circle cx='12' cy='7' r='3'/><rect x='4' y='17' width='16' height='3' rx='1'/>" }),
  field: Object.freeze({ body: "<rect x='2' y='6' width='20' height='12' rx='2'/><path d='M6 10h4M6 14h3'/>" }),
  bars: Object.freeze({ body: "<path d='M3 3v18h18'/><path d='M7 17V9M11 17V5M15 17v-4M19 17v-6'/>" }),
  tiles: Object.freeze({ body: "<rect x='3' y='3' width='7' height='7' rx='1'/><rect x='14' y='3' width='7' height='7' rx='1'/><rect x='3' y='14' width='7' height='7' rx='1'/><rect x='14' y='14' width='7' height='7' rx='1'/>" }),
  gauge: Object.freeze({ body: "<circle cx='12' cy='12' r='9'/><path d='M12 3v9l6 3'/>" }),
  columns: Object.freeze({ body: "<path d='M3 3v18h18'/><rect x='7' y='10' width='3' height='8' rx='1'/><rect x='13' y='6' width='3' height='12' rx='1'/>" }),
  sheet: Object.freeze({ body: "<rect x='4' y='2' width='16' height='20' rx='2'/><path d='M8 6h8M8 10h8M8 14h5'/>" }),
  grid: Object.freeze({ body: "<rect x='3' y='3' width='7' height='7'/><rect x='14' y='3' width='7' height='7'/><rect x='3' y='14' width='7' height='7'/><rect x='14' y='14' width='7' height='7'/>" }),
  search: Object.freeze({ body: "<circle cx='11' cy='11' r='8'/><line x1='21' y1='21' x2='16.65' y2='16.65'/>", round: true }),
  chevron: Object.freeze({ body: "<polyline points='6 9 12 15 18 9'/>", round: true }),
  table: Object.freeze({ body: "<rect x='3' y='3' width='18' height='18' rx='2'/><line x1='3' y1='9' x2='21' y2='9'/>", round: true }),
  alert: Object.freeze({ body: "<circle cx='12' cy='12' r='10'/><line x1='12' y1='8' x2='12' y2='12'/><line x1='12' y1='16' x2='12.01' y2='16'/>", round: true }),
});

/**
 * Page 4 colour VARs, by their DAX names. `_Muted` is declared but never used
 * by the measure (kept for completeness).
 */
export const CARD_PALETTE = Object.freeze({
  _Ink: '#3D2F28', _Sub: '#6B5D52', _Muted: '#B8ADA2', _Border: '#EDEBE8', _Accent: '#C96A3A',
  _Green: '#4A7A3B', _Amber: '#E6A23C', _Red: '#C62828', _BgCard: '#FFFFFF', _BgCanvas: '#F5F5F4', _BgWarm: '#FAF6F0',
});

const SUB = 'Each visual on this page explained.';
const item = (icon, title, description, tip) => Object.freeze({ icon, title, description, tip });
const freezeDeep = (value) => {
  if (value && typeof value === 'object') { for (const v of Object.values(value)) freezeDeep(v); Object.freeze(value); }
  return value;
};

export const TUTORIAL_GUIDES = freezeDeep({
  overview: {
    variant: 'panel', page: 'Overview', measure: 'Page 1 - Tutorial Guide', path: 'dax/Page-1---Tutorial-Guide.dax',
    badge: 'HOW TO READ', title: 'Overview Guide', subtitle: SUB,
    items: [
      item('plusSquare', 'Hero Card', 'Main KPI showing global peach production, area, or yield for the latest year. Includes YoY trend arrow.', 'Arrow shows growth or decline vs prior year.'),
      item('layers', 'Export Value', 'Total global peach export value in USD. YoY change tracks trade momentum.', 'Rising exports signal growing international demand.'),
      item('arrowLeft', 'Import Value', 'Total global peach import value in USD. Paired with exports, reveals the trade balance.', 'Compare with exports to spot surplus or deficit.'),
      item('trend', 'Trade Balance', 'Net balance (Exports minus Imports). Includes YoY trend indicator.', 'Deficit means more peach value imported than exported.'),
      item('pulse', 'Trend Chart', 'Stacked area chart showing the selected metric over time. Displays global data by default, or filtered by region using the slicer.', 'Use the region slicer to drill into a specific area.'),
      item('donut', 'Continental Share', 'Donut chart showing selected metric by continent. See which region dominates.', 'Asia leads production; Europe leads trade value.'),
      item('pin', 'Geographic Map', 'Choropleth where color intensity represents country value. Darker shades indicate higher values.', 'Hover for exact values per country.'),
    ],
    note: null,
    // 08000_htmlContent… (bedbc) and 09000_image (3751e) on section 001_Overview; trigger 07000_image (e1dda)
    report: { visual: { x: 239.41, y: 121.48, width: 1011.72, height: 598.52 }, close: { x: 1155, y: 186, width: 22, height: 21 }, trigger: { x: 11.08, y: 497.54, width: 217.85, height: 183.69 } },
  },
  production: {
    variant: 'panel', page: 'Production', measure: 'Page 2 - Tutorial Guide', path: 'dax/Page-2---Tutorial-Guide.dax',
    badge: 'HOW TO READ', title: 'Production Guide', subtitle: SUB,
    items: [
      item('podium', 'Top Producer', 'Country with the highest production volume for the current year.', 'Always based on production metric, not slicer.'),
      item('plusSquare', 'Total Produced', 'Global total for the selected metric. Values are divided by 1,000 for readability.', 'The big number is the worldwide aggregate.'),
      item('field', 'Area Harvested', 'Total hectares of peach orchards harvested globally. Provides land use context.', 'Highlighted when Harvested metric is active.'),
      item('bars', 'Average Yield', 'Global average tonnes per hectare. Measures farming efficiency.', 'Yield trends reveal technology improvements.'),
      item('pulse', 'CAGR', 'Compound Annual Growth Rate for the filtered period. Average yearly change.', 'Positive means growing; negative means declining.'),
      item('tiles', 'Table & Waffle', 'Auto-rotating top countries with production, area, yield, and share. Dot grid shows proportional share.', 'Highlighted row is the leader; dot density shows share.'),
      item('gauge', 'Volume Efficiency', 'Volume vs yield comparison. Identifies high-volume vs high-efficiency producers.', 'Top-right corner means high-volume and high-yield.'),
    ],
    note: null,
    report: { visual: { x: 241, y: 122, width: 1010, height: 598 }, close: { x: 1172.22, y: 186.67, width: 21.11, height: 21.11 }, trigger: { x: 11.08, y: 497.54, width: 217.85, height: 183.69 } },
  },
  trade: {
    variant: 'panel', page: 'Trade', measure: 'Page 3 - Tutorial Guide', path: 'dax/Page-3---Tutorial-Guide.dax',
    badge: 'HOW TO READ', title: 'Trade Guide', subtitle: SUB,
    items: [
      item('layers', 'Trade Insight', 'Summary KPI showing the total export or import value based on the slicer selection.', 'Switch the slicer to compare export vs import totals.'),
      item('columns', 'Bar Chart', "Trade share by continent. Each region''s contribution to global peach exports or imports.", 'Europe and Asia dominate. Toggle slicer to compare.'),
      item('pin', 'Trade Map', 'Choropleth by trade value. Darker shades mean higher volume. Responds to export/import slicer.', 'Exports highlight producers; imports reveal consumers.'),
      item('plusSquare', 'Total Import Value', 'Shows the total import value in USD for the selected year.', 'Complements the Trade Insight KPI.'),
      item('sheet', 'Trade Tower', 'Top ranking of trading countries. Respects the export/import slicer to show the leading nations for each flow.', 'Rankings shift depending on export or import view.'),
    ],
    note: 'Use the Trade Flow slicer (Export / Import) to filter all visuals.',
    report: { visual: { x: 240, y: 122, width: 1011, height: 598 }, close: { x: 1111.92, y: 186.21, width: 21.28, height: 20.39 }, trigger: { x: 11.08, y: 497.54, width: 217.85, height: 183.69 } },
  },
  tabular: {
    variant: 'card', page: 'Tabular View', measure: 'Page 4 - Tutorial Guide', path: 'dax/Page-4---Tutorial-Guide.dax',
    badge: 'HOW TO READ', title: 'Tabular View Guide', subtitle: 'Interactive data explorer for peach production and trade',
    sections: [
      { icon: 'grid', title: 'What this table shows', items: [
        { description: ['A comprehensive view of peach data across 80+ countries. Countries are grouped into expandable sections. Click any group row to expand or collapse its countries. All data comes from FAOSTAT and updates with the selected year.'] },
      ] },
      { icon: 'search', title: 'Toolbar controls', items: [
        { mark: 'Q', tone: 'warm', label: 'Search', description: ['Type any country, continent, or sub-region name to instantly filter the table.'] },
        { mark: 'G', tone: 'accentStrong', label: 'Group by', description: [{ pill: 'Continent', tone: 'accent' }, ' groups by 5 world regions. ', { pill: 'Sub-region', tone: 'warm' }, ' breaks into finer areas. ', { pill: 'Year', tone: 'warm' }, ' shows top 15 producers across 5 years.'] },
        { mark: 'F', tone: 'warm', label: 'Show filter', description: [{ pill: 'All', tone: 'ink' }, ' shows every country. ', { pill: 'Top 5', tone: 'warm' }, ' / ', { pill: 'Top 10', tone: 'warm' }, ' shows leaders. Ranking is based on the active sort column.'] },
        { mark: 'M', tone: 'warm', label: 'Metrics toggle', description: ['Show or hide any column. Build your own view by selecting only the metrics you care about.'] },
      ] },
      { icon: 'chevron', title: 'Column headers & sorting', items: [
        { description: ['Click any column header to sort by that metric. The active sort column shows a ', { text: 'terracotta ▼', tone: 'accent', weight: 600 }, ' indicator. Top/Bottom filters will use the active sort column for ranking.'] },
      ] },
      { icon: 'table', title: 'Understanding the columns', items: [
        { mark: 'P', tone: 'accentSoft', label: 'Production', description: ['Total peach production in tonnes. Heatmap intensity shows relative volume.'] },
        { mark: 'A', tone: 'accentSoft', label: 'Area', description: ['Harvested area in hectares (ha).'] },
        { mark: 'Y', tone: 'accentSoft', label: 'Yield', description: ['Efficiency: tonnes per hectare (t/ha).'] },
        { mark: 'E/I', tone: 'accentSoft', label: 'Export $ / Import $', description: ['Trade values in USD thousands.'] },
        { mark: 'B', tone: 'green', label: 'Balance', description: ['Export minus Import. ', { text: 'Green (+)', tone: 'green', weight: 500 }, ' = net exporter. ', { text: 'Red (-)', tone: 'red', weight: 500 }, ' = net importer.'] },
        { mark: '%', tone: 'accentSoft', label: 'Global Share', description: ['Country production as % of world total with mini progress bar.'] },
      ] },
      { icon: 'alert', title: 'Status indicator (RAG)', items: [
        { description: ['Traffic-light system based on YoY production change and trade balance:'] },
        { rag: [
          { tone: 'green', label: 'Healthy', text: '● Production grew YoY + positive balance' },
          { tone: 'amber', label: 'Watch', text: '● Slight decline or negative balance' },
          { tone: 'red', label: 'At Risk', text: '● Dropped >10% YoY or large deficit' },
        ] },
      ] },
    ],
    tip: { icon: '\u{1F4A1}', text: [{ strong: 'Pro tip:' }, ' Sort by ', { strong: 'Import $' }, ' + ', { strong: 'Top 5' }, ' to find biggest importers, or group by ', { strong: 'Sub-region' }, ' + sort by ', { strong: 'Yield' }, ' to discover efficient growing regions.'] },
    // 04000_htmlContent… (c9807) and 05000_image (a1fbd) on section 004_Tabular View; trigger 03000_image (4ce9e)
    report: { visual: { x: 271.18, y: 140, width: 978.82, height: 550 }, close: { x: 500, y: 193.33, width: 21.11, height: 21.11 }, trigger: { x: 11.08, y: 497.54, width: 217.85, height: 183.69 } },
  },
});

/** Measure order (Page 1..4). */
export const GUIDE_KEYS = Object.freeze(['overview', 'production', 'trade', 'tabular']);

/**
 * Image-visual art from the report theme (StaticResources/RegisteredResources/
 * Peach.Themee8249776197099797.json → visualStyles.image) and the two press-state
 * measures. Stored exactly as the source (already percent-encoded data URIs).
 */
export const BUTTON_ART = freezeDeep({
  trigger: {
    // theme preset "How to Read": default / hover; press = measure "Page 0 - 003.1 - How to Read Hover"
    default: 'data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22220%22%20height%3D%2248%22%20viewBox%3D%220%200%20220%2048%22%3E%3Crect%20x%3D%220%22%20y%3D%220%22%20width%3D%22220%22%20height%3D%2248%22%20rx%3D%2210%22%20fill%3D%22%233D2F28%22%2F%3E%3Cg%20transform%3D%22translate(16%2C14)%22%20fill%3D%22none%22%20stroke%3D%22%23E8906A%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpath%20d%3D%22M1%201.5h4a3%203%200%200%201%203%203v10.5a2.25%202.25%200%200%200-2.25-2.25H1z%22%2F%3E%3Cpath%20d%3D%22M17%201.5h-4a3%203%200%200%200-3%203v10.5a2.25%202.25%200%200%201%202.25-2.25H17z%22%2F%3E%3C%2Fg%3E%3Ctext%20x%3D%2244%22%20y%3D%2220%22%20font-family%3D%22Jost%2Csans-serif%22%20font-size%3D%2211%22%20font-weight%3D%22500%22%20fill%3D%22%23FAF6F0%22%3EHow%20to%20read%3C%2Ftext%3E%3Ctext%20x%3D%2244%22%20y%3D%2234%22%20font-family%3D%22Jost%2Csans-serif%22%20font-size%3D%229%22%20font-weight%3D%22300%22%20fill%3D%22%23C9B8A8%22%3ELearn%20how%20to%20use%20this%20report%3C%2Ftext%3E%3Cg%20transform%3D%22translate(200%2C18)%22%3E%3Cpolyline%20points%3D%220%2C0%205%2C5%200%2C10%22%20fill%3D%22none%22%20stroke%3D%22%23C9B8A8%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fg%3E%3C%2Fsvg%3E',
    hover: 'data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22220%22%20height%3D%2248%22%20viewBox%3D%220%200%20220%2048%22%3E%3Crect%20x%3D%220%22%20y%3D%220%22%20width%3D%22220%22%20height%3D%2248%22%20rx%3D%2210%22%20fill%3D%22%234A3830%22%2F%3E%3Cg%20transform%3D%22translate(16%2C14)%22%20fill%3D%22none%22%20stroke%3D%22%23E8906A%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpath%20d%3D%22M1%201.5h4a3%203%200%200%201%203%203v10.5a2.25%202.25%200%200%200-2.25-2.25H1z%22%2F%3E%3Cpath%20d%3D%22M17%201.5h-4a3%203%200%200%200-3%203v10.5a2.25%202.25%200%200%201%202.25-2.25H17z%22%2F%3E%3C%2Fg%3E%3Ctext%20x%3D%2244%22%20y%3D%2220%22%20font-family%3D%22Jost%2Csans-serif%22%20font-size%3D%2211%22%20font-weight%3D%22500%22%20fill%3D%22%23FAF6F0%22%3EHow%20to%20read%3C%2Ftext%3E%3Ctext%20x%3D%2244%22%20y%3D%2234%22%20font-family%3D%22Jost%2Csans-serif%22%20font-size%3D%229%22%20font-weight%3D%22300%22%20fill%3D%22%23D5CEC7%22%3ELearn%20how%20to%20use%20this%20report%3C%2Ftext%3E%3Cg%20transform%3D%22translate(200%2C18)%22%3E%3Cpolyline%20points%3D%220%2C0%205%2C5%200%2C10%22%20fill%3D%22none%22%20stroke%3D%22%23D5CEC7%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fg%3E%3C%2Fsvg%3E',
    press: 'data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22220%22%20height%3D%2248%22%20viewBox%3D%220%200%20220%2048%22%3E%3Crect%20x%3D%220%22%20y%3D%220%22%20width%3D%22220%22%20height%3D%2248%22%20rx%3D%2210%22%20fill%3D%22%23F0EBE3%22%2F%3E%3Cg%20transform%3D%22translate(16%2C14)%22%20fill%3D%22none%22%20stroke%3D%22%23C96A3A%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpath%20d%3D%22M1%201.5h4a3%203%200%200%201%203%203v10.5a2.25%202.25%200%200%200-2.25-2.25H1z%22%2F%3E%3Cpath%20d%3D%22M17%201.5h-4a3%203%200%200%200-3%203v10.5a2.25%202.25%200%200%201%202.25-2.25H17z%22%2F%3E%3C%2Fg%3E%3Ctext%20x%3D%2244%22%20y%3D%2220%22%20font-family%3D%22Jost%2Csans-serif%22%20font-size%3D%2211%22%20font-weight%3D%22500%22%20fill%3D%22%233D2F28%22%3EHow%20to%20read%3C%2Ftext%3E%3Ctext%20x%3D%2244%22%20y%3D%2234%22%20font-family%3D%22Jost%2Csans-serif%22%20font-size%3D%229%22%20font-weight%3D%22300%22%20fill%3D%22%236B5D52%22%3ELearn%20how%20to%20use%20this%20report%3C%2Ftext%3E%3Cg%20transform%3D%22translate(200%2C18)%22%3E%3Cpolyline%20points%3D%220%2C0%205%2C5%200%2C10%22%20fill%3D%22none%22%20stroke%3D%22%236B5D52%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fg%3E%3C%2Fsvg%3E',
    size: { width: 220, height: 48 },
  },
  close: {
    // theme preset "Close Icon": default / hover; press = measure "Page 0 - 004.1 - Close Icon Hover SVG"
    default: 'data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2232%22%20height%3D%2232%22%20viewBox%3D%220%200%2032%2032%22%3E%3Ccircle%20cx%3D%2216%22%20cy%3D%2216%22%20r%3D%2215.5%22%20fill%3D%22none%22%20stroke%3D%22%236B5D52%22%20stroke-width%3D%221%22%2F%3E%3Cline%20x1%3D%2211%22%20y1%3D%2211%22%20x2%3D%2221%22%20y2%3D%2221%22%20stroke%3D%22%238C7B6B%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%2F%3E%3Cline%20x1%3D%2221%22%20y1%3D%2211%22%20x2%3D%2211%22%20y2%3D%2221%22%20stroke%3D%22%238C7B6B%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%2F%3E%3C%2Fsvg%3E',
    hover: 'data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2232%22%20height%3D%2232%22%20viewBox%3D%220%200%2032%2032%22%3E%3Ccircle%20cx%3D%2216%22%20cy%3D%2216%22%20r%3D%2215.5%22%20fill%3D%22%23F0EBE3%22%20stroke%3D%22%236B5D52%22%20stroke-width%3D%221%22%2F%3E%3Cline%20x1%3D%2211%22%20y1%3D%2211%22%20x2%3D%2221%22%20y2%3D%2221%22%20stroke%3D%22%233D2F28%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%2F%3E%3Cline%20x1%3D%2221%22%20y1%3D%2211%22%20x2%3D%2211%22%20y2%3D%2221%22%20stroke%3D%22%233D2F28%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%2F%3E%3C%2Fsvg%3E',
    press: 'data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2232%22%20height%3D%2232%22%20viewBox%3D%220%200%2032%2032%22%3E%3Ccircle%20cx%3D%2216%22%20cy%3D%2216%22%20r%3D%2215.5%22%20fill%3D%22%23F0EBE3%22%20stroke%3D%22%23D5CEC7%22%20stroke-width%3D%221%22%2F%3E%3Cline%20x1%3D%2211%22%20y1%3D%2211%22%20x2%3D%2221%22%20y2%3D%2221%22%20stroke%3D%22%233D2F28%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%2F%3E%3Cline%20x1%3D%2221%22%20y1%3D%2211%22%20x2%3D%2211%22%20y2%3D%2221%22%20stroke%3D%22%233D2F28%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%2F%3E%3C%2Fsvg%3E',
    size: { width: 32, height: 32 },
  },
});
