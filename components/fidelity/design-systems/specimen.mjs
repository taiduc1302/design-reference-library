// VF-07 design-systems specimen. Renders the generated tokens (tokens.mjs) and runs the PBI Theme
// colour engine live (pbi-theme-engine.mjs). Local modules only; no network requests.
import { DESIGN_SYSTEMS } from './tokens.mjs';
import { generatePalette, paletteToCssVariables, ratio, SLOT_IDS } from './pbi-theme-engine.mjs';

const SYS = DESIGN_SYSTEMS.systems;
const PBI = SYS['pbi-theme'];
const DOCUMENTED = Object.fromEntries(PBI.inputs.map((i) => [i.role, i.value]));
const T = DESIGN_SYSTEMS.thresholds;

const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const isHex = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const short = (sha) => sha.slice(0, 7);
const where = (s) => (s.line ? `${s.path}:${s.line}` : `${s.path}#${s.pointer}`);

const state = {
  mode: 'light', aa: false, primary: DOCUMENTED.primary, secondary: DOCUMENTED.secondary, tertiary: DOCUMENTED.tertiary,
  mood: 'professional', border: '', accessibility: 'none',
};

// ------------------------------------------------------------------ shared renderers
function verdict(r, threshold) {
  const pass = r >= threshold;
  return `<span class="verdict ${pass ? 'pass' : 'fail'}">${pass ? 'Pass' : 'Fail'} <span class="vh">${esc(r.toFixed(2))}:1 vs ${threshold}:1</span></span>`;
}

function swatchList({ items, against, label }) {
  // items: [{name, css, value, status, src, author}] ; against: [{name, value}]
  const lis = items.map((t) => {
    const checks = against.map((bg) => {
      const r = ratio(t.value, bg.value);
      return `<li>on ${esc(bg.name)}: <strong>${r.toFixed(2)}:1</strong> <span class="mini">${r >= 4.5 ? 'AA text' : r >= 3 ? 'AA large/graphic' : 'below 3:1'}</span></li>`;
    }).join('');
    const author = t.author ? `<span class="author">author ${esc(t.author)}</span>` : '';
    return `<li class="swatch" data-hex="${esc(t.value)}">
      <span class="chip" style="background:${esc(t.value)}" aria-hidden="true"></span>
      <span class="sw-name"><code>${esc(t.css || t.name)}</code></span>
      <span class="sw-hex">${esc(t.value.toUpperCase())} ${author}</span>
      <span class="badge badge-${esc(t.status)}">${esc(t.status)}</span>
      ${t.src ? `<span class="sw-src">${esc(t.src)}</span>` : ''}
      <ul class="sw-contrast">${checks}</ul>
    </li>`;
  }).join('');
  return `<ul class="swatches" aria-label="${esc(label)}">${lis}</ul>`;
}

function contrastTable(rows, caption, sample = true) {
  const body = rows.map((r) => `<tr>
      <th scope="row"><code>${esc(r.fg)}</code> on <code>${esc(r.bg)}</code></th>
      ${sample ? `<td><span class="sample" style="color:${esc(r.fg_value)};background:${esc(r.bg_value)}">Aa 12.4%</span></td>` : ''}
      <td>${esc(r.fg_value.toUpperCase())} / ${esc(r.bg_value.toUpperCase())}</td>
      <td>${esc(r.kind)}</td>
      <td>${verdict(r.ratio, r.threshold)}</td>
    </tr>`).join('');
  return `<div class="table-wrap" tabindex="0" role="region" aria-label="${esc(caption)}"><table class="contrast">
    <caption>${esc(caption)}</caption>
    <thead><tr><th scope="col">Pair</th>${sample ? '<th scope="col">Sample</th>' : ''}<th scope="col">Values</th><th scope="col">Use</th><th scope="col">Result</th></tr></thead>
    <tbody>${body}</tbody></table></div>`;
}

function typeScale(tokens, family, prefix) {
  const rows = tokens.filter((t) => t.group === 'type').map((t) => `<li><span class="ts-meta"><code>${esc(t.css)}</code> ${esc(t.value)}${t.usage ? ` · ${t.usage.count} uses` : ''}</span>
      <span class="ts-sample" style="font-size:var(${esc(t.css)});font-family:${family}">Total 2024 · 1,284</span></li>`).join('');
  return `<ul class="type-scale ${prefix}">${rows}</ul>`;
}

/** Horizontal bar chart (SVG). Every bar carries a text label and value, so colour is never the only cue. */
function barChart({ title, desc, data, colors, text, muted, grid, font, gridStyle = 'solid', gridWidth = 1, gridOpacity = 1 }) {
  const W = 360; const rowH = 26; const left = 88; const right = 44; const top = 8;
  const H = top + data.length * rowH + 22;
  const max = Math.max(...data.map((d) => d.value));
  const x = (v) => left + ((W - left - right) * v) / max;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(max * f));
  const dash = gridStyle === 'dashed' ? ' stroke-dasharray="3 3"' : '';
  // colours go through style="" (presentation attributes do not accept var())
  const gridLines = ticks.map((v) => `<line x1="${x(v)}" x2="${x(v)}" y1="${top}" y2="${H - 18}" style="stroke:${grid};stroke-width:${gridWidth}px;opacity:${gridOpacity}"${dash}/>
    <text x="${x(v)}" y="${H - 6}" font-size="9" text-anchor="middle" style="fill:${muted}">${v}</text>`).join('');
  const bars = data.map((d, i) => {
    const y = top + i * rowH + 4;
    return `<text x="${left - 6}" y="${y + 12}" font-size="10" text-anchor="end" style="fill:${text}">${esc(d.label)}</text>
      <rect class="bar" x="${left}" y="${y}" width="${Math.max(1, x(d.value) - left)}" height="16" style="fill:${colors[i % colors.length]}"/>
      <text x="${x(d.value) + 4}" y="${y + 12}" font-size="10" style="fill:${text}">${d.value}</text>`;
  }).join('');
  return `<figure class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="${esc(title.id)}" aria-describedby="${esc(title.id)}-d" style="font-family:${font}">
      <title id="${esc(title.id)}">${esc(title.text)}</title><desc id="${esc(title.id)}-d">${esc(desc)}</desc>
      ${gridLines}<line x1="${left}" x2="${left}" y1="${top}" y2="${H - 18}" style="stroke:${muted};stroke-width:1px"/>${bars}</svg>
    <figcaption>${esc(title.text)}. Fictional values.</figcaption></figure>`;
}

const DATA = ['Northfield', 'Riverton', 'Lakeside', 'Hillcrest', 'Westbrook', 'Eastport', 'Southgate', 'Old Town']
  .map((label, i) => ({ label, value: [72, 64, 58, 51, 47, 39, 33, 26][i] }));

function srcLine(sys) {
  return `Source: <a href="${esc(sys.url)}/tree/${esc(sys.commit)}">${esc(sys.repository)}@${esc(short(sys.commit))}</a> · ${esc(sys.license)} · ${esc(sys.derivation)}`;
}

// ------------------------------------------------------------------ PBI Theme
function pbiPalette() {
  return generatePalette({ primary: state.primary, secondary: state.secondary, tertiary: state.tertiary, mode: state.mode, accessibility: state.accessibility });
}

function layoutSvg(tpl, pal, label) {
  // Templates come from references/layout-templates.md (only <rect> elements). Build them with DOM APIs, never innerHTML.
  const NS = 'http://www.w3.org/2000/svg';
  const W = 1280; const H = 720;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', label);
  const sub = (v) => v.replace(/\{([\w-]+)\}/g, (m, k) => {
    if (k === 'W') return String(W);
    if (k === 'H') return String(H);
    const ar = /^([WH])-(\d+)$/.exec(k);
    if (ar) return String((ar[1] === 'W' ? W : H) - Number(ar[2]));
    return pal[k] ?? m;
  });
  for (const m of tpl.matchAll(/<rect\s+([^>]*?)\/>/g)) {
    const rect = document.createElementNS(NS, 'rect');
    for (const a of m[1].matchAll(/([\w-]+)="([^"]*)"/g)) {
      const value = sub(a[2]);
      const ok = a[1] === 'fill' ? isHex(value) : /^-?[\d.]+%?$/.test(value);
      if (ok && ['x', 'y', 'width', 'height', 'fill', 'opacity'].includes(a[1])) rect.setAttribute(a[1], value);
    }
    svg.append(rect);
  }
  return svg;
}

const SHAPE_MARKUP = {
  'Divider - Vertical': '', 'Divider - Horizontal': '', 'Separator Accent': '', 'Separator Light': '', 'Accent Bar Top': '', 'Accent Bar Left': '',
  'Brand Color': '', 'Background Tertiary': '', 'Background Secondary': '', Badge: 'Badge',
};

function renderPbi() {
  const host = document.querySelector('[data-render="pbi"]');
  const { palette: pal, meta } = pbiPalette();
  const section = document.querySelector('#pbi');
  section.dataset.mode = state.mode;
  section.dataset.mood = state.mood;
  if (state.border) section.dataset.border = state.border; else delete section.dataset.border;
  for (const [k, v] of Object.entries(paletteToCssVariables(pal))) section.style.setProperty(k, v);
  const docTokens = Object.fromEntries(PBI.modes_tokens[state.mode].tokens.map((t) => [t.name, t]));
  const isDoc = state.primary === DOCUMENTED.primary && state.secondary === DOCUMENTED.secondary && state.tertiary === DOCUMENTED.tertiary && state.accessibility === 'none';
  const adjusted = new Map(meta.accessibility_adjustments.map((a) => [a.token, a.before]));
  const item = (id) => ({
    name: id, css: `--pbi-${id.replace(/_/g, '-')}`, value: pal[id], status: 'engine', author: adjusted.get(id),
    src: docTokens[id]?.sources?.[0] ? `${where(docTokens[id].sources[0])}${docTokens[id].sources[0].formula ? ` · ${docTokens[id].sources[0].formula}` : ''}` : 'choice (SOURCE.md)',
  });
  const groups = [
    ['Backgrounds (4)', ['bg1', 'bg2', 'bg3', 'white']],
    ['Text hierarchy (5)', ['text_black', 'text_primary', 'text_dark', 'text_secondary', 'text_muted']],
    ['Borders and chrome (6)', ['border_primary', 'border_subtle', 'border_light', 'border_chrome', 'border_disabled', 'shadow_color']],
    ['Accent family (5)', ['accent_50', 'accent_200', 'accent_400', 'accent_500', 'accent_700']],
    ['Disabled (2) and status (3)', ['disabled_text', 'ref_line', 'good', 'bad', 'warn']],
    ['Data colours (8) - chart palette', SLOT_IDS.filter((s) => s.startsWith('data_'))],
    ['Filter pane (4)', ['filter_bg', 'filter_text', 'filter_checkbox', 'outspace_text']],
  ];
  const against = [{ name: 'bg1', value: pal.bg1 }, { name: 'surface (white)', value: pal.white }];
  const swatchHtml = groups.map(([h, ids]) => `<h4>${esc(h)}</h4>${swatchList({ items: ids.map(item), against, label: h })}`).join('');
  const extra = [{ ...item('focus'), status: 'choice', src: 'choice: first of accent_700/accent_400 and text_primary with 3:1' },
    { ...item('on_accent'), css: '--pbi-on-accent', status: 'choice', src: 'layout-templates.md: white, or text_primary if the accent is light' }];
  const pairs = PBI.contrast.filter((r) => r.mode === 'light').map((r) => {
    const fg = pal[r.fg]; const bg = pal[r.bg];
    return { ...r, fg_value: fg, bg_value: bg, ratio: ratio(fg, bg) };
  });
  const layouts = Object.entries(PBI.layouts);
  const shapes = PBI.presets.shapes.map((p) => {
    const cls = p.name === '*' ? 'pbi-shape' : `pbi-shape ${p.class}`;
    const inner = p.name in SHAPE_MARKUP ? esc(SHAPE_MARKUP[p.name])
      : `<p class="pbi-shape__title">${esc(p.name === '*' ? 'Default shape' : p.name)}</p><p class="pbi-shape__subtitle">Subtitle text</p>`;
    const tag = p.name === 'Badge' ? 'span' : 'div';
    return `<figure class="preset preset-${esc(p.class)}"><div class="preset-stage"><${tag} class="${esc(cls)}">${inner}</${tag}></div>
      <figcaption><strong>${esc(p.name)}</strong> <code>.${esc(p.class)}</code> <span class="badge badge-${p.basis === 'doc' ? 'engine' : 'choice'}">${esc(p.basis)}</span></figcaption></figure>`;
  }).join('');
  const buttons = PBI.presets.buttons.map((p) => {
    const cls = p.name === '*' ? 'pbi-btn' : `pbi-btn ${p.class}`;
    const label = p.name === '*' ? 'Default' : p.name;
    const content = p.name === 'Icon'
      ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg><span class="vh">Icon button (trend)</span>`
      : esc(label);
    return `<li><button type="button" class="${esc(cls)}">${content}</button> <span class="btn-meta"><code>.${esc(p.class)}</code> <span class="badge badge-${p.basis === 'doc' ? 'engine' : 'choice'}">${esc(p.basis)}</span></span></li>`;
  }).join('') + '<li><button type="button" class="pbi-btn pbi-btn--brand" disabled>Disabled</button> <span class="btn-meta">disabled state (border_chrome / disabled_text)</span></li>';
  const tc = Object.entries(PBI.text_classes).filter(([, v]) => v['1280x720']).map(([n, v]) => {
    const css = `--pbi-text-${n.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    return `<li><span class="ts-meta"><code>${esc(css)}</code> ${v['1280x720']} pt (1280x720) · ${v['1920x1080']} / ${v['1440x1080']} pt</span>
      <span class="ts-sample" style="font-size:var(${esc(css)});font-family:var(--pbi-font);font-weight:var(--pbi-font-weight)">${esc(n)}</span></li>`;
  }).join('');
  host.innerHTML = `
    <p class="status-line">${isDoc ? 'Documented example inputs: values equal <code>pbi-theme.css</code>.' : 'Custom inputs: generated live by <code>pbi-theme-engine.mjs</code> (same algorithm as the build).'}
      Mode <strong>${esc(state.mode)}</strong>, mood <strong>${esc(state.mood)}</strong>${state.border ? `, borders <strong>${esc(state.border)}</strong>` : ''}, accessibility <strong>${esc(state.accessibility)}</strong>.
      ${meta.data_hue_shifts.length ? `Clash rule shifted ${meta.data_hue_shifts.map((s) => `data_${s.index + 1} by ${s.shifts * 30} deg`).join(', ')}.` : ''}
      ${meta.accessibility_adjustments.length ? `${meta.accessibility_adjustments.length} colours adjusted for accessibility (author value shown on each).` : ''}</p>
    <h3>Palette: 37 slots</h3>${swatchHtml}<h4>Specimen choices</h4>${swatchList({ items: extra, against, label: 'choices' })}
    <h3>Contrast</h3>${contrastTable(pairs, `PBI Theme, ${state.mode} mode`)}
    <h3>Type scale (textClasses, pt)</h3><ul class="type-scale">${tc}</ul>
    <h3>Surfaces and cards (mood: ${esc(state.mood)})</h3>
    <div class="pbi-canvas">
      <article class="pbi-card"><p class="k-label">Revenue</p><p class="k-value">$4.82M</p><p class="k-delta"><span aria-hidden="true">▲</span> 6.4% vs last year</p></article>
      <article class="pbi-card"><p class="k-label">Open orders</p><p class="k-value">1,284</p><p class="k-delta neg"><span aria-hidden="true">▼</span> 2.1% vs last year</p></article>
      <article class="pbi-card pbi-card--chart"><div class="legend-wrap"><ul class="legend" aria-label="Legend"><li><span class="key" style="background:var(--pbi-data-1)"></span>Data colour 1</li><li><span class="key" style="background:var(--pbi-data-2)"></span>Data colour 2</li></ul>
        ${barChart({ title: { id: 'pbi-chart', text: 'Score by district, PBI Theme data colours 1-8' }, desc: 'Eight bars, one per data colour, largest first.', data: DATA,
    colors: SLOT_IDS.filter((s) => s.startsWith('data_')).map((k) => pal[k]), text: pal.text_primary, muted: pal.text_secondary, grid: pal.border_light, font: 'inherit',
    gridStyle: PBI.moods['valueAxis.gridlineStyle'][state.mood], gridWidth: PBI.moods['valueAxis.gridlineThickness'][state.mood], gridOpacity: PBI.moods['valueAxis.gridlineShow'][state.mood] ? 1 : 0 })}</div></article>
    </div>
    <h3>Canvas background layouts (references/layout-templates.md)</h3>
    <ul class="layouts">${layouts.map(([k, l]) => `<li><figure><div class="layout-frame" data-layout="${esc(k)}"></div><figcaption>${esc(k)}: ${esc(l.title)} <span class="mini">(${esc(l.path)}:${l.line})</span></figcaption></figure></li>`).join('')}</ul>
    <h3>Shape presets (21)</h3><div class="presets">${shapes}</div>
    <h3>Action button presets (9)</h3><ul class="buttons">${buttons}</ul>`;
  for (const [k, l] of layouts) {
    host.querySelector(`.layout-frame[data-layout="${k}"]`).append(layoutSvg(l[state.mode], pal, `Layout ${k}, ${l.title}, ${state.mode} mode`));
  }
  document.querySelector('#engine-status').textContent = `Generated ${SLOT_IDS.length} colour slots for ${state.mode} mode.`;
}

// ------------------------------------------------------------------ Peaches / City
function tokenItems(sys, names, aa) {
  const by = Object.fromEntries(sys.tokens.map((t) => [t.name, t]));
  const acc = Object.fromEntries(sys.accessible_variant.map((a) => [a.name, a]));
  return names.filter((n) => by[n]).map((n) => {
    const t = by[n];
    const variant = aa && acc[n];
    return { name: n, css: t.css, value: variant ? variant.accessible_value : t.value, author: variant ? t.value : undefined,
      status: variant ? 'opt-in AA' : t.status, src: t.sources?.[0] ? `${where(t.sources[0])}${t.usage?.count ? ` · ${t.usage.count} uses` : ''}` : (t.note || '') };
  });
}

function rowsFor(sys, aa) {
  const by = Object.fromEntries(sys.tokens.map((t) => [t.name, t.value]));
  const acc = Object.fromEntries(sys.accessible_variant.map((a) => [a.name, a.accessible_value]));
  return sys.contrast.map((r) => {
    const fg = aa && acc[r.fg] ? acc[r.fg] : by[r.fg];
    const bg = aa && acc[r.bg] ? acc[r.bg] : by[r.bg];
    return { ...r, fg_value: fg, bg_value: bg, ratio: ratio(fg, bg) };
  });
}

function renderPeaches() {
  const sys = SYS.peaches;
  const host = document.querySelector('[data-render="peaches"]');
  const sec = document.querySelector('#peaches');
  sec.classList.toggle('peach-contrast-aa', state.aa);
  const v = (n) => sys.tokens.find((t) => t.name === n).value;
  const against = [{ name: 'surface', value: v('surface') }, { name: 'canvas', value: v('canvas') }];
  const groups = [['Surfaces', ['canvas', 'surface', 'surface-warm', 'surface-warm-strong']], ['Text', ['text-primary', 'text-secondary', 'text-muted', 'text-faint']],
    ['Borders', ['border', 'border-strong', 'divider']], ['Accent', ['accent', 'accent-light', 'accent-soft', 'accent-import', 'focus']],
    ['Status', ['positive', 'negative', 'negative-soft', 'warning']], ['Chart palette (theme dataColors 1-8)', [1, 2, 3, 4, 5, 6, 7, 8].map((i) => `chart-${i}`)],
    ['Power BI theme chrome', sys.tokens.filter((t) => t.group === 'theme').map((t) => t.name)]];
  const chartColors = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => `var(--peach-chart-${i})`);
  host.innerHTML = `
    <h3>Palette</h3>${groups.map(([h, n]) => `<h4>${esc(h)}</h4>${swatchList({ items: tokenItems(sys, n, state.aa), against, label: h })}`).join('')}
    <h3>Contrast</h3>${contrastTable(rowsFor(sys, state.aa), `The World of Peaches${state.aa ? ' (opt-in AA variant)' : ''}`)}
    <h3>Type scale (Jost body, Cormorant Garamond display)</h3>${typeScale(sys.tokens, 'var(--peach-font-body)', 'peach')}
    <p class="ts-display" style="font-family:var(--peach-font-display);font-size:var(--peach-text-2xl)">26.5M <span>Cormorant Garamond 700</span></p>
    <h3>Surfaces and cards</h3>
    <div class="peach-canvas">
      <article class="peach-card"><p class="p-label">GLOBAL PRODUCTION <span>· TONNES</span></p><p class="p-value">26.5M</p><p class="p-delta">+2.2% vs 2023</p></article>
      <article class="peach-card peach-card--warm"><p class="p-how">HOW TO READ</p><p class="p-copy">Share of the leading producer in the world total. Accent on warm overlay: see observation N1.</p></article>
      <article class="peach-card peach-card--chart">${barChart({ title: { id: 'peach-chart', text: 'Score by district, Peaches chart palette' }, desc: 'Eight bars coloured with theme dataColors 1-8; colours 3 and 7 are identical in the source.', data: DATA,
    colors: chartColors, text: 'var(--peach-text-primary)', muted: 'var(--peach-text-secondary)', grid: 'var(--peach-divider)', font: 'var(--peach-font-body)' })}</article>
    </div>`;
}

function renderCity() {
  const sys = SYS.city;
  const host = document.querySelector('[data-render="city"]');
  const sec = document.querySelector('#city');
  sec.classList.toggle('city-contrast-aa', state.aa);
  const v = (n) => sys.tokens.find((t) => t.name === n).value;
  const light = [{ name: 'surface', value: v('surface') }, { name: 'canvas', value: v('canvas') }];
  const dark = [{ name: 'nav-bg', value: v('nav-bg') }, { name: 'nav-bg-raised', value: v('nav-bg-raised') }];
  const groups = [['Surfaces', ['canvas', 'frame', 'surface', 'surface-tint'], light], ['Borders', ['border-card', 'divider', 'border', 'separator'], light],
    ['Text', ['heading', 'text-primary', 'text-strong', 'text-secondary', 'text-context', 'text-muted'], light],
    ['Accent and status', ['accent', 'accent-strong', 'accent-soft', 'positive', 'positive-strong', 'negative', 'negative-strong', 'negative-soft', 'warning', 'focus'], light],
    ['Chart', ['chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-5', 'chart-6', 'chart-line', 'chart-benchmark', 'chart-inactive', 'gridline', 'axis-label'], light],
    ['Dark navigation and panels', ['nav-bg', 'nav-bg-raised', 'nav-bg-deep', 'nav-backdrop', 'nav-text', 'nav-text-secondary', 'nav-text-muted', 'nav-text-label', 'nav-divider', 'nav-accent', 'nav-negative', 'nav-warning', 'nav-focus'], dark]];
  const highlight = DATA.map((d, i) => (i === 2 ? 'var(--city-accent)' : 'var(--city-chart-inactive)'));
  host.innerHTML = `
    <h3>Palette</h3>${groups.map(([h, n, a]) => `<h4>${esc(h)}</h4>${swatchList({ items: tokenItems(sys, n, state.aa), against: a, label: h })}`).join('')}
    <h3>Contrast</h3>${contrastTable(rowsFor(sys, state.aa), `City Sustainability Scorecard${state.aa ? ' (opt-in AA variant)' : ''}`)}
    <h3>Type scale (Segoe UI, system-ui fallback)</h3>${typeScale(sys.tokens, 'var(--city-font)', 'city')}
    <h3>Surfaces, cards and navigation</h3>
    <div class="city-shell">
      <nav class="city-nav" aria-label="City sample navigation">
        <p class="cn-title">Choose a Page</p>
        <ul><li><a href="#city" aria-current="page">Executive Summary</a></li><li><a href="#city-h">Performance</a></li><li><a href="#city-h">Ranking</a></li></ul>
        <p class="cn-copy">Panel text on the navy gradient. <span class="cn-up">+1.9 pts</span> <span class="cn-down">-0.4 pts</span></p>
      </nav>
      <div class="city-canvas">
        <header class="city-header"><p class="ch-title">Executive Summary</p><p class="ch-context"><span>City:</span> <strong>Northfield</strong> <span class="sep" aria-hidden="true">•</span> <span>Metric:</span> <strong class="acc">Livability Index</strong></p></header>
        <div class="city-cards">
          <article class="city-card"><p class="cc-value">59.8</p><p class="cc-label">Avg Livability Score</p>
            <dl class="cc-rows"><div><dt>All cities avg</dt><dd>57.9</dd></div><div><dt>Gap</dt><dd class="acc">+1.9</dd></div></dl></article>
          <article class="city-card"><p class="cc-value">34.49</p><p class="cc-label">Weakest dimension</p>
            <dl class="cc-rows"><div><dt>Gap vs avg</dt><dd class="neg">-4.5 vs avg</dd></div><div><dt>Trend</dt><dd class="pos">improving</dd></div></dl></article>
          <article class="city-card city-card--chart">${barChart({ title: { id: 'city-chart', text: 'Score by city, selected city highlighted (source pattern)' }, desc: 'Lakeside is highlighted in the accent blue; other cities use the inactive grey, as in the Bar-Chart-Color measures.', data: DATA,
    colors: highlight, text: 'var(--city-text-primary)', muted: 'var(--city-text-secondary)', grid: 'var(--city-gridline)', font: 'var(--city-font)' })}</article>
        </div>
      </div>
    </div>`;
}

// ------------------------------------------------------------------ wiring
function renderAll() {
  renderPbi();
  renderPeaches();
  renderCity();
}

function init() {
  for (const el of document.querySelectorAll('[data-src]')) el.innerHTML = srcLine(SYS[el.dataset.src]);
  const form = document.querySelector('#engine');
  form.addEventListener('input', () => {
    const f = new FormData(form);
    Object.assign(state, { primary: f.get('primary'), secondary: f.get('secondary'), tertiary: f.get('tertiary'), mood: f.get('mood'), border: f.get('border'), accessibility: f.get('accessibility') });
    renderPbi();
  });
  form.addEventListener('submit', (e) => e.preventDefault());
  document.querySelector('#engine-reset').addEventListener('click', () => {
    form.reset();
    Object.assign(state, { ...DOCUMENTED, mood: 'professional', border: '', accessibility: 'none' });
    renderPbi();
  });
  const modeBtn = document.querySelector('#mode-toggle');
  modeBtn.addEventListener('click', () => {
    state.mode = state.mode === 'light' ? 'dark' : 'light';
    modeBtn.setAttribute('aria-pressed', String(state.mode === 'dark'));
    document.documentElement.dataset.theme = state.mode;
    document.querySelector('#mode-note').textContent = `${state.mode === 'dark' ? 'Dark' : 'Light'} mode. Dark applies to the PBI Theme section and this page; Peaches and City have no dark source theme.`;
    renderPbi();
  });
  const aaBtn = document.querySelector('#aa-toggle');
  aaBtn.addEventListener('click', () => {
    state.aa = !state.aa;
    aaBtn.setAttribute('aria-pressed', String(state.aa));
    renderPeaches();
    renderCity();
  });
  renderAll();
  document.body.dataset.ready = '1';
}

init();
