/**
 * Assisted Report - source adaptation (VF-06) of the voice-guided scrollytelling
 * briefing by Gus Bavia: gusbavia/assisted-report @ 93d90e32f713d51234150fd0a1725f9531967625
 * (MIT, Copyright (c) 2026 Gus Bavia; see LICENSE-assisted-report.txt).
 *
 * renderAssistedReport(report, options) -> escaped HTML string of the whole page
 *   (index.html markup; readable without JavaScript, transcript included).
 * mountAssistedReport(host, report, options) -> live page: reveals, scrubbed
 *   choreography, SVG charts, counters, shaders, guided briefing.
 * No network access, no dependencies. Provenance and deviations: SOURCE.md.
 */
import { chartSpec, initCharts } from './charts.mjs';
import { initMotion, initCounters, counterText, moveReadingPosition } from './motion.mjs';
import { mountVoice } from './voice.mjs';
import { ShaderLab } from './shaders.mjs';
import { PaperWarp } from './paper-warp.mjs';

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

/* ------------------------------------------------------------- validation */
const fail = (field, why) => { throw new TypeError(`assisted-report: ${field} ${why}`); };
const needStr = (v, f) => { if (typeof v !== 'string' || !v.trim()) fail(f, 'must be a non-empty string'); };
const needNums = (v, f, n) => {
  if (!Array.isArray(v) || (n && v.length !== n) || !v.length || !v.every(Number.isFinite)) fail(f, `must be an array of ${n || 'one or more'} finite numbers`);
};
const needRich = (v, f) => {
  if (!Array.isArray(v) || !v.length) fail(f, 'must be a rich-text array');
  v.forEach((x, i) => { if (typeof x !== 'string' && !(x && (typeof x.hl === 'string' || typeof x.strong === 'string'))) fail(`${f}[${i}]`, 'must be a string, { hl } or { strong }'); });
};

export function validateReport(report) {
  if (!report || typeof report !== 'object') fail('report', 'must be an object');
  const { fin: F, copy: C, briefing: B } = report;
  if (!F || !C || !B) fail('report', 'needs fin, copy and briefing');
  for (const k of ['revenue', 'ebitda', 'freeCashFlow', 'eps']) {
    if (!F.kpi || !F.kpi[k] || !Number.isFinite(F.kpi[k].value)) fail(`fin.kpi.${k}.value`, 'must be a finite number');
  }
  needNums(F.revenueMonthly, 'fin.revenueMonthly'); needNums(F.ebitdaMonthly, 'fin.ebitdaMonthly');
  needNums(F.fcfMonthly, 'fin.fcfMonthly'); needNums(F.epsTrailing, 'fin.epsTrailing');
  needNums(F.revenueByQuarter, 'fin.revenueByQuarter', F.quarters && F.quarters.length);
  needNums(F.marginByYear, 'fin.marginByYear', F.years && F.years.length);
  if (!Array.isArray(F.segments) || !F.segments.length) fail('fin.segments', 'must be a non-empty array');
  F.segments.forEach((s, i) => { needStr(s.name, `fin.segments[${i}].name`); ['revenue', 'growth', 'margin'].forEach((k) => { if (!Number.isFinite(s[k])) fail(`fin.segments[${i}].${k}`, 'must be a finite number'); }); });
  if (!Array.isArray(F.regions) || F.regions.length !== 3) fail('fin.regions', 'must hold exactly 3 regions (the donut has three slices)');
  F.regions.forEach((r, i) => { needStr(r.name, `fin.regions[${i}].name`); if (!(r.share >= 0)) fail(`fin.regions[${i}].share`, 'must be a number >= 0'); });
  if (!Array.isArray(F.waterfall) || !F.waterfall.length) fail('fin.waterfall', 'must be a non-empty array');
  F.waterfall.forEach((w, i) => { needStr(w.name, `fin.waterfall[${i}].name`); if (!Number.isFinite(w.value)) fail(`fin.waterfall[${i}].value`, 'must be a finite number'); });
  const A = F.aging;
  if (!A || !Array.isArray(A.buckets) || A.buckets.length !== 5 || !Array.isArray(A.bands) || !A.bands.length) fail('fin.aging', 'needs 5 buckets and at least one band');
  A.values.forEach((row, i) => needNums(row, `fin.aging.values[${i}]`, A.buckets.length));
  needStr(C.title, 'copy.title');
  needRich(C.hero.lead, 'copy.hero.lead');
  for (const k of ['growth', 'margin', 'segments', 'regions', 'cashflow', 'aging', 'closing']) needRich(C[k].body, `copy.${k}.body`);
  if (!Array.isArray(B.chapters) || !B.chapters.length) fail('briefing.chapters', 'must be a non-empty array');
  B.chapters.forEach((c, i) => {
    const f = `briefing.chapters[${i}]`;
    needStr(c.id, `${f}.id`); needStr(c.title, `${f}.title`); needStr(c.text, `${f}.text`); needStr(c.detail, `${f}.detail`);
    if (!TARGET_IDS.includes(c.target)) fail(`${f}.target`, `must be one of ${TARGET_IDS.join(', ')}`);
    for (const [d, q] of [['duration', 'cues'], ['detailDuration', 'detailCues']]) {
      if (!(c[d] > 0)) fail(`${f}.${d}`, 'must be a positive number of seconds');
      if (!Array.isArray(c[q])) fail(`${f}.${q}`, 'must be an array of { text, t0, t1 }');
      c[q].forEach((cue, j) => { if (typeof cue.text !== 'string' || !(cue.t1 >= cue.t0) || !(cue.t0 >= 0)) fail(`${f}.${q}[${j}]`, 'must be { text, t0 >= 0, t1 >= t0 }'); });
    }
  });
  for (const k of ['greeting', 'anything']) {
    const l = B.lines && B.lines[k];
    if (!l || typeof l.text !== 'string' || !(l.duration > 0) || !Array.isArray(l.cues)) fail(`briefing.lines.${k}`, 'must be { text, duration, cues }');
  }
  return report;
}

function safePrefix(p) {
  if (typeof p !== 'string' || !/^[A-Za-z][\w-]{0,40}$/.test(p)) fail('options.idPrefix', 'must start with a letter and contain only letters, digits, _ or -');
  return p;
}

/* ------------------------------------------------------------- rendering */
const rich = (parts) => parts.map((x) => (typeof x === 'string' ? escapeHtml(x)
  : x.hl !== undefined ? `<em class="ar-hl">${escapeHtml(x.hl)}</em>` : `<strong>${escapeHtml(x.strong)}</strong>`)).join('');
const face = (f) => `<div class="ar-face3d ar-${f.tone === 'neg' ? 'neg' : 'pos'}"><small>${escapeHtml(f.label)}</small><b>${escapeHtml(f.value)}</b><i>${escapeHtml(f.note)}</i></div>`;

function chartPanel(id, chart, key, F, { enter = 'iso', short = false } = {}) {
  const spec = chartSpec(key, F);
  return `<div class="ar-chart-panel" data-enter="${enter}" id="${id}" tabindex="0" role="group" aria-labelledby="${id}-t">
        <div class="ar-chart-title">
          <h3 id="${id}-t">${escapeHtml(chart.title)}</h3>
          <span>${escapeHtml(chart.unit)}</span>
        </div>
        <div class="ar-chart${short ? ' ar-short' : ''}" data-chart="${key}" role="img" aria-label="${escapeHtml(spec ? spec.label : chart.title)}"></div>
      </div>`;
}

function transcript(B, id) {
  const items = B.chapters.map((c) => `<li><h3>${escapeHtml(c.title)}</h3><p><span class="ar-transcript-kind">Briefing</span> ${escapeHtml(c.text)}</p><p><span class="ar-transcript-kind">In detail</span> ${escapeHtml(c.detail)}</p></li>`).join('');
  return `<div class="ar-transcript"><div class="ar-wrap"><details id="${id}"><summary>Briefing transcript</summary><ol>${items}</ol></details></div></div>`;
}

export function renderAssistedReport(report, { idPrefix = 'ar' } = {}) {
  validateReport(report);
  const p = safePrefix(idPrefix);
  const { fin: F, copy: C, briefing: B } = report;
  const id = (k) => `${p}-${k}`;
  const kpis = C.kpis.map((k) => {
    const d = F.kpi[k.key];
    const dec = Number.isInteger(d.decimals) ? d.decimals : 1;
    return `
    <div class="ar-kpi" data-reveal="up">
      <span class="ar-kpi-label">${escapeHtml(k.label)}</span>
      <span class="ar-kpi-value" data-count="${num(d.value)}" data-prefix="${escapeHtml(d.prefix || '')}" data-suffix="${escapeHtml(d.suffix || '')}" data-decimals="${dec}">${escapeHtml(counterText(d.value, { prefix: d.prefix, suffix: d.suffix, decimals: dec }))}</span>
      <span class="ar-kpi-delta">${escapeHtml(d.delta || '')}</span>
      <div class="ar-kpi-spark" data-chart="${escapeHtml(k.chart)}" aria-hidden="true"></div>
    </div>`;
  }).join('');
  const maxRev = Math.max(...F.segments.map((s) => s.revenue));
  const segCards = F.segments.map((s) => `
        <div class="ar-seg-card" data-reveal="up">
          <span class="ar-seg-name">${escapeHtml(s.name)}</span>
          <span class="ar-seg-rev" data-count="${num(s.revenue)}" data-prefix="$" data-suffix="B">${escapeHtml(counterText(s.revenue, { prefix: '$', suffix: 'B' }))}</span>
          <span class="ar-seg-meta"><span>${s.growth < 0 ? '−' : '+'}${escapeHtml(Math.abs(s.growth).toFixed(1))}% YoY</span><b>${escapeHtml(s.margin.toFixed(1))}% margin</b></span>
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

  return `<div class="ar-root" data-ar-root>
<a class="ar-skip" href="#${id('transcript')}">Skip to the briefing transcript</a>
<div class="ar-grain" aria-hidden="true"></div>
<div class="ar-cur-dot" aria-hidden="true"></div>
<div class="ar-cur-ring" aria-hidden="true"></div>

<nav class="ar-nav" aria-label="Report sections">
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
      <div class="ar-hero-cube">${C.hero.cube.map(face).join('')}</div>
    </div>
  </div>
  <div class="ar-scroll-cue" aria-hidden="true">${escapeHtml(C.hero.scrollCue)}</div>
  </div>
  <div class="ar-kpis" data-stagger="90">${kpis}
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
    ${chartPanel(id('chart-revenue'), C.growth.chart, 'revenue-area', F)}
    <div class="ar-two-col" id="${id('margin')}">
      <div>
        <span class="ar-eyebrow" data-reveal="fade">${escapeHtml(C.margin.eyebrow)}</span>
        <h3 data-reveal="up">${escapeHtml(C.margin.headline)}</h3>
        <p data-reveal="up">${rich(C.margin.body)}</p>
      </div>
      ${chartPanel(id('chart-margin'), C.margin.chart, 'margin-line', F, { enter: 'right', short: true })}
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
      <div class="ar-seg-grid" data-stagger="90">${segCards}
      </div>
      ${chartPanel(id('chart-segbars'), C.segments.chart, 'segment-bars', F, { short: true })}
    </div>
  </section>

  <section class="ar-section ar-sec-regions" id="${id('regions')}">
    <div class="ar-wrap">
      <div class="ar-two-col ar-flip">
        ${chartPanel(id('chart-regions'), C.regions.chart, 'region-donut', F, { enter: 'left', short: true })}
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
      ${chartPanel(id('chart-waterfall'), C.cashflow.chart, 'cash-waterfall', F)}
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
      ${chartPanel(id('chart-aging'), C.aging.chart, 'aging-heatmap', F)}
    </div>
  </section>

  <section class="ar-closing" id="${id('closing')}">
    <div class="ar-wrap">
      <div class="ar-cube-stage" aria-hidden="true">
        <div class="ar-orbit">${C.closing.orbit.map(face).join('')}</div>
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
  ${transcript(B, id('transcript'))}
</div>
</div>`;
}

/* ------------------------------------------------------------- mounting */
const mq = (q) => (typeof matchMedia === 'function' ? matchMedia(q).matches : false);

/**
 * Mount the live page into `host`.
 * options: idPrefix ('ar'), reducedMotion (default: the media query), shaders (true),
 * paperWarp (true), storageKey for the CC preference.
 */
export function mountAssistedReport(host, report, options = {}) {
  if (!host || typeof host.querySelector !== 'function') fail('host', 'must be a DOM element');
  const idPrefix = options.idPrefix ?? 'ar';
  host.innerHTML = renderAssistedReport(report, { idPrefix });
  const root = host.querySelector('.ar-root');
  const reduce = options.reducedMotion ?? mq('(prefers-reduced-motion: reduce)');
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
  const charts = initCharts(root, F, { reduce });
  const counters = initCounters(root, { reduce });
  const motion = initMotion(root, {
    reduce, fine,
    onAnchor: (el) => {
      if (el.tagName === 'DETAILS') { el.open = true; el.querySelector('summary').focus({ preventScroll: true }); } else moveReadingPosition(el);
    },
  });
  const targets = B.chapters.map((c) => root.querySelector(`[id="${idPrefix}-${c.target}"]`));
  const voice = mountVoice(root, { chapters: B.chapters, lines: B.lines, idPrefix, reduce, targetOf: (i) => targets[i], storageKey: options.storageKey });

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
