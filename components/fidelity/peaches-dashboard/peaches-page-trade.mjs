// The World of Peaches - page 3 "Trade" (section 003_Trade), VF-05.
// Source: gusbavia/the-world-of-peaches@0692068e53acf75550c0290824f0fc0aa6090a8a (MIT, Copyright (c) 2026 Gus Bavia).
// Measures: dax/Page-3---001---Trade-Insight.dax, Page-3---002---Trade-Bar-Chart.dax, Page-3---003---Map-Header-Combo.dax,
// Page-3---004---Map-Value.dax, Page-3---005---KPI-Trade-Tower.dax (reused component). Hidden by default and not rendered:
// 09000 Page 3 - Tutorial Guide, 10000 close icon (SOURCE.md D7).
import { sum, perCountry, fmt, divide, roundHalfAway, substituteAll, SUBST_INSIGHT, CONTINENTS, TRADE_FLOWS, FIRST_YEAR } from './peaches-data.mjs';
import { esc } from './peaches-measures.mjs';
import { renderButtonSlicer, renderTileMap, sharedLayout } from './peaches-native.mjs';
import { INSIGHT_ART } from './peaches-art.mjs';
import { renderTradeTower, computeTowerModel } from '../peaches-trade-tower/peaches-trade-tower.mjs';

const n0 = (v) => v ?? 0;
const ranked = (rows) => rows.filter((r) => r.value != null && r.value > 0).sort((a, b) => b.value - a.value || (a.name < b.name ? -1 : 1));
const money = (v) => (v >= 1e9 ? '$' + fmt(v / 1e9, '0.##') + 'B' : '$' + fmt(v / 1e6, '0.#') + 'M');

// ================================================================ semantics
/** dax/Page-3---001---Trade-Insight.dax - model-dependent VARs (the strings are derived in renderTradeInsight). */
export function tradeInsight(model, ctx, flow) {
  const isImport = flow === 'Import';
  const element = isImport ? 'Import value' : 'Export value';
  const qtyElement = isImport ? 'Import quantity' : 'Export quantity';
  const latest = ctx.year;
  const single = ctx.hasOneCountry;
  const singleRegion = !single && ctx.hasOneContinent;
  const isGlobal = !single && !singleRegion;
  const allNames = model.countries.map((c) => c.name);
  const vals = perCountry(model, 't', element, latest, allNames).map((r) => ({ ...r, value: r.value == null ? null : r.value * 1000 }));
  const all = ranked(vals);
  const globalVal = all.reduce((s, r) => s + r.value, 0);
  const regions = CONTINENTS.map((name) => ({ name, value: n0(sum(model, 't', element, latest, new Set(model.countries.filter((c) => c.continent === name).map((c) => c.name)))) * 1000 }));
  const topRegion = [...regions].sort((a, b) => b.value - a.value)[0];
  const selRegion = single || singleRegion ? model.byName.get(ctx.names[0]).continent : '';
  const contextRegion = isGlobal ? topRegion.name : selRegion;
  const regionVals = all.filter((r) => model.byName.get(r.name).continent === contextRegion);
  const [c1, c2, c3] = regionVals;
  const selVal = single ? n0(sum(model, 't', element, latest, ctx.set)) * 1000 : 0;
  const minYear = model.trade.reduce((m, r) => (m == null || r.year < m ? r.year : m), null); // null: no trade row at all
  return {
    flow, isImport, single, singleRegion, latest, selCountryRaw: single ? ctx.names[0] : '', selRegion,
    globalVal, topRegionName: topRegion.name, topRegionVal: topRegion.value,
    c1Raw: c1?.name ?? null, c1Val: c1?.value ?? null, c2Raw: c2?.name ?? null, c2Val: c2?.value ?? null, c3Raw: c3?.name ?? null,
    c1Qty: c1 ? sum(model, 't', qtyElement, latest, c1.name) : null,
    selVal, selQty: single ? n0(sum(model, 't', qtyElement, latest, ctx.set)) : 0,
    selRank: single && selVal > 0 ? all.filter((r) => r.value > selVal).length + 1 : null, totalRanked: all.length,
    selPrev: single ? n0(sum(model, 't', element, latest - 1, ctx.set)) * 1000 : 0,
    regVal: singleRegion ? n0(sum(model, 't', element, latest, ctx.set)) * 1000 : 0,
    regCountryCount: singleRegion ? regionVals.length : 0,
    minYear,
    growthStartVal: single || singleRegion ? n0(sum(model, 't', element, minYear, ctx.set)) * 1000
      : perCountry(model, 't', element, minYear, allNames).reduce((s, r) => s + n0(r.value) * 1000, 0),
  };
}

/** dax/Page-3---002---Trade-Bar-Chart.dax - export / import proportion per continent (ALL('Countries'), latest year). */
export function tradeBars(model, ctx, flow) {
  return {
    flow, selContinent: ctx.hasOneContinent || ctx.hasOneCountry ? model.byName.get(ctx.names[0]).continent : '',
    rows: ['Europe', 'Asia', 'Americas', 'Africa', 'Oceania'].map((name) => {
      const set = new Set(model.countries.filter((c) => c.continent === name).map((c) => c.name));
      const exp = n0(sum(model, 't', 'Export value', ctx.year, set));
      const imp = n0(sum(model, 't', 'Import value', ctx.year, set));
      const expPct = exp + imp > 0 ? roundHalfAway(exp / (exp + imp) * 100, 0) : 0;
      return { name, exp, imp, expPct, impPct: 100 - expPct };
    }),
  };
}

/** dax/Page-3---003---Map-Header-Combo.dax - values in the filter context. `firstYear` is the measure's _StartYear. */
export function mapHeader(model, ctx, flow, firstYear = FIRST_YEAR) {
  const v = (el, y) => n0(sum(model, 't', el, y, ctx.set)) * 1000;
  const latest = ctx.year;
  const startYear = Math.min(firstYear, latest);
  return {
    flow, latest, startYear,
    noRows: !model.trade.some((r) => r.year === latest && (!ctx.set || ctx.set.has(r.country))), // no period to grow over
    expVal: v('Export value', latest), impVal: v('Import value', latest), expPrev: v('Export value', latest - 1), impPrev: v('Import value', latest - 1),
    expStart: v('Export value', startYear), impStart: v('Import value', startYear),
  };
}

/** dax/Page-3---004---Map-Value.dax - value only for the five largest traders (all countries); others BLANK. */
export function tradeMapValues(model, ctx, flow) {
  const element = flow === 'Import' ? 'Import value' : 'Export value';
  const all = ranked(perCountry(model, 't', element, ctx.year, model.countries.map((c) => c.name)));
  const cutoff = all.slice(0, 5).at(-1)?.value ?? Infinity;
  return ctx.names.map((name) => {
    const raw = sum(model, 't', element, ctx.year, name);
    return { name, continent: model.byName.get(name).continent, value: raw == null || raw < cutoff ? null : raw * 1000 };
  });
}

/** Input of the reused tower component (dax/Page-3---005---KPI-Trade-Tower.dax works on ALL('Countries') totals). */
export function towerInput(model, ctx, flow) {
  const names = model.countries.map((c) => c.name);
  const y = ctx.year;
  const partners = (el, q) => perCountry(model, 't', el, y, names).map((r) => ({
    name: r.name, valueUsd: n0(r.value) * 1000, quantityTonnes: n0(sum(model, 't', q, y, r.name)), flagUrl: model.byName.get(r.name).flagUrl ?? undefined,
  })).filter((p) => p.valueUsd > 0);
  const input = {
    flow: flow === 'Import' ? 'import' : 'export',
    sparse: true, // a year or a dataset with few countries: a tower with the rows there are (the component alone would throw)
    globalProductionTonnes: n0(sum(model, 'p', 'Production', y)),
    globalExportTonnes: n0(sum(model, 't', 'Export quantity', y)),
    globalImportTonnes: n0(sum(model, 't', 'Import quantity', y)),
    producers: perCountry(model, 'p', 'Production', y, names).map((r) => ({ name: r.name, productionTonnes: n0(r.value), exportTonnes: n0(sum(model, 't', 'Export quantity', y, r.name)) })),
    exporters: partners('Export value', 'Export quantity'),
    importers: partners('Import value', 'Import quantity'),
  };
  if (ctx.hasOneCountry) {
    const name = ctx.names[0];
    input.selectedCountry = { name, productionTonnes: n0(sum(model, 'p', 'Production', y, name)), flagUrl: model.byName.get(name).flagUrl ?? undefined };
  }
  return input;
}

// ================================================================ markup
const ICON_BADGE = (c) => `<svg width='11' height='11' viewBox='0 0 24 24' fill='none' stroke='${c}' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><path d='M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5'/><path d='M9 18h6'/><path d='M10 22h4'/></svg>`;
const ICON_INSIGHT = "<svg width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='rgba(255,255,255,0.9)' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><circle cx='12' cy='12' r='10'/><path d='M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20'/><path d='M2 12h20'/></svg>";

/** Page 3 - 001 - Trade Insight. `t` = tradeInsight(); `art` replaces the video loop (SOURCE.md D1). */
export function renderTradeInsight(t, { art = INSIGHT_ART } = {}) {
  const imp = t.isImport;
  const flowWord = imp ? 'Imports' : 'Exports';
  const flowLower = imp ? 'imports' : 'exports';
  const clean = (n) => substituteAll(n ?? '', SUBST_INSIGHT);
  const selCountry = clean(t.selCountryRaw);
  const [C1, C2, C3] = [clean(t.c1Raw), clean(t.c2Raw), clean(t.c3Raw)];
  // BLANK arithmetic: a missing value formats as an empty string inside the measure's concatenation
  const per = (v, k) => (v == null ? null : v / k);
  const moneyB = (v) => (n0(v) >= 1e9 ? '$' + fmt(per(v, 1e9), '0.##') + 'B' : '$' + fmt(per(v, 1e6), '0.#') + 'M');
  const fmtC1Qty = n0(t.c1Qty) >= 1e6 ? fmt(per(t.c1Qty, 1e6), '0.#') + 'M' : fmt(per(t.c1Qty, 1e3), '0.#') + 'K';
  const fmtRegionVal = moneyB(t.topRegionVal);
  const fmtC1Val = moneyB(t.c1Val);
  const fmtC2Val = moneyB(t.c2Val);
  const topShare = divide(t.topRegionVal, t.globalVal, 0);
  const selShare = divide(t.selVal, t.globalVal, 0);
  const sv = t.selVal;
  const fmtSelVal = sv >= 1e9 ? '$' + fmt(sv / 1e9, '0.##') + 'B' : sv >= 1e6 ? '$' + fmt(sv / 1e6, '0.#') + 'M' : sv >= 1e3 ? '$' + fmt(sv / 1e3, '0.#') + 'K' : '$' + fmt(sv, '0');
  const fmtSelQty = t.selQty >= 1e6 ? fmt(t.selQty / 1e6, '0.#') + 'M' : fmt(t.selQty / 1e3, '0.#') + 'K';
  const selDelta = divide(t.selVal - t.selPrev, t.selPrev, 0);
  const regShare = divide(t.regVal, t.globalVal, 0);
  const fmtRegVal = money(t.regVal);
  const growthEnd = t.single ? t.selVal : t.singleRegion ? t.regVal : t.globalVal;
  const growthPct = divide(growthEnd - t.growthStartVal, Math.abs(t.growthStartVal), 0);
  const growthUp = growthPct >= 0;
  const fmtGrowth = (growthUp ? '+' : '') + fmt(growthPct * 100, '0.#') + '%';
  const rank = t.selRank == null ? '' : fmt(t.selRank, '0');
  const none = !t.single && t.totalRanked === 0; // nobody trades in this year: the measure would still name a leading region
  const title = none ? `No ${flowLower}<br>recorded` : `${esc(t.single ? selCountry : t.singleRegion ? t.selRegion : t.topRegionName)}<br>${flowWord}`;
  const sub = none ? `No country has a value for ${fmt(t.latest, '0')}` : t.single ? `#${rank} globally · ${fmt(selShare * 100, '0.#')}% of world ${flowLower}`
    : t.singleRegion ? `${fmt(regShare * 100, '0.#')}% of global peach ${flowLower} · ${fmt(t.regCountryCount, '0')} active countries`
      : `${fmt(topShare * 100, '0.#')}% of global peach ${flowLower}`;
  const value = none ? '–' : t.single ? fmtSelVal : t.singleRegion ? fmtRegVal : fmtRegionVal;
  const desc = none ? '' : t.single
    ? `${selCountry} ${flowLower} ${fmtSelVal} in peaches (${fmtSelQty} tonnes) · ranked #${rank} of ${fmt(t.totalRanked, '0')} ${flowLower}rs worldwide · ${selDelta >= 0 ? 'up' : 'down'} ${fmt(Math.abs(selDelta) * 100, '0.#')}% year-over-year.`
    : t.singleRegion
      ? `${t.selRegion} accounts for ${fmt(regShare * 100, '0.#')}% of global ${flowLower} (${fmtRegVal}) · led by ${C1}, ${C2} and ${C3}. ${C1} alone represents ${fmtC1Val} (${fmtC1Qty} tonnes).`
      : imp
        ? `${t.topRegionName} dominates peach imports · led by ${C1}, ${C2} and ${C3}. ${C1} alone accounts for ${fmtC1Val} (${fmtC1Qty} tonnes).`
        : `${t.topRegionName} leads global peach exports · driven by ${C1}, ${C2} and ${C3}. ${C1} alone ships ${fmtC1Val} (${fmtC1Qty} tonnes) worldwide.`;
  const measure = `${flowWord} measure ${imp ? 'spending on peaches bought from abroad' : 'revenue from peaches sold abroad'}, in US dollars. `;
  const insightTitle = none ? 'No data' : t.single ? `${selCountry} Trade Profile` : t.singleRegion ? `${t.selRegion} Trade Profile` : imp ? 'The Demand Engine' : 'The Export Powerhouse';
  const insightText = none ? `${measure}No country has a value for ${fmt(t.latest, '0')}.` : t.single
    ? `${measure}${selCountry} ${flowLower} ${fmtSelVal} · ranking #${rank} of ${fmt(t.totalRanked, '0')} globally. ${selDelta >= 0 ? 'Up' : 'Down'} ${fmt(Math.abs(selDelta) * 100, '0.#')}% from ${fmt(t.latest - 1, '0')}.`
    : t.singleRegion
      ? `${measure}${t.selRegion} controls ${fmt(regShare * 100, '0.#')}% of global ${flowLower} (${fmtRegVal}) · led by ${C1} at ${fmtC1Val} and ${C2} at ${fmtC2Val}.`
      : `${measure}${t.topRegionName} controls ${fmt(topShare * 100, '0.#')}% of global ${flowLower} (${fmtRegionVal}) · led by ${C1} at ${fmtC1Val} and ${C2} at ${fmtC2Val}.`;
  const base = imp ? '#3D2A10' : '#4A2010';
  const accent = imp ? '#D4A86A' : '#E8906A';
  const accentDim = imp ? '#AB8040' : '#C96A3A';
  const descColor = imp ? '#D4C5A0' : '#D4C5B0';
  const gradBase = imp ? 'rgba(61,42,16,' : 'rgba(74,32,16,';
  const [h1, h2] = imp ? ['#3D2A10', '#5A3D18'] : ['#4A2010', '#6B3520'];
  const rgb = imp ? '212,168,106' : '201,106,58';
  const growthTag = none || t.minYear == null ? '' : `<div style='display:inline-flex;align-items:center;gap:6px;background:rgba(0,0,0,0.35);padding:4px 12px;border-radius:999px;margin-top:8px;'>` +
    `<svg width='10' height='10' viewBox='0 0 24 24' fill='none' stroke='${growthUp ? '#4A7A3B' : '#C62828'}' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'><polyline points='${growthUp ? '18 15 12 9 6 15' : '6 9 12 15 18 9'}'/></svg>` +
    `<span style='font-size:11px;font-weight:600;color:rgba(255,255,255,0.9);'>${fmtGrowth}</span>` +
    `<span style='font-size:9px;font-weight:400;color:rgba(255,255,255,0.45);letter-spacing:0.5px;'>${fmt(t.latest - t.minYear, '0')}-year growth</span></div>`;
  return `<div class='wti-root' data-explain-toggle tabindex='0' role='group' aria-label='Key insight' style='font-family:Jost,system-ui,sans-serif;border-radius:16px;position:relative;overflow:hidden;height:100%;width:100%;cursor:pointer;'>` +
    `<div class='wti-wrap' style='--wti-h1:${h1};--wti-h2:${h2}'>` +
    `<div style='position:relative;height:100%;'>` +
    `<div style='position:absolute;top:0;left:0;width:100%;height:100%;background:${base};'></div>` +
    `<img class='wti-bg' src='${esc(art)}' alt=''>` +
    `<div style='position:absolute;top:0;left:0;width:100%;height:100%;background:linear-gradient(135deg,${gradBase}0.05) 0%,${gradBase}0.55) 60%);'></div>` +
    `<div style='position:relative;padding:24px;display:flex;flex-direction:column;justify-content:center;height:100%;box-sizing:border-box;gap:12px;'>` +
    `<div style='display:inline-flex;align-items:center;gap:6px;background:rgba(${rgb},0.25);padding:4px 10px;border-radius:999px;width:fit-content;'>${ICON_BADGE(accent)}<span style='font-size:10px;font-weight:500;letter-spacing:2px;color:${accent};'>KEY INSIGHT</span></div>` +
    `<div style='font-size:28px;font-weight:700;color:#FAF6F0;line-height:1.1;font-family:Cormorant Garamond,Georgia,serif;'>${title}</div>` +
    `<div style='font-size:12px;font-weight:400;color:rgba(255,255,255,0.88);'>${esc(sub)}</div>` +
    `<div style='font-size:36px;font-weight:700;color:${accent};line-height:1;letter-spacing:-1px;font-family:Cormorant Garamond,Georgia,serif;'>${esc(value)}</div>` +
    `<div style='font-size:11px;font-weight:300;color:${descColor};line-height:1.5;'>${esc(desc)}</div>` +
    growthTag + `</div></div>` +
    `<div class='wti-over'>` +
    `<div style='display:inline-flex;align-items:center;gap:6px;background:rgba(${rgb},0.2);padding:4px 10px;border-radius:999px;margin-bottom:12px;width:fit-content;'>${ICON_INSIGHT}<span style='font-size:10px;font-weight:500;letter-spacing:2px;color:${accent};'>${esc(insightTitle)}</span></div>` +
    `<div style='font-size:13px;font-weight:300;line-height:1.7;color:rgba(255,255,255,0.92);'>${esc(insightText)}</div>` +
    `<div style='margin-top:16px;height:2px;width:60px;border-radius:999px;background:linear-gradient(90deg,${accent},${accentDim},transparent);'></div>` +
    `</div></div></div>`;
}

/** Page 3 - 002 - Trade Bar Chart. */
export function renderTradeBars(b) {
  const hasImport = b.flow === 'Import'; const hasExport = !hasImport;
  const accent = '#C96A3A';
  const expColor = hasImport && !hasExport ? 'rgba(212,168,106,0.25)' : accent;
  const impColor = hasImport && !hasExport ? '#D4A86A' : hasExport && !hasImport ? 'rgba(201,106,58,0.22)' : '#D4A86A';
  const expLbl = hasImport && !hasExport ? '#98989D' : accent;
  const impLbl = hasExport && !hasImport ? '#98989D' : '#B8883A';
  const flow = hasExport && hasImport ? 'TRADE' : hasExport ? 'EXPORT' : 'IMPORT';
  const bars = b.rows.map((r) => {
    const o = b.selContinent && b.selContinent !== r.name ? '0.35' : '1';
    return `<div class='wtb-row' style='opacity:${o}'><div class='wtb-label'>${esc(r.name)}</div><div class='wtb-track'>` +
      `<div class='wtb-seg wtb-exp' style='width:${fmt(r.expPct, '0')}%;background:${expColor}'><span class='wtb-pct'>${hasImport && !hasExport ? '' : fmt(r.expPct, '0') + '%'}</span></div>` +
      `<div class='wtb-seg wtb-imp' style='width:${fmt(r.impPct, '0')}%;background:${impColor}'><span class='wtb-pct'>${hasExport && !hasImport ? '' : fmt(r.impPct, '0') + '%'}</span></div>` +
      `</div></div>`;
  }).join('');
  return `<div class='wtb-chart'>
    <div class='wtb-hdr'>
        <div class='wtb-hdr-left'>
            <div class='wtb-hdr-bar'></div>
            <div class='wtb-hdr-title'>${flow.toLowerCase()} SHARE BY CONTINENT</div>
            <div class='wtb-hdr-sub'>Export vs import proportion per region</div>
        </div>
        <div class='wtb-hdr-right'>
            <svg width='9' height='9' viewBox='0 0 24 24' fill='none' stroke='#98989D' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><polyline points='6 9 12 15 18 9'/></svg>
            <span>Trade Flow</span>
        </div>
    </div>
    <div class='wtb-body'>
${bars}
    </div>
    <div class='wtb-legend'>
        <div class='wtb-leg'><div class='wtb-leg-dot' style='background:${expColor}'></div><span style='color:${expLbl}'>Export</span></div>
        <div class='wtb-leg'><div class='wtb-leg-dot' style='background:${impColor}'></div><span style='color:${impLbl}'>Import</span></div>
    </div>
</div>`;
}

const P_UP = "<polyline points='22 7 13.5 15.5 8.5 10.5 2 17'/><polyline points='16 7 22 7 22 13'/></svg>";
const P_DN = "<polyline points='22 17 13.5 8.5 8.5 13.5 2 7'/><polyline points='16 17 22 17 22 11'/></svg>";
/** Page 3 - 003 - Map Header Combo: the map's title card and the flow value card with its HOW TO READ overlay. */
export function renderMapHeader(h) {
  const imp = h.flow === 'Import';
  const flow = imp ? 'IMPORT' : 'EXPORT';
  const numYears = h.latest - h.startYear;
  const expD = divide(h.expVal - h.expPrev, h.expPrev, 0); const impD = divide(h.impVal - h.impPrev, h.impPrev, 0);
  const expUp = expD >= 0; const impUp = impD >= 0;
  const expCAGR = h.expStart > 0 ? (h.expVal / h.expStart) ** (1 / numYears) - 1 : 0;
  const impCAGR = h.impStart > 0 ? (h.impVal / h.impStart) ** (1 / numYears) - 1 : 0;
  const cagr = imp ? impCAGR : expCAGR; const cagrUp = cagr >= 0;
  const bal = h.expVal - h.impVal; const balUp = bal >= 0;
  const m = money;
  // Without rows, or from a year to itself, there is no period: the measure raises to the power 1 / BLANK or 1 / 0 (SOURCE.md D17).
  const noGrowth = h.noRows ? 'no trade rows for this selection' : numYears > 0 ? '' : 'one year has no growth rate';
  const cagrText = noGrowth ? '–' : (cagrUp ? '+' : '') + fmt(cagr, '0.0%');
  const fmtD = (d, up) => (up ? '+' : '') + fmt(d, '0.#%') + ' vs ' + fmt(h.latest - 1, '0');
  const fmtBal = (balUp ? '+' : '-') + '$' + (Math.abs(bal) >= 1e9 ? fmt(Math.abs(bal) / 1e9, '0.##') + 'B' : fmt(Math.abs(bal) / 1e6, '0.#') + 'M');
  const grn = '#4A7A3B'; const red = '#C62828'; const acc = '#C96A3A';
  const balC = balUp ? grn : red; const cagrC = noGrowth ? '#6B5D52' : cagrUp ? grn : red;
  const expDC = expUp ? grn : acc; const impDC = impUp ? grn : acc;
  const sEnd = "' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'>";
  const selIco = `<svg width='13' height='13' viewBox='0 0 24 24' fill='none' stroke='${imp ? impDC : expDC}${sEnd}${(imp ? impUp : expUp) ? P_UP : P_DN}`;
  const balIco = `<svg width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='${balC}' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'>${balUp ? P_UP : P_DN}`;
  const selFlowName = imp ? 'import' : 'export';
  const tip = `This card responds to the Trade Flow slicer (currently: ${selFlowName}). Main value: total ${selFlowName} in USD (source: FAOSTAT in 1000 USD units). ` +
    `The % compares ${fmt(h.latest, '0')} vs ${fmt(h.latest - 1, '0')} (prior year was ${m(imp ? h.impPrev : h.expPrev)}). ` +
    `CAGR: average annual growth from ${fmt(h.startYear, '0')} to ${fmt(h.latest, '0')} (${noGrowth || fmt(cagr, '0.0%') + '/year'}). Trade Balance: exports minus imports (${fmtBal}).`;
  return `<div class='wmh-row'>
<div class='wmh-card'>
 <div class='wmh-kpi' style='justify-content:flex-start;gap:6px'>
  <div style='width:24px;height:2px;background:${acc};border-radius:2px;margin-bottom:4px'></div>
  <div style='font-size:10px;font-weight:500;color:#6B5D52;letter-spacing:2.5px'>TOP ${flow} COUNTRIES</div>
  <div style='font-size:11px;font-weight:300;color:#6B5D52;line-height:1.4'>Color intensity reflects ${flow.toLowerCase()} value ranking</div>
 </div>
</div>
<div class='wmh-card' data-explain-toggle tabindex='0' role='group' aria-label='${imp ? 'Import' : 'Export'} value, how to read'>
 <div class='wmh-hd'>
  <div style='width:24px;height:2px;background:${acc};border-radius:2px'></div>
  <div style='font-size:10px;font-weight:500;color:#6B5D52;letter-spacing:2.5px'>${imp ? 'IMPORT VALUE' : 'EXPORT VALUE'}</div>
 </div>
 <div class='wmh-kpi'>
  <div style='font-size:36px;font-weight:300;color:#3D2F28;line-height:1;letter-spacing:-1px'>${m(imp ? h.impVal : h.expVal)}</div>
  <div style='display:flex;align-items:center;gap:6px'>${selIco}<span style='font-size:11px;font-weight:500;color:${imp ? impDC : expDC}'>${imp ? fmtD(impD, impUp) : fmtD(expD, expUp)}</span></div>
 </div>
 <div class='wmh-btm'>
  <div class='wmh-btm-row'><span class='wmh-btm-lbl'>${fmt(numYears, '0')}-YEAR CAGR</span><span class='wmh-btm-val' style='color:${cagrC}'>${cagrText}</span></div>
  <div class='wmh-btm-row'><span class='wmh-btm-lbl'>TRADE BALANCE</span><div style='display:flex;align-items:center;gap:5px'>${balIco}<span class='wmh-btm-val' style='color:${balC}'>${fmtBal}</span></div></div>
 </div>
 <div class='wmh-ov'><div class='wmh-ov-lbl' style='color:${imp ? '#D4A86A' : acc}'>HOW TO READ</div><div class='wmh-ov-txt'>${esc(tip)}</div></div>
</div>
</div>`;
}

const safeArt = (url) => (typeof url === 'string' && /^(https:\/\/|data:image\/(png|jpeg|webp|svg\+xml)[;,]|\.{0,2}\/)/i.test(url) && !/["'<>\s]/.test(url) ? { art: url } : {});

// ================================================================ page module
export const TRADE = {
  name: 'Trade',
  layout: {
    ...sharedLayout({ nav: [10.91, 132, 217.27, 209.55, 11000, '11000_pageNavigator (b1b7c)'], howto: [11.08, 497.54, 217.85, 183.69, 8000, '08000_image (fc094)'],
      year: [952.5, 52.5, 112.5, 42.5, 0, '00000_slicer (c5f88)'], region: [1087, 53, 163, 43, 1000, '01000_slicer (5e97a)'] }),
    tower: { x: 1053.57, y: 139.62, w: 197.1, h: 550.25, z: 2000, src: '02000_htmlContent (be094): Page 3 - 005 - KPI Trade Tower' },
    mapHeader: { x: 571, y: 438, w: 469, h: 252, z: 3000, src: '03000_htmlContent (b26e6): Page 3 - 003 - Map Header Combo' },
    bars: { x: 571, y: 141, w: 469, h: 284, z: 4000, src: '04000_htmlContent (bdd5d): Page 3 - 002 - Trade Bar Chart' },
    insight: { x: 272.5, y: 140, w: 282.5, h: 550, z: 5000, src: '05000_htmlContent (7322f): Page 3 - 001 - Trade Insight' },
    flow: { x: 940.62, y: 176.31, w: 94.15, h: 33, z: 6000, src: '06000_advancedSlicerVisual (77bd8): Page 3 - Trade Flow Slicer' },
    tmap: { x: 591.69, y: 532.62, w: 190.15, h: 144, z: 7000, src: '07000_shapeMap (72074): Page 3 - 004 - Map Value' },
  },
  compute(model, ctx, s) {
    const tower = towerInput(model, ctx, s.tradeFlow);
    return {
      insight: tradeInsight(model, ctx, s.tradeFlow), bars: tradeBars(model, ctx, s.tradeFlow), mapHeader: mapHeader(model, ctx, s.tradeFlow, s.firstYear),
      map: tradeMapValues(model, ctx, s.tradeFlow), tower, towerModel: computeTowerModel(tower), insightArt: s.insightArt ?? null,
      insightArtUrl: safeArt(s.insightArt).art ?? INSIGHT_ART,
    };
  },
  visuals: {
    tower: (m, s, idp) => renderTradeTower(m.tower, { idPrefix: `${idp}-tower` }),
    mapHeader: (m) => renderMapHeader(m.mapHeader),
    bars: (m) => renderTradeBars(m.bars),
    insight: (m) => renderTradeInsight(m.insight, safeArt(m.insightArt)),
    flow: (m, s) => renderButtonSlicer({ label: 'Trade flow', field: 'tradeFlow', selected: s.tradeFlow, items: TRADE_FLOWS.map((v) => ({ value: v, label: v })) }),
    tmap: (m, s) => renderTileMap(m.map, { min: '#e6e6e6', mid: '#d48861', max: '#C96A3A', border: '#A39589', width: 190, height: 144, label: `Top ${s.tradeFlow.toLowerCase()} countries (tile map placeholder)` }),
  },
};
