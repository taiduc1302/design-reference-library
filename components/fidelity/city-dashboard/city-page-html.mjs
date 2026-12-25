// City Sustainability Scorecard — HTML Content measures of the page shell and Page 1, ported from DAX.
// Source: gusbavia/city-sustainability-scorecard@87020be37c73b8b5e34c91407919987e55e75780 (MIT).
// Markup, inline styles, SVG icons and copy are the author's, character for character, except:
//  - values come from the synthetic model (city-data.mjs) and are HTML-escaped;
//  - each measure's <style> block moved to city-dashboard.css, scoped under .cty (Power BI isolates
//    every HTML Content visual; one page would otherwise share `.card-content`, `.tooltip-overlay`…);
//  - `body { overflow: hidden !important; }` (iframe-only) is dropped;
//  - hover-only disclosures also open on keyboard focus and on tap (see city-dashboard.mjs).
import { formatDax, daxText, isBlank, METRICS } from './city-data.mjs';

export const SOURCE_PATHS = {
  header: [
    'dax/12-titles-and-text/Page-1---Header---Title-and-Context.dax',
    'dax/12-titles-and-text/Page-2---Header---Title-and-Context.dax',
    'dax/12-titles-and-text/Page-3---Header---Title-and-Context.dax',
    'dax/10-temporal-analysis/Page-4---Header---Temporal-Analysis.dax',
    'dax/10-temporal-analysis/Page-4---Header---10-Year-Overview.dax',
  ],
  livabilityCard: 'dax/05-html-cards/Page-1---Card---Livability-HTML.dax',
  rankCard: 'dax/05-html-cards/Page-1---Card---Rank-HTML.dax',
  strongestCard: 'dax/05-html-cards/Page-1---Card---Strongest-Dimension-HTML.dax',
  weakestCard: 'dax/05-html-cards/Page-1---Card---Weakest-Dimension-HTML.dax',
  lineHeader: 'dax/06-html-visuals/Page-1---Line-Chart---HTML-Header-V2.dax',
  barHeader: 'dax/06-html-visuals/Page-1---Bar-Chart---HTML-Header-V2.dax',
  tableHeader: 'dax/06-html-visuals/Page-1---Table---HTML-Header-V2.dax',
};

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
const t = (v) => escapeHtml(daxText(v));

// ------------------------------------------------------------------ page headers
// Page-N---Header---*: one template; pages differ in the title and the context items.
// The whitespace of the author's multi-line DAX string is kept (it collapses to the same spaces).
export const HEADER_VARIANTS = {
  'Executive Summary': ['City', 'Metric', 'Year'],
  'City Performance': ['City', 'Year'],
  'City Rankings': ['City', 'Year'],
  'Temporal Analysis': ['City', 'Period'],
  '10-Year Overview': ['City', 'Period'],
};

/** Without a `year` the source prints the current calendar year; `allYearsLabel` prints a text of yours in its place. */
export function renderPageHeader({ title, city, metricOrder = 0, year, period = '2015-2024', allYearsLabel = null }) {
  const items = HEADER_VARIANTS[title];
  if (!items) throw new Error(`unknown header ${title}`);
  // SELECTEDVALUE(Parameter Order, 0) → SWITCH(…, "Livability Index") ; SELECTEDVALUE(Year, YEAR(TODAY())).
  const metric = (METRICS[metricOrder] ?? METRICS[0]).name;
  const value = { City: escapeHtml(city ?? 'All Cities'), Metric: escapeHtml(metric), Year: t(year ?? allYearsLabel ?? new Date().getFullYear()), Period: escapeHtml(period) };
  const color = { City: '#0A1628', Metric: '#0066CC', Year: '#0A1628', Period: '#0A1628' };
  return pageHeaderMarkup(escapeHtml(title), items.map((k) => ({ label: k, value: value[k], color: color[k] })));
}

/** The template every page header shares: a title line and `label: value` context items separated by bullets.
 *  `title`, `label` and `value` must already be HTML-escaped. Exported for components/kit/dashboard (additive). */
export function pageHeaderMarkup(title, items) {
  const parts = items.map(({ label, value, color = '#0A1628' }) => `<span style='color: #64748B;'>${label}:</span>
        <span style='font-weight: 600; color: ${color};'>${value}</span>`);
  return `<div style='
    font-family: Segoe UI, sans-serif;
    padding: 0px;
    line-height: 1;
'>
    <div style='
        font-size: 22px;
        font-weight: 600;
        color: #0A1628;
        margin-bottom: 8px;
    '>${title}</div>
    <div style='
        font-size: 12px;
        color: #64748B;
        font-weight: 400;
    '>
        ${parts.join(`
        <span style='margin: 0 8px; color: #CBD5E1;'>•</span>
        `)}
    </div>
</div>`;
}

// ------------------------------------------------------------------ Page 1 cards
const CARD_ROOT = "<div style='font-family:system-ui,sans-serif;background:white;border-radius:10px;padding:12px 14px;position:relative;overflow:hidden;height:100%;cursor:pointer;'>";

function statRows(rows) {
  return "<div style='padding-top:8px;border-top:1px solid #f0f0f0'>" + rows.map(([label, value, style], i) =>
    `<div style='display:flex;justify-content:space-between;align-items:center${i === 0 ? ';margin-bottom:6px' : ''}'>` +
      `<div style='font-size:9px;font-weight:600;color:#999999;text-transform:uppercase;'>${label}</div>` +
      `<div style='${style}'>${value}</div>` +
    '</div>').join('') + '</div>';
}

function flipCard({ kind, icon, iconStroke, value, valueStyle, label, labelStyle = "font-size:11px;font-weight:500;color:#666666;margin-bottom:10px", rows, tip }) {
  // .cty-flip (container) / .cty-flip__face (card-content) / .cty-flip__tip (tooltip-overlay) carry the
  // author's hover transition; see city-dashboard.css.
  return CARD_ROOT +
    `<div class='cty-flip' data-card='${kind}' style='position:relative;width:100%;height:100%;overflow:hidden;'>` +
      "<div class='cty-flip__face' style='height:100%;'>" +
        "<div style='margin-bottom:8px'>" +
          `<svg width='24' height='24' viewBox='0 0 24 24' fill='none' stroke='${iconStroke}' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'>${icon}</svg>` +
        '</div>' +
        `<div style='${valueStyle}'>${value}</div>` +
        `<div style='${labelStyle}'>${label}</div>` +
        statRows(rows) +
      '</div>' +
      `<div class='cty-flip__tip' data-tip-color='${tip.color}' style='background:${tip.color}'>${tip.html}</div>` +
    '</div>' +
  '</div>';
}

const ICON = {
  users: "<path d='M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2'></path><circle cx='9' cy='7' r='4'></circle><path d='M23 21v-2a4 4 0 0 0-3-3.87'></path><path d='M16 3.13a4 4 0 0 1 0 7.75'></path>",
  trophy: "<path d='M6 9H4.5a2.5 2.5 0 0 1 0-5H6'></path><path d='M18 9h1.5a2.5 2.5 0 0 0 0-5H18'></path><path d='M4 22h16'></path><path d='M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22'></path><path d='M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22'></path><path d='M18 2H6v7a6 6 0 0 0 12 0V2Z'></path>",
  transit: "<path d='M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2'></path><circle cx='7' cy='17' r='2'></circle><path d='M9 17h6'></path><circle cx='17' cy='17' r='2'></circle>",
  green: "<path d='M12 19V5M5 11l7-7 7 7M8 15l4-4 4 4M12 19h-1m1 0h1'></path>",
  leaf: "<path d='M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z'></path><path d='M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12'></path>",
  house: "<path d='M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'></path><polyline points='9 22 9 12 15 12 15 22'></polyline>",
};

const TIP_HEAD = "<div style='font-size:12px;font-weight:700;margin-bottom:6px;border-bottom:1px solid rgba(255,255,255,0.3);padding-bottom:4px;'>";
const TIP_P = "<p style='font-size:10px;line-height:1.4;margin:0;font-weight:400;'>";

/** Page 1 - Card - Livability HTML. */
export function renderLivabilityCard(m) {
  return flipCard({
    kind: 'livability', icon: ICON.users, iconStroke: '#0066CC',
    value: escapeHtml(formatDax(m['Avg Livability Score'], '0.0')),
    valueStyle: 'font-size:25px;font-weight:700;color:#1a1a1a;line-height:1;margin-bottom:3px',
    label: 'Avg Livability Score',
    rows: [
      ['All Cities Avg', escapeHtml(formatDax(m['All Cities Avg Livability'], '0.0')), 'font-size:13px;font-weight:600;color:#333333'],
      ['Gap', escapeHtml(m['Gap with Sign']), `font-size:13px;font-weight:700;${(m['Gap Absolute'] ?? 0) >= 0 ? 'color:#0066CC' : 'color:#C75B5B'}`],
    ],
    tip: {
      color: '#0066CC',
      html: `${TIP_HEAD}Quick Guide</div>${TIP_P}This score represents the overall <strong>quality of life</strong>. It combines safety, healthcare, and culture.</p>` +
        "<div style='margin-top:10px;'><div style='font-size:9px;opacity:0.9;'><strong>Benchmark:</strong> The typical score across all monitored cities.</div>" +
        "<div style='font-size:9px;opacity:0.9;margin-top:4px;'><strong>Gap:</strong> How much this city is performing above or below that average.</div></div>",
    },
  });
}

/** Page 1 - Card - Rank HTML. */
export function renderRankCard(m) {
  return flipCard({
    kind: 'rank', icon: ICON.trophy, iconStroke: '#0066CC',
    value: t(m['Rank Display']),
    valueStyle: 'font-size:25px;font-weight:700;color:#1a1a1a;line-height:1;margin-bottom:3px',
    label: 'City Rank',
    rows: [
      ['Rank Context', escapeHtml(m['Rank Context']), 'font-size:13px;font-weight:600;color:#333333'],
      ['Performance Tier', t(m['Performance Tier']), 'font-size:13px;font-weight:700;color:#0066CC'],
    ],
    tip: {
      color: '#0066CC',
      html: `${TIP_HEAD}Rank Insights</div>${TIP_P}This shows where the city stands compared to all others. A lower number means <strong>better performance</strong>.</p>` +
        "<div style='margin-top:10px;'><div style='font-size:9px;opacity:0.9;'><strong>Performance Tier:</strong> A classification from 'Elite' to 'Improving' based on percentile.</div>" +
        "<div style='font-size:9px;opacity:0.9;margin-top:4px;'><strong>Context:</strong> Total number of cities being compared in this metric.</div></div>",
    },
  });
}

const DIM_TIPS = {
  strongest: {
    'Housing Affordability': 'This city offers highly competitive housing costs relative to the benchmark, attracting talent and residents.',
    Emissions: 'Leading the way in sustainability with lower-than-average emissions per capita.',
    'Transit Quality': 'Superior public infrastructure. High connectivity scores provide a major competitive advantage.',
    'Livability Index': 'Exceptional quality of life metrics. This city outperforms others in essential services and safety.',
    'Green Space': 'Abundant access to parks and natural areas, significantly higher than the regional average.',
    _: "This is the city's top-performing category relative to the global benchmark.",
  },
  weakest: {
    'Housing Affordability': 'High costs create a burden for residents. Lowering this index improves city accessibility.',
    Emissions: 'High pollution levels detected. Reducing greenhouse gases is critical for sustainability.',
    'Transit Quality': 'Public transport availability is below average. Enhancing connectivity is a priority.',
    'Livability Index': 'Overall quality of life metrics are lagging. Improvements in services are needed.',
    'Green Space': 'Low access to parks and nature. Urban reforestation could boost this score.',
    _: 'This is the area with the lowest relative performance compared to the city average.',
  },
};

/** IconSVG = SWITCH(TRUE(), …) of the Strongest/Weakest cards; their fallbacks differ (leaf vs house). */
export function dimensionIcon(name, kind) {
  if (name === 'Transit Quality' || name === 'Transit Score' || name === 'Transit') return ICON.transit;
  if (name === 'Green Space') return ICON.green;
  if (name === 'Emissions') return ICON.leaf;
  if (name === 'Housing Affordability') return ICON.house;
  if (name === 'Livability Index' || name === 'Livability') return ICON.users;
  return kind === 'strongest' ? ICON.leaf : ICON.house;
}

/** Page 1 - Card - Strongest/Weakest Dimension HTML. `dim` = { name, value, gapText } from city-data.mjs. */
export function renderDimensionCard(dim, kind) {
  const raw = dim.gapText;
  // GapValue = IFERROR(VALUE(PATHITEM(SUBSTITUTE(RawGapText, " ", "|"), 1)), 0)
  const parsed = isBlank(raw) ? NaN : Number(String(raw).split(' ')[0]);
  const gapValue = Number.isFinite(parsed) ? parsed : 0;
  const name = dim.name;
  const lowerBetter = name === 'Housing Affordability' || name === 'Emissions';
  const isGood = isBlank(raw) ? true : lowerBetter ? gapValue <= 0 : gapValue >= 0;
  const main = isGood ? '#0066CC' : '#C75B5B';
  const tips = DIM_TIPS[kind];
  const tipText = tips[name] ?? tips._;
  const foot = kind === 'strongest'
    ? 'This represents your most significant competitive advantage.'
    : `Analysis based on ${escapeHtml(formatDax(gapValue / 100, '0%'))} variance from global benchmark.`;
  return flipCard({
    kind, icon: dimensionIcon(name, kind), iconStroke: main,
    value: isBlank(name) ? 'N/A' : escapeHtml(name),
    valueStyle: 'font-size:16px;font-weight:700;color:#1a1a1a;line-height:1.2;margin-bottom:8px',
    label: kind === 'strongest' ? 'Strongest Dimension' : 'Weakest Dimension',
    rows: [
      ['Dimension Value', isBlank(dim.value) ? '-' : t(dim.value), 'font-size:13px;font-weight:600;color:#333333'],
      ['Gap vs Avg', isBlank(raw) ? '-' : escapeHtml(raw), `font-size:13px;font-weight:700; color:${main}`],
    ],
    tip: {
      color: main,
      html: `${TIP_HEAD}${isBlank(name) ? '' : escapeHtml(name)}</div>${TIP_P}${escapeHtml(tipText)}</p>` +
        `<div style='margin-top:10px; font-size:9px; opacity:0.85;'>${foot}</div>`,
    },
  });
}

// ------------------------------------------------------------------ chart headers (HTML Header V2)
const HEADER_ROOT = (cls) => `<div class='${cls}' style='font-family:system-ui,sans-serif;padding:8px 0;background:transparent;position:relative;line-height:1.2'>`;
const PILL = (bg, shadow, name) => `<div style='display:inline-block;background:${bg};color:white;padding:3px 12px;border-radius:14px;font-size:11px;font-weight:600;margin-bottom:8px;box-shadow:${shadow}'>${name}</div>`;
const LINE1 = "<div style='font-size:17px;font-weight:700;color:#1a1a1a;margin-bottom:6px;padding-right:250px;line-height:1.3'>";
const SUB = "<div style='font-size:11px;color:#666666;font-weight:400;line-height:1.4'>";
const metricName = (order, fallback = '') => (METRICS[order] ? METRICS[order].name : fallback);

/** Page 1 - Line Chart - HTML Header V2. `tm` = trendMeasures(); `ctx` = { city, metricOrder }. */
export function renderLineHeader(tm, ctx) {
  const order = ctx.metricOrder;
  const pct = tm['Analysis - Period Change %'];
  const negBenefit = order === 1 || order === 4;
  const posBenefit = order === 0 || order === 2 || order === 3;
  const color = posBenefit && pct >= 0 ? '#0066CC' : posBenefit && pct < 0 ? '#C62828'
    : negBenefit && pct <= 0 ? '#0066CC' : negBenefit && pct > 0 ? '#C62828' : '#0066CC';
  const icon = trendIcon(pct >= 0, color);
  const year = tm.currentYear;
  return HEADER_ROOT('cty-fade') +
    PILL('#0066CC', '0 2px 6px rgba(0,102,204,0.25)', escapeHtml(ctx.city ?? 'All Cities')) +
    LINE1 + escapeHtml(metricName(order)) + ' is ' + escapeHtml(tm['Analysis - Trend Direction']) + icon + '</div>' +
    "<div style='font-size:17px;font-weight:700;margin-bottom:10px;padding-right:250px;line-height:1.3'>" +
      `<span style='color:${color};display:inline-block'>${escapeHtml(formatDax(pct, '+0.0%;-0.0%'))}</span> <span style='font-weight:500;color:#666666'>over 10 years</span>` +
    '</div>' +
    SUB + `YoY (${t(year - 1)}–${t(year)}): <span style='font-weight:600;color:#333333'>${escapeHtml(formatDax(tm['Analysis - YoY Change'], '+0.0;-0.0'))} pts</span> • ` +
      `${escapeHtml(formatDax(tm['Analysis - Years Above Average'], '0'))} of 10 years above avg` +
    '</div>' +
  '</div>';
}

/** Page 1 - Bar Chart - HTML Header V2. `cm` = compareMeasures(). */
export function renderBarHeader(cm, ctx) {
  const order = ctx.metricOrder;
  const neg = order === 1 || order === 4;
  const color = !neg && cm.isAbove ? '#0066CC' : !neg && !cm.isAbove ? '#C62828' : neg && !cm.isAbove ? '#0066CC' : '#C62828';
  return HEADER_ROOT('cty-fade') +
    PILL('linear-gradient(135deg,#0066CC,#004C99)', '0 1px 4px rgba(0,102,204,0.2)', t(cm.selectedCityName)) +
    LINE1 + escapeHtml(metricName(order)) + ` <span style='color:#0066CC;font-weight:600'>(${escapeHtml(formatDax(cm.selectedValue, '0.0'))} pts)</span></div>` +
    "<div style='font-size:17px;font-weight:700;margin-bottom:10px;padding-right:250px;line-height:1.3'>" +
      `<span style='color:${color}'>${cm.gap >= 0 ? '+' : '-'}${escapeHtml(formatDax(Math.abs(cm.gap), '0.0%'))}</span>` +
      ` <span style='font-weight:500;color:#666666'>${cm.isAbove ? 'above' : 'below'} benchmark</span>` +
    '</div>' +
    SUB + `${t(cm.citiesAbove)} cities above avg (${escapeHtml(formatDax(cm.benchmark, '0.0'))} pts) • ${t(cm.topCityName)} leads (${escapeHtml(formatDax(cm.topValue, '0.0'))}) • Year: ${t(cm.currentYear)}</div>` +
  '</div>';
}

/** Page 1 - Table - HTML Header V2. `rm` = { selectedCityName, selectedValue, cityRank, topImproverName, topImprovementValue, currentYear }. */
export function renderTableHeader(rm, ctx) {
  const gain = !isBlank(rm.topImprovementValue) && rm.topImprovementValue > 0
    ? `Biggest YoY gain: <span style='font-weight:600;color:#1a1a1a'>${t(rm.topImproverName)} (+${escapeHtml(formatDax(rm.topImprovementValue, '0.0'))} pts)</span>`
    : 'Stable performance across cities';
  return HEADER_ROOT('cty-fade') +
    PILL('linear-gradient(135deg,#0066CC,#004C99)', '0 1px 4px rgba(0,102,204,0.2)', t(rm.selectedCityName)) +
    LINE1 + escapeHtml(metricName(ctx.metricOrder, 'Selected Metric')) + ` Rank: <span style='color:#0066CC;font-weight:700'>#${t(rm.cityRank)}</span></div>` +
    "<div style='font-size:17px;font-weight:700;color:#1a1a1a;margin-bottom:10px;padding-right:250px;line-height:1.3'>" +
      `<span style='font-weight:500;color:#666666'>Current Value:</span> <span style='color:#0066CC'>${escapeHtml(formatDax(rm.selectedValue, '0.0'))}</span>` +
      "<span style='font-weight:500;color:#666666;font-size:14px'> pts</span>" +
    '</div>' +
    SUB + gain + ` • Year: ${t(rm.currentYear)}</div>` +
  '</div>';
}

// ------------------------------------------------------------------ additive exports for components/kit/dashboard
// The generic templates behind the measures above. Nothing here changes what the functions above return.
/** Trend arrow of the line-chart header (up / down), stroked in `color`. */
export function trendIcon(up, color) {
  return up
    ? `<svg width='18' height='18' viewBox='0 0 24 24' fill='none' stroke='${color}' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round' style='vertical-align:-3px;margin-left:6px' aria-hidden='true'><polyline points='23 6 13.5 15.5 8.5 10.5 1 18'/><polyline points='17 6 23 6 23 12'/></svg>`
    : `<svg width='18' height='18' viewBox='0 0 24 24' fill='none' stroke='${color}' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round' style='vertical-align:-3px;margin-left:6px' aria-hidden='true'><polyline points='23 18 13.5 8.5 8.5 13.5 1 6'/><polyline points='17 18 23 18 23 12'/></svg>`;
}
/** `flipCard` and `statRows` take HTML-escaped strings; `ICON` holds the author's card icons; `DIM_TIPS` the
 *  Strongest/Weakest explanation copy; HEADER_ROOT / PILL / LINE1 / SUB are the parts of "HTML Header V2". */
export { flipCard, statRows, CARD_ROOT, TIP_HEAD, TIP_P, ICON as CARD_ICONS, DIM_TIPS, HEADER_ROOT, PILL, LINE1, SUB };
