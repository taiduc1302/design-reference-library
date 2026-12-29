/**
 * Assisted Report - source adaptation (VF-06) of the voice-guided scrollytelling
 * briefing by Gus Bavia: gusbavia/assisted-report @ 93d90e32f713d51234150fd0a1725f9531967625
 * (MIT, Copyright (c) 2026 Gus Bavia; see LICENSE-assisted-report.txt).
 *
 * renderAssistedReport(report, options) -> escaped HTML string of the whole page
 *   (index.html markup, transcript included; the charts are drawn by the mount).
 * mountAssistedReport(host, report, options) -> live page: reveals, scrubbed
 *   choreography, SVG charts, counters, shaders, guided briefing.
 * No network access, no dependencies. Provenance and deviations: SOURCE.md.
 */
import { chartSpec, initCharts } from './charts.mjs';
import { initMotion, initCounters, counterText, moveReadingPosition } from './motion.mjs';
import { mountVoice } from './voice.mjs';
import { ShaderLab } from './shaders.mjs';
import { PaperWarp } from './paper-warp.mjs';
import { readLabels, fill, figures } from './labels.mjs';

export { LABELS } from './labels.mjs';

export const SOURCE = Object.freeze({
  repository: 'gusbavia/assisted-report',
  commit: '93d90e32f713d51234150fd0a1725f9531967625',
  license: 'MIT',
  copyright: 'Copyright (c) 2026 Gus Bavia',
  paths: Object.freeze(['index.html', 'assets/tokens.css', 'assets/charts.js', 'assets/data.js', 'assets/motion.js',
    'assets/sheets.js', 'assets/shaders.js', 'assets/tour.js', 'assets/voice.js', 'assets/voice/*.json']),
});

/* index.html: hero ShaderLab options */
export const HERO_SHADER = Object.freeze({ variant: 'ember', base: '#030303', mid: '#07301b', accent: '#2BFF88', speed: 0.1, intensity: 0.62, focus: [1.22, 0.6] });

/* chapter targets the page provides (tour.js targets without '#') */
export const TARGET_IDS = Object.freeze(['top', 'chart-revenue', 'chart-margin', 'chart-segbars', 'chart-regions', 'chart-waterfall', 'chart-table', 'chart-aging', 'closing']);

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);
const num = (v) => (Number.isFinite(v) ? String(v) : '0');

/* anchors a nav link can point at: the sections, and every chapter target */
const SECTION_IDS = Object.freeze(['growth', 'margin', 'segments', 'regions', 'cashflow', 'summary', 'aging', 'transcript']);
/* sparkline of a KPI tile -> the series of `fin` it draws */
const SPARK_SERIES = Object.freeze({ 'spark-revenue': 'revenueMonthly', 'spark-ebitda': 'ebitdaMonthly', 'spark-fcf': 'fcfMonthly', 'spark-eps': 'epsTrailing' });

/* ------------------------------------------------------------- validation */
const fail = (field, why) => { throw new TypeError(`assisted-report: ${field} ${why}`); };
const given = (v) => v !== undefined && v !== null; // null is the same as leaving an optional member out
const needObj = (v, f) => { if (!v || typeof v !== 'object' || Array.isArray(v)) fail(f, 'must be an object'); };
/* forEach() and every() pass over the holes of a list ([1, , 3], new Array(12)) */
const needWhole = (v, f) => { const at = v.findIndex((x) => x === undefined); if (at >= 0) fail(`${f}[${at}]`, 'is missing'); };
const needArray = (v, f, { min = 0, max = Infinity, what = 'an array' } = {}) => { if (!Array.isArray(v) || v.length < min || v.length > max) fail(f, `must be ${what}`); needWhole(v, f); };
const needStr = (v, f) => { if (typeof v !== 'string' || !v.trim()) fail(f, 'must be a non-empty string'); };
const needText = (v, f) => { if (typeof v !== 'string') fail(f, 'must be a string'); }; // may be empty
const needNum = (v, f, atLeast = -Infinity) => { if (!Number.isFinite(v) || v < atLeast) fail(f, `must be a finite number${atLeast === 0 ? ' >= 0' : ''}`); };
/* labels of an axis, table cells and cube faces are printed as given, so a year may be a number */
const needLabel = (v, f, { empty = false } = {}) => { if (!Number.isFinite(v) && (typeof v !== 'string' || (!empty && !v.trim()))) fail(f, `must be a ${empty ? '' : 'non-empty '}string or a finite number`); };
const needLabels = (v, f) => { needArray(v, f, { min: 1, what: 'an array of one or more labels' }); v.forEach((x, i) => needLabel(x, `${f}[${i}]`)); };
const needNums = (v, f, n) => {
  if (!Array.isArray(v) || (n && v.length !== n) || !v.length || ![...v].every(Number.isFinite)) fail(f, `must be an array of ${n || 'one or more'} finite numbers`);
};
const needRich = (v, f) => {
  if (!Array.isArray(v) || !v.length) fail(f, 'must be a rich-text array');
  needWhole(v, f);
  v.forEach((x, i) => { if (typeof x !== 'string' && !(x && typeof (x.hl !== undefined ? x.hl : x.strong) === 'string')) fail(`${f}[${i}]`, 'must be a string, { hl } or { strong }'); });
};
const needFaces = (v, f, max) => {
  needArray(v, f, { min: 1, max, what: `an array of 1 to ${max} faces` });
  v.forEach((x, i) => {
    const at = `${f}[${i}]`;
    needObj(x, at); needStr(x.label, `${at}.label`); needLabel(x.value, `${at}.value`); needText(x.note, `${at}.note`);
    if (given(x.tone) && x.tone !== 'pos' && x.tone !== 'neg') fail(`${at}.tone`, "must be 'pos' or 'neg'");
  });
};
const needCues = (v, f) => {
  if (!Array.isArray(v)) fail(f, 'must be an array of { text, t0, t1 }');
  needWhole(v, f);
  v.forEach((cue, j) => { if (!cue || typeof cue.text !== 'string' || !Number.isFinite(cue.t0) || !Number.isFinite(cue.t1) || !(cue.t1 >= cue.t0) || !(cue.t0 >= 0)) fail(`${f}[${j}]`, 'must be { text, t0 >= 0, t1 >= t0 }'); });
};
const needSeconds = (v, f) => { if (!Number.isFinite(v) || !(v > 0)) fail(f, 'must be a positive number of seconds'); };

function validateFigures(F, tiles) {
  needObj(F.kpi, 'fin.kpi');
  for (const [k, d] of Object.entries(F.kpi)) {
    const f = `fin.kpi.${k}`;
    needObj(d, f); needNum(d.value, `${f}.value`);
    for (const m of ['prefix', 'suffix', 'delta']) if (given(d[m])) needText(d[m], `${f}.${m}`);
    if (given(d.decimals) && !(Number.isInteger(d.decimals) && d.decimals >= 0 && d.decimals <= 20)) fail(`${f}.decimals`, 'must be a whole number from 0 to 20');
  }
  tiles.forEach((t, i) => { if (!Object.hasOwn(F.kpi, t.key)) fail(`copy.kpis[${i}].key`, 'must name a member of fin.kpi'); });
  const drawn = new Set(tiles.map((t) => t.chart));
  for (const [chart, series] of Object.entries(SPARK_SERIES)) if (drawn.has(chart) || given(F[series])) needNums(F[series], `fin.${series}`);
  needLabels(F.quarters, 'fin.quarters'); needNums(F.revenueByQuarter, 'fin.revenueByQuarter', F.quarters.length);
  needLabels(F.years, 'fin.years'); needNums(F.marginByYear, 'fin.marginByYear', F.years.length);
  needArray(F.segments, 'fin.segments', { min: 1, what: 'a non-empty array' });
  F.segments.forEach((s, i) => {
    const f = `fin.segments[${i}]`;
    needObj(s, f); needStr(s.name, `${f}.name`); needNum(s.revenue, `${f}.revenue`, 0); needNum(s.growth, `${f}.growth`); needNum(s.margin, `${f}.margin`);
  });
  if (!Array.isArray(F.regions) || F.regions.length !== 3) fail('fin.regions', 'must hold exactly 3 regions (the donut has three slices)');
  needWhole(F.regions, 'fin.regions');
  F.regions.forEach((r, i) => { needObj(r, `fin.regions[${i}]`); needStr(r.name, `fin.regions[${i}].name`); needNum(r.share, `fin.regions[${i}].share`, 0); });
  needArray(F.waterfall, 'fin.waterfall', { min: 1, what: 'a non-empty array' });
  F.waterfall.forEach((w, i) => {
    const f = `fin.waterfall[${i}]`;
    needObj(w, f); needStr(w.name, `${f}.name`); needNum(w.value, `${f}.value`);
    if (given(w.type) && !['total', 'pos', 'neg'].includes(w.type)) fail(`${f}.type`, "must be 'total', 'pos' or 'neg'");
  });
  const A = F.aging;
  needObj(A, 'fin.aging');
  if (!Array.isArray(A.buckets) || A.buckets.length !== 5) fail('fin.aging.buckets', 'must hold exactly 5 labels (one colour per bucket)');
  needLabels(A.buckets, 'fin.aging.buckets'); needLabels(A.bands, 'fin.aging.bands');
  needArray(A.values, 'fin.aging.values', { min: A.bands.length, max: A.bands.length, what: `an array of ${A.bands.length} rows, one per band` });
  A.values.forEach((row, i) => needNums(row, `fin.aging.values[${i}]`, 5));
}

function validateCopy(C) {
  if (given(C.title)) needText(C.title, 'copy.title'); // not drawn: for the caller's <title>
  needObj(C.nav, 'copy.nav'); needStr(C.nav.wordmark, 'copy.nav.wordmark'); needText(C.nav.badge, 'copy.nav.badge');
  needArray(C.nav.links, 'copy.nav.links', { what: 'an array of [target, label]' });
  C.nav.links.forEach((l, i) => {
    const f = `copy.nav.links[${i}]`;
    if (!Array.isArray(l) || l.length !== 2) fail(f, 'must be [target, label]');
    if (!SECTION_IDS.includes(l[0]) && !TARGET_IDS.includes(l[0])) fail(`${f}[0]`, `must be one of ${[...SECTION_IDS, ...TARGET_IDS].join(', ')}`);
    needStr(l[1], `${f}[1]`);
  });
  const H = C.hero;
  needObj(H, 'copy.hero');
  for (const k of ['eyebrow', 'display', 'cta', 'voiceIdle', 'voiceLive']) needStr(H[k], `copy.hero.${k}`);
  for (const k of ['tag', 'scrollCue']) needText(H[k], `copy.hero.${k}`);
  needRich(H.lead, 'copy.hero.lead'); needFaces(H.cube, 'copy.hero.cube', 4);
  for (const k of ['growth', 'margin', 'segments', 'regions', 'cashflow', 'aging', 'closing']) {
    const f = `copy.${k}`;
    needObj(C[k], f); needStr(C[k].eyebrow, `${f}.eyebrow`); needStr(C[k].headline, `${f}.headline`); needRich(C[k].body, `${f}.body`);
    if (k === 'growth' || k === 'segments') needText(C[k].divider, `${f}.divider`);
    if (k !== 'closing') { needObj(C[k].chart, `${f}.chart`); needStr(C[k].chart.title, `${f}.chart.title`); needText(C[k].chart.unit, `${f}.chart.unit`); }
  }
  needFaces(C.closing.orbit, 'copy.closing.orbit', 6); needStr(C.closing.cta, 'copy.closing.cta');
  const T = C.summary;
  needObj(T, 'copy.summary'); needStr(T.eyebrow, 'copy.summary.eyebrow'); needStr(T.headline, 'copy.summary.headline');
  needArray(T.head, 'copy.summary.head', { min: 3, what: 'an array of 3 or more column labels' });
  T.head.forEach((h, i) => needLabel(h, `copy.summary.head[${i}]`, { empty: true }));
  needArray(T.rows, 'copy.summary.rows', { min: 1, what: 'a non-empty array of rows' });
  T.rows.forEach((r, i) => {
    const f = `copy.summary.rows[${i}]`;
    needArray(r, f, { min: T.head.length, max: T.head.length, what: `an array of ${T.head.length} cells, one per column` });
    r.forEach((c, j) => needLabel(c, `${f}[${j}]`, { empty: true }));
  });
  needArray(C.footer, 'copy.footer', { what: 'an array of strings' }); C.footer.forEach((x, i) => needText(x, `copy.footer[${i}]`));
}

function validateBriefing(B) {
  needArray(B.chapters, 'briefing.chapters', { min: 1, what: 'a non-empty array' });
  B.chapters.forEach((c, i) => {
    const f = `briefing.chapters[${i}]`;
    needObj(c, f); if (given(c.id)) needText(c.id, `${f}.id`);
    needStr(c.title, `${f}.title`); needStr(c.text, `${f}.text`); needStr(c.detail, `${f}.detail`);
    if (!TARGET_IDS.includes(c.target)) fail(`${f}.target`, `must be one of ${TARGET_IDS.join(', ')}`);
    needSeconds(c.duration, `${f}.duration`); needCues(c.cues, `${f}.cues`);
    needSeconds(c.detailDuration, `${f}.detailDuration`); needCues(c.detailCues, `${f}.detailCues`);
  });
  if (given(B.menuTitle)) needStr(B.menuTitle, 'briefing.menuTitle');
  needObj(B.lines, 'briefing.lines');
  for (const k of ['greeting', 'anything']) {
    const l = B.lines[k], f = `briefing.lines.${k}`;
    needObj(l, f); needText(l.text, `${f}.text`); needSeconds(l.duration, `${f}.duration`); needCues(l.cues, `${f}.cues`);
  }
}

/**
 * Check every member the page reads and return the report. A missing or wrong one throws a TypeError that starts with
 * "assisted-report: " and the path of the member. Optional: copy.title, chapters[].id (neither is drawn), a KPI's
 * prefix, suffix, delta and decimals, a tile's chart, a waterfall item's type, a face's tone, briefing.menuTitle, and
 * the series of a sparkline that no tile draws; null is the same as leaving them out.
 */
export function validateReport(report) {
  needObj(report, 'report');
  const { fin: F, copy: C, briefing: B } = report;
  needObj(F, 'fin'); needObj(C, 'copy'); needObj(B, 'briefing');
  needArray(C.kpis, 'copy.kpis', { min: 1, what: 'a non-empty array' });
  C.kpis.forEach((k, i) => {
    const f = `copy.kpis[${i}]`;
    needObj(k, f); needStr(k.key, `${f}.key`); needStr(k.label, `${f}.label`);
    if (given(k.chart) && !Object.hasOwn(SPARK_SERIES, k.chart)) fail(`${f}.chart`, `must be one of ${Object.keys(SPARK_SERIES).join(', ')}`);
  });
  validateFigures(F, C.kpis); validateCopy(C); validateBriefing(B);
  return report;
}

function safePrefix(p) {
  if (typeof p !== 'string' || !/^[A-Za-z][\w-]{0,40}$/.test(p)) fail('options.idPrefix', 'must start with a letter and contain only letters, digits, _ or -');
  return p;
}
const wantsRepair = (v) => { if (given(v) && typeof v !== 'boolean') fail('options.repairSource', 'must be true or false'); return v === true; };

/* ------------------------------------------------------------- rendering */
const rich = (parts) => parts.map((x) => (typeof x === 'string' ? escapeHtml(x)
  : x.hl !== undefined ? `<em class="ar-hl">${escapeHtml(x.hl)}</em>` : `<strong>${escapeHtml(x.strong)}</strong>`)).join('');
/* The source always has four tiles and four segment cards; a row of one to three is stretched to fill the page. */
const few = (items) => (items.length < 4 ? ' ar-few' : '');
/* The stylesheet has four sides for the cube and six places on the orbit, as in the source. With fewer faces they are
   spread evenly over the turn, so that no part of it is empty. */
const place = (i, n, places, radius) => (n === places ? '' : ` style="transform: rotateY(${+(360 * i / n).toFixed(2)}deg) translateZ(${radius}px)"`);
const face = (f, style) => `<div class="ar-face3d ar-${f.tone === 'neg' ? 'neg' : 'pos'}"${style}><small>${escapeHtml(f.label)}</small><b>${escapeHtml(f.value)}</b><i>${escapeHtml(f.note)}</i></div>`;

function chartPanel(id, chart, key, F, labels, { enter = 'iso', short = false } = {}) {
  const spec = chartSpec(key, F, { labels });
  return `<div class="ar-chart-panel" data-enter="${enter}" id="${id}" tabindex="0" role="group" aria-labelledby="${id}-t">
        <div class="ar-chart-title">
          <h3 id="${id}-t">${escapeHtml(chart.title)}</h3>
          <span>${escapeHtml(chart.unit)}</span>
        </div>
        <div class="ar-chart${short ? ' ar-short' : ''}" data-chart="${key}" role="img" aria-label="${escapeHtml(spec ? spec.label : chart.title)}"></div>
      </div>`;
}

function transcript(B, id, labels) {
  const items = B.chapters.map((c) => `<li><h3>${escapeHtml(c.title)}</h3><p><span class="ar-transcript-kind">${escapeHtml(labels.transcriptText)}</span> ${escapeHtml(c.text)}</p><p><span class="ar-transcript-kind">${escapeHtml(labels.transcriptDetail)}</span> ${escapeHtml(c.detail)}</p></li>`).join('');
  return `<div class="ar-transcript"><div class="ar-wrap"><details id="${id}"><summary>${escapeHtml(labels.transcript)}</summary><ol>${items}</ol></details></div></div>`;
}

/**
 * The whole page as an escaped HTML string; needs no DOM. options: idPrefix ('ar'), labels and repairSource as for the
 * mount (fitting the section words needs the mount); null is the same as no options.
 * A page that never mounts it shows the texts only where scripting is off: until then the reveals keep them hidden.
 */
export function renderAssistedReport(report, options = {}) {
  validateReport(report);
  const p = safePrefix(options?.idPrefix ?? 'ar');
  const labels = readLabels(options?.labels, fail);
  const repair = wantsRepair(options?.repairSource);
  const { billions, percent } = figures(labels);
  const { fin: F, copy: C, briefing: B } = report;
  const id = (k) => `${p}-${k}`;
  const kpis = C.kpis.map((k) => {
    const d = F.kpi[k.key];
    const dec = d.decimals ?? 1;
    return `
    <div class="ar-kpi" data-reveal="up">
      <span class="ar-kpi-label">${escapeHtml(k.label)}</span>
      <span class="ar-kpi-value" data-count="${num(d.value)}" data-prefix="${escapeHtml(d.prefix || '')}" data-suffix="${escapeHtml(d.suffix || '')}" data-decimals="${dec}">${escapeHtml(counterText(d.value, { prefix: d.prefix ?? '', suffix: d.suffix ?? '', decimals: dec }))}</span>
      <span class="ar-kpi-delta">${escapeHtml(d.delta || '')}</span>
      <div class="ar-kpi-spark"${k.chart ? ` data-chart="${k.chart}"` : ''} aria-hidden="true"></div>
    </div>`;
  }).join('');
  const maxRev = Math.max(...F.segments.map((s) => s.revenue));
  const segCards = F.segments.map((s) => `
        <div class="ar-seg-card" data-reveal="up">
          <span class="ar-seg-name">${escapeHtml(s.name)}</span>
          <span class="ar-seg-rev" data-count="${num(s.revenue)}" data-prefix="${escapeHtml(labels.currency)}" data-suffix="${escapeHtml(labels.billions)}">${escapeHtml(billions(s.revenue))}</span>
          <span class="ar-seg-meta"><span>${escapeHtml(fill(labels.cardGrowth, { value: `${s.growth < 0 ? '−' : '+'}${percent(Math.abs(s.growth).toFixed(1))}` }))}</span><b>${escapeHtml(fill(labels.cardMargin, { value: percent(s.margin.toFixed(1)) }))}</b></span>
          <span class="ar-seg-bar" aria-hidden="true"><i style="width: ${Math.round(maxRev ? s.revenue / maxRev * 100 : 0)}%"></i></span>
        </div>`).join('');
  const T = C.summary;
  const table = `<table>
          <thead>
            <tr data-reveal="fade">${T.head.map((h, i) => `<th scope="col"${i === T.head.length - 2 ? ' class="ar-fy25"' : ''}>${escapeHtml(h)}</th>`).join('')}</tr>
          </thead>
          <tbody>${T.rows.map((r) => `
            <tr data-reveal="fade">${r.map((c, i) => (i === 0 ? `<th scope="row">${escapeHtml(c)}</th>`
              : `<td${i === r.length - 2 ? ' class="ar-fy25"' : i === r.length - 1 ? ' class="ar-cagr"' : ''}>${escapeHtml(c)}</td>`)).join('')}</tr>`).join('')}
          </tbody>
        </table>`;

  return `<div class="ar-root${repair ? ' ar-repaired' : ''}" data-ar-root>
<a class="ar-skip" href="#${id('transcript')}">${escapeHtml(labels.skip)}</a>
<div class="ar-grain" aria-hidden="true"></div>
<div class="ar-cur-dot" aria-hidden="true"></div>
<div class="ar-cur-ring" aria-hidden="true"></div>

<nav class="ar-nav" aria-label="${escapeHtml(labels.sections)}">
  <a class="ar-wordmark" href="#${id('top')}">${escapeHtml(C.nav.wordmark)}<em>.</em></a>
  <div class="ar-nav-links">
    ${C.nav.links.map(([t, l]) => `<a href="#${id(escapeHtml(t))}">${escapeHtml(l)}</a>`).join('\n    ')}
  </div>
  <span class="ar-fy">${escapeHtml(C.nav.badge)}</span>
</nav>

<section class="ar-hero" id="${id('top')}" aria-labelledby="${id('top-h')}">
  <canvas class="ar-hero-canvas" aria-hidden="true"></canvas>
  <div class="ar-hero-sheet">
  <div class="ar-wrap ar-hero-inner">
    <span class="ar-eyebrow" data-reveal="fade">${escapeHtml(C.hero.eyebrow)}</span>
    <h1 class="ar-hero-display" id="${id('top-h')}" data-reveal="mask">${escapeHtml(C.hero.display)}</h1>
    <p class="ar-hero-lead" data-reveal="up">${rich(C.hero.lead)}</p>
    <div class="ar-hero-meta" data-reveal="up">
      <a class="ar-btn" href="#${id('growth')}">${escapeHtml(C.hero.cta)}</a>
      <button class="ar-btn-voice" type="button" data-voice-toggle data-label-idle="${escapeHtml(C.hero.voiceIdle)}" data-label-live="${escapeHtml(C.hero.voiceLive)}" aria-haspopup="dialog">
        <span class="ar-bv-bars" aria-hidden="true"><i></i><i></i><i></i></span>
        <span data-voice-text>${escapeHtml(C.hero.voiceIdle)}</span>
      </button>
      <span class="ar-hero-tag">${escapeHtml(C.hero.tag)}</span>
    </div>
    <div class="ar-hero-cube-stage" aria-hidden="true">
      <div class="ar-hero-cube">${C.hero.cube.map((f, i, a) => face(f, place(i, a.length, 4, a.length === 3 ? 72.17 : 0))).join('')}</div>
    </div>
  </div>
  <div class="ar-scroll-cue" aria-hidden="true">${escapeHtml(C.hero.scrollCue)}</div>
  </div>
  <div class="ar-kpis${few(C.kpis)}" data-stagger="90">${kpis}
  </div>
</section>

<div class="ar-wrap">
  <h2 class="ar-divider-word" data-parallax="0.08" aria-hidden="true">${escapeHtml(C.growth.divider)}</h2>
</div>

<section class="ar-section" id="${id('growth')}">
  <div class="ar-wrap">
    <div class="ar-section-head">
      <span class="ar-eyebrow" data-reveal="fade">${escapeHtml(C.growth.eyebrow)}</span>
      <h2 data-split>${escapeHtml(C.growth.headline)}</h2>
      <p data-reveal="up">${rich(C.growth.body)}</p>
    </div>
    ${chartPanel(id('chart-revenue'), C.growth.chart, 'revenue-area', F, labels)}
    <div class="ar-two-col" id="${id('margin')}">
      <div>
        <span class="ar-eyebrow" data-reveal="fade">${escapeHtml(C.margin.eyebrow)}</span>
        <h3 data-reveal="up">${escapeHtml(C.margin.headline)}</h3>
        <p data-reveal="up">${rich(C.margin.body)}</p>
      </div>
      ${chartPanel(id('chart-margin'), C.margin.chart, 'margin-line', F, labels, { enter: 'right', short: true })}
    </div>
  </div>
</section>

<div class="ar-seam" aria-hidden="true"></div>

<div class="ar-paper">
  <div class="ar-paper-lines" aria-hidden="true"></div>
  <div class="ar-wrap">
    <h2 class="ar-divider-word" data-parallax="0.08" aria-hidden="true">${escapeHtml(C.segments.divider)}</h2>
  </div>

  <section class="ar-section ar-sec-segments" id="${id('segments')}">
    <div class="ar-wrap">
      <div class="ar-section-head">
        <span class="ar-eyebrow" data-reveal="fade">${escapeHtml(C.segments.eyebrow)}</span>
        <h2 data-split>${escapeHtml(C.segments.headline)}</h2>
        <p data-reveal="up">${rich(C.segments.body)}</p>
      </div>
      <div class="ar-seg-grid${few(F.segments)}" data-stagger="90">${segCards}
      </div>
      ${chartPanel(id('chart-segbars'), C.segments.chart, 'segment-bars', F, labels, { short: true })}
    </div>
  </section>

  <section class="ar-section ar-sec-regions" id="${id('regions')}">
    <div class="ar-wrap">
      <div class="ar-two-col ar-flip">
        ${chartPanel(id('chart-regions'), C.regions.chart, 'region-donut', F, labels, { enter: 'left', short: true })}
        <div>
          <span class="ar-eyebrow" data-reveal="fade">${escapeHtml(C.regions.eyebrow)}</span>
          <h3 data-reveal="up">${escapeHtml(C.regions.headline)}</h3>
          <p data-reveal="up">${rich(C.regions.body)}</p>
        </div>
      </div>
    </div>
  </section>

  <section class="ar-section ar-sec-cashflow" id="${id('cashflow')}">
    <div class="ar-wrap">
      <div class="ar-section-head">
        <span class="ar-eyebrow" data-reveal="fade">${escapeHtml(C.cashflow.eyebrow)}</span>
        <h2 data-split>${escapeHtml(C.cashflow.headline)}</h2>
        <p data-reveal="up">${rich(C.cashflow.body)}</p>
      </div>
      ${chartPanel(id('chart-waterfall'), C.cashflow.chart, 'cash-waterfall', F, labels)}
    </div>
  </section>

  <section class="ar-section ar-sec-summary" id="${id('summary')}">
    <div class="ar-wrap">
      <div class="ar-section-head">
        <span class="ar-eyebrow" data-reveal="fade">${escapeHtml(T.eyebrow)}</span>
        <h2 data-split>${escapeHtml(T.headline)}</h2>
      </div>
      <div class="ar-chart-panel" data-enter="iso" id="${id('chart-table')}" tabindex="0" role="group" aria-labelledby="${id('summary-h')}">
      <span class="ar-sr-only" id="${id('summary-h')}">${escapeHtml(T.eyebrow)}</span>
      <div class="ar-fin-table" data-stagger="110">
        ${table}
      </div>
      </div>
    </div>
  </section>

  <section class="ar-section ar-sec-aging" id="${id('aging')}">
    <div class="ar-wrap">
      <div class="ar-section-head">
        <span class="ar-eyebrow" data-reveal="fade">${escapeHtml(C.aging.eyebrow)}</span>
        <h2 data-split>${escapeHtml(C.aging.headline)}</h2>
        <p data-reveal="up">${rich(C.aging.body)}</p>
      </div>
      ${chartPanel(id('chart-aging'), C.aging.chart, 'aging-heatmap', F, labels)}
    </div>
  </section>

  <section class="ar-closing" id="${id('closing')}">
    <div class="ar-wrap">
      <div class="ar-cube-stage" aria-hidden="true">
        <div class="ar-orbit">${C.closing.orbit.map((f, i, a) => face(f, place(i, a.length, 6, 310))).join('')}</div>
      </div>
      <span class="ar-eyebrow" data-reveal="fade">${escapeHtml(C.closing.eyebrow)}</span>
      <h2 data-reveal="mask">${escapeHtml(C.closing.headline)}</h2>
      <p data-reveal="up">${rich(C.closing.body)}</p>
      <a class="ar-btn" href="#${id('top')}" data-reveal="up">${escapeHtml(C.closing.cta)}</a>
    </div>
  </section>

  <footer class="ar-footer">
    <div class="ar-wrap">
      ${C.footer.map((f) => `<span>${escapeHtml(f)}</span>`).join('\n      ')}
    </div>
  </footer>
  ${transcript(B, id('transcript'), labels)}
</div>
</div>`;
}

/* ------------------------------------------------------------- mounting */
const mq = (q) => (typeof matchMedia === 'function' ? matchMedia(q).matches : false);

/**
 * Mount the live page into `host`.
 * options: idPrefix ('ar'), reducedMotion (default: the media query), shaders (true),
 * paperWarp (true), storageKey for the CC preference, fitLabels (false, as the source: at phone
 * width long region names, the heatmap's column labels and more than seven waterfall bars collide),
 * repairSource (false: the source's own flaws stay, as in the comparison with it; true: the dot and the ring wait for the
 * pointer, headlines keep their tails and accents, the large section words fit their column),
 * labels (the words, units and languages the page writes itself: LABELS holds the names and defaults).
 */
export function mountAssistedReport(host, report, options = {}) {
  if (!host || typeof host.querySelector !== 'function') fail('host', 'must be a DOM element');
  options ??= {};
  const idPrefix = options.idPrefix ?? 'ar';
  const labels = readLabels(options.labels, fail);
  const repair = wantsRepair(options.repairSource);
  host.innerHTML = renderAssistedReport(report, { idPrefix, repairSource: repair, labels });
  const root = host.querySelector('.ar-root');
  const reduce = options.reducedMotion ?? mq('(prefers-reduced-motion: reduce)');
  root.classList.toggle('ar-still', reduce); // the stylesheet's own animations stop for the option as for the system setting
  const fine = mq('(pointer: fine)');
  const { fin: F, briefing: B } = report;

  if (!reduce) root.querySelectorAll('[data-count]').forEach((el) => {
    el.textContent = counterText(0, { prefix: el.dataset.prefix, suffix: el.dataset.suffix, decimals: parseInt(el.dataset.decimals || '1', 10) });
  });

  const shaders = [];
  if (options.shaders !== false) {
    const glow = new ShaderLab(root.querySelector('.ar-hero-canvas'), HERO_SHADER);
    if (reduce) glow._reduced = true; // the class asks the system setting only: one still frame for options.reducedMotion too
    shaders.push(glow.start());
  }
  let warp = null;
  if (!reduce && options.paperWarp !== false) {
    try { warp = new PaperWarp(root.querySelector('.ar-paper-lines')).start(); } catch { warp = null; }
  }
  const charts = initCharts(root, F, { reduce, fitLabels: options.fitLabels === true, labels });
  const counters = initCounters(root, { reduce });
  const motion = initMotion(root, {
    reduce, fine, repair,
    onAnchor: (el) => {
      if (el.tagName === 'DETAILS') { el.open = true; el.querySelector('summary').focus({ preventScroll: true }); } else moveReadingPosition(el);
    },
  });
  const targets = B.chapters.map((c) => root.querySelector(`[id="${idPrefix}-${c.target}"]`));
  const voice = mountVoice(root, { chapters: B.chapters, lines: B.lines, menuTitle: B.menuTitle ?? undefined, idPrefix, reduce, targetOf: (i) => targets[i], storageKey: options.storageKey, labels });

  return {
    root,
    engine: voice.engine,
    voice,
    charts,
    motion,
    /** QA/testing hook: stop shader animation and draw one frame at time t (seconds). */
    freezeShaders(t = 0) {
      for (const s of shaders) if (s.gl) { s.stop(); s.gl.uniform1f(s.u.time, t); s.gl.drawArrays(s.gl.TRIANGLES, 0, 3); }
      if (warp) { warp.stop(); warp.draw(t); }
    },
    destroy() {
      voice.destroy(); motion.destroy(); counters.destroy(); charts.destroy();
      shaders.forEach((s) => s.destroy && s.destroy());
      if (warp) warp.destroy();
      host.innerHTML = '';
    },
  };
}
