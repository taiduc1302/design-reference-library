// City Sustainability Scorecard — HTML Content measures of the Performance, Ranking, Temporal Analysis,
// 10 Year Overview and Welcome pages and of the filter pane, ported from DAX (VF-05 city pages).
// Source: gusbavia/city-sustainability-scorecard@87020be37c73b8b5e34c91407919987e55e75780 (MIT).
// Markup, inline styles, SVG and copy are the author's, character for character, except:
//  - values come from city-report-data.mjs and are HTML-escaped;
//  - each measure's <style> block moved to city-report.css, scoped under .cty (class names prefixed);
//  - iframe-only rules (`body{overflow:hidden!important}`, scrollbar hiding) are dropped;
//  - hover-only disclosures also open on keyboard focus and tap (city-report.mjs);
//  - the Welcome cover carries no media (author-CDN video, trophy image, signature video) — SOURCE.md DW1.
import { formatDax, isBlank } from './city-data.mjs';
import { escapeHtml } from './city-page-html.mjs';

export const REPORT_HTML_SOURCES = {
  overallCard: 'dax/05-html-cards/Page-2---Overall-Performance-Card-HTML.dax',
  icons: ['Livability', 'Housing', 'Transit', 'Emissions', 'Green-Space'].map((d) => `dax/11-colours-and-icons/Icon---${d}.dax`),
  filterPanel: 'dax/04-html-panels/Filter-Panel---Complete.dax',
  welcome: 'dax/06-html-visuals/Video_HTML_MP4_Intro_Final_V6.dax',
};

// ---------------------------------------------------------------- Page 2 - Overall Performance Card HTML
const POSITIVE = '#4A9B9B';
const NEGATIVE = '#C75B5B';

/** `o` = overallPerformance() (city-report-data.mjs). `animate: false` drops the arrow's SMIL pulse (reduced motion). */
export function renderOverallPerformanceCard(o, { animate = true } = {}) {
  const up = o.OverallScore >= 0;
  const anim = animate ? "<animate attributeName='opacity' values='1;0.7;1' dur='2s' repeatCount='indefinite' />" : '';
  const arrow = up
    ? "<svg width='20' height='20' viewBox='0 0 24 24' fill='none' style='display:inline-block;vertical-align:middle;margin-left:6px;' aria-hidden='true'>" +
        `<path d='M7 17L17 7M17 7H9M17 7V15' stroke='${POSITIVE}' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'>${anim}</path></svg>`
    : "<svg width='20' height='20' viewBox='0 0 24 24' fill='none' style='display:inline-block;vertical-align:middle;margin-left:6px;' aria-hidden='true'>" +
        `<path d='M17 7L7 17M7 17H15M7 17V9' stroke='${NEGATIVE}' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'>${anim}</path></svg>`;
  const row = (label, color, name, value, last) =>
    `<div${last ? '' : " style='margin-bottom:12px;padding-bottom:12px;border-bottom:1px solid #f0f0f0'"}>` +
      "<div style='display:flex;justify-content:space-between;align-items:center'>" +
        '<div>' +
          `<div style='font-size:9px;font-weight:600;color:${color};text-transform:uppercase;margin-bottom:2px'>${label}</div>` +
          `<div style='font-size:12px;font-weight:600;color:#333333'>${escapeHtml(name)}</div>` +
        '</div>' +
        `<div style='font-size:16px;font-weight:700;color:${color}'>${escapeHtml(formatDax(value, '+0.0%;-0.0%'))}</div>` +
      '</div>' +
    '</div>';
  return "<div style='\n    font-family:system-ui,sans-serif;\n    background:transparent;\n    padding:20px;\n    position:absolute;\n    top:0;\n    left:0;\n    right:0;\n    bottom:0;\n    width:100%;\n    height:100%;\n    box-sizing:border-box;\n    overflow:hidden;\n'>" +
    "<div class='cty-ov' style='position:relative;width:100%;height:100%;overflow:hidden;cursor:pointer;'>" +
      "<div class='cty-ov__content' style='height:100%;display:flex;align-items:center;justify-content:space-between;'>" +
        "<div style='flex:0 0 35%;'>" +
          `<div style='font-size:36px;font-weight:700;color:${up ? POSITIVE : NEGATIVE};line-height:1;margin-bottom:8px;display:flex;align-items:center;'>` +
            escapeHtml(formatDax(o.OverallScore, '+0.0%;-0.0%')) + arrow +
          '</div>' +
          "<div style='font-size:11px;font-weight:500;color:#666666;margin-top:10px;margin-bottom:3px'>Overall Performance</div>" +
          `<div style='font-size:9px;font-weight:400;color:#999999'>${escapeHtml(String(o.MetricsImproving))} of 5 metrics improving</div>` +
        '</div>' +
        "<div style='flex:0 0 60%;margin-top:10px;padding-left:20px;border-left:1px solid #f0f0f0'>" +
          row('Strongest Performer', POSITIVE, o.BestMetric, o.BestValue, false) +
          row('Needs Attention', NEGATIVE, o.WorstMetric, o.WorstValue, true) +
        '</div>' +
      '</div>' +
      "<div class='cty-ov__tip'>" +
        "<div style='font-size:11px;font-weight:700;margin-bottom:6px;color:#1a1a1a;'>Quick Guide</div>" +
        "<div style='font-size:9px;line-height:1.4;color:#666666;'>" +
          'Composite score tracking city progress across 5 dimensions (2015-2024).<br><br>' +
          "<strong style='color:#333333;'>Weights:</strong> Livability 30% • Housing &amp; Transit 20% • Green Space &amp; Emissions 15%<br><br>" +
          'Compare strongest vs weakest areas to prioritize strategic improvements.' +
        '</div>' +
      '</div>' +
    '</div>' +
  '</div>';
}

// ---------------------------------------------------------------- Icon - <Dimension> (Ranking page)
export const ICON_BODIES = {
  livability: "<path d='M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2'></path><circle cx='9' cy='7' r='4'></circle><path d='M23 21v-2a4 4 0 0 0-3-3.87'></path><path d='M16 3.13a4 4 0 0 1 0 7.75'></path>",
  affordability: "<path d='M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'></path><polyline points='9 22 9 12 15 12 15 22'></polyline>",
  transit: "<path d='M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2'></path><circle cx='7' cy='17' r='2'></circle><path d='M9 17h6'></path><circle cx='17' cy='17' r='2'></circle>",
  emissions: "<path d='M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z'></path><path d='M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12'></path>",
  greenSpace: "<path d='M12 19V5M5 11l7-7 7 7M8 15l4-4 4 4M12 19h-1m1 0h1'></path>",
};

/** Icon - Livability / Housing / Transit / Emissions / Green Space (decorative: the bar chart title names it). */
export function renderIconMeasure(dim) {
  const body = ICON_BODIES[dim];
  if (!body) throw new RangeError(`unknown icon ${dim}`);
  return "<div style='display:flex;align-items:center;justify-content:center;width:100%;height:100%;'>" +
    `<svg width='24' height='24' viewBox='0 0 24 24' fill='none' stroke='#999999' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'>${body}</svg>` +
  '</div>';
}

// ---------------------------------------------------------------- Filter Panel - Complete
/** The panel's markup; its two "Dropdown Placeholder" boxes are where the report places the City and Year
 *  slicers (rendered by city-report.mjs as native selects at the slicer containers' positions). */
export function renderFilterPanel({ SelectedCity, SelectedYear }) {
  const city = escapeHtml(SelectedCity);
  const year = escapeHtml(isBlank(SelectedYear) ? '' : SelectedYear);
  return "<div style='font-family:system-ui,sans-serif;padding:0;background:transparent;height:700px;width:220px;display:flex;flex-direction:column;overflow:hidden!important;margin:0'>" +
    "<div style='padding:20px 18px 14px;border-bottom:1px solid rgba(255,255,255,0.1)'>" +
      "<div style='font-size:19px;font-weight:700;color:#FFFFFF;margin-bottom:5px;letter-spacing:-0.03em'>Filters &amp; Settings</div>" +
      "<div style='font-size:11px;color:rgba(255,255,255,0.65);font-weight:400;line-height:1.4'>Select city and year to explore<br/>performance metrics across time</div>" +
    '</div>' +
    "<div style='padding:18px 18px 0'>" +
      "<div style='font-size:11px;font-weight:600;color:rgba(255,255,255,0.9);text-transform:uppercase;letter-spacing:0.05em;margin-bottom:9px;display:flex;align-items:center'>" +
        "<span style='display:inline-block;width:6px;height:6px;background:#66B2FF;border-radius:50%;margin-right:8px;flex-shrink:0'></span>City</div>" +
      "<div style='height:40px;background:transparent;margin-bottom:3px'></div>" +
      "<div style='font-size:10px;color:rgba(255,255,255,0.5);font-weight:400;font-style:italic'>Compare individual city or view all</div>" +
    '</div>' +
    "<div style='padding:18px 18px 0'>" +
      "<div style='font-size:11px;font-weight:600;color:rgba(255,255,255,0.9);text-transform:uppercase;letter-spacing:0.05em;margin-bottom:9px;display:flex;align-items:center'>" +
        "<span style='display:inline-block;width:6px;height:6px;background:#FFB74D;border-radius:50%;margin-right:8px;flex-shrink:0'></span>Year</div>" +
      "<div style='height:40px;background:transparent;margin-bottom:3px'></div>" +
      "<div style='font-size:10px;color:rgba(255,255,255,0.5);font-weight:400;font-style:italic'>Historical data from 2015 to 2024</div>" +
    '</div>' +
    "<div style='flex:1;min-height:0'></div>" +
    "<div style='padding:13px 18px;display:flex;justify-content:space-between;align-items:flex-end;gap:16px'>" +
      "<div style='flex:1'>" +
        "<div style='font-size:9px;font-weight:600;color:rgba(255,255,255,0.5);text-transform:uppercase;letter-spacing:0.06em;margin-bottom:8px'>Active Filters</div>" +
        "<div style='font-size:11px;color:rgba(255,255,255,0.85);margin-bottom:5px;font-weight:500;display:flex;align-items:center'>" +
          "<svg width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='#66B2FF' stroke-width='3' stroke-linecap='round' stroke-linejoin='round' style='margin-right:6px;flex-shrink:0' aria-hidden='true'><polyline points='20 6 9 17 4 12'/></svg>" +
          `<span style='overflow:hidden;text-overflow:ellipsis;white-space:nowrap'>${city}</span></div>` +
        "<div style='font-size:11px;color:rgba(255,255,255,0.85);font-weight:500;display:flex;align-items:center'>" +
          "<svg width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='#FFB74D' stroke-width='3' stroke-linecap='round' stroke-linejoin='round' style='margin-right:6px;flex-shrink:0' aria-hidden='true'><polyline points='20 6 9 17 4 12'/></svg>" +
          `<span style='overflow:hidden;text-overflow:ellipsis;white-space:nowrap'>${year}</span></div>` +
      '</div>' +
      "<div style='flex-shrink:0'>" +
        "<div style='font-size:8px;color:rgba(255,255,255,0.4);font-weight:400;line-height:1.4;text-align:right'>Last refreshed<br/>" +
          "<span style='color:rgba(255,255,255,0.6);font-weight:500'>16/01/2026</span></div>" +
      '</div>' +
    '</div>' +
  '</div>';
}

// ---------------------------------------------------------------- Welcome cover (Video_HTML_MP4_Intro_Final_V6)
/** Default cover copy. The author's credit line and event line are not reproduced (DW2): a source adaptation
 *  with synthetic data must not read as the author's or the event's own page. Callers may pass their own. */
export const WELCOME_TEXT = {
  kicker: 'Source adaptation',
  title: 'City Sustainability Scorecard',
  subtitle: 'An interactive analysis of urban performance and livability metrics',
  footer: 'Synthetic data',
  footerNote: '(design reference)',
};

export const WELCOME_ICONS = {
  'Executive Summary': 'M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z',
  Performance: 'M15 11V5l-3-3-3 3v2H3v14h18V11h-6zm-8 8H5v-2h2v2zm0-4H5v-2h2v2zm0-4H5V9h2v2zm6 8h-2v-2h2v2zm0-4h-2v-2h2v2zm0-4h-2V9h2v2zm0-4h-2V5h2v2zm6 12h-2v-2h2v2zm0-4h-2v-2h2v2z',
  Ranking: 'M19 5h-2V3H7v2H5c-1.1 0-2 .9-2 2v1c0 2.55 1.92 4.63 4.39 4.94.63 1.5 1.98 2.63 3.61 2.96V19H7v2h10v-2h-4v-3.1c1.63-.33 2.98-1.46 3.61-2.96C19.08 12.63 21 10.55 21 8V7c0-1.1-.9-2-2-2zM5 8V7h2v3.82C5.84 10.4 5 9.3 5 8zm14 0c0 1.3-.84 2.4-2 2.82V7h2v1z',
  'Temporal Analysis': 'M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z',
};

/**
 * The cover measure without its media: background colour, overlay, centred text block, bottom bar with the
 * four page buttons. The author's `.nav-btn` divs become buttons (the report puts an invisible page navigator
 * over them; here they navigate themselves — DW3). `art` is optional placeholder artwork (city-art.mjs) drawn
 * where the video was.
 */
export function renderWelcomeCover({ text = WELCOME_TEXT, art = '' } = {}) {
  const t = { ...WELCOME_TEXT, ...text };
  const e = escapeHtml;
  const btn = (page) => `<button type='button' class='cty-wc__btn' data-page='${e(page)}'><svg class='cty-wc__icon' viewBox='0 0 24 24' fill='white' aria-hidden='true'><path d='${WELCOME_ICONS[page]}'/></svg>${e(page)}</button>`;
  return "<div class='cty-wc' style='width:1280px; height:720px; position:relative; overflow:hidden; font-family: Inter, Segoe UI, Arial, sans-serif; background-color: #041628;'>" +
    (art ? `<div class='cty-wc__art' aria-hidden='true' style='width:100%; height:100%; position:absolute; top:0; left:0; z-index:1;'>${art}</div>` : '') +
    "<div class='cty-wc__overlay' style='position:absolute; inset:0; background: linear-gradient(to bottom, rgba(4,22,40,0.90), rgba(4,22,40,1)); z-index:2;'></div>" +
    "<div class='cty-wc__text' style='position:absolute; top:44%; left:50%; transform:translate(-50%, -50%); text-align:center; color:white; z-index:3; width:100%;'>" +
      `<div style='font-size:14px; font-weight:500; letter-spacing:5px; opacity:0.5; text-transform:uppercase; margin-bottom:8px;'>${e(t.kicker)}</div>` +
      `<h1 style='font-size:52px; font-weight:700; letter-spacing:-0.8px; margin-bottom:12px;'>${e(t.title)}</h1>` +
      `<div style='font-size:20px; font-weight:300; opacity:0.8; margin-bottom:24px;'>${e(t.subtitle)}</div>` +
      "<div style='font-size:12px; font-weight:600; letter-spacing:2.5px; opacity:0.35; text-transform:uppercase; border-top: 1px solid rgba(255,255,255,0.1); display:inline-block; padding-top:15px;'>" +
        `${e(t.footer)} <span style='font-weight:300; margin-left:8px; opacity:0.7;'>${e(t.footerNote)}</span>` +
      '</div>' +
    '</div>' +
    "<nav class='cty-wc__bar' aria-label='Report pages' style='position:absolute; bottom:0; left:0; width:100%; height:140px; background: rgba(4,22,40,0.98); z-index:4; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:14px; border-top:1px solid rgba(255,255,255,0.05);'>" +
      "<div style='color:rgba(255,255,255,0.5); font-size:11px; letter-spacing:1.5px; text-transform:uppercase;'>Select an area to explore</div>" +
      `<div class='cty-wc__btns' style='display:flex; gap:22px;'>${['Executive Summary', 'Performance', 'Ranking', 'Temporal Analysis'].map(btn).join('')}</div>` +
    '</nav>' +
  '</div>';
}
