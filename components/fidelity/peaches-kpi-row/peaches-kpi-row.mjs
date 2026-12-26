/**
 * Peaches KPI Row - source adaptation (VF-03).
 *
 * Adapted from "The World of Peaches" by Gus Bavia (MIT License,
 * Copyright (c) 2026 Gus Bavia): gusbavia/the-world-of-peaches at
 * 0692068e53acf75550c0290824f0fc0aa6090a8a, measure "Page 1 - 001 - KPI Row"
 * (dax/Page-1---001---KPI-Row.dax). The markup order, icons, copy and number
 * formats follow the DAX RETURN string; only the Power BI data bindings were
 * replaced by the typed input below. See SOURCE.md for deviations.
 *
 * Every caller-supplied value is HTML-escaped. Image URLs are accepted only as
 * https:, relative paths (`img/a.png`, `./a.png`, `../a.png`, `/a.png`) or
 * data:image/(png|jpeg|webp|svg+xml) URLs; anything else is dropped.
 */

export const SOURCE = Object.freeze({
  repository: 'gusbavia/the-world-of-peaches',
  commit: '0692068e53acf75550c0290824f0fc0aa6090a8a',
  paths: ['dax/Page-1---001---KPI-Row.dax', 'html-components/Page-1---001---KPI-Row.html', 'html-components/css/Page-1---001---KPI-Row.css'],
  license: 'MIT',
  copyright: 'Copyright (c) 2026 Gus Bavia',
  referenceSize: Object.freeze({ width: 982, height: 210 }),
});

export const METRICS = Object.freeze(['Production', 'Export Value', 'Import Value', 'Trade Balance']);

/** Same country-name shortening as the source SUBSTITUTE() chain. */
export const DEFAULT_ALIASES = Object.freeze({
  'United States of America': 'USA',
  'Russian Federation': 'Russia',
  'Iran (Islamic Republic of)': 'Iran',
});

const DEFAULT_LABELS = Object.freeze({
  hero: 'GLOBAL PRODUCTION',
  heroUnit: 'TONNES',
  exports: 'EXPORT VALUE',
  imports: 'IMPORT VALUE',
  balance: 'TRADE BALANCE',
  volume: 'VOLUME',
  exported: 'EXPORTED',
  whyThisMatters: 'WHY THIS MATTERS',
  howToRead: 'HOW TO READ',
  regionLabel: 'Key indicators',
});

// ---- Number formatting (DAX FORMAT semantics: round half away from zero) ----

/**
 * Round half away from zero. Up to ten million this is the arithmetic every port was compared with its source on: a
 * correction of 1e-9 of the scaled number lifts a half that floating point stores just below (1.005 * 100 is
 * 100.49999999999999). It also lifts a number that lies below a half by less than a billionth of its own size (123456.7849
 * to two decimals is 123456.79). The correction grows with the number, so a larger one is rounded on its decimal digits
 * instead: those JavaScript prints for it.
 */
export function roundHalfAway(value, decimals) {
  const size = Math.abs(value);
  if (size > 1e7) {
    if (size >= 2 ** 53) return value; // a double of this size is a whole number
    const [whole, fraction = ''] = String(size).split('.');
    if (fraction.length <= decimals) return value;
    // BigInt: the scaled number can pass 2 ** 53, where a double no longer holds every whole number.
    const digits = BigInt(whole + fraction.slice(0, decimals)) + (fraction[decimals] >= '5' ? 1n : 0n);
    return Math.sign(value) * Number(`${digits}e-${decimals}`);
  }
  const factor = 10 ** decimals;
  const scaled = size * factor;
  const rounded = Math.round(scaled + 1e-9 * Math.max(1, scaled)) / factor;
  return Math.sign(value) * rounded;
}

/** A rounded number with its decimals. Above ten million they are the digits JavaScript prints: toFixed reads the binary value, and there it can differ in the last one. */
function printFixed(r, decimals) {
  if (Math.abs(r) <= 1e7) return r.toFixed(decimals);
  const [whole, fraction = ''] = String(r).split('.');
  return decimals === 0 ? whole : `${whole}.${fraction.padEnd(decimals, '0')}`;
}

/** FORMAT(x, "0.0") / "0" / "0.#" / "0.##" / "#,##0" equivalents. */
export function formatFixed(value, pattern) {
  if (!Number.isFinite(value)) return '–';
  if (Math.abs(value) >= 1e21) { // from here on JavaScript prints an exponent ("1e+21")
    const whole = BigInt(value);
    return pattern === '#,##0' ? whole.toLocaleString('en-US') : whole.toString() + (pattern === '0.0' ? '.0' : '');
  }
  if (pattern === '#,##0') {
    const r = roundHalfAway(value, 0);
    return (Object.is(r, -0) || r === 0 ? 0 : r).toLocaleString('en-US', { maximumFractionDigits: 0 });
  }
  if (pattern === '0.##') {
    const r2 = roundHalfAway(value, 2);
    return r2 === 0 ? '0' : String(Number(printFixed(r2, 2))); // DAX keeps a trailing "." for whole numbers (D7)
  }
  const decimals = pattern === '0' ? 0 : 1;
  const r = roundHalfAway(value, decimals);
  if (r === 0) return pattern === '0.0' ? '0.0' : '0';
  if (pattern === '0.#') {
    // DAX would print "3." for whole numbers; we drop the trailing separator (deviation D7).
    return Number.isInteger(r) ? String(r) : printFixed(r, 1);
  }
  return printFixed(r, decimals);
}

/** FORMAT(x, "0.0%") / "0%" equivalents. */
export function formatPercent(ratio, decimals) {
  if (!Number.isFinite(ratio)) return '–';
  return formatFixed(ratio * 100, decimals === 0 ? '0' : '0.0') + '%';
}

/** DIVIDE(a, b, 0) */
export function divide(numerator, denominator) {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) return 0;
  return numerator / denominator;
}

const signed = (ratio, text) => (ratio >= 0 ? '+' : '') + text;

// ---- Input validation ----

function requireNumber(value, path) {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new TypeError(`${path} must be a finite number`);
  return value;
}

/** A quantity or a value in money: tonnes and dollars are never below zero. The source measure has no check; it prints "-338% share". */
function requireAmount(value, path) {
  if (requireNumber(value, path) < 0) throw new RangeError(`${path} must not be negative`);
  return value;
}

function requireCount(value, path) {
  if (!Number.isInteger(requireAmount(value, path))) throw new TypeError(`${path} must be a whole number`);
  return value;
}

/** A calendar year: the row prints it and the year before it ("vs 2024"), so 2024.5 and 0 are refused. */
function requireCalendarYear(value, path) {
  if (!Number.isInteger(requireNumber(value, path))) throw new TypeError(`${path} must be an integer year`);
  if (value < 1) throw new RangeError(`${path} must be 1 or later`);
  return value;
}

/**
 * A map of caller texts (labels, aliases). A missing, null or undefined entry is left out, so the default stays;
 * any other value that is not a string is refused: it would be printed as "null" or "[object Object]".
 */
function textMap(value, path) {
  if (value === null || value === undefined) return {};
  if (typeof value !== 'object' || Array.isArray(value)) throw new TypeError(`${path} must be an object of strings`);
  const out = {};
  for (const [key, text] of Object.entries(value)) {
    if (text === null || text === undefined) continue;
    if (typeof text !== 'string') throw new TypeError(`${path === 'labels' ? `labels.${key}` : `${path}[${JSON.stringify(key)}]`} must be a string`);
    out[key] = text;
  }
  return out;
}

function requireText(value, path) {
  if (typeof value !== 'string' || value.trim() === '') throw new TypeError(`${path} must be a non-empty string`);
  return value;
}

export function safeImageUrl(url) {
  if (url == null || url === '') return null;
  if (typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (/^data:image\/(png|jpeg|webp|svg\+xml)[;,]/i.test(trimmed)) return trimmed;
  // A browser reads "\" as "/" and drops tabs and line breaks inside a URL: `/\host/x` and `/<tab>/host/x` are `//host/x`.
  if (/[\u0000-\u001f\u007f\\]/.test(trimmed)) return null;
  if (/^https:\/\//i.test(trimmed)) return trimmed;
  if (/^\.{0,2}\/(?!\/)[^:]*$/.test(trimmed)) return trimmed; // `//host/…` names another host: not a path
  if (/^[\w~-][^:]*$/.test(trimmed)) return trimmed; // bare relative path: `img/flag.png`; no colon, so no scheme
  return null;
}

/**
 * Stem of the ids and `aria-*` references a component writes. It lands in attributes and in `url(#…)`, so it is
 * checked instead of escaped. Null and undefined give the fallback.
 */
export function idStem(idPrefix, fallback) {
  if (idPrefix === null || idPrefix === undefined) return fallback;
  if (typeof idPrefix !== 'string' || !/^[A-Za-z][\w-]{0,63}$/.test(idPrefix)) {
    throw new TypeError('idPrefix must start with a letter and contain only letters, digits, "-" and "_" (at most 64)');
  }
  return idPrefix;
}

/**
 * Derive every display value the source DAX computes. Keys use the source VAR
 * names so the model can be compared with the upstream measure.
 *
 * @param {object} input
 * @param {string} [input.subject='peach'] noun used in the explanatory copy
 * @param {number} input.productionYear  an integer, 1 or later
 * @param {number} input.tradeYear  an integer, 1 or later
 * @param {'Production'|'Export Value'|'Import Value'|'Trade Balance'} [input.activeMetric='Production']
 * @param {{tonnes:number, previousTonnes:number, producingCountries:number, leader:{name:string, tonnes:number}}} input.production
 * @param {{usd:number, previousUsd:number, leader:{name:string, usd:number, flagUrl?:string}}} input.exports
 * @param {{usd:number, previousUsd:number, leader:{name:string, usd:number, flagUrl?:string}}} input.imports
 * @param {{exportTonnes:number, importTonnes:number}} input.tradeVolume
 * @param {string} input.sourceLabel e.g. a statistics agency name
 * @param {string} [input.heroImageUrl]
 * @param {object} [input.labels]
 * @param {Record<string,string>} [input.aliases]
 *
 * Tonnes, dollars and the country count must not be negative (RangeError); the count is a whole number.
 */
export function computeKpiRowModel(input) {
  if (!input || typeof input !== 'object') throw new TypeError('input must be an object');
  const subject = input.subject == null ? 'peach' : requireText(input.subject, 'subject');
  const prodYear = requireCalendarYear(input.productionYear, 'productionYear');
  const tradeYear = requireCalendarYear(input.tradeYear, 'tradeYear');
  const active = input.activeMetric ?? 'Production';
  if (!METRICS.includes(active)) throw new RangeError(`activeMetric must be one of ${METRICS.join(', ')}`);
  const p = input.production ?? {};
  const e = input.exports ?? {};
  const i = input.imports ?? {};
  const v = input.tradeVolume ?? {};
  const aliases = { ...DEFAULT_ALIASES, ...textMap(input.aliases, 'aliases') };
  const shortName = (name) => (Object.hasOwn(aliases, name) ? aliases[name] ?? name : name); // own members only: "constructor" is a name

  const _Prod = requireAmount(p.tonnes, 'production.tonnes');
  const _ProdPrev = requireAmount(p.previousTonnes, 'production.previousTonnes');
  const _ProdCnt = requireCount(p.producingCountries, 'production.producingCountries');
  const _TopC = requireText(p.leader?.name, 'production.leader.name');
  const _TopV = requireAmount(p.leader?.tonnes, 'production.leader.tonnes');
  const _Exp = requireAmount(e.usd, 'exports.usd');
  const _ExpP = requireAmount(e.previousUsd, 'exports.previousUsd');
  const _TE1R = requireText(e.leader?.name, 'exports.leader.name');
  const _TE1V = requireAmount(e.leader?.usd, 'exports.leader.usd');
  const _Imp = requireAmount(i.usd, 'imports.usd');
  const _ImpP = requireAmount(i.previousUsd, 'imports.previousUsd');
  const _TI1R = requireText(i.leader?.name, 'imports.leader.name');
  const _TI1V = requireAmount(i.leader?.usd, 'imports.leader.usd');
  const _EQ = requireAmount(v.exportTonnes, 'tradeVolume.exportTonnes');
  const _IQ = requireAmount(v.importTonnes, 'tradeVolume.importTonnes');
  const sourceLabel = requireText(input.sourceLabel, 'sourceLabel');

  const _ProdD = divide(_Prod - _ProdPrev, _ProdPrev);
  const _ExpD = divide(_Exp - _ExpP, _ExpP);
  const _ImpD = divide(_Imp - _ImpP, _ImpP);
  const _Bal = _Exp - _Imp;
  const _BalP = _ExpP - _ImpP;
  const _BalD = divide(_Bal - _BalP, Math.abs(_BalP));
  const _IsDef = _Bal < 0;
  const _BalFmt = (_IsDef ? '-$' : '$') + formatFixed(Math.abs(_Bal) / 1e9, '0.0') + 'B';

  return {
    subject,
    activeMetric: active,
    labels: { ...DEFAULT_LABELS, ...textMap(input.labels, 'labels') },
    heroImageUrl: safeImageUrl(input.heroImageUrl),
    _ProdYear: formatFixed(prodYear, '0'),
    _PrevPY: formatFixed(prodYear - 1, '0'),
    _PrevTY: formatFixed(tradeYear - 1, '0'),
    _ProdFmt: formatFixed(_Prod / 1e6, '0.0') + 'M',
    _PDF: signed(_ProdD, formatFixed(_ProdD * 100, '0.#') + '%'),
    _ProdD,
    _ProdCnt: formatFixed(_ProdCnt, '0'),
    _TopC,
    _TopSh: formatFixed(divide(_TopV, _Prod) * 100, '0') + '%',
    _TopVF: formatFixed(_TopV / 1e6, '0.#') + 'M',
    sourceLabel,
    _ExpFmt: '$' + formatFixed(_Exp / 1e9, '0.0') + 'B',
    _ExpD,
    _EDF: signed(_ExpD, formatPercent(_ExpD, 1)),
    _ExpAbs: formatPercent(Math.abs(_ExpD), 1),
    _TE1N: shortName(_TE1R),
    _TE1F: '$' + formatFixed(_TE1V / 1e9, '0.0') + 'B',
    _TE1S: formatPercent(divide(_TE1V, _Exp), 1),
    _TE1Fl: safeImageUrl(e.leader?.flagUrl),
    _ImpFmt: '$' + formatFixed(_Imp / 1e9, '0.0') + 'B',
    _ImpD,
    _IDF: signed(_ImpD, formatPercent(_ImpD, 1)),
    _ImpAbs: formatPercent(Math.abs(_ImpD), 1),
    _TI1N: shortName(_TI1R),
    _TI1F: '$' + formatFixed(_TI1V / 1e6, '#,##0') + 'M',
    _TI1S: formatPercent(divide(_TI1V, _Imp), 1),
    _TI1Fl: safeImageUrl(i.leader?.flagUrl),
    _BalFmt,
    _BalD,
    _BDF: signed(_BalD, formatPercent(_BalD, 1)),
    _IsDef,
    _Vol: formatFixed((_EQ + _IQ) / 1e6, '0.0') + 'M tons',
    _Rat: formatPercent(divide(_EQ, _Prod), 0),
  };
}

// ---- Markup ----

export function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const svgOpen = (cls, stroke, width) =>
  `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">`;

// Source polylines: _tU/_tUp (trending up) and _tD/_tDp (trending down)
const TREND_UP = '<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>';
const TREND_DOWN = '<polyline points="22 17 13.5 8.5 8.5 13.5 2 7"/><polyline points="16 17 22 17 22 11"/>';

const ICONS = {
  trend: (ratio) => svgOpen('wop-i12', ratio >= 0 ? 'var(--wop-grn)' : 'var(--wop-red)', '2.5') + (ratio >= 0 ? TREND_UP : TREND_DOWN) + '</svg>',
  exportArrow: () => svgOpen('wop-i11', 'var(--wop-acc)', '2') + '<path d="M12 19V5"/><polyline points="5 12 12 5 19 12"/></svg>',
  importArrow: () => svgOpen('wop-i12', 'var(--wop-imp-acc)', '2') + '<path d="M12 5v14"/><polyline points="19 12 12 19 5 12"/></svg>',
  balance: () => svgOpen('wop-i12', 'var(--wop-sub)', '2') + '<line x1="12" y1="3" x2="12" y2="21"/><polyline points="8 8 4 12 8 16"/><polyline points="16 8 20 12 16 16"/></svg>',
  // Source _UpW is always the "up" glyph, even when production falls; kept as-is (see SOURCE.md, note N2).
  upWhite: () => svgOpen('wop-i14', 'rgba(255,255,255,0.7)', '2') + TREND_UP + '</svg>',
  globe: () => svgOpen('wop-i14', 'rgba(255,255,255,0.6)', '2') + '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>',
  bulb: () => svgOpen('wop-i14', 'rgba(255,255,255,0.9)', '2') + '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/></svg>',
};

const flag = (url) => (url ? `<img class="wop-flag" src="${escapeHtml(url)}" alt=""/>` : '');
const tone = (ratio) => (ratio >= 0 ? 'up' : 'down');

function card({ id, label, active, value, valueTone, delta, deltaText, vsYear, bottom, explain, metric, ariaSummary }) {
  return `<article class="wop-card" tabindex="0" data-metric="${escapeHtml(metric)}" data-active="${active}"${active ? ' aria-current="true"' : ''} aria-labelledby="${id}-label" aria-describedby="${id}-ov">
 <div class="wop-kpi-body">
  <h3 class="wop-kpi-label" id="${id}-label">${escapeHtml(label)}</h3>
  <p class="wop-kpi-value"${valueTone ? ` data-tone="${valueTone}"` : ''}>${escapeHtml(value)}</p>
  <p class="wop-kpi-delta">${ICONS.trend(delta)}<span class="wop-delta-pct" data-tone="${tone(delta)}">${escapeHtml(deltaText)}</span><span class="wop-delta-vs">vs ${escapeHtml(vsYear)}</span><span class="wop-sr">${escapeHtml(ariaSummary)}</span></p>
 </div>
 <div class="wop-btm">${bottom}</div>
 <div class="wop-ov" id="${id}-ov"><p class="wop-ov-title">${escapeHtml(explain.title)}</p><p class="wop-ov-text">${escapeHtml(explain.text)}</p></div>
</article>`;
}

let instanceCounter = 0;

/** Render the KPI row as an HTML string (all dynamic values escaped). */
export function renderPeachesKpiRow(input, options) {
  const { idPrefix } = options ?? {};
  const m = computeKpiRowModel(input);
  const L = m.labels;
  const id = idStem(idPrefix, `wop-kpi-${++instanceCounter}`);
  const S = m.subject;
  const direction = (ratio) => (ratio >= 0 ? 'up' : 'down');

  const hero = `<article class="wop-hero" tabindex="0" data-metric="Production" data-active="${m.activeMetric === 'Production'}"${m.activeMetric === 'Production' ? ' aria-current="true"' : ''} aria-labelledby="${id}-hero-label" aria-describedby="${id}-hero-hov">
 ${m.heroImageUrl ? `<img class="wop-hero-bg" src="${escapeHtml(m.heroImageUrl)}" alt=""/>` : ''}
 <div class="wop-hero-ov2"></div>
 <div class="wop-hero-c">
  <h3 class="wop-hero-label" id="${id}-hero-label">${escapeHtml(L.hero)} <span class="wop-hero-unit">· ${escapeHtml(L.heroUnit)}</span></h3>
  <p class="wop-hero-value">${escapeHtml(m._ProdFmt)}</p>
  <p class="wop-hero-delta">${ICONS.upWhite()}<span>${escapeHtml(m._PDF)} vs ${escapeHtml(m._PrevPY)}</span></p>
  <p class="wop-hero-leader"><span>#1 ${escapeHtml(m._TopC)} · ${escapeHtml(m._TopVF)} t · ${escapeHtml(m._TopSh)} share</span></p>
 </div>
 <p class="wop-bot">${ICONS.globe()}<span>${escapeHtml(m._ProdCnt)} countries · ${escapeHtml(m.sourceLabel)} ${escapeHtml(m._ProdYear)}</span></p>
 <div class="wop-hov" id="${id}-hero-hov">
  <p class="wop-hov-pill">${ICONS.bulb()}<span>${escapeHtml(L.whyThisMatters)}</span></p>
  <p class="wop-hov-text">Global ${escapeHtml(S)} production reached ${escapeHtml(m._ProdFmt)} tonnes in ${escapeHtml(m._ProdYear)}, driven primarily by ${escapeHtml(m._TopC)}. With ${escapeHtml(m._TopSh)} of world output (${escapeHtml(m._TopVF)} t), ${escapeHtml(m._TopC)} dominates while ${escapeHtml(m._ProdCnt)} countries contribute to the supply chain.</p>
  <div class="wop-hov-rule" aria-hidden="true"></div>
 </div>
</article>`;

  const exportsCard = card({
    id: `${id}-exp`, metric: 'Export Value', label: L.exports, active: m.activeMetric === 'Export Value',
    value: m._ExpFmt, delta: m._ExpD, deltaText: m._EDF, vsYear: m._PrevTY,
    ariaSummary: `, ${direction(m._ExpD)}`,
    bottom: `<div class="wop-btm-line">${ICONS.exportArrow()}<span class="wop-leads">${escapeHtml(m._TE1N)} Leads</span>${flag(m._TE1Fl)}</div><div class="wop-btm-line wop-btm-line--offset16"><span class="wop-strong">${escapeHtml(m._TE1F)}</span><span class="wop-share">${escapeHtml(m._TE1S)} share</span></div>`,
    explain: { title: L.howToRead, text: `${m._TE1N} leads global ${S} exports at ${m._TE1F}. Growth of ${m._ExpAbs} reflects rising demand.` },
  });

  const importsCard = card({
    id: `${id}-imp`, metric: 'Import Value', label: L.imports, active: m.activeMetric === 'Import Value',
    value: m._ImpFmt, delta: m._ImpD, deltaText: m._IDF, vsYear: m._PrevTY,
    ariaSummary: `, ${direction(m._ImpD)}`,
    bottom: `<div class="wop-btm-line">${ICONS.importArrow()}<span class="wop-leads">${escapeHtml(m._TI1N)} Leads</span>${flag(m._TI1Fl)}</div><div class="wop-btm-line wop-btm-line--offset17"><span class="wop-strong">${escapeHtml(m._TI1F)}</span><span class="wop-share">${escapeHtml(m._TI1S)} share</span></div>`,
    explain: { title: L.howToRead, text: `${m._TI1N} leads global ${S} imports at ${m._TI1F}. Growth of ${m._ImpAbs} signals expanding demand.` },
  });

  const balanceCard = card({
    id: `${id}-bal`, metric: 'Trade Balance', label: L.balance, active: m.activeMetric === 'Trade Balance',
    value: m._BalFmt, valueTone: m._IsDef ? 'negative' : 'positive-balance', delta: m._BalD, deltaText: m._BDF, vsYear: m._PrevTY,
    ariaSummary: `, ${m._IsDef ? 'deficit' : 'surplus'}, ${direction(m._BalD)}`,
    bottom: `<div class="wop-btm-line">${ICONS.balance()}<span class="wop-caps">${escapeHtml(L.volume)}</span><span class="wop-strong">${escapeHtml(m._Vol)}</span></div><div class="wop-btm-line wop-btm-line--offset17"><span class="wop-caps">${escapeHtml(L.exported)}</span><span class="wop-strong">${escapeHtml(m._Rat)}</span></div>`,
    explain: { title: L.howToRead, text: `Global ${S} trade runs a ${m._IsDef ? 'deficit' : 'surplus'} of ${m._BalFmt}. Volume reached ${m._Vol} with ${m._Rat} of production exported.` },
  });

  return `<section class="wop-kpi" aria-label="${escapeHtml(L.regionLabel)}"><div class="wop-row">
${hero}
${exportsCard}
${importsCard}
${balanceCard}
</div></section>`;
}

/**
 * A tap on a tile that explains itself: opens it, or closes it when it is open. A touch screen leaves :hover and the
 * focus on the tile that was tapped, and both show the explanation, so closing also sets `data-dismissed`, which
 * switches those two rules off in the stylesheets until the tile is opened again, a mouse moves over it or the focus
 * leaves it (wireDismissReset). Returns true when the tile is now open.
 * @param {Iterable<Element>} tiles  the tiles that are open or dismissed (they are all cleared)
 * @param {Element} tile  the tile that was tapped
 * @param {string} [attribute='data-explain']  the attribute whose value "true" shows the explanation
 */
export function toggleExplanation(tiles, tile, attribute = 'data-explain') {
  const open = tile.getAttribute(attribute) === 'true';
  for (const other of tiles) {
    other.removeAttribute(attribute);
    other.removeAttribute('data-dismissed');
  }
  if (open) tile.setAttribute('data-dismissed', 'true');
  else tile.setAttribute(attribute, 'true');
  return !open;
}

/** Takes `data-dismissed` back when a mouse moves over a tile or the focus leaves it. Returns the function that removes the listeners. */
export function wireDismissReset(target, selector) {
  const reset = (event) => {
    if (event.type === 'pointerover' && event.pointerType !== 'mouse') return; // a finger "moves over" the tile with every tap
    const tile = event.target.closest?.(selector);
    if (!tile || !target.contains(tile) || !tile.hasAttribute('data-dismissed')) return;
    if (event.type === 'focusout' && tile.contains(event.relatedTarget)) return;
    tile.removeAttribute('data-dismissed');
  };
  target.addEventListener('pointerover', reset);
  target.addEventListener('focusout', reset);
  return () => {
    target.removeEventListener('pointerover', reset);
    target.removeEventListener('focusout', reset);
  };
}

/**
 * Mount into a DOM element. Returns {update(nextInput), destroy()}.
 * Touch users get the explanation by tapping a card (toggles data-explain; a second tap closes it);
 * Escape closes it. Hover and keyboard focus work through CSS.
 */
export function mountPeachesKpiRow(target, input, options = {}) {
  if (!target || typeof target.replaceChildren !== 'function') throw new TypeError('target must be a DOM element');
  const doc = target.ownerDocument;
  const render = (data) => {
    const template = doc.createElement('template');
    template.innerHTML = renderPeachesKpiRow(data, options); // values escaped in renderPeachesKpiRow
    target.replaceChildren(template.content);
  };
  const closeAll = () => { for (const tile of target.querySelectorAll('[data-explain]')) tile.removeAttribute('data-explain'); };
  const toggle = (event) => {
    if (event.type === 'keydown') {
      if (event.key === 'Escape') closeAll();
      return;
    }
    if (event.pointerType !== 'touch' && event.pointerType !== 'pen') return; // mouse uses :hover
    const tile = event.target.closest?.('.wop-card, .wop-hero');
    if (!tile || !target.contains(tile)) return;
    toggleExplanation(target.querySelectorAll('[data-explain], [data-dismissed]'), tile);
  };
  render(input);
  target.addEventListener('pointerup', toggle);
  target.addEventListener('keydown', toggle);
  const unwire = wireDismissReset(target, '.wop-card, .wop-hero');
  return {
    update(next) { render(next); },
    destroy() {
      unwire();
      target.removeEventListener('pointerup', toggle);
      target.removeEventListener('keydown', toggle);
      target.replaceChildren();
    },
  };
}
