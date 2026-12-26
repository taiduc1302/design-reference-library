/**
 * Peaches KPI Trade Tower - source adaptation (VF-04, first template).
 *
 * Adapted from "The World of Peaches" by Gus Bavia (MIT License,
 * Copyright (c) 2026 Gus Bavia): gusbavia/the-world-of-peaches at
 * 0692068e53acf75550c0290824f0fc0aa6090a8a, measure "Page 3 - 005 - KPI Trade
 * Tower" (dax/Page-3---005---KPI-Trade-Tower.dax). Markup, copy, icons and
 * number formats follow the DAX; the Power BI model and slicers are replaced by
 * the typed input below. See SOURCE.md for deviations.
 */
import { formatFixed, formatPercent, divide, escapeHtml, safeImageUrl, idStem, toggleExplanation, wireDismissReset, DEFAULT_ALIASES } from '../peaches-kpi-row/peaches-kpi-row.mjs';

export const SOURCE = Object.freeze({
  repository: 'gusbavia/the-world-of-peaches',
  commit: '0692068e53acf75550c0290824f0fc0aa6090a8a',
  paths: ['dax/Page-3---005---KPI-Trade-Tower.dax', 'html-components/Page-3---005---KPI-Trade-Tower.html', 'html-components/css/Page-3---005---KPI-Trade-Tower.css'],
  license: 'MIT',
  copyright: 'Copyright (c) 2026 Gus Bavia',
  referenceSize: Object.freeze({ width: 198, height: 551 }),
});

/** Source substitution chain for ranking names (_R1.._R3, _SelCountry). */
export const TOWER_ALIASES = Object.freeze({ ...DEFAULT_ALIASES, 'Türkiye': 'Turkey', 'China, mainland': 'China' });

const num = (value, path) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new TypeError(`${path} must be a finite number`);
  return value;
};
const text = (value, path) => {
  if (typeof value !== 'string' || !value.trim()) throw new TypeError(`${path} must be a non-empty string`);
  return value;
};

/** _R1Val etc.: $x.xxB at or above one billion, else $x.xM. */
const money = (v) => (v >= 1e9 ? '$' + formatFixed(v / 1e9, '0.##') + 'B' : '$' + formatFixed(v / 1e6, '0.#') + 'M');
/** _FmtSelVal: B / M / K / plain dollars. */
const moneyFull = (v) => (v >= 1e9 ? money(v) : v >= 1e6 ? '$' + formatFixed(v / 1e6, '0.#') + 'M' : v >= 1e3 ? '$' + formatFixed(v / 1e3, '0.#') + 'K' : '$' + formatFixed(v, '0'));
/** _FmtQty / _FmtSelQty */
const tonnes = (q) => (q >= 1e6 ? formatFixed(q / 1e6, '0.#') + 'M' : formatFixed(q / 1e3, '0.#') + 'K') + ' tonnes';

/** What the current flow does not read may be left out (undefined or null); a value that is given is checked all the same. */
const given = (value) => value !== undefined && value !== null;

function partners(list, path) {
  if (!Array.isArray(list)) throw new TypeError(`${path} must be an array`);
  return list.map((p, i) => ({
    name: text(p?.name, `${path}[${i}].name`),
    valueUsd: num(p?.valueUsd, `${path}[${i}].valueUsd`),
    quantityTonnes: num(p?.quantityTonnes, `${path}[${i}].quantityTonnes`),
    flagUrl: safeImageUrl(p?.flagUrl),
  }));
}

/**
 * @param {object} input
 * @param {'export'|'import'} [input.flow='export']  Trade Flow slicer (import only when import is the sole selection)
 * @param {number} input.globalProductionTonnes
 * @param {number} [input.globalExportTonnes]  required in the export flow
 * @param {number} [input.globalImportTonnes]  required in the import flow
 * @param {{name:string, productionTonnes:number, exportTonnes:number}[]} input.producers  all producers (top 4 by production are shown)
 * @param {{name:string, valueUsd:number, quantityTonnes:number, flagUrl?:string}[]} [input.exporters]  all exporting countries; required in the export flow
 * @param {{name:string, valueUsd:number, quantityTonnes:number, flagUrl?:string}[]} [input.importers]  all importing countries; required in the import flow
 * @param {{name:string, productionTonnes:number}} [input.selectedCountry]  single-country mode: the full name as written in the
 *   lists. A country that is not in the list of the flow has zero trade, as in the source; the short (alias) form of a listed name throws.
 * @param {boolean} [input.sparse=false]  true: with fewer than 4 producers or 3 traders draw the rows there are instead of throwing
 *   (the source prints blank rows there); an empty list shows "–" and "$0/year"
 * @param {'source'|'distinct'} [input.ranking='source']  single-country mode only. 'source': the selected country, then ranks 1 and 2,
 *   as the measure prints them (a selected #1 or #2 appears twice, SOURCE.md N1). 'distinct': the selected country, then the two
 *   best of the other countries with their own ranks.
 * @returns {object} the display strings, and `warnings`: sentences about input that is drawn as the source draws it but is probably
 *   not meant (never printed by renderTradeTower).
 */
export function computeTowerModel(input) {
  if (!input || typeof input !== 'object') throw new TypeError('input must be an object');
  const flow = input.flow ?? 'export';
  if (flow !== 'export' && flow !== 'import') throw new RangeError('flow must be "export" or "import"');
  const isImp = flow === 'import';
  const ranking = input.ranking ?? 'source';
  if (ranking !== 'source' && ranking !== 'distinct') throw new RangeError('ranking must be "source" or "distinct"');
  const sparse = input.sparse ?? false;
  if (typeof sparse !== 'boolean') throw new TypeError('sparse must be true or false');
  const alias = { ...TOWER_ALIASES, ...(input.aliases ?? {}) };
  const gapAliases = { 'United States of America': 'USA', 'Russian Federation': 'Russia', 'Türkiye': 'Turkey', ...(input.aliases ?? {}) };
  // Own members only: a name such as "constructor" is a name, not a member of Object.prototype.
  const lookUp = (map, name) => (Object.hasOwn(map, name) ? map[name] ?? name : name);
  const short = (name) => lookUp(alias, name);
  const gapAlias = (name) => lookUp(gapAliases, name);

  const globalProd = num(input.globalProductionTonnes, 'globalProductionTonnes');
  // Each flow needs its own total and list. The other side is not read, so it may be left out, but not be wrong.
  const tradedQty = isImp ? num(input.globalImportTonnes, 'globalImportTonnes') : num(input.globalExportTonnes, 'globalExportTonnes');
  if (isImp && given(input.globalExportTonnes)) num(input.globalExportTonnes, 'globalExportTonnes');
  if (!isImp && given(input.globalImportTonnes)) num(input.globalImportTonnes, 'globalImportTonnes');
  if (!Array.isArray(input.producers)) throw new TypeError('producers must be an array');
  const producers = input.producers.map((p, i) => ({
    name: text(p?.name, `producers[${i}].name`),
    prod: num(p?.productionTonnes, `producers[${i}].productionTonnes`),
    exp: num(p?.exportTonnes, `producers[${i}].exportTonnes`),
  })).filter((p) => p.prod > 0).sort((a, b) => b.prod - a.prod);
  if (producers.length < 4 && !sparse) throw new RangeError('producers must contain at least 4 countries with production > 0');
  const traders = (list, path, read) => (read || given(list) ? partners(list, path) : []).filter((p) => p.valueUsd > 0).sort((a, b) => b.valueUsd - a.valueUsd);
  const exporters = traders(input.exporters, 'exporters', !isImp);
  const importers = traders(input.importers, 'importers', isImp);
  const ranked = isImp ? importers : exporters;
  if (ranked.length < 3 && !sparse) throw new RangeError(`${isImp ? 'importers' : 'exporters'} must contain at least 3 countries with value > 0`);

  const penPct = divide(tradedQty, globalProd);
  const noShare = sparse && globalProd <= 0; // the source prints a blank share; 0 % would read as a finding
  const penFmt = noShare ? '–' : formatPercent(penPct, 0);
  const tradedFmt = (tradedQty >= 1e6 ? formatFixed(tradedQty / 1e6, '0.0') + 'M' : formatFixed(tradedQty / 1e3, '0') + 'K') + ' tonnes';
  const prodFmt = formatFixed(globalProd / 1e6, '0.0') + 'M tonnes';
  const totalTradeVal = ranked.reduce((sum, p) => sum + p.valueUsd, 0);
  const r = ranked.slice(0, 3).map((p, i) => ({ pos: String(i + 1), raw: p.name, name: short(p.name), val: money(p.valueUsd), v: p.valueUsd, flagUrl: p.flagUrl, qty: p.quantityTonnes }));
  const verb = isImp ? 'imports' : 'exports';

  const warnings = [];
  if (producers.length < 4) warnings.push(`UNTAPPED lists ${producers.length} of 4 producers: no other country in producers has a production above 0.`);
  if (ranked.length < 3) warnings.push(`The ranking has ${ranked.length} of 3 countries: no other country in ${isImp ? 'importers' : 'exporters'} has a value above 0.`);
  const sel = input.selectedCountry ?? null;
  let single = null;
  if (sel) {
    const name = text(sel.name, 'selectedCountry.name');
    const prod = num(sel.productionTonnes, 'selectedCountry.productionTonnes');
    const listed = ranked.find((p) => p.name === name);
    if (!listed) {
      // The source shows a country without trade in this flow as $0. A name that no list holds is drawn the same way; it may be a typo.
      // A listed name is a full name, also when it is the short form of another one (FAOSTAT has both "China" and "China, mainland").
      const known = [...input.producers, ...(input.exporters ?? []), ...(input.importers ?? [])].map((p) => p.name);
      const full = known.includes(name) ? null : known.find((n) => short(n) === name);
      if (full) throw new RangeError(`selectedCountry.name must be the full name ${JSON.stringify(full)}, not its short form ${JSON.stringify(name)}`);
      if (!known.includes(name)) warnings.push(`selectedCountry.name ${JSON.stringify(name)} is in none of the lists (producers, exporters, importers): it is shown with $0 and no rank. Check the spelling.`);
    }
    const row = listed ?? { valueUsd: 0, quantityTonnes: 0, flagUrl: safeImageUrl(sel.flagUrl) };
    const selVal = row.valueUsd;
    single = {
      raw: name,
      name: short(name),
      penPct: prod > 0 ? divide(row.quantityTonnes, prod) : null,
      val: selVal,
      valFmt: moneyFull(selVal),
      qtyFmt: tonnes(row.quantityTonnes),
      rank: selVal > 0 ? ranked.filter((p) => p.valueUsd > selVal).length + 1 : null,
      flagUrl: row.flagUrl ?? safeImageUrl(sel.flagUrl),
    };
  }

  const gap = producers.slice(0, 4).map((p) => {
    const rate = divide(p.exp, p.prod);
    return { name: gapAlias(p.name), share: formatPercent(divide(p.prod, globalProd), 0), rate: formatPercent(rate, 0), low: rate < 0.05 };
  });

  // Source: _RankRow1.._RankRow3 are the selected country, then always ranks 1 and 2 (N1).
  const repeated = single && r.slice(0, 2).some((p) => p.raw === single.raw);
  if (repeated && ranking === 'source') {
    warnings.push(`GLOBAL RANKING lists ${JSON.stringify(single.name)} twice: the source prints the selected country and then ranks 1 and 2 (SOURCE.md, N1). Pass ranking: "distinct" to list the next rank instead.`);
  }
  const after = single && ranking === 'distinct' ? r.filter((p) => p.raw !== single.raw).slice(0, 2) : r.slice(0, 2);
  // Two countries with one short form (FAOSTAT has "China" and "China, mainland"): the measure prints both rows under that name.
  const listedNames = single ? [single, ...after] : r;
  const twin = listedNames.flatMap((a, i) => listedNames.slice(i + 1).filter((b) => b.name === a.name && b.raw !== a.raw).map((b) => [a, b]))[0];
  if (twin) {
    warnings.push(`The ranking names two countries ${JSON.stringify(twin[0].name)}: ${twin.map((c) => JSON.stringify(c.raw)).join(' and ')} have the same short form. Give one of them another name in aliases.`);
  }
  const rankRows = single
    ? [[single.rank == null ? '' : String(single.rank), single.name, single.valFmt, single.val], ...after.map((p) => [p.pos, p.name, p.val, p.v])]
    : r.map((p) => [p.pos, p.name, p.val, p.v]);

  return {
    flow,
    k1Label: 'TRADE PENETRATION',
    k1Value: single && single.penPct != null ? formatPercent(single.penPct, 0) + ' / ' + penFmt : penFmt,
    k1Delta: single ? `${single.name} ${verb} vs production` : `${tradedFmt} of ${prodFmt} produced`,
    k1Tip: single
      ? `${single.name} ${verb} ${single.penPct == null ? '–' : formatPercent(single.penPct, 1)} of its production. Global avg: ${penFmt}.`
      : noShare ? 'No production is recorded, so there is no trade share.' : `${penFmt} of ${prodFmt} traded. ${formatPercent(1 - penPct, 0)} consumed domestically.`,
    k2Tip: 'Top producers and their export rate. Low % = untapped trade potential.',
    gap,
    topLabel: single ? (isImp ? 'IMPORTER' : 'EXPORTER') : (isImp ? 'TOP IMPORTER' : 'TOP EXPORTER'),
    topValue: single ? single.name : r[0]?.name ?? '–',
    topFlagUrl: single ? single.flagUrl : r[0]?.flagUrl ?? null,
    topDelta: (single ? single.valFmt : r[0]?.val ?? moneyFull(0)) + '/year',
    topTip: single
      ? `${single.name}: ${single.valFmt} (${single.qtyFmt}), #${single.rank ?? '–'} of ${ranked.length}.`
      : r.length ? `${r[0].name} leads at ${r[0].val} (${tonnes(r[0].qty)}).` : `No ${verb} are recorded.`,
    rankTitle: single ? 'GLOBAL RANKING' : 'TOP 3 RANKING',
    rankRows: rankRows.map(([pos, name, val, v]) => ({ pos, name, val, pct: totalTradeVal > 0 ? formatFixed(divide(v, totalTradeVal) * 100, '0.#') : '0' })),
    warnings,
  };
}

const icon = (paths, size) => `<svg class="wtt-i${size}" viewBox="0 0 24 24" fill="none" stroke="var(--wtt-accent)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${paths}</svg>`;
const ICON_PEN = icon("<path d='M12 22c5.5 0 10-4.5 10-10S17.5 2 12 2 2 6.5 2 12s4.5 10 10 10z'/><path d='M12 6v6l4 2'/>", 14);
const ICON_BULB = icon("<path d='M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5'/><path d='M9 18h6'/><path d='M10 22h4'/>", 12);
const ICON_MEDAL = icon("<circle cx='12' cy='8' r='7'/><polyline points='8.21 13.89 7 23 12 20 17 23 15.79 13.88'/>", 12);
const ICON_FLAG = icon("<path d='M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z'/><line x1='4' y1='22' x2='4' y2='15'/>", 14);

let counter = 0;

export function renderTradeTower(input, options = {}) {
  const { idPrefix } = options ?? {};
  const m = computeTowerModel(input);
  const id = idStem(idPrefix, `wtt-${++counter}`);
  const e = escapeHtml;
  const row = (n, label, body, tipLabel, tip) => `<article class="wtt-row" tabindex="0" aria-labelledby="${id}-l${n}" aria-describedby="${id}-t${n}">${body.replace('%LBL%', `id="${id}-l${n}"`)}<div class="wtt-tip" id="${id}-t${n}"><p class="wtt-tip-lbl">${e(tipLabel)}</p><p class="wtt-tip-txt">${e(tip)}</p></div></article>`;
  const gapRows = m.gap.map((g) => `<div class="wtt-gap"><span class="wtt-gap-name">${e(g.name)}</span><span class="wtt-gap-share">${e(g.share)}</span><span class="wtt-gap-rate"${g.low ? ' data-low="true"' : ''}>${e(g.rate)}</span></div>`).join('');
  const flag = m.topFlagUrl ? `<img class="wtt-flag" src="${e(m.topFlagUrl)}" alt=""/>` : '';
  const ranks = m.rankRows.map((r) => `<li class="wtt-rank"><span class="wtt-rank-pos">${e(r.pos)}</span><span class="wtt-rank-name">${e(r.name)}</span><span class="wtt-rank-val">${e(r.val)}</span><span class="wtt-rank-pct">(${e(r.pct)}%)</span></li>`).join('');
  return `<section class="wtt" data-flow="${m.flow}" aria-label="Trade indicators"><div class="wtt-tower">
${row(1, m.k1Label, `<h3 class="wtt-lbl" %LBL%>${e(m.k1Label)}</h3><p class="wtt-val">${e(m.k1Value)}</p><p class="wtt-dlt">${ICON_PEN}<span>${e(m.k1Delta)}</span></p>`, m.k1Label, m.k1Tip)}
${row(2, 'UNTAPPED', `<h3 class="wtt-lbl" %LBL%>${ICON_BULB} UNTAPPED</h3><div class="wtt-gap-head"><span>PRODUCER</span><span>PROD · EXP%</span></div>${gapRows}`, 'MARKET OPPORTUNITY', m.k2Tip)}
${row(3, m.topLabel, `<h3 class="wtt-lbl" %LBL%>${ICON_MEDAL} ${e(m.topLabel)}</h3><p class="wtt-val">${e(m.topValue)}${flag}</p><p class="wtt-dlt">${ICON_FLAG}<span>${e(m.topDelta)}</span></p>`, m.topLabel, m.topTip)}
<div class="wtt-ref"><h3 class="wtt-ref-title">${e(m.rankTitle)}</h3><ol class="wtt-ranks">${ranks}</ol></div>
</div></section>`;
}

export function mountTradeTower(target, input, options = {}) {
  if (!target || typeof target.replaceChildren !== 'function') throw new TypeError('target must be a DOM element');
  const render = (data) => {
    const template = target.ownerDocument.createElement('template');
    template.innerHTML = renderTradeTower(data, options); // all values escaped
    target.replaceChildren(template.content);
  };
  const onPointer = (event) => {
    if (event.pointerType !== 'touch' && event.pointerType !== 'pen') return;
    const tile = event.target.closest?.('.wtt-row');
    if (!tile || !target.contains(tile)) return;
    toggleExplanation(target.querySelectorAll('[data-explain], [data-dismissed]'), tile); // a second tap closes
  };
  const onKey = (event) => {
    if (event.key === 'Escape') for (const tile of target.querySelectorAll('[data-explain]')) tile.removeAttribute('data-explain');
  };
  render(input);
  target.addEventListener('pointerup', onPointer);
  target.addEventListener('keydown', onKey);
  const unwire = wireDismissReset(target, '.wtt-row');
  return {
    update: render,
    destroy() { unwire(); target.removeEventListener('pointerup', onPointer); target.removeEventListener('keydown', onKey); target.replaceChildren(); },
  };
}
