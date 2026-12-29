// The World of Peaches - page 2 "Production" (002_Production), page 4 "Tabular View" (004_Tabular View) and
// page 0 "Welcome" (000_Welcome), VF-05.
// Source: gusbavia/the-world-of-peaches@0692068e53acf75550c0290824f0fc0aa6090a8a (MIT, Copyright (c) 2026 Gus Bavia).
// Measures: dax/Page-2---000---KPI-Row.dax, Page-2---001---Production-Waffle.dax, Page-2---002---Volume-Efficiency.dax,
// Page-4---001---Tabular-View.dax. Markup and inline styles follow each RETURN string; the measures' <style> blocks live in
// peaches-dashboard.css (classes prefixed wk- / wf- / wv- / wtv- / wc-); their inline <script> DOM builders are ported to
// string builders with the same element order, maths and copy, and their timers/handlers to bind(). Values are escaped.
// Hidden by default and not rendered: the Tutorial Guide measures and close icons.
import { fmt, roundHalfAway, divide, sum, perCountry, displayName, substituteAll, SUBST_SHARE, CHINA_EXCL_PROD, P2_METRICS, P2_VIEWS, createModel, context } from './peaches-data.mjs';
import { esc } from './peaches-measures.mjs';
import { renderButtonSlicer, sharedLayout } from './peaches-native.mjs';
import { ORCHARD_ART, COVER_ART } from './peaches-art.mjs';

const n0 = (v) => v ?? 0;
const models = new WeakMap();
const modelOf = (data) => { if (!models.has(data)) models.set(data, createModel(data)); return models.get(data); };
/** TOPN(n, rows, key, DESC): DAX keeps every row tied with the n-th value. */
function topN(rows, n, key) {
  const sorted = rows.filter((r) => key(r) != null).sort((a, b) => key(b) - key(a));
  if (sorted.length <= n) return sorted;
  const edge = key(sorted[n - 1]);
  return sorted.filter((r, i) => i < n || key(r) === edge);
}
/** MAXX(TOPN(1, ...), name): among tied leaders, the greatest name. */
function top1(rows, key) {
  const t = topN(rows, 1, key);
  if (!t.length) return null;
  return t.reduce((a, b) => (b.name > a.name ? b : a));
}
/** CALCULATE(MIN(Year), ALL('Year')) in the filter context; null (BLANK) without a row. */
const inContext = (model, ctx) => model.production.filter((r) => !ctx.set || ctx.set.has(r.country));
const earliestYear = (rows) => rows.reduce((m, r) => (m == null || r.year < m ? r.year : m), null);
// ORCHARD_ART is an encodeURIComponent()'d SVG; quote it for the measure's single-quoted src='...' attribute.
export const VOLUME_ART = ORCHARD_ART.replaceAll("'", '%27');
const VOLUME_CDN = [
  'https://pub-ae61e2e039ab4ff99bddfbd577e1ad75.r2.dev/Cinematic_closeup_tracking_shot_of_ripe_peaches_be_4e75499422%20(1).jpeg',
  'https://pub-ae61e2e039ab4ff99bddfbd577e1ad75.r2.dev/vast-peach-orchard-at-golden-hour-long-d_x2ny5AX1SKiMzmmbCLiiDA_yQguBjgSRgqHz1Izc4hRTA%20(1).png',
  'https://pub-ae61e2e039ab4ff99bddfbd577e1ad75.r2.dev/00574b_cinematic_sideangle_shot_of_stacked_plastic_b8504891f5%20(1).jpeg',
];
const jsName = (n) => String(n).replaceAll("'", "\\'");

// ================================================================ Page 2 - 000 - KPI Row
export function productionKpi(model, ctx, metric) {
  const latest = ctx.year; const prev = latest - 1;
  const rows = inContext(model, ctx); const minY = earliestYear(rows); const N = latest - minY;
  const noRows = !rows.some((r) => r.year === latest); // _LatestYear is BLANK in the source: there is no period to grow over
  const byDisplay = new Map();
  for (const r of perCountry(model, 'p', 'Production', latest, ctx.names)) {
    const k = displayName(r.name);
    if (r.value != null) byDisplay.set(k, n0(byDisplay.get(k)) + r.value); else if (!byDisplay.has(k)) byDisplay.set(k, null);
  }
  const top = top1([...byDisplay].map(([name, value]) => ({ name, value })), (r) => r.value) ?? { name: '', value: null };
  const prodVal = sum(model, 'p', 'Production', latest, ctx.set);
  const prodPrev = sum(model, 'p', 'Production', prev, ctx.set);
  const areaVal = sum(model, 'p', 'Area harvested', latest, ctx.set);
  const areaPrev = sum(model, 'p', 'Area harvested', prev, ctx.set);
  const startVal = sum(model, 'p', 'Production', minY, ctx.set);
  const cagr = !noRows && N > 0 && n0(startVal) > 0 ? Math.pow(n0(divide(prodVal, startVal, 0)), n0(divide(1, N, 0))) - 1 : 0;
  return { metric, latest, minYear: minY, noRows, c1Name: top.name, topVal: top.value, prodVal, prodPrev, areaVal, areaPrev, startVal, cagr };
}

const KPI_ICON = {
  up: "<svg width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><polyline points='22 7 13.5 15.5 8.5 10.5 2 17'/><polyline points='16 7 22 7 22 13'/></svg>",
  dn: "<svg width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><polyline points='22 17 13.5 8.5 8.5 13.5 2 7'/><polyline points='16 17 22 17 22 11'/></svg>",
  flag: "<svg width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><path d='M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z'/><line x1='4' y1='22' x2='4' y2='15'/></svg>",
};

export function renderProductionKpi(k) {
  const isProd = k.metric === 'Production'; const isArea = k.metric === 'Harvested'; const isYield = k.metric === 'Yield';
  const ink = '#3D2F28'; const sub2 = '#6B5D52'; const accent = '#C96A3A'; const green = '#4A7A3B'; const red = '#C62828';
  const activeBg = isProd ? '#2E7D32' : isArea ? '#5D4037' : '#00796B';
  const big = (v, unitM, unitK) => (n0(v) >= 1e6 ? fmt(n0(v) / 1e6, '0.#') + unitM : fmt(n0(v) / 1e3, '0.#') + unitK);
  const delta = (a, b) => n0(divide(n0(a) - n0(b), b, 0));
  const vs = (d) => (d >= 0 ? '+' : '') + fmt(d * 100, '0.#') + '% vs ' + fmt(k.latest - 1, '0');
  const prodDelta = delta(k.prodVal, k.prodPrev); const areaDelta = delta(k.areaVal, k.areaPrev);
  const yieldVal = n0(divide(k.prodVal, k.areaVal, 0)); const yieldPrev = n0(divide(k.prodPrev, k.areaPrev, 0));
  const yieldDelta = n0(divide(yieldVal - yieldPrev, yieldPrev, 0));
  const N = k.latest - k.minYear;
  const c1Tip = `The country with the highest peach production volume in ${fmt(k.latest, '0')}.`;
  const c2Tip = `Total global peach production in ${fmt(k.latest, '0')}. ${prodDelta >= 0 ? 'Growth' : 'Decline'} of ${fmt(Math.abs(prodDelta) * 100, '0.#')}% vs ${fmt(k.latest - 1, '0')}.`;
  const c3Tip = `Total hectares of peach orchards harvested globally in ${fmt(k.latest, '0')}.`;
  const c4Tip = `Average tonnes per hectare. ${yieldDelta >= 0 ? 'Improvement' : 'Decline'} signals ${yieldDelta >= 0 ? 'better farming techniques.' : 'possible weather challenges.'}`;
  const c5Tip = k.noRows ? `No production rows for this selection in ${fmt(k.latest, '0')}, so there is no growth rate.` : `Compound Annual Growth Rate over ${fmt(N, '0')} years, averaging ${fmt(k.cagr * 100, '0.#')}% per year.`;
  const card = (style, lbl, lblColor, val, valColor, subColor, subHtml, ovBg, ovLbl, tip) =>
    `<div class='wk-card' tabindex='0' data-explain-toggle style='${style}'>
 <div class='wk-lbl' style='color:${lblColor}'>${esc(lbl)}</div>
 <div class='wk-val' style='color:${valColor}'>${esc(val)}</div>
 <div class='wk-sub' style='color:${subColor}'>${subHtml}</div>
 <div class='wk-ov' style='background:${ovBg}'><div class='wk-ov-lbl'>${ovLbl}</div><div class='wk-ov-txt'>${esc(tip)}</div></div>
</div>`;
  const on = (flag) => (flag ? `background:${activeBg}` : '');
  const arrow = (d) => (d >= 0 ? KPI_ICON.up : KPI_ICON.dn);
  return `<div class='wk-row'>
${card('', 'TOP PRODUCER', sub2, k.c1Name, ink, accent, `${KPI_ICON.flag} ${esc(big(k.topVal, 'M tonnes', 'K tonnes'))}`, ink, 'TOP PRODUCER', c1Tip)}
${card(on(isProd), 'TOTAL PRODUCED', isProd ? 'rgba(255,255,255,0.7)' : sub2, big(k.prodVal, 'M t', 'K t'), isProd ? '#fff' : ink, isProd ? 'rgba(255,255,255,0.9)' : prodDelta >= 0 ? green : red, `${arrow(prodDelta)} ${esc(vs(prodDelta))}`, isProd ? '#256B29' : ink, 'TOTAL PRODUCED', c2Tip)}
${card(on(isArea), 'AREA HARVESTED', isArea ? 'rgba(255,255,255,0.7)' : sub2, big(k.areaVal, 'M ha', 'K ha'), isArea ? '#fff' : ink, isArea ? 'rgba(255,255,255,0.9)' : areaDelta >= 0 ? green : red, `${arrow(areaDelta)} ${esc(vs(areaDelta))}`, isArea ? '#4E342E' : ink, 'AREA HARVESTED', c3Tip)}
${card(on(isYield), 'AVG YIELD', isYield ? 'rgba(255,255,255,0.7)' : sub2, fmt(yieldVal, '0.#') + ' t/ha', isYield ? '#fff' : ink, isYield ? 'rgba(255,255,255,0.9)' : yieldDelta >= 0 ? green : red, `${arrow(yieldDelta)} ${esc(vs(yieldDelta))}`, isYield ? '#00574B' : ink, 'AVG YIELD', c4Tip)}
${k.noRows ? card('', 'CAGR', sub2, '–', ink, sub2, 'no production rows', ink, 'CAGR', c5Tip)
    : card('', `CAGR ${fmt(k.minYear, '0')}—${fmt(k.latest, '0')}`, sub2, fmt(Math.abs(k.cagr) * 100, '0.#') + '%', ink, green, `${arrow(k.cagr)} ${esc(fmt(N, '0') + '-year growth')}`, ink, 'CAGR', c5Tip)}
</div>`;
}

// ================================================================ Page 2 - 001 - Production Waffle
const ACCENT = { Production: ['#2E7D32', '30,125,50'], Harvested: ['#5D4037', '93,64,55'], Yield: ['#00796B', '0,105,92'] };

export function productionWaffle(model, ctx, metric, viewMode) {
  const latest = ctx.year;
  const isProd = metric === 'Production'; const isArea = metric === 'Harvested'; const isYield = metric === 'Yield';
  const grandProd = sum(model, 'p', 'Production', latest, ctx.set);
  const grandArea = sum(model, 'p', 'Area harvested', latest, ctx.set);
  // VALUES('Countries'[Country]): display names; rows sharing a display name add up
  const agg = new Map();
  const add = (el, key) => {
    for (const r of perCountry(model, 'p', el, latest, ctx.names)) {
      const d = displayName(r.name);
      if (d === '(Unmatched)') continue;
      const o = agg.get(d) ?? { name: d, prod: null, area: null };
      if (r.value != null) o[key] = n0(o[key]) + r.value;
      agg.set(d, o);
    }
  };
  add('Production', 'prod'); add('Area harvested', 'area');
  const valid = [...agg.values()].filter((r) => n0(r.prod) > 0).map((r) => ({ ...r, calc: n0(r.area) > 0 ? r.prod / r.area : 0 }));
  const pool = valid.filter((r) => (isYield ? n0(r.area) > 1000 : true));
  const key = (r) => (isProd ? r.prod : isArea ? n0(r.area) : r.calc);
  const scaled = (r) => roundHalfAway(isProd ? r.prod / 1000 : isArea ? n0(r.area) / 1000 : r.calc * 10, 0);
  const avg = n0(divide(grandProd, grandArea, 0));
  const items = topN(pool, 5, key).sort((a, b) => key(b) - key(a)).map((r) => ({ name: r.name, val: scaled(r) }));
  const yields = topN(pool.filter((r) => r.calc >= avg), 5, (r) => r.calc).sort((a, b) => b.calc - a.calc).map((r) => ({ n: r.name, y: roundHalfAway(r.calc * 100, 0) }));
  const rows = topN(pool, 20, key).sort((a, b) => key(b) - key(a)).map((r) => ({ n: r.name, p: roundHalfAway(r.prod, 0), a: roundHalfAway(n0(r.area), 0), y: roundHalfAway(r.calc * 100, 0) }));
  const allYieldScaled = roundHalfAway(pool.reduce((s, r) => s + r.calc * 10, 0), 0);
  return {
    metric, viewMode, latest, grandProd, grandArea, allYieldScaled,
    totalScaled: roundHalfAway(isProd ? n0(grandProd) / 1000 : isArea ? n0(grandArea) / 1000 : allYieldScaled, 0),
    items, yields, rows,
    // the measure's CONCATENATEX literals (fed to the DAX reconstruction)
    itemsStr: items.map((r) => `{name:'${jsName(r.name)}',val:${fmt(r.val, '0')}}`).join(','),
    yieldStr: yields.map((r) => `{n:'${jsName(r.n)}',y:${fmt(r.y, '0')}}`).join(','),
    tableStr: rows.map((r) => `{n:'${jsName(r.n)}',p:${fmt(r.p, '0')},a:${fmt(r.a, '0')},y:${fmt(r.y, '0')}}`).join(','),
  };
}

const BADGE_ICON = {
  Production: (c) => `<svg width='10' height='10' viewBox='0 0 10 10' fill='${c}' stroke='none'><rect x='1' y='6' width='2' height='4' rx='0.5'/><rect x='4' y='3' width='2' height='7' rx='0.5'/><rect x='7' y='1' width='2' height='9' rx='0.5'/></svg>`,
  Harvested: (c) => `<svg width='10' height='10' viewBox='0 0 10 10' fill='none' stroke='${c}' stroke-width='1.2'><rect x='1' y='1' width='8' height='8' rx='1.5'/><line x1='1' y1='5' x2='9' y2='5'/><line x1='5' y1='1' x2='5' y2='9'/></svg>`,
  Yield: (c) => `<svg width='10' height='10' viewBox='0 0 10 10' fill='none' stroke='${c}' stroke-width='1.3' stroke-linecap='round'><polyline points='1,8 4,4 6,6 9,2'/><polyline points='7,2 9,2 9,4'/></svg>`,
};
const CHEV9 = "<svg width='9' height='9' viewBox='0 0 24 24' fill='none' stroke='#98989D' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><polyline points='6 9 12 15 18 9'/></svg>";
const fmtVal = (v, isYield) => (isYield ? (v / 10).toFixed(1) : v >= 1000 ? (v / 1000).toFixed(1) + 'M' : v + 'K');
const pageCount = (w) => Math.ceil((w.metric === 'Yield' ? w.yields.length : w.items.length) / 3);

export function renderWaffle(w) {
  const isProd = w.metric === 'Production'; const isArea = w.metric === 'Harvested'; const isYield = w.metric === 'Yield';
  const isTable = w.viewMode === 'Table';
  const [accent, rgb] = ACCENT[w.metric];
  const word = isProd ? 'PRODUCTION' : isArea ? 'LAND' : 'EFFICIENCY';
  const badge = (isTable ? 'TOP 20 · ' : 'TOP 5 · ') + word;
  const title = isProd ? 'Global Production Share' : isArea ? 'Global Land Harvested' : 'Global Yield Efficiency';
  const avg = n0(divide(w.grandProd, w.grandArea, 0));
  const sub = isProd ? 'Each dot = 1% of world output' : isArea ? 'Each dot = 1% of world harvested area' : `Top 5 yields above global avg of ${fmt(avg, '0.#')} t/ha`;
  const body = isTable ? `<div class='wf-tbl-wrap'>${waffleTable(w, accent)}</div>`
    : `<div class='wf-carousel'>${isYield ? waffleYieldSlides(w) : waffleSlides(w, rgb)}</div>
    <div class='wf-pager'>${Array.from({ length: pageCount(w) }, (_, i) => `<button type='button' class='wf-pg${i === 0 ? ' is-on' : ''}' data-slide='${i}' aria-label='Show ranks ${i * 3 + 1} to ${i * 3 + 3}'${i === 0 ? " aria-current='true'" : ''}></button>`).join('')}</div>`;
  return `<div class='wf-card' style='--wf-accent:${accent};--wf-rgb:${rgb}' data-view='${isTable ? 'table' : 'waffle'}'>
    <div class='wf-header'>
        <div class='wf-top'>
            <div>
                <div class='wf-badge'>
                    ${BADGE_ICON[w.metric](accent)}
                    <span>${badge}</span>
                </div>
                <div class='wf-h1'>${title}</div>
                <div class='wf-sub'>${esc(sub)}</div>
            </div>
            <div class='wf-sl-labels' aria-hidden='true'>
                <div class='wf-sl-label'>${CHEV9}<span>Visual</span></div>
                <div class='wf-sl-label'>${CHEV9}<span>Metric</span></div>
            </div>
        </div>
    </div>
    ${body}
</div>`;
}

function mini(c, ci, pi, dotColor, parts) {
  let dots = '';
  for (let i = 0; i < 100; i++) dots += i < c.dots ? `<div class='wf-md is-on' style='background:${dotColor}' data-delay='${ci * 150 + i * 6}ms'></div>` : "<div class='wf-md is-off'></div>";
  return (ci > 0 ? "<div class='wf-div'></div>" : '') +
    `<div class='wf-mini' tabindex='${pi === 0 ? 0 : -1}' data-explain-toggle><div class='wf-label'><span class='wf-rank'>#${c.rank}</span><span class='wf-name'>${esc(c.name)}</span></div>` +
    `<div class='wf-grid' aria-hidden='true'>${dots}${parts.avgLine ?? ''}</div>${parts.pct}${parts.vol}${parts.over}</div>`;
}
const slides = (pages, build) => pages.map((pg, pi) => `<div class='wf-slide fade${pi === 0 ? ' active' : ''}' data-slide='${pi}'${pi === 0 ? '' : " aria-hidden='true'"}>${pg.map((c, ci) => build(c, ci, pi)).join('')}</div>`).join('');
const chunk3 = (a) => { const p = []; for (let i = 0; i < a.length; i += 3) p.push(a.slice(i, i + 3)); return p; };

function waffleSlides(w, rgb) {
  const isArea = w.metric === 'Harvested';
  const br = rgb.split(',').map(Number);
  const color = `rgba(${br[0]},${br[1]},${br[2]},0.70)`;
  const solid = `rgb(${Math.round(br[0] + (255 - br[0]) * 0.3)},${Math.round(br[1] + (255 - br[1]) * 0.3)},${Math.round(br[2] + (255 - br[2]) * 0.3)})`;
  const unit = w.metric === 'Production' ? 'tonnes' : isArea ? 'ha' : 't/ha';
  const unitOv = w.metric === 'Production' ? 'tonnes produced' : isArea ? 'hectares harvested' : 't/ha avg yield';
  const role = w.metric === 'Production' ? 'PRODUCER' : isArea ? 'HARVESTER' : 'YIELD';
  const total = w.totalScaled; const totalFmt = fmtVal(total, false);
  const all = [...w.items].sort((a, b) => b.val - a.val).map((c, i) => { const pct = total ? c.val / total * 100 : 0; return { ...c, rank: i + 1, pct, dots: Math.round(pct) }; });
  return slides(chunk3(all), (c, ci, pi) => mini(c, ci, pi, color, {
    pct: `<div class='wf-pct'>${c.pct.toFixed(1)}%</div>`,
    vol: `<div class='wf-vol'><b>${fmtVal(c.val, false)}</b> of ${totalFmt} ${unit}</div>`,
    over: `<div class='wf-over' style='background:${solid};color:#fff'><div class='wf-ov-rank'>#${c.rank} ${role}</div><div class='wf-ov-name'>${esc(c.name)}</div><div class='wf-ov-pct'>${c.pct.toFixed(1)}%</div>` +
      `<div class='wf-ov-vol'><b>${fmtVal(c.val, false)}</b> of ${totalFmt} ${unitOv}</div><div class='wf-ov-bar'><div class='wf-ov-bar-in' style='width:${Math.min(c.pct, 100)}%'></div></div></div>`,
  }));
}

function waffleYieldSlides(w) {
  const avgY = w.grandProd / w.grandArea;
  let maxYv = 0; w.yields.forEach((r) => { const yv = r.y / 100; if (yv > maxYv) maxYv = yv; });
  const avgRow = Math.floor(Math.round(avgY / maxYv * 100) / 10);
  const all = w.yields.map((r, i) => { const yv = r.y / 100; const vr = ((yv - avgY) / avgY * 100); return { name: r.n, rank: i + 1, yv, vr, isAb: yv >= avgY, dots: Math.round(yv / maxYv * 100) }; });
  return slides(chunk3(all), (c, ci, pi) => {
    const pct = (c.vr >= 0 ? '+' : '') + c.vr.toFixed(0) + '%';
    return mini(c, ci, pi, c.isAb ? 'rgba(0,121,107,0.7)' : 'rgba(198,40,40,0.6)', {
      avgLine: `<div class='wf-avg' style='top:${(avgRow + 1) * 12 - 1.5}px'></div>`,
      pct: `<div class='wf-pct' style='color:${c.isAb ? '#00796B' : '#C62828'}'>${pct}</div>`,
      vol: `<div class='wf-vol'>${c.yv.toFixed(1)} t/ha vs avg ${avgY.toFixed(1)}</div>`,
      over: `<div class='wf-over' style='background:${c.isAb ? 'rgb(0,121,107)' : 'rgb(176,50,50)'};color:#fff'><div class='wf-ov-rank'>#${c.rank} YIELD</div><div class='wf-ov-name'>${esc(c.name)}</div><div class='wf-ov-pct'>${pct}</div>` +
        `<div class='wf-ov-vol'>${c.yv.toFixed(1)} t/ha yield</div><div class='wf-ov-bar'><div class='wf-ov-bar-in' style='width:${c.dots}%'></div></div></div>`,
    });
  });
}

function waffleTable(w, accent) {
  const isYield = w.metric === 'Yield'; const isProd = w.metric === 'Production';
  const gp = roundHalfAway(n0(w.grandProd), 0); const ga = roundHalfAway(n0(w.grandArea), 0); const avgY = gp / ga;
  const hl = isProd ? 'p' : w.metric === 'Harvested' ? 'a' : 'y';
  const fmtNum = (v) => (v >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : v >= 1e3 ? (v / 1e3).toFixed(1) + 'K' : v.toFixed(0));
  const PG = 6; const totalPg = Math.ceil(w.rows.length / PG);
  let topIdx = 0; let topVal = 0;
  w.rows.forEach((r, i) => { const v = r[hl]; if (v > topVal) { topVal = v; topIdx = i; } });
  const cg = `<colgroup>${['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7'].map((c) => `<col class='wf-${c}'>`).join('')}</colgroup>`;
  const headers = isYield ? ['#', 'Country', 'Prod.', 'Area', 'Yield', 'vs Avg', ''] : ['#', 'Country', 'Prod.', 'Area', 'Yield', 'Share', ''];
  let html = `<table class='wf-tbl'>${cg}<thead><tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead></table><div class='wf-tbl-body'>`;
  for (let pg = 0; pg < totalPg; pg++) {
    html += `<div class='wf-tbl-page${pg === 0 ? ' active' : ''}' data-slide='${pg}'><table class='wf-tbl'>${cg}<tbody>`;
    const start = pg * PG; const end = Math.min(start + PG, w.rows.length);
    for (let i = start; i < end; i++) {
      const r = w.rows[i];
      let td6; let filled;
      if (isYield) {
        const vari = ((r.y / 100) - avgY) / avgY * 100;
        td6 = `<td style='color:${vari >= 0 ? '#00796B' : '#C62828'}'>${(vari >= 0 ? '+' : '') + vari.toFixed(0)}%</td>`;
        filled = Math.max(0, Math.min(10, Math.round(vari / 10)));
      } else {
        const share = (isProd ? (gp && r.p / gp) : (ga && r.a / ga)) * 100;
        td6 = `<td style='color:${accent}'>${share.toFixed(1)}%</td>`;
        filled = share > 0 ? Math.max(1, Math.round(share / 10)) : 0;
      }
      let dots = '';
      for (let d = 0; d < 10; d++) dots += d < filled ? `<span class='wf-dot is-filled' data-row='${i - start}' data-dot='${d}'></span>` : "<span class='wf-dot'></span>";
      html += `<tr${i === topIdx ? " class='wf-row-top'" : ''}><td>${i + 1}</td><td>${esc(r.n)}</td><td>${fmtNum(r.p)} t</td><td>${fmtNum(r.a)} ha</td><td>${(r.y / 100).toFixed(1)} t/ha</td>${td6}<td><span class='wf-dots'>${dots}</span></td></tr>`;
    }
    html += '</tbody></table></div>';
  }
  html += `</div><div class='wf-tbl-pager'>${Array.from({ length: totalPg }, (_, p) => `<button type='button' class='wf-pg${p === 0 ? ' is-on' : ''}' data-slide='${p}' aria-label='Table page ${p + 1}'${p === 0 ? " aria-current='true'" : ''}></button>`).join('')}</div>`;
  return html;
}

// ================================================================ Page 2 - 002 - Volume Efficiency
export function volumeEfficiency(model, ctx, metric) {
  const latest = ctx.year;
  const prodTotal = sum(model, 'p', 'Production', latest, ctx.set, CHINA_EXCL_PROD);
  const areaTotal = sum(model, 'p', 'Area harvested', latest, ctx.set, CHINA_EXCL_PROD);
  const prod = perCountry(model, 'p', 'Production', latest, ctx.names);
  const area = perCountry(model, 'p', 'Area harvested', latest, ctx.names);
  const p1 = top1(prod, (r) => r.value) ?? { name: '', value: null };
  const a1 = top1(area, (r) => r.value) ?? { name: '', value: null };
  const yieldTbl = prod.map((r, i) => ({ name: r.name, prod: r.value, area: area[i].value })).filter((r) => n0(r.area) > 1000).map((r) => ({ ...r, value: n0(divide(r.prod, r.area, 0)) }));
  const y1 = top1(yieldTbl, (r) => r.value) ?? { name: '', value: null };
  const p2 = top1(prod.filter((r) => r.name !== p1.name), (r) => r.value) ?? { name: '', value: null };
  return {
    metric, latest, prodTotal, areaTotal, prodTopRaw: p1.name, prodTopShare: n0(divide(p1.value, prodTotal, 0)),
    areaTopRaw: a1.name, areaTopShare: n0(divide(a1.value, areaTotal, 0)), yieldTopRaw: y1.name, yieldTopVal: y1.value, prodTop2Raw: p2.name,
  };
}

export function renderVolume(v) {
  const isProd = v.metric === 'Production'; const isArea = v.metric === 'Harvested';
  const clean = (n) => substituteAll(n, SUBST_SHARE);
  const globalYield = n0(divide(v.prodTotal, v.areaTotal, 0));
  const name = clean(isProd ? v.prodTopRaw : isArea ? v.areaTopRaw : v.yieldTopRaw);
  const ratio = fmt(n0(divide(v.yieldTopVal, globalYield, 0)), '0.#');
  const badge = isProd ? 'PRODUCTION' : isArea ? 'LAND' : 'EFFICIENCY';
  const title = isProd ? 'Scale of<br>Production' : isArea ? 'Orchards<br>Expanding' : 'Volume ≠<br>Efficiency';
  const sub = isProd ? `${name} outproduces all competitors combined` : isArea ? 'One nation holds nearly half of all peach orchards' : 'Precision farming outperforms vast orchards';
  const value = isProd ? fmt(v.prodTopShare * 100, '0.#') + '%' : isArea ? fmt(v.areaTopShare * 100, '0.#') + '%' : ratio + '× avg';
  const prodTopClean = clean(v.prodTopRaw);
  const desc = isProd ? `Runner-up ${clean(v.prodTop2Raw)} accounts for a fraction of this volume · ${name}'s dominance comes from sheer orchard scale, not yield efficiency.`
    : isArea ? `${name} leads by total planted area · but larger orchards don't mean better output. Mediterranean and Middle Eastern nations squeeze 2–3× more peaches from each hectare.`
      : `${name} achieves ${fmt(v.yieldTopVal, '0.#')} t/ha through precision drip irrigation · proving that technology beats scale in orchard productivity.`;
  const insightTitle = isProd ? `The ${prodTopClean} Effect` : isArea ? 'Land vs Output' : 'The Yield Gap';
  const insight = isProd ? `Production tracks total harvest in tonnes. ${prodTopClean} dedicates massive acreage to peach orchards · yet its yield per hectare lags behind smaller nations, showing that volume leadership and farming efficiency are two different stories.`
    : isArea ? `Harvested area counts total orchard land in hectares. ${name} leads through expansive planting · but the most productive growers achieve far more output per unit of land, highlighting a global divide between scale and technique.`
      : `Yield measures productivity: tonnes per hectare. Volume leaders rely on vast orchards · ${name} proves that advanced farming can push output to ${fmt(v.yieldTopVal, '0.#')} t/ha, nearly ${ratio}× what an average hectare produces worldwide.`;
  const base = isProd ? '#1A2E1A' : isArea ? '#2C1F17' : '#0D2B25';
  const baseRgb = isProd ? '26,46,26' : isArea ? '44,31,23' : '13,43,37';
  const accent = isProd ? '#8CB87A' : isArea ? '#BCAAA4' : '#80CBC4';
  const accentDim = isProd ? '#4A7A3B' : isArea ? '#5D4037' : '#00796B';
  const accentRgb = isProd ? '74,122,59' : isArea ? '93,64,55' : '0,121,107';
  const overlay = isProd ? 'linear-gradient(135deg,#1A2E1A,#2D4A2D)' : isArea ? 'linear-gradient(135deg,#2C1F17,#4E342E)' : 'linear-gradient(135deg,#0D3B35,#00574B)';
  const iconBadge = `<svg width='11' height='11' viewBox='0 0 24 24' fill='none' stroke='${accent}' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><polyline points='22 12 18 12 15 21 9 3 6 12 2 12'/></svg>`;
  const iconInsight = "<svg width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='rgba(255,255,255,0.9)' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><path d='M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5'/><path d='M9 18h6'/><path d='M10 22h4'/></svg>";
  return `<div class='wv-root' style='font-family:Jost,system-ui,sans-serif;border-radius:16px;position:relative;overflow:hidden;height:100%;width:100%;'>` +
    `<div class='wv-wrap' tabindex='0' data-explain-toggle role='group' aria-label='${esc(insightTitle)}'>` +
    `<div style='position:relative;height:100%;'>` +
    `<div style='position:absolute;top:0;left:0;width:100%;height:100%;background:${base};'></div>` +
    `<img class='wv-bg' style='${isProd ? 'object-position:30% center;' : ''}' src='${VOLUME_ART}' alt='' />` +
    `<div style='position:absolute;top:0;left:0;width:100%;height:100%;background:linear-gradient(90deg,rgba(${baseRgb},0.85) 0%,rgba(${baseRgb},0.55) 40%,rgba(${baseRgb},0.15) 100%);'></div>` +
    `<div style='position:relative;padding:24px;display:flex;flex-direction:column;justify-content:center;height:100%;box-sizing:border-box;gap:12px;'>` +
    `<div style='display:inline-flex;align-items:center;gap:6px;background:rgba(${accentRgb},0.25);padding:4px 10px;border-radius:999px;width:fit-content;'>${iconBadge}<span style='font-size:10px;font-weight:500;letter-spacing:2px;color:${accent};'>${badge}</span></div>` +
    `<div style='font-size:28px;font-weight:700;color:#FAF6F0;line-height:1.1;font-family:Cormorant Garamond,Georgia,serif;'>${title}</div>` +
    `<div style='font-size:12px;font-weight:400;color:rgba(255,255,255,0.88);'>${esc(sub)}</div>` +
    `<div style='font-size:32px;font-weight:300;color:#FAF6F0;line-height:1;letter-spacing:-1px;'>${esc(value)}</div>` +
    `<div style='font-size:11px;font-weight:300;color:#D5CEC7;line-height:1.5;max-width:65%;'>${esc(desc)}</div>` +
    `</div></div>` +
    `<div class='wv-over' style='background:${overlay};'>` +
    `<div style='display:inline-flex;align-items:center;gap:6px;background:rgba(${accentRgb},0.2);padding:4px 10px;border-radius:999px;margin-bottom:12px;width:fit-content;'>${iconInsight}<span style='font-size:10px;font-weight:500;letter-spacing:2px;color:${accent};'>${esc(insightTitle)}</span></div>` +
    `<div style='font-size:13px;font-weight:300;line-height:1.7;color:rgba(255,255,255,0.92);max-width:75%;'>${esc(insight)}</div>` +
    `<div style='margin-top:16px;height:2px;width:60px;border-radius:999px;background:linear-gradient(90deg,${accent},${accentDim},transparent);'></div>` +
    `</div></div></div>`;
}

// ================================================================ carousel / pager behaviour (the measure's setInterval + clicks)
function bindCarousels(target) {
  const stops = [];
  const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  for (const card of target.querySelectorAll('.wf-card')) {
    const pages = [...card.querySelectorAll('.wf-slide, .wf-tbl-page')];
    const dots = [...card.querySelectorAll('.wf-pg')];
    const isTable = card.dataset.view === 'table';
    const animate = (slide) => {
      if (reduce) return;
      // markup carries the final (filled) state; the measure's fill animation replays from grey (fill-mode both)
      if (isTable) slide.querySelectorAll('.wf-dot[data-row]').forEach((d) => { d.style.animation = 'none'; void d.offsetWidth; d.style.animation = `wf-dotFill 0.3s ease ${(+d.dataset.row) * 80 + (+d.dataset.dot) * 30}ms both`; });
      else slide.querySelectorAll('.wf-md.is-on').forEach((d) => { d.classList.add('is-anim'); d.style.animationDelay = d.dataset.delay; });
    };
    if (isTable && pages[0]) animate(pages[0]);
    if (pages.length < 2) continue;
    let cur = 0; let timer = null; let paused = false;
    const goTo = (i) => {
      pages[cur].querySelectorAll('.wf-md.is-anim').forEach((d) => d.classList.remove('is-anim'));
      pages[cur].classList.remove('active'); pages[cur].setAttribute('aria-hidden', 'true'); dots[cur]?.classList.remove('is-on'); dots[cur]?.removeAttribute('aria-current');
      pages[cur].querySelectorAll('.wf-mini').forEach((m) => { m.tabIndex = -1; });
      cur = i;
      pages[cur].classList.add('active'); pages[cur].removeAttribute('aria-hidden'); dots[cur]?.classList.add('is-on'); dots[cur]?.setAttribute('aria-current', 'true');
      pages[cur].querySelectorAll('.wf-mini').forEach((m) => { m.tabIndex = 0; });
      animate(pages[cur]);
    };
    // the measure rotates every 5 s; here pointer-over or focus inside pauses it, reduced motion disables it
    const start = () => { clearInterval(timer); if (!reduce && !paused) timer = setInterval(() => goTo((cur + 1) % pages.length), 5000); };
    const onDot = (e) => { const d = e.target.closest('.wf-pg'); if (d) { goTo(Number(d.dataset.slide)); start(); } };
    const pause = () => { paused = true; clearInterval(timer); };
    const resume = () => { paused = false; start(); };
    const host = card.querySelector('.wf-carousel, .wf-tbl-body') ?? card;
    card.addEventListener('click', onDot);
    host.addEventListener('mouseenter', pause); host.addEventListener('mouseleave', resume);
    card.addEventListener('focusin', pause); card.addEventListener('focusout', resume);
    start();
    stops.push(() => { clearInterval(timer); card.removeEventListener('click', onDot); host.removeEventListener('mouseenter', pause); host.removeEventListener('mouseleave', resume); card.removeEventListener('focusin', pause); card.removeEventListener('focusout', resume); });
  }
  return () => stops.forEach((f) => f());
}

// ================================================================ Page 4 - 001 - Tabular View
const TV_ACCENT = '#C96A3A';

export function tabularData(model, ctx, s) {
  // _AllNamed = FILTER(ALL('Countries'), ...): the Region slicer does not filter this visual (source behaviour).
  const year = ctx.year;
  const subRegion = new Map((s.data?.countries ?? []).map((c) => [c.name, typeof c.subRegion === 'string' ? c.subRegion : '']));
  const val = (t, el, y, n) => sum(model, t, el, y, n);
  const rows = model.countries.map((c) => ({
    cont: c.continent, sub: subRegion.get(c.name) ?? '', nm: displayName(c.name), raw: c.name,
    P: val('p', 'Production', year, c.name), PP: val('p', 'Production', year - 1, c.name), A: val('p', 'Area harvested', year, c.name),
    EV: val('t', 'Export value', year, c.name), IV: val('t', 'Import value', year, c.name),
  }));
  const valid = rows.filter((r) => n0(r.P) > 0 || n0(r.EV) > 0 || n0(r.IV) > 0);
  const grandProd = model.countries.reduce((acc, c) => acc + n0(val('p', 'Production', year, c.name)), 0);
  const r0 = (v) => (v == null ? 0 : roundHalfAway(v, 0));
  const byP = (n) => topN(valid, n, (r) => n0(r.P)).sort((a, b) => n0(b.P) - n0(a.P));
  const R = byP(80).map((r) => ({ c: r.cont, s: r.sub, n: r.nm, p: r0(r.P), pp: r0(r.PP), a: r0(r.A), ev: r0(r.EV), iv: r0(r.IV) }));
  const YR = [];
  for (const r of byP(15)) {
    for (let k = 0; k < 5; k++) {
      const y = year - k;
      YR.push({ yr: String(y), n: r.nm, p: r0(val('p', 'Production', y, r.raw)), a: r0(val('p', 'Area harvested', y, r.raw)), ev: r0(val('t', 'Export value', y, r.raw)), iv: r0(val('t', 'Import value', y, r.raw)) });
    }
  }
  const lit = (o) => '{' + Object.entries(o).map(([k, v]) => `${k}:${typeof v === 'string' ? `'${jsName(v)}'` : fmt(v, '0')}`).join(',') + '}';
  return { year, grandProd, totalCountries: valid.length, R, YR, countryJSON: R.map(lit).join(','), fv: YR.map(lit).join(',') };
}

const TV_COLS = [{ k: 'p', h: 'Production', so: true }, { k: 'a', h: 'Area', so: true }, { k: 'y', h: 'Yield', so: true }, { k: 'ev', h: 'Export $', so: true }, { k: 'iv', h: 'Import $', so: true }, { k: 'bal', h: 'Balance', so: true }, { k: 'sh', h: 'Global Share' }, { k: 'st', h: 'Status' }];
const TV_DIMS = [{ k: 'flat', h: 'Country' }, { k: 'c', h: 'Continent' }, { k: 's', h: 'Sub-region' }, { k: 'yr', h: 'Year' }];
const TV_FLTS = [{ k: 'all', h: 'All' }, { k: 't5', h: 'Top 5' }, { k: 't10', h: 'Top 10' }, { k: 'b5', h: 'Bot 5' }];
/** The script's initial state: grouped by continent, all rows, sorted by production, every column, all groups open. */
export const TABULAR_UI = Object.freeze({ dim: 'c', flt: 'all', sort: 'p', q: '', off: Object.freeze([]), closed: Object.freeze([]) });

/** The script's dr(): title, header cells and body rows for a UI state. */
export function tabularTable(t, ui = TABULAR_UI) {
  const on = (k) => !ui.off.includes(k);
  const gp = roundHalfAway(t.grandProd, 0);
  const fm = (v) => (v >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : v >= 1e3 ? (v / 1e3).toFixed(1) + 'K' : v.toFixed(0));
  const fd = (v) => (v >= 0 ? '+' : '-') + '$' + fm(Math.abs(v));
  const hm = (v, lmx, lmn) => { if (!v || v <= 0) return 'background:rgba(232,228,222,0.4)'; const lv = Math.log(v + 1); const norm = lmn >= lmx ? 0 : (lv - lmn) / (lmx - lmn); const i = 0.06 + norm * 0.18; return 'background:rgba(201,106,58,' + i.toFixed(3) + ')'; };
  const bh = (v, lmx) => { if (!v) return 'background:rgba(232,228,222,0.4)'; const lv = Math.log(Math.abs(v) + 1); const norm = lmx > 0 ? lv / lmx : 0; const i = 0.06 + norm * 0.18; return v >= 0 ? 'background:rgba(74,122,59,' + i.toFixed(3) + ')' : 'background:rgba(198,40,40,' + i.toFixed(3) + ')'; };
  const btx = (v) => (v >= 0 ? 'color:#4A7A3B' : 'color:#C62828');
  const rag = (r) => { const yoy = r.pp > 0 ? ((r.p - r.pp) / r.pp * 100) : 0; const bal = r.ev - r.iv; if (yoy < -10 || bal < -500000) return { color: '#C62828', label: 'At Risk' }; if (yoy < 0 || bal < 0) return { color: '#E6A23C', label: 'Watch' }; return { color: '#4A7A3B', label: 'Healthy' }; };
  const sv = (r) => { const k = ui.sort; if (k === 'y') return r.a > 0 ? r.p / r.a : 0; if (k === 'bal') return r.ev - r.iv; return r[k] || 0; };
  const dl = TV_DIMS.find((d) => d.k === ui.dim).h; const fl = TV_FLTS.find((f) => f.k === ui.flt);
  const title = (ui.flt === 'all' ? '' : fl.h + ' ') + 'Peach Data by ' + dl;
  const src = ui.dim === 'yr' ? t.YR.map((r) => ({ c: r.yr, s: r.yr, n: r.n, p: r.p, pp: 0, a: r.a, ev: r.ev, iv: r.iv, yr: r.yr })) : t.R;
  const q = (ui.q || '').toLowerCase();
  const base = q ? src.filter((r) => r.n.toLowerCase().indexOf(q) > -1 || (r.c && r.c.toLowerCase().indexOf(q) > -1) || (r.s && r.s.toLowerCase().indexOf(q) > -1)) : src;
  let data = base;
  if (ui.flt !== 'all') {
    const sorted = base.slice().sort((a, b) => sv(b) - sv(a));
    data = ui.flt === 't5' ? sorted.slice(0, 5) : ui.flt === 't10' ? sorted.slice(0, 10) : sorted.filter((r) => sv(r) > 0).slice(-5).reverse();
  }
  let groups;
  if (ui.dim === 'flat') groups = [{ c: 'All Countries', p: 0, a: 0, ev: 0, iv: 0, pp: 0, rows: data.slice().sort((a, b) => sv(b) - sv(a)) }];
  else {
    const dk = ui.dim === 'yr' ? 'yr' : ui.dim; const g = {};
    data.forEach((r) => { const k = r[dk] || 'Other'; if (!g[k]) g[k] = { c: k, p: 0, a: 0, ev: 0, iv: 0, pp: 0, rows: [] }; g[k].p += r.p; g[k].a += r.a; g[k].ev += r.ev; g[k].iv += r.iv; g[k].pp += (r.pp || 0); g[k].rows.push(r); });
    groups = [];
    for (const k in g) groups.push(g[k]);
    if (ui.dim === 'yr') groups.sort((a, b) => b.c - a.c); else groups.sort((a, b) => sv(b) - sv(a));
  }
  const M = { p: 0, a: 0, y: 0, ev: 0, iv: 0, bal: 0, pn: 1e15, an: 1e15, yn: 1e15, evn: 1e15, ivn: 1e15 };
  const all = []; groups.forEach((g) => { if (ui.dim !== 'flat') all.push(g); g.rows.forEach((r) => all.push(r)); });
  all.forEach((r) => {
    if (r.p > 0) { const lp = Math.log(r.p + 1); if (lp > M.p) M.p = lp; if (lp < M.pn) M.pn = lp; }
    if (r.a > 0) { const la = Math.log(r.a + 1); if (la > M.a) M.a = la; if (la < M.an) M.an = la; }
    const yv = r.a > 0 ? r.p / r.a : 0; if (yv > 0) { const ly = Math.log(yv + 1); if (ly > M.y) M.y = ly; if (ly < M.yn) M.yn = ly; }
    if (r.ev > 0) { const le = Math.log(r.ev + 1); if (le > M.ev) M.ev = le; if (le < M.evn) M.evn = le; }
    if (r.iv > 0) { const li = Math.log(r.iv + 1); if (li > M.iv) M.iv = li; if (li < M.ivn) M.ivn = li; }
    const b = Math.abs(r.ev - r.iv); if (b > 0) { const lb = Math.log(b + 1); if (lb > M.bal) M.bal = lb; }
  });
  if (M.pn > M.p) M.pn = 0; if (M.an > M.a) M.an = 0; if (M.yn > M.y) M.yn = 0; if (M.evn > M.ev) M.evn = 0; if (M.ivn > M.iv) M.ivn = 0;
  const rc = (r) => {
    const b = r.ev - r.iv; const sh = gp > 0 ? (r.p / gp * 100) : 0; const y = r.a > 0 ? (r.p / r.a).toFixed(1) : '—'; const yv = r.a > 0 ? r.p / r.a : 0;
    let h = '';
    if (on('p')) h += `<td style="${hm(r.p, M.p, M.pn)}">${fm(r.p)} t</td>`;
    if (on('a')) h += `<td style="${hm(r.a, M.a, M.an)}">${fm(r.a)} ha</td>`;
    if (on('y')) h += `<td style="${hm(yv, M.y, M.yn)}">${y} t/ha</td>`;
    if (on('ev')) h += `<td style="${hm(r.ev, M.ev, M.evn)}">$${fm(r.ev)}</td>`;
    if (on('iv')) h += `<td style="${hm(r.iv, M.iv, M.ivn)}">$${fm(r.iv)}</td>`;
    if (on('bal')) h += `<td style="${bh(b, M.bal)};${btx(b)}">${fd(b)}</td>`;
    if (on('sh')) { const pw = Math.min(sh, 100); h += `<td style="background:rgba(232,228,222,0.4)"><div class="wtv-sw"><span>${sh.toFixed(1)}%</span><div class="wtv-sb"><div class="wtv-sf" style="width:${pw.toFixed(1)}%"></div></div></div></td>`; }
    if (on('st')) { const st = rag(r); h += `<td style="background:rgba(232,228,222,0.4)"><span class="wtv-rag" style="background:${st.color}"></span><span class="wtv-st" style="color:${st.color}">${st.label}</span></td>`; }
    return h;
  };
  let head = '<th></th><th>Country</th>';
  for (const c of TV_COLS) {
    if (!on(c.k)) continue;
    head += c.so ? `<th class='wtv-so${c.k === ui.sort ? ' wtv-sa' : ''}' data-sort='${c.k}' tabindex='0' aria-sort='${c.k === ui.sort ? 'descending' : 'none'}'>${c.k === ui.sort ? c.h + ' ▼' : c.h}</th>` : `<th>${c.h}</th>`;
  }
  let body = '';
  if (!groups.length) body = `<tr><td colspan="${2 + TV_COLS.filter((c) => on(c.k)).length}" class="wtv-nr">No results</td></tr>`;
  else if (ui.dim === 'flat') groups[0].rows.forEach((r, i) => { body += `<tr class="wtv-rw"><td>${i + 1}</td><td>${esc(r.n)}</td>${rc(r)}</tr>`; });
  else {
    groups.forEach((g) => {
      const o = !ui.closed.includes(String(g.c));
      body += `<tr class="wtv-cr" tabindex="0" data-group="${esc(g.c)}" aria-expanded="${o}"><td><span class="wtv-ch${o ? ' wtv-o' : ''}">&#9654;</span></td><td>${esc(g.c)}</td>${rc(g)}</tr>`;
      if (o) g.rows.slice().sort((a, b) => sv(b) - sv(a)).forEach((r, i) => { body += `<tr class="wtv-rw"><td>${i + 1}</td><td>${esc(r.n)}</td>${rc(r)}</tr>`; });
    });
  }
  return { title, head, body };
}

export function renderTabular(t, ui = TABULAR_UI) {
  const tb = tabularTable(t, ui);
  const btns = (list, cls, attr, active) => list.map((d) => `<button type='button' class='${cls}${active(d) ? ' on' : ''}' data-${attr}='${d.k}' aria-pressed='${active(d)}'>${d.h}</button>`).join('');
  return `<div class='wtv-canvas'><div class='wtv-card'>
<div class='wtv-hdr'>
 <div class='wtv-hdr-left'>
  <div class='wtv-badge'><svg width='10' height='10' viewBox='0 0 24 24' fill='none' stroke='${TV_ACCENT}' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><rect x='3' y='3' width='7' height='7'/><rect x='14' y='3' width='7' height='7'/><rect x='3' y='14' width='7' height='7'/><rect x='14' y='14' width='7' height='7'/></svg><span>TABULAR VIEW</span></div>
  <div class='wtv-h1' data-role='title'>${esc(tb.title)}</div>
  <div class='wtv-h-sub'>Explore ${fmt(t.totalCountries, '0')} countries · Search, group and sort freely</div>
  <div class='wtv-lgd'>
   <span class='wtv-lgd-lbl'>Heatmap</span><div class='wtv-lgd-bar'></div><span class='wtv-lgd-lbl'>Low</span><span class='wtv-lgd-lbl' style='margin-left:-4px'>→ High</span>
   <span style='margin-left:6px' class='wtv-lgd-lbl'>Balance</span><div class='wtv-lgd-pos'></div><span class='wtv-lgd-lbl'>Surplus</span><div class='wtv-lgd-neg'></div><span class='wtv-lgd-lbl'>Deficit</span>
  </div>
 </div>
 <div class='wtv-yr-tag'>${fmt(t.year, '0')}</div>
</div>
<div class='wtv-tb'>
 <div class='wtv-s-wrap'><svg class='wtv-s-icon' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round'><circle cx='11' cy='11' r='8'/><line x1='21' y1='21' x2='16.65' y2='16.65'/></svg><input class='wtv-search' type='text' placeholder='Search...' aria-label='Search countries, continents or sub-regions' value='${esc(ui.q)}'/></div>
 <div class='wtv-sep'></div><span class='wtv-tb-label'>Group</span><div class='wtv-dg' role='group' aria-label='Group by'>${btns(TV_DIMS, 'wtv-d', 'dim', (d) => d.k === ui.dim)}</div>
 <div class='wtv-sep'></div><span class='wtv-tb-label'>Show</span><div class='wtv-pg' role='group' aria-label='Show'>${btns(TV_FLTS, 'wtv-p wtv-f', 'flt', (f) => f.k === ui.flt)}</div>
 <div class='wtv-sep'></div><span class='wtv-tb-label'>Columns</span><div class='wtv-pg' role='group' aria-label='Columns'>${btns(TV_COLS, 'wtv-p wtv-c', 'col', (c) => !ui.off.includes(c.k))}</div>
</div>
<div class='wtv-tbl-wrap' tabindex='0' role='region' aria-label='Peach data table'><table><thead><tr data-role='head'>${tb.head}</tr></thead><tbody data-role='body'>${tb.body}</tbody></table></div>
<div class='wtv-ft'>
 <div class='wtv-ft-l'>Click header to sort · Global Share = % of world production</div>
 <div class='wtv-ft-r'><button type='button' class='wtv-fb on' data-expand='1'>Expand All</button><button type='button' class='wtv-fb' data-expand='0'>Collapse All</button></div>
</div>
</div></div>`;
}

const uiStates = new WeakMap(); // per mount target: the table's own UI state survives slicer changes and re-renders
function bindTabular(target, api) {
  const host = target.querySelector("[data-visual='tabular']");
  if (!host) return null;
  const s = api.getState();
  const model = modelOf(s.data);
  const t = tabularData(model, context(model, s), s);
  let ui = uiStates.get(target) ?? TABULAR_UI;
  const redraw = (focusSel) => {
    uiStates.set(target, ui);
    const tb = tabularTable(t, ui);
    host.querySelector("[data-role='title']").textContent = tb.title;
    host.querySelector("[data-role='head']").innerHTML = tb.head; // every value escaped in tabularTable
    host.querySelector("[data-role='body']").innerHTML = tb.body;
    host.querySelectorAll('.wtv-d').forEach((b) => { const v = b.dataset.dim === ui.dim; b.classList.toggle('on', v); b.setAttribute('aria-pressed', String(v)); });
    host.querySelectorAll('.wtv-f').forEach((b) => { const v = b.dataset.flt === ui.flt; b.classList.toggle('on', v); b.setAttribute('aria-pressed', String(v)); });
    host.querySelectorAll('.wtv-c').forEach((b) => { const v = !ui.off.includes(b.dataset.col); b.classList.toggle('on', v); b.setAttribute('aria-pressed', String(v)); });
    if (focusSel) host.querySelector(focusSel)?.focus();
  };
  if (uiStates.has(target)) { redraw(); const q = host.querySelector('.wtv-search'); if (q) q.value = ui.q; }
  const onClick = (e) => {
    const b = e.target.closest('button, th[data-sort], .wtv-cr');
    if (!b || !host.contains(b)) return;
    if (b.dataset.dim) { ui = { ...ui, dim: b.dataset.dim, closed: [] }; redraw(); } else if (b.dataset.flt) { ui = { ...ui, flt: b.dataset.flt, closed: [] }; redraw(); } else if (b.dataset.col) {
      const off = ui.off.includes(b.dataset.col) ? ui.off.filter((k) => k !== b.dataset.col) : [...ui.off, b.dataset.col];
      ui = { ...ui, off }; redraw();
    } else if (b.dataset.sort) { ui = { ...ui, sort: b.dataset.sort }; redraw(`th[data-sort='${b.dataset.sort}']`); } else if (b.dataset.expand) {
      const collapse = b.dataset.expand === '0';
      ui = { ...ui, closed: collapse ? [...host.querySelectorAll('.wtv-cr')].map((r) => r.dataset.group) : [] }; redraw();
      host.querySelectorAll('.wtv-fb').forEach((x) => x.classList.toggle('on', x === b));
    } else if (b.dataset.group != null) {
      const g = b.dataset.group;
      ui = { ...ui, closed: ui.closed.includes(g) ? ui.closed.filter((x) => x !== g) : [...ui.closed, g] };
      redraw(`.wtv-cr[data-group='${CSS.escape(g)}']`);
    }
  };
  const onKey = (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.wtv-cr, th[data-sort]')) { e.preventDefault(); onClick(e); } };
  const onInput = (e) => { if (e.target.matches?.('.wtv-search')) { ui = { ...ui, q: e.target.value }; redraw(); } };
  host.addEventListener('click', onClick); host.addEventListener('keydown', onKey); host.addEventListener('input', onInput);
  return () => { host.removeEventListener('click', onClick); host.removeEventListener('keydown', onKey); host.removeEventListener('input', onInput); };
}

// ================================================================ page modules
export const PRODUCTION = {
  name: 'Production',
  layout: {
    ...sharedLayout({
      year: [952, 53, 113, 43, 0, '06000_slicer (0e3d3)'], region: [1087, 53, 163, 43, 1000, '05000_slicer (b29af)'],
      howto: [11.08, 497.54, 217.85, 183.69, 7000, '07000_image (63fad)'], nav: [11, 129, 217, 213, 10000, '10000_pageNavigator (f4a44)'],
    }),
    kpi2: { x: 272, y: 135, w: 978, h: 198, z: 2000, src: '04000_htmlContent (3c678): Page 2 - 000 - KPI Row' },
    waffle: { x: 272.31, y: 351.69, w: 577.85, h: 338.77, z: 3000, src: '03000_htmlContent (942b8): Page 2 - 001 - Production Waffle' },
    volume: { x: 868.57, y: 351.43, w: 381.43, h: 337, z: 4000, src: '00000_htmlContent (cd0a6): Page 2 - 002 - Volume Efficiency' },
    prodMetric: { x: 571.47, y: 393.31, w: 219.59, h: 35.31, z: 5000, src: '01000_advancedSlicerVisual (36dc7): Page 2 - Production Slicer' },
    viewMode: { x: 501.23, y: 393.23, w: 66.46, h: 35.08, z: 6000, src: '02000_advancedSlicerVisual (1714e): Page 2 - View Mode Slicer' },
  },
  compute(model, ctx, s) {
    return {
      kpi2: productionKpi(model, ctx, s.prodMetric),
      waffle: productionWaffle(model, ctx, s.prodMetric, s.viewMode),
      volume: volumeEfficiency(model, ctx, s.prodMetric),
      media: Object.fromEntries(VOLUME_CDN.map((u) => [u, VOLUME_ART])),
    };
  },
  visuals: {
    kpi2: (m) => renderProductionKpi(m.kpi2),
    waffle: (m) => renderWaffle(m.waffle),
    volume: (m) => renderVolume(m.volume),
    prodMetric: (m, s) => renderButtonSlicer({ label: 'Production metric', field: 'prodMetric', selected: s.prodMetric, items: P2_METRICS.map((v) => ({ value: v, label: v })) }),
    viewMode: (m, s) => renderButtonSlicer({ label: 'View', field: 'viewMode', selected: s.viewMode, compact: true, items: P2_VIEWS.map((v) => ({ value: v.view, label: v.icon, aria: `${v.view} view` })) }),
  },
  bind(target) { return bindCarousels(target); },
};

export const TABULAR = {
  name: 'Tabular View',
  layout: {
    ...sharedLayout({
      year: [952, 53, 113, 43, 0, '00000_slicer (ce885)'], region: [1087, 53, 163, 43, 1000, '01000_slicer (bf2bb)'],
      howto: [11.08, 497.54, 217.85, 183.69, 3000, '03000_image (4ce9e)'], nav: [10.91, 129.09, 217.27, 212.73, 6000, '06000_pageNavigator (560d8)'],
    }),
    tabular: { x: 271.11, y: 140, w: 978.89, h: 550, z: 2000, src: '02000_htmlContent (b17b7): Page 4 - 001 - Tabular View' },
  },
  compute(model, ctx, s) { return { tabular: tabularData(model, ctx, s) }; },
  visuals: { tabular: (m) => renderTabular(m.tabular, TABULAR_UI) },
  bind: bindTabular,
};

// ================================================================ Page 0 - Welcome (000_Welcome)
// dax/Page-0---001---Cover.dax plus the image measures Page-0---002/0021 (Explore Dashboard), 005/0051, 006/0061.
const COVER_CDN = {
  bg: 'https://pub-ae61e2e039ab4ff99bddfbd577e1ad75.r2.dev/Peaches_from_orchard_to_port_delpmaspu_%20(1)%20(1)%20(1).mp4',
  badge: 'https://pub-ae61e2e039ab4ff99bddfbd577e1ad75.r2.dev/Gemini_Generated_Image_cp8cokcp8cokcp8c-removebg-preview%20(1).png',
};
/** Small original mark standing in for the event logo in the cover badge (22 px high). */
export const COVER_MARK = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="22" height="22"><path d="M8.6 6.5C4.8 6.5 2 9.7 2 13.9 2 19.3 5.3 23 8.9 23c1.1 0 1.8-.4 2.2-.4s1.1.4 2.2.4c3.6 0 6.7-3.7 6.7-9.1 0-4.2-2.8-7.4-6.6-7.4-1.3 0-2 .5-2.4.5s-1.1-.5-2.4-.5z" fill="#E8906A"/><path d="M11 6.8C11.3 3.6 13.3 1.3 16.4 1c-.2 3.1-2.3 5.4-5.4 5.8z" fill="#FAF6F0"/></svg>');
/** Cover copy. The author's personal and event branding is replaced by neutral, caller-configurable text. */
export const COVER_TEXT = Object.freeze({ tagline: 'A Peach Atlas Report', title: 'Peach & Harvest', subtitle: 'Global Peach Production & Trade Analysis', badge: 'Report template \u00b7 fictional data', badgeNote: '(DEMO)' });

export function coverData(model, s) {
  const earliest = earliestYear(model.production); // null without a row: the range prints as a dash, like the measure's BLANK
  const latest = model.production.reduce((m, r) => (m == null || r.year > m ? r.year : m), null);
  const ev = sum(model, 't', 'Export value', latest, null); const iv = sum(model, 't', 'Import value', latest, null);
  return {
    latest, earliest,
    totalProd: sum(model, 'p', 'Production', latest, null), totalArea: sum(model, 'p', 'Area harvested', latest, null),
    exportVal: ev == null ? null : ev * 1000, importVal: iv == null ? null : iv * 1000,
    text: { ...COVER_TEXT, ...(s.cover ?? {}), source: `${s.sourceLabel ?? 'SYNTH'} Data` },
  };
}

export function renderCover(c) {
  const t = c.text;
  const bal = n0(c.exportVal) - n0(c.importVal); const deficit = bal < 0;
  const prod = fmt(n0(divide(c.totalProd, 1000000)), '#,##0.0') + 'M';
  const area = fmt(n0(divide(c.totalArea, 1000000)), '#,##0.0') + 'M';
  const balFmt = (deficit ? '-' : '+') + '$' + fmt(n0(divide(Math.abs(bal), 1000000)), '#,##0') + 'M';
  return `<div class='wc-root'><div class='wc-cover'>
    <img class='wc-bg' src='${esc(COVER_ART)}' alt=''>
    <div class='wc-grad'></div>
    <div class='wc-vig'></div>
    <div class='wc-center'>
        <div class='wc-tagline wc-rv' style='animation-delay:0.5s'>${esc(t.tagline)}</div>
        <h1 class='wc-title wc-rv-title' style='animation-delay:1.2s'>${esc(t.title)}</h1>
        <p class='wc-sub wc-rv' style='animation-delay:2.2s'>${esc(t.subtitle)}</p>
        <p class='wc-meta wc-rv' style='animation-delay:2.6s'>${fmt(c.earliest, '0')} \u2014 ${fmt(c.latest, '0')}  \u00b7  <span>${esc(t.source)}</span></p>
        <div class='wc-rv' style='animation-delay:3s'>
            <div class='wc-badge'>
                <img src='${esc(COVER_MARK)}' alt=''>
                ${esc(t.badge)}
                <span style='color:#D4892A;font-weight:700'>${esc(t.badgeNote)}</span>
            </div>
        </div>
    </div>
    <div class='wc-stats'>
        <div>
            <div class='wc-accent'></div>
            <div class='wc-row'>
                <div class='wc-stat' style='animation-delay:3.4s'><div class='wc-val'>${prod}</div><div class='wc-lbl'>Tonnes Produced</div></div>
                <div class='wc-stat' style='animation-delay:3.7s'><div class='wc-val'>${area}</div><div class='wc-lbl'>Hectares Harvested</div></div>
                <div class='wc-stat' style='animation-delay:4s'><div class='wc-val${deficit ? ' wc-deficit' : ''}'>${balFmt}</div><div class='wc-lbl'>${deficit ? 'Trade Deficit' : 'Trade Surplus'}</div></div>
            </div>
        </div>
    </div>
</div></div>`;
}

const imgBtn = (w, h, rx, fill, inner) => `<svg viewBox='0 0 ${w} ${h}' width='${w}' height='${h}' aria-hidden='true' focusable='false'><rect width='${w}' height='${h}' rx='${rx}' fill='${fill}'/>${inner}</svg>`;
const exploreSvg = (fill) => imgBtn(200, 40, 8, fill, "<text x='86' y='25' font-family='Jost,sans-serif' font-size='12' font-weight='500' fill='#FFFFFF' letter-spacing='0.5' text-anchor='middle'>Explore Dashboard</text><g transform='translate(155,14)'><line x1='0' y1='6' x2='12' y2='6' stroke='#FFFFFF' stroke-width='1.5' stroke-linecap='round'/><polyline points='6,0 12,6 6,12' fill='none' stroke='#FFFFFF' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/></g>");
// 005 / 006: same pill, icon box and type; label and icon are this adaptation's (the source links to the author's profiles).
const linkSvg = (fill, stroke, icon, label) => imgBtn(180, 40, 10, fill, `<g transform='translate(16,12)' fill='none' stroke='${stroke}' stroke-width='1.3' stroke-linecap='round' stroke-linejoin='round'>${icon}</g><text x='40' y='24' font-family='Jost,sans-serif' font-size='12' font-weight='500' fill='#FFFFFF'>${esc(label)}</text>`);
const CODE_ICON = "<rect width='16' height='16' rx='3'/><polyline points='6.5 5.5 4 8 6.5 10.5'/><polyline points='9.5 5.5 12 8 9.5 10.5'/>";
const DOC_ICON = "<path d='M4 1h6l4 4v10H4z'/><path d='M10 1v4h4'/><path d='M6.5 9h5M6.5 12h5'/>";
export const COVER_LINKS = Object.freeze([
  { label: 'Source \u00b7 GitHub', href: 'https://github.com/gusbavia/the-world-of-peaches', icon: CODE_ICON },
  { label: 'Licence \u00b7 MIT', href: 'https://github.com/gusbavia/the-world-of-peaches/blob/0692068e53acf75550c0290824f0fc0aa6090a8a/LICENSE', icon: DOC_ICON },
]);
const safeHref = (u) => (typeof u === 'string' && /^(https:\/\/|\.{0,2}\/|#)/i.test(u) && !/["'<>\s]/.test(u) ? u : '#');
// An icon is the inside of a 16 x 16 SVG: plain shapes with single-quoted attributes and no event handlers. Anything else
// (other elements, scripts, on* attributes, a missing icon) is replaced by the document icon.
const ICON_SHAPES = /^(?:\s*<(?:path|rect|circle|ellipse|line|polyline|polygon)(?:\s+(?!on)[a-z][a-z0-9-]*='[^'<>&]*')*\s*\/>)+\s*$/i;
const safeIcon = (icon) => (typeof icon === 'string' && ICON_SHAPES.test(icon) ? icon : DOC_ICON);
function renderCoverLink(l) {
  const icon = safeIcon(l.icon);
  return `<a class='wc-img' href='${esc(safeHref(l.href))}' target='_blank' rel='noopener noreferrer' aria-label='${esc(l.label)}'><span class='wc-img__default'>${linkSvg('#C96A3A', 'rgba(255,255,255,0.85)', icon, l.label)}</span><span class='wc-img__hover'>${linkSvg('#A8552E', '#FFFFFF', icon, l.label)}</span></a>`;
}

export const WELCOME = {
  name: 'Welcome',
  layout: {
    cover: { x: 0, y: 0, w: 1280, h: 627.78, z: 0, src: '00000_htmlContent (cbde7): Page 0 - 001 - Cover' },
    explore: { x: 1046.67, y: 643.33, w: 202.22, h: 61.11, z: 1000, src: '01000_image (59ae5): Page 0 - 002 / 002.1 - Explore Button' },
    link1: { x: 33.76, y: 656.88, w: 154, h: 34, z: 2000, src: '02000_image (f77c3): Page 0 - 005 / 005.1' },
    link2: { x: 205.34, y: 657.01, w: 153.75, h: 33.75, z: 3000, src: '03000_image (1868a): Page 0 - 006 / 006.1' },
  },
  compute(model, ctx, s) {
    return {
      cover: coverData(model, s),
      media: {
        [`<video class='bg-vid' id='bgVideo' src='${COVER_CDN.bg}' autoplay muted loop playsinline preload='auto'></video>`]: `<img class='bg-vid' src='${COVER_ART}' alt=''>`,
        "<div class='mute-btn' onclick='toggleMute()'>": "<div class='mute-btn' onclick='toggleMute()' style='display:none'>",
        "<div class='intro-wrap'>": "<div class='intro-wrap' style='display:none'>",
        "<div class='logo-bottom'>": "<div class='logo-bottom' style='display:none'>",
        [`<img src='${COVER_CDN.badge}'>`]: `<img src='${COVER_MARK}'>`,
        'Gus Bavia Presents': COVER_TEXT.tagline,
        'FAOSTAT Data': `${s.sourceLabel ?? 'SYNTH'} Data`,
        'Power BI World Championship 2026': COVER_TEXT.badge,
        '(FINAL)': COVER_TEXT.badgeNote,
      },
    };
  },
  visuals: {
    cover: (m) => renderCover(m.cover),
    explore: () => `<button type='button' class='wc-img wc-explore' data-goto='Overview' aria-label='Explore dashboard'><span class='wc-img__default'>${exploreSvg('#3D2F28')}</span><span class='wc-img__hover'>${exploreSvg('#C96A3A')}</span></button>`,
    link1: (m, s) => renderCoverLink((s.coverLinks ?? COVER_LINKS)[0] ?? COVER_LINKS[0]),
    link2: (m, s) => renderCoverLink((s.coverLinks ?? COVER_LINKS)[1] ?? COVER_LINKS[1]),
  },
  bind(target, api) {
    const onClick = (e) => { const b = e.target.closest?.('[data-goto]'); if (b && target.contains(b)) api.setState({ page: b.dataset.goto }); };
    target.addEventListener('click', onClick);
    return () => target.removeEventListener('click', onClick);
  },
};
