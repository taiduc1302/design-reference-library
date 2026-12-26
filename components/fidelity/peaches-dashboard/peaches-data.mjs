// The World of Peaches - report model and measure semantics (VF-05).
// Source: gusbavia/the-world-of-peaches@0692068e53acf75550c0290824f0fc0aa6090a8a (MIT, Copyright (c) 2026 Gus Bavia).
// Model: src/Model/tables/{Peach Production,Peach Trade,Countries,Year,Page * Slicer}.tmdl, relationships.tmdl.
// Measures: dax/Page-*.dax. Each function below reproduces the CALCULATE / filter-context logic of one
// measure's VARs and returns the base values the HTML templates need, keyed like the DAX VARs where useful.
// The data is a typed, fictional dataset in the FAOSTAT shape (see fixtures.mjs); nothing here fetches data.

export const CONTINENTS = Object.freeze(['Europe', 'Asia', 'Americas', 'Africa', 'Oceania']);
export const FIRST_YEAR = 2010; // _MinYear in the trend chart; the Year table is 2010..2024. The page input firstYear replaces it.
export const LAST_YEAR = 2024; // end of the Year table: the year shown when the data have no row at all
/** A year the pages can count from: they draw one step per year, so a fraction or a mistyped 20240 must not get in. */
export const isYear = (value) => Number.isInteger(value) && value >= 1 && value <= 9999;
// FAOSTAT reports China both as a total and as its parts; the trend chart drops the parts (dax Page-1---002).
export const CHINA_EXCL_PROD = Object.freeze(['China, mainland', 'China, Taiwan Province of']);
export const CHINA_EXCL_TRADE = Object.freeze(['China, mainland', 'China, Taiwan Province of', 'China, Hong Kong SAR', 'China, Macao SAR']);
export const P1_METRICS = Object.freeze(['Production', 'Export Value', 'Import Value', 'Trade Balance']);
export const P2_METRICS = Object.freeze(['Production', 'Harvested', 'Yield']);
export const P2_VIEWS = Object.freeze([{ view: 'Waffle', icon: '⊞' }, { view: 'Table', icon: '☰' }]);
export const TRADE_FLOWS = Object.freeze(['Export', 'Import']);

/** 'Countries'[Country]: the SWITCH of official names to display names (Countries.tmdl). */
const DISPLAY = {
  'Taiwan, Province of China': 'Taiwan', "Korea, Democratic People's Republic of": 'North Korea', 'Korea, Republic of': 'South Korea',
  'Iran, Islamic Republic of': 'Iran', 'Bolivia, Plurinational State of': 'Bolivia', 'Venezuela, Bolivarian Republic of': 'Venezuela',
  'Moldova, Republic of': 'Moldova', 'Congo, Democratic Republic of the': 'DR Congo', 'Micronesia, Federated States of': 'Micronesia',
  'Tanzania, United Republic of': 'Tanzania', 'Netherlands, Kingdom of the': 'Netherlands', 'Palestine, State of': 'Palestine',
  'Russian Federation': 'Russia', 'United States of America': 'USA', 'Türkiye': 'Turkey',
  'United Kingdom of Great Britain and Northern Ireland': 'United Kingdom', "Lao People's Democratic Republic": 'Laos',
  'Syrian Arab Republic': 'Syria', 'Viet Nam': 'Vietnam', 'Brunei Darussalam': 'Brunei', "Côte d'Ivoire": 'Ivory Coast',
};
export const displayName = (name) => (name == null || name === '' ? '(Unmatched)' : Object.hasOwn(DISPLAY, name) ? DISPLAY[name] : name);
/** The measures' SUBSTITUTE chains (each measure has its own list; `pairs` is that list). */
export const substituteAll = (text, pairs) => pairs.reduce((t, [a, b]) => t.split(a).join(b), text ?? '');
export const SUBST_INSIGHT = [['Russian Federation', 'Russia'], ['United States of America', 'USA'], ['Türkiye', 'Turkey'], ['China, mainland', 'China']];
export const SUBST_SHARE = [['Russian Federation', 'Russia'], ['United States of America', 'USA'], ['Iran (Islamic Republic of)', 'Iran'], ['Bolivia (Plurinational State of)', 'Bolivia'], ['Venezuela (Bolivarian Republic of)', 'Venezuela'], ['China, mainland', 'China']];

// ---------------------------------------------------------------- DAX helpers
/** ROUND / FORMAT rounding: half away from zero. */
export function roundHalfAway(v, d = 0) {
  const f = 10 ** d;
  const s = Math.abs(v) * f;
  return Math.sign(v) * Math.floor(s + 0.5 + 1e-9 * Math.max(1, s)) / f;
}
/**
 * FORMAT(v, pattern) for the patterns the Peaches measures use: "0", "0.0", "0.00", "0.#", "0.##", "#,##0", "0%",
 * "0.0%". `#` digits are optional; like DAX, a whole number keeps its decimal point ("20.") - this is what the
 * reconstruction prints, so the port does the same (the KPI row component's D7 is not applied on these pages).
 */
export function fmt(v, pattern) {
  if (v == null || Number.isNaN(v)) return '';
  const m = /^([0#,]+)(?:\.([0#]+))?(%?)$/.exec(pattern);
  if (!m) throw new RangeError(`unsupported FORMAT pattern ${pattern}`);
  const [, intPat, decPat = '', pct] = m;
  let x = pct ? v * 100 : v;
  const neg = x < 0;
  const r = roundHalfAway(Math.abs(x), decPat.length);
  let [ip, dp = ''] = r.toFixed(decPat.length).split('.');
  const required = decPat.replace(/#+$/, '').length;
  dp = dp.slice(0, required) + dp.slice(required).replace(/0+$/, '');
  if (intPat.includes(',')) ip = Number(ip).toLocaleString('en-US');
  if (ip === '0' && !intPat.includes('0')) ip = '';
  const body = ip + (decPat ? '.' + dp : '');
  return (neg && r !== 0 ? '-' : '') + body + pct;
}
/** DIVIDE(a, b, alt): BLANK numerator gives BLANK (null). */
export const divide = (a, b, alt = 0) => (a == null ? null : !b ? alt : a / b);

// ---------------------------------------------------------------- model
/**
 * Build the in-memory model.
 * @param {{countries:{name:string,continent:string,flagUrl?:string}[],
 *          production:{country:string,year:number,element:'Production'|'Area harvested'|'Yield',value:number}[],
 *          trade:{country:string,year:number,element:'Export value'|'Import value'|'Export quantity'|'Import quantity',value:number}[]}} data
 * Units follow FAOSTAT: production t, area ha, yield kg/ha; trade value 1000 USD, quantity t.
 */
export function createModel(data) {
  if (!data || !Array.isArray(data.countries) || !Array.isArray(data.production) || !Array.isArray(data.trade)) {
    throw new TypeError('data must have countries, production and trade arrays');
  }
  const countries = data.countries.map((c, i) => {
    if (typeof c?.name !== 'string' || !c.name.trim()) throw new TypeError(`countries[${i}].name must be a non-empty string`);
    if (!CONTINENTS.includes(c.continent)) throw new RangeError(`countries[${i}].continent must be one of ${CONTINENTS.join(', ')}`);
    return { name: c.name, continent: c.continent, flagUrl: c.flagUrl ?? null };
  });
  const byName = new Map(countries.map((c) => [c.name, c]));
  const check = (rows, table) => rows.map((r, i) => {
    if (r === null || typeof r !== 'object') throw new TypeError(`${table}[${i}] must be an object`);
    if (!byName.has(r.country)) throw new RangeError(`${table}[${i}].country "${r.country}" is not in countries`);
    if (!Number.isFinite(r.year) || !Number.isFinite(r.value)) throw new TypeError(`${table}[${i}] needs numeric year and value`);
    if (!isYear(r.year)) throw new TypeError(`${table}[${i}].year must be a whole year from 1 to 9999`);
    return r;
  });
  const production = check(data.production, 'production');
  const trade = check(data.trade, 'trade');
  const years = [...new Set([...production, ...trade].map((r) => r.year))].sort((a, b) => a - b);
  // value lookup: table|element|year -> Map(country -> value)
  const index = new Map();
  for (const [table, rows] of [['p', production], ['t', trade]]) {
    for (const r of rows) {
      const key = `${table}|${r.element}|${r.year}`;
      if (!index.has(key)) index.set(key, new Map());
      const m = index.get(key);
      m.set(r.country, (m.get(r.country) ?? 0) + r.value);
    }
  }
  return { countries, byName, years, index, production, trade };
}

/** Filter context of the Year and Continent/Country slicers. */
export function context(model, { year = null, continent = null, country = null } = {}) {
  const yr = year ?? model.years[model.years.length - 1] ?? LAST_YEAR;
  let set = null;
  if (country) set = new Set(model.countries.filter((c) => c.name === country).map((c) => c.name));
  else if (continent) set = new Set(model.countries.filter((c) => c.continent === continent).map((c) => c.name));
  const names = set ? [...set] : model.countries.map((c) => c.name);
  return {
    year: yr, continent: country ? model.byName.get(country)?.continent ?? null : continent, country: country ?? null,
    set, names,
    // HASONEVALUE('Countries'[name]) / [Continent] / [region]
    hasOneCountry: names.length === 1,
    hasOneContinent: new Set(names.map((n) => model.byName.get(n)?.continent)).size === 1 && set !== null,
  };
}

/** CALCULATE(SUM(table[Value]), Element = el, Year = year, <countries>) - countries: Set | null (all) | string. */
export function sum(model, table, element, year, countries = null, exclude = null) {
  const m = model.index.get(`${table}|${element}|${year}`);
  if (!m) return null; // BLANK
  let total = 0;
  let any = false;
  for (const [c, v] of m) {
    if (countries instanceof Set ? !countries.has(c) : typeof countries === 'string' ? c !== countries : false) continue;
    if (exclude?.includes(c)) continue;
    total += v;
    any = true;
  }
  return any ? total : null;
}
/** Per-country values (ADDCOLUMNS(..., "@V", CALCULATE(SUM ...))) for the given names. */
export function perCountry(model, table, element, year, names) {
  const m = model.index.get(`${table}|${element}|${year}`) ?? new Map();
  return names.map((name) => ({ name, value: m.has(name) ? m.get(name) : null }));
}
const topN = (rows) => rows.filter((r) => r.value != null).sort((a, b) => b.value - a.value || (a.name < b.name ? -1 : 1));
const n0 = (v) => v ?? 0;

// ================================================================ Page 1 - Overview
/** Input for the reused KPI row component (dax/Page-1---001---KPI-Row.dax VARs _Prod ... _Rat). */
export function overviewKpiInput(model, ctx, metric, extras = {}) {
  const py = ctx.year;
  const ty = ctx.year;
  const prod = n0(sum(model, 'p', 'Production', py, ctx.set));
  const prodPrev = n0(sum(model, 'p', 'Production', py - 1, ctx.set));
  const prodRows = perCountry(model, 'p', 'Production', py, ctx.names);
  const producing = prodRows.filter((r) => r.value > 0).length;
  // _TProd is keyed by 'Countries'[Country] (display name)
  const top = topN(prodRows)[0] ?? { name: '(none)', value: 0 };
  const exp = n0(sum(model, 't', 'Export value', ty, ctx.set));
  const expP = n0(sum(model, 't', 'Export value', ty - 1, ctx.set));
  const imp = n0(sum(model, 't', 'Import value', ty, ctx.set));
  const impP = n0(sum(model, 't', 'Import value', ty - 1, ctx.set));
  const te = topN(perCountry(model, 't', 'Export value', ty, ctx.names))[0] ?? { name: '(none)', value: 0 };
  const ti = topN(perCountry(model, 't', 'Import value', ty, ctx.names))[0] ?? { name: '(none)', value: 0 };
  return {
    subject: 'peach',
    productionYear: py,
    tradeYear: ty,
    activeMetric: metric,
    production: { tonnes: prod, previousTonnes: prodPrev, producingCountries: producing, leader: { name: displayName(top.name), tonnes: top.value } },
    exports: { usd: exp * 1000, previousUsd: expP * 1000, leader: { name: te.name, usd: te.value * 1000, flagUrl: model.byName.get(te.name)?.flagUrl ?? undefined } },
    imports: { usd: imp * 1000, previousUsd: impP * 1000, leader: { name: ti.name, usd: ti.value * 1000, flagUrl: model.byName.get(ti.name)?.flagUrl ?? undefined } },
    tradeVolume: { exportTonnes: n0(sum(model, 't', 'Export quantity', ty, ctx.set)), importTonnes: n0(sum(model, 't', 'Import quantity', ty, ctx.set)) },
    sourceLabel: extras.sourceLabel ?? 'SYNTH',
    heroImageUrl: extras.heroImageUrl,
  };
}

/** dax/Page-1---002---Overview-Trend-Chart.dax: _Tbl, _ValsStr, start/end values and the header strings. `firstYear` is the measure's _MinYear. */
export function overviewTrend(model, ctx, metric, firstYear = FIRST_YEAR) {
  const isProd = metric === 'Production';
  const isExport = metric === 'Export Value';
  const isImport = metric === 'Import Value';
  const isBalance = !isProd && !isExport && !isImport;
  const maxYear = ctx.year;
  const start = Math.min(firstYear, maxYear); // the year of the slicer is not after the first one: one value, which the measure's script does not draw
  const years = [];
  for (let y = start; y <= maxYear; y++) years.push(y);
  const tbl = years.map((y) => ({
    year: y,
    P: sum(model, 'p', 'Production', y, ctx.set, CHINA_EXCL_PROD),
    E: sum(model, 't', 'Export value', y, ctx.set, CHINA_EXCL_TRADE),
    I: sum(model, 't', 'Import value', y, ctx.set, CHINA_EXCL_TRADE),
  }));
  const pick = (r) => (isProd ? (r.P == null ? null : r.P / 1000) : isExport ? r.E : isImport ? r.I : (r.E == null && r.I == null ? null : n0(r.E) - n0(r.I)));
  // CONCATENATEX(_Tbl, FORMAT(ROUND(..., 0), "0"), ","): BLANK rows print as empty strings
  const valsStr = tbl.map((r) => { const v = pick(r); return v == null ? '' : fmt(roundHalfAway(v, 0), '0'); }).join(',');
  const yrsStr = years.join(',');
  const first = tbl[0] ?? {};
  const last = tbl[tbl.length - 1] ?? {};
  const val = (r) => (isProd ? r.P : isExport ? r.E : isImport ? r.I : n0(r.E) - n0(r.I));
  const SV = n0(val(first));
  const EV = n0(val(last));
  const balChg = EV - SV;
  const growthNum = Math.abs(SV) > 0 ? (EV - SV) / Math.abs(SV) * 100 : 0;
  const growthUp = isBalance ? balChg >= 0 : growthNum >= 0;
  const money = (v, d) => (v >= 0 ? '+$' : '-$') + (Math.abs(v) >= 1e6 ? fmt(Math.abs(v) / 1e6, d) + 'B' : fmt(Math.abs(v) / 1e3, '0') + 'M');
  const growthPct = isBalance ? (balChg >= 0 ? '+$' : '-$') + (Math.abs(balChg) >= 1e6 ? fmt(Math.abs(balChg) / 1e6, '0.#') + 'B' : fmt(Math.abs(balChg) / 1e3, '0') + 'M')
    : (growthUp ? '+' : '') + fmt(growthNum, '0.#') + '%';
  const fmtEnd = (v) => (isProd ? fmt(v / 1e6, '0.#') + 'M' : isBalance ? money(v, '0.0') : '$' + fmt(v / 1e6, '0.0') + 'B');
  const nYr = fmt(maxYear - start, '0');
  return {
    metric, isProd, isBalance, isCurrency: !isProd, valsStr, yrsStr,
    vals: valsStr.split(',').map((s) => (s === '' ? NaN : Number(s))), years,
    // raw VAR values (for the DAX reconstruction)
    _SP: first.P ?? null, _EP: last.P ?? null, _SE: first.E ?? null, _EE: last.E ?? null, _SI: first.I ?? null, _EI: last.I ?? null,
    growthUp, growthPct, fmtFrom: fmtEnd(SV), fmtTo: fmtEnd(EV),
    title: `${isProd ? 'Production' : isExport ? 'Export Value' : isImport ? 'Import Value' : 'Trade Balance'} ${nYr}y Trend`,
    subtitle: isProd ? 'Total tonnes produced per year' : isExport ? 'Export value (USD) per year' : isImport ? 'Import value (USD) per year' : 'Export minus import value per year',
    badge: isProd ? 'PRODUCTION' : isExport ? 'EXPORT' : isImport ? 'IMPORT' : 'BALANCE',
    yearRange: `${start} — ${maxYear}`,
  };
}

/** Value used by Page 1 and Page 3 shape maps: SWITCH(metric, ...) per country in the latest year. */
function metricValue(model, metric, year, countries) {
  switch (metric) {
    case 'Production': return sum(model, 'p', 'Production', year, countries);
    case 'Export Value': return sum(model, 't', 'Export value', year, countries);
    case 'Import Value': return sum(model, 't', 'Import value', year, countries);
    case 'Trade Balance': {
      const e = sum(model, 't', 'Export value', year, countries);
      const i = sum(model, 't', 'Import value', year, countries);
      return e == null && i == null ? null : n0(e) - n0(i);
    }
    default: return 0;
  }
}

/** dax/Page-1---003---Continental-Share.dax */
export function continentalShare(model, ctx, metric) {
  const latest = ctx.year;
  const hasCountry = ctx.hasOneCountry;
  const countryRaw = hasCountry ? ctx.names[0] : '';
  const shareVal = (countries) => {
    const v = metricValue(model, metric, latest, countries);
    return metric === 'Trade Balance' ? (v == null ? null : Math.abs(v)) : v;
  };
  const countryVal = hasCountry ? n0(shareVal(countryRaw)) : 0;
  const globalTotal = n0(shareVal(null));
  const countryPct = roundHalfAway(n0(divide(countryVal, globalTotal, 0)) * 100, 0);
  // _RegionTbl = FILTER(ALL('Countries'[Continent]), ...): ALL clears a continent selection; a country selection
  // (a filter on 'Countries'[Country]) survives the context transition, so other continents are BLANK then.
  const regions = CONTINENTS.map((name) => {
    const set = new Set(model.countries.filter((c) => c.continent === name && (!ctx.country || c.name === ctx.country)).map((c) => c.name));
    return { name, value: set.size ? shareVal(set) : null };
  });
  const regTotal = regions.reduce((s, r) => s + n0(r.value), 0);
  const ranked = [...regions].sort((a, b) => n0(b.value) - n0(a.value));
  const r1 = ranked[0] ?? { name: '', value: null };
  const r2 = ranked.find((r) => r.name !== r1.name) ?? { name: '', value: null };
  const r1Pct = roundHalfAway(n0(divide(r1.value, regTotal, 0)) * 100, 0);
  const r2Pct = r2.value == null ? 0 : roundHalfAway(n0(divide(r2.value, regTotal, 0)) * 100, 0);
  return {
    metric, hasCountry, countryRaw, countryPct, r1Name: r1.name, r1Pct, r2Name: r2.name, r2Pct,
    c1Name: hasCountry ? substituteAll(countryRaw, SUBST_SHARE) : r1.name,
    c1Pct: hasCountry ? countryPct : r1Pct,
    c2Name: hasCountry ? 'Others' : r2.name,
    c2Pct: hasCountry ? 100 - countryPct : r2Pct,
    restPct: hasCountry ? 0 : 100 - r1Pct - r2Pct,
  };
}

/** dax/Page-1---004---Map-Value.dax for each country in context (shape map colour value). */
export function overviewMapValues(model, ctx, metric) {
  return ctx.names.map((name) => ({ name, continent: model.byName.get(name).continent, value: metricValue(model, metric, ctx.year, name) }));
}
