// The World of Peaches - page frame and native Power BI visuals rebuilt from the report configuration (VF-05).
// Source: gusbavia/the-world-of-peaches@0692068e53acf75550c0290824f0fc0aa6090a8a (MIT, Copyright (c) 2026 Gus Bavia).
// Frame: the page backgrounds src/StaticResources/RegisteredResources/Page_*.png (2560 x 1440 wireframes) are NOT
//   vendored; their geometry was measured (rectangles, radii, colours, text boxes) and is redrawn here (SOURCE.md D3).
// Native visuals: src/Report/sections/*/visualContainers/*/config.json + the theme's visualStyles
//   (Peach.Theme*.json: slicer, advancedSlicerVisual "*" preset, pageNavigator "*" preset, image "How to Read").
import { esc } from './peaches-measures.mjs';
import { EMBLEM, NAV_ICONS, CALENDAR_ICON, PIN_ICON, SIDEBAR_GRADIENT } from './peaches-art.mjs';
import { CONTINENTS } from './peaches-data.mjs';

export const PAGES = Object.freeze(['Welcome', 'Overview', 'Production', 'Trade', 'Tabular View']);
/**
 * Layout entries shared by the four report pages: { key: [x, y, w, h, z, container folder] } -> abs boxes.
 * With five items ([x, y, w, h, folder]) z is read from the folder prefix (equal to z for most containers).
 */
export function sharedLayout(entries) {
  const out = {};
  for (const [key, e] of Object.entries(entries)) {
    const [x, y, w, h] = e;
    const src = e[e.length - 1];
    out[key] = { x, y, w, h, z: e.length === 6 ? e[4] : Number(src.slice(0, 5)), src };
  }
  return out;
}
export const PAGE_HEADERS = Object.freeze({
  Overview: ['The World of Peaches', 'Production · Trade · Global Insights'],
  Production: ['Who Grows', 'Volume · Area · Yield by Country'],
  Trade: ['Who Trades', 'Export · Import · Trade Balance'],
  'Tabular View': ['Tabular View', 'Production · Trade · Build your own view'],
});
// Panel frames painted in each page background (MEASURED, canvas px; radius 12).
const PANELS = {
  Overview: [[272, 141, 394, 210, '#FFFFFF'], [682, 141, 178, 210, '#FFFFFF'], [876, 141, 178, 210, '#FFFFFF'], [1070, 141, 178, 210, '#FFFFFF'],
    [272, 375, 588, 313, '#FFFFFF'], [876, 375, 372, 313, '#3D2F28']],
  Production: [[272, 352, 580, 336, '#FFFFFF']],
  Trade: [[272, 141, 282, 547, '#FFFFFF'], [570, 141, 469, 280, '#FFFFFF'], [570, 437, 226.5, 251, '#F7F7F6'], [812.5, 437, 226.5, 251, '#F7F7F6']],
  'Tabular View': [],
};

/** Page background (everything the raster wireframe paints), 1280 x 720. */
export function frameSvg(page, { credit: creditOption, idPrefix = 'wopd' } = {}) {
  const credit = creditOption ?? ['Design by Gus Bavia', 'the-world-of-peaches · MIT']; // null like undefined
  // 000_Welcome has no background image, only the page colour #F5F5F4
  if (page === 'Welcome') return "<svg class='wopd__frame' viewBox='0 0 1280 720' width='1280' height='720' aria-hidden='true' focusable='false'><rect width='1280' height='720' fill='#F5F5F4'/></svg>";
  const g = SIDEBAR_GRADIENT;
  const [title, subtitle] = PAGE_HEADERS[page] ?? ['', ''];
  const navY = { Welcome: 152, Overview: 193, Production: 234, Trade: 275, 'Tabular View': 316 };
  const nav = PAGES.map((p) => {
    const y = navY[p];
    const on = p === page;
    const color = on ? '#FFFFFF' : p === 'Welcome' ? '#8C7B6B' : '#A09080';
    return (on ? `<rect x='12' y='${y - 19}' width='216' height='39' rx='10' fill='#C96A3A'/>` : '') +
      `<g transform='translate(28 ${y - 9})' color='${color}'>${NAV_ICONS[p]}</g>` +
      `<text x='58' y='${y + 4.6}' font-family='Jost, system-ui, sans-serif' font-size='13' font-weight='${on ? 500 : 400}' fill='${color}'>${esc(p)}</text>`;
  }).join('');
  const panels = (PANELS[page] ?? []).map(([x, y, w, h, f]) => `<rect x='${x}' y='${y}' width='${w}' height='${h}' rx='12' fill='${f}'/>`).join('');
  const header = page === 'Welcome' ? '' :
    `<text x='272' y='60.4' font-family='"Cormorant Garamond", Georgia, serif' font-size='32' font-weight='700' fill='#3D2F28'>${esc(title)}</text>` +
    `<text x='272.4' y='84.6' font-family='Jost, system-ui, sans-serif' font-size='12.9' font-weight='400' fill='#6B5D52'>${esc(subtitle)}</text>` +
    `<g transform='translate(956 38)' color='#3D2F28'>${CALENDAR_ICON}</g><text x='973' y='48.6' font-family='Jost, system-ui, sans-serif' font-size='11.4' font-weight='400' fill='#3D2F28'>Year</text>` +
    `<g transform='translate(1088 38)' color='#3D2F28'>${PIN_ICON}</g><text x='1105' y='48.6' font-family='Jost, system-ui, sans-serif' font-size='11.4' font-weight='400' fill='#3D2F28'>Region</text>` +
    `<rect x='272' y='114' width='976' height='3' rx='1.5' fill='url(#${idPrefix}-rule)'/>`;
  return `<svg class='wopd__frame' viewBox='0 0 1280 720' width='1280' height='720' aria-hidden='true' focusable='false'>
<defs>
<linearGradient id='${idPrefix}-side' gradientUnits='userSpaceOnUse' x1='${g.x1}' y1='${g.y1}' x2='${g.x2}' y2='${g.y2}'>${g.stops.map(([o, c]) => `<stop offset='${o}' stop-color='${c}'/>`).join('')}</linearGradient>
<linearGradient id='${idPrefix}-rule' x1='0' y1='0' x2='1' y2='0'><stop offset='0' stop-color='#F2BFA0'/><stop offset='0.5' stop-color='#E99671'/><stop offset='1' stop-color='#C96A3A'/></linearGradient>
</defs>
<rect width='1280' height='720' fill='#F5F5F4'/>
<rect x='1' y='1' width='239' height='718' fill='url(#${idPrefix}-side)'/>
${EMBLEM}
${nav}
<text x='119' y='654.2' text-anchor='middle' font-family='Jost, system-ui, sans-serif' font-size='10.6' font-weight='400' letter-spacing='1.6' fill='#6B5D52'>${esc(credit[0] ?? '')}</text>
<text x='119' y='670' text-anchor='middle' font-family='Jost, system-ui, sans-serif' font-size='10.2' font-weight='300' fill='#C96A3A'>${esc(credit[1] ?? '')}</text>
${header}
${panels}
<rect x='0.5' y='0.5' width='1279' height='719' fill='none' stroke='#E8E0D6'/>
</svg>`;
}

// ---------------------------------------------------------------- page navigator (text hidden, shapes only)
/** pageNavigator: 5 rows, text.show false, fill transparent except hover #D1CAC4 at 80 % transparency, roundEdge 10. */
export function renderPageNavigator(page) {
  return `<nav class='wopd-nav' aria-label='Report pages'><ul>${PAGES.map((p) => `<li><button type='button' class='wopd-nav__item' data-page='${esc(p)}'${p === page ? " aria-current='page'" : ''}><span class='wopd-sr'>${esc(p)}</span></button></li>`).join('')}</ul></nav>`;
}

// ---------------------------------------------------------------- slicers (dropdown mode, theme "slicer" style)
const CHEVRON = "<svg class='wopd-dd__chev' viewBox='0 0 16 16' width='13' height='13' aria-hidden='true' focusable='false'><polyline points='2.5 5.5 8 11 13.5 5.5' fill='none' stroke='currentColor' stroke-width='1.1' stroke-linejoin='round'/></svg>";

/**
 * Dropdown slicer. options: [{ value, label, level? }]; `value` null = all. Popup is a listbox (keyboard: Enter/Space
 * opens, arrows move, Enter selects, Esc closes) - the slicer's own popup, restyled minimally. `selectedLabel` is shown
 * when the selected value is none of the options (a year without rows, an unknown country).
 */
export function renderDropdownSlicer({ id, label, options, selected, field, selectedLabel }) {
  const current = options.find((o) => o.value === selected) ?? (selectedLabel != null ? { label: selectedLabel } : options[0]);
  return `<div class='wopd-dd' data-field='${esc(field)}'>
<button type='button' class='wopd-dd__btn' id='${esc(id)}-btn' aria-haspopup='listbox' aria-expanded='false' aria-controls='${esc(id)}-list' aria-label='${esc(label)}: ${esc(current.label)}'><span class='wopd-dd__val'>${esc(current.label)}</span>${CHEVRON}</button>
<ul class='wopd-dd__list' id='${esc(id)}-list' role='listbox' aria-label='${esc(label)}' tabindex='-1' hidden>${options.map((o, i) => `<li role='option' id='${esc(id)}-o${i}' class='wopd-dd__opt' data-level='${o.level ?? 0}' data-value='${esc(o.value ?? '')}' aria-selected='${o.value === selected}'>${esc(o.label)}</li>`).join('')}</ul>
</div>`;
}
export const yearOptions = (years) => [...years].sort((a, b) => b - a).map((y) => ({ value: y, label: String(y) }));
export function regionOptions(model) {
  const out = [{ value: null, label: 'All' }];
  for (const c of CONTINENTS) {
    const names = model.countries.filter((x) => x.continent === c).map((x) => x.name).sort((a, b) => a.localeCompare(b));
    if (!names.length) continue;
    out.push({ value: `c:${c}`, label: c, level: 0 });
    for (const n of names) out.push({ value: `n:${n}`, label: n, level: 1 });
  }
  return out;
}

// ---------------------------------------------------------------- advanced slicer, theme "*" preset (Table style)
/**
 * advancedSlicerVisual: layout Table, 1 row, single select, value Segoe UI 8 pt #646464 (selected bold #202020),
 * fill #fcfcfc / hover #f9f9f9 / selected #f0f0f0, lines and border #d9d9d9, rounded 6.
 */
export function renderButtonSlicer({ label, items, selected, field, compact = false }) {
  return `<div class='wopd-bs${compact ? ' wopd-bs--icons' : ''}' role='radiogroup' aria-label='${esc(label)}' data-field='${esc(field)}'>${items.map((it) => {
    const on = it.value === selected;
    return `<button type='button' role='radio' class='wopd-bs__cell' data-value='${esc(it.value)}' aria-checked='${on}' tabindex='${on ? 0 : -1}'${it.aria ? ` aria-label='${esc(it.aria)}'` : ''}>${esc(it.label)}</button>`;
  }).join('')}</div>`;
}

// ---------------------------------------------------------------- "How to read" image button (stylePreset 'How to Read')
const BOOK = "<g transform='translate(16,14)' fill='none' stroke='#E8906A' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'><path d='M1 1.5h4a3 3 0 0 1 3 3v10.5a2.25 2.25 0 0 0-2.25-2.25H1z'/><path d='M17 1.5h-4a3 3 0 0 0-3 3v10.5a2.25 2.25 0 0 1 2.25-2.25H17z'/></g>";
const howSvg = (fill, sub) => `<svg viewBox='0 0 220 48' width='220' height='48' aria-hidden='true' focusable='false'><rect x='0' y='0' width='220' height='48' rx='10' fill='${fill}'/>${BOOK}<text x='44' y='20' font-family='Jost,sans-serif' font-size='11' font-weight='500' fill='#FAF6F0'>How to read</text><text x='44' y='34' font-family='Jost,sans-serif' font-size='9' font-weight='300' fill='${sub}'>Learn how to use this report</text><g transform='translate(200,18)'><polyline points='0,0 5,5 0,10' fill='none' stroke='${sub}' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/></g></svg>`;
/** Image visual, imageScalingType Normal (natural size, centred); default / hover images from the theme preset. */
export function renderHowToRead() {
  return `<button type='button' class='wopd-howto' data-action='tutorial' aria-label='How to read: learn how to use this report'><span class='wopd-howto__img wopd-howto__img--default'>${howSvg('#3D2F28', '#C9B8A8')}</span><span class='wopd-howto__img wopd-howto__img--hover'>${howSvg('#4A3830', '#D5CEC7')}</span></button>`;
}

// ---------------------------------------------------------------- shape map placeholder (SOURCE.md D2)
const CONTINENT_BLOCKS = {
  // tile-grid placement per continent (columns x rows in tile units) - an abstract layout, not geography
  Americas: { col: 0, row: 1, cols: 4 },
  Europe: { col: 5, row: 0, cols: 5 },
  Africa: { col: 5, row: 5, cols: 4 },
  Asia: { col: 10, row: 1, cols: 6 },
  Oceania: { col: 13, row: 6, cols: 3 },
};
function mix(a, b, t) {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
/**
 * Hex tile map standing in for the shapeMap visual: one tile per country of the filter context, grouped by
 * continent, filled with the visual's linearGradient3 (min / mid / max, nulls as zero) on the measure value.
 */
export function renderTileMap(values, { min = '#695C50', mid = '#EDA688', max = '#C96A3A', border = 'rgba(255,255,255,0.55)', width = 359, height = 186, label = 'Map' } = {}) {
  const nums = values.map((v) => v.value ?? 0);
  const lo = Math.min(0, ...nums); const hi = Math.max(...nums, 1e-9); const md = (lo + hi) / 2;
  const colour = (v) => (v <= md ? mix(min, mid, (v - lo) / (md - lo || 1)) : mix(mid, max, (v - md) / (hi - md || 1)));
  const size = 11; const w = size * 1.732 / 1.6; const h = size * 0.75;
  const tiles = [];
  for (const [cont, b] of Object.entries(CONTINENT_BLOCKS)) {
    const list = values.filter((v) => v.continent === cont).sort((a, c) => (c.value ?? 0) - (a.value ?? 0));
    list.forEach((v, i) => {
      const cx = (b.col + (i % b.cols) + (Math.floor(i / b.cols) % 2) * 0.5) * w + w / 2;
      const cy = (b.row + Math.floor(i / b.cols)) * h * 1.18 + size / 2;
      const pts = Array.from({ length: 6 }, (_, k) => { const a = Math.PI / 3 * k + Math.PI / 6; return `${(cx + size / 2 * Math.cos(a)).toFixed(1)},${(cy + size / 2 * Math.sin(a)).toFixed(1)}`; }).join(' ');
      tiles.push(`<polygon points='${pts}' fill='${colour(v.value ?? 0)}' stroke='${border}' stroke-width='0.6'><title>${esc(v.name)}</title></polygon>`);
    });
  }
  const gw = 16 * w + w; const gh = 9 * h * 1.18 + size;
  return `<svg class='wopd-map' viewBox='0 0 ${gw.toFixed(1)} ${gh.toFixed(1)}' width='${width}' height='${height}' role='img' aria-label='${esc(label)}'>${tiles.join('')}</svg>`;
}
