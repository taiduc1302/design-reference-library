/**
 * Dashboard kit — controls: toggle group (the report's bookmark navigator) and tile slicer (its advanced
 * slicer in card style).
 *
 * Generalised from the native-visual reconstructions of "City Sustainability Scorecard" by Gus Bavia (MIT
 * License, Copyright (c) 2026 Gus Bavia) in components/fidelity/city-dashboard/city-native.mjs
 * (`renderToggleGroup`, `renderTileSlicer`). Styles: city-dashboard.css + kit-dashboard.css.
 *
 * Toggle input:  { options: 2–6 of { id, label }, active?: id, ariaLabel? }
 * Tiles input:   { title, subtitle?, active?: id,
 *                  tiles: 2–8 of { id, label, image?: allow-listed URL, art?: name from TILE_ARTWORK,
 *                                  colors?: [top, bottom] } }
 * Both emit selection through the mount's `onSelect({ control, id })`; the caller owns what it filters.
 */
import { renderToggleGroup as portToggle, renderTileSlicer as portTiles } from '../../fidelity/city-dashboard/city-native.mjs';
import { TILE_ART } from '../../fidelity/city-dashboard/city-art.mjs';
import { derivedFrom, escapeHtml, safeImageUrl, object, text, list, ident, color, oneOf, host, mountItem, KitInputError, isMissing } from './kit-core.mjs';

export const DERIVED_FROM = derivedFrom('city', {
  fidelityId: 'city-dashboard',
  module: 'components/fidelity/city-dashboard/city-native.mjs',
  reuses: ['renderToggleGroup', 'renderTileSlicer', 'TILE_ART (city-art.mjs)'],
  paths: [
    'src/Report/sections/001_Executive Summary/visualContainers/11000_Visual Toogle Button/config.json',
    'src/Report/sections/001_Executive Summary/visualContainers/12500_advancedSlicerVisual (3166c)/config.json',
  ],
});

/** Reference boxes of the port (canvas px). */
export const TOGGLE_SIZE = Object.freeze({ width: 220, height: 25 });
export const TILE_SLICER_SIZE = Object.freeze({ width: 369, height: 345 });

/** This repository's placeholder scenes for the port's tiles (not the author's photographs). */
export const TILE_ARTWORK = Object.freeze({ skyline: TILE_ART[0], house: TILE_ART[1], transit: TILE_ART[2], park: TILE_ART[3], industry: TILE_ART[4] });

function options(value, path, { min, max }) {
  const seen = new Set();
  return list(value, path, { min, max }).map((o, i) => {
    object(o, `${path}[${i}]`);
    const id = ident(o.id, `${path}[${i}].id`);
    if (seen.has(id)) throw new KitInputError(`${path}[${i}].id`, 'unique within the list', id);
    seen.add(id);
    return { ...o, id, label: text(o.label, `${path}[${i}].label`) };
  });
}

function activeId(value, items, path) {
  if (isMissing(value)) return null;
  const id = ident(value, path);
  if (!items.some((o) => o.id === id)) throw new KitInputError(path, `one of the ids ${items.map((o) => o.id).join(', ')}`, value);
  return id;
}

// ---------------------------------------------------------------- toggle group
export function toggleBody(input) {
  object(input, 'toggle');
  const opts = options(input.options, 'toggle.options', { min: 2, max: 6 });
  return portToggle(opts, activeId(input.active, opts, 'toggle.active'), { ariaLabel: text(input.ariaLabel, 'toggle.ariaLabel', { fallback: 'View' }) });
}

export function renderToggle(input, opts = {}) {
  // Up to four options sit in the author's single 25 px row; more wrap into rows (see kit-city.css).
  return host(toggleBody(input), { item: 'toggle', height: (input?.options?.length ?? 0) > 4 ? undefined : TOGGLE_SIZE.height }, opts);
}

// ---------------------------------------------------------------- tile slicer
let gradientCounter = 0;
const idPart = (s) => s.replace(/[^A-Za-z0-9_-]/g, '_');
function tileArt(tile, path, idPrefix, index) {
  if (!isMissing(tile.image)) {
    const url = safeImageUrl(tile.image);
    if (!url) throw new KitInputError(`${path}.image`, 'an https:, relative or data:image/(png|jpeg|webp|svg+xml) URL', tile.image);
    return `<img src='${escapeHtml(url)}' alt=''>`;
  }
  if (!isMissing(tile.art)) return TILE_ARTWORK[oneOf(tile.art, Object.keys(TILE_ARTWORK), `${path}.art`)];
  const [top, bottom] = list(tile.colors, `${path}.colors`, { min: 2, max: 2, fallback: ['#0D2238', '#173E5E'] }).map((c, i) => color(c, `${path}.colors[${i}]`));
  // "a b" and "a_b" clean to the same text: a changed id gets its position, after a "." that no cleaned id contains.
  const part = idPart(tile.id);
  const id = `${idPrefix}-${part}${part === tile.id ? '' : `.${index}`}`;
  return `<svg viewBox='0 0 160 130' preserveAspectRatio='none' aria-hidden='true'><defs><linearGradient id='${id}' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='${top}'/><stop offset='1' stop-color='${bottom}'/></linearGradient></defs><rect width='160' height='130' fill='url(#${id})'/></svg>`;
}

export function tileSlicerBody(input, opts = {}) {
  object(input, 'tiles');
  const tiles = options(input.tiles, 'tiles.tiles', { min: 2, max: 8 });
  const idPrefix = isMissing(opts.idPrefix) ? `kd-tile-${++gradientCounter}` : idPart(ident(opts.idPrefix, 'opts.idPrefix'));
  // Up to four tiles keep the author's 2 × 2 grid; more share the same block in more columns.
  const cols = tiles.length > 4 ? Math.ceil(tiles.length / 2) : 2;
  return portTiles(
    tiles.map((t, i) => ({ id: t.id, label: t.label, art: tileArt(t, `tiles.tiles[${i}]`, idPrefix, i) })),
    activeId(input.active, tiles, 'tiles.active'),
    { title: text(input.title, 'tiles.title'), subtitle: text(input.subtitle, 'tiles.subtitle', { fallback: '' }), titleId: `${idPrefix}.title`, gridAttrs: cols === 2 ? '' : ` style='--kd-cols:${cols}'` },
  );
}

export function renderTileSlicer(input, opts = {}) {
  return host(tileSlicerBody(input, opts), { item: 'tile-slicer', height: TILE_SLICER_SIZE.height, boxClass: 'kd-box--tiles' }, opts);
}

// ---------------------------------------------------------------- behaviour
/**
 * Wire toggles and tile slicers inside `target`: a click (and arrow keys within a tile group) moves the
 * selection in place and calls `onSelect({ control: 'toggle' | 'tiles', id, element })`.
 */
export function wireControls(target, { onSelect } = {}) {
  const select = (el, control, attr) => {
    const group = el.closest(control === 'toggle' ? '.cty-toggle' : '.cty-tiles');
    for (const other of group.querySelectorAll(control === 'toggle' ? '.cty-toggle__btn' : '.cty-tile')) other.setAttribute(attr, String(other === el));
    onSelect?.({ control, id: control === 'toggle' ? el.dataset.view : el.dataset.order, element: el });
  };
  const onClick = (event) => {
    const el = event.target.closest?.('.cty-toggle__btn, .cty-tile');
    if (!el || !target.contains(el)) return;
    if (el.classList.contains('cty-toggle__btn')) select(el, 'toggle', 'aria-pressed'); else select(el, 'tiles', 'aria-checked');
  };
  const onKey = (event) => {
    const tile = event.target.closest?.('.cty-tile');
    if (!tile || !['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    const all = [...tile.closest('.cty-tiles').querySelectorAll('.cty-tile')];
    const next = all[(all.indexOf(tile) + (event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length];
    next.focus();
    select(next, 'tiles', 'aria-checked');
  };
  target.addEventListener('click', onClick);
  target.addEventListener('keydown', onKey);
  return () => { target.removeEventListener('click', onClick); target.removeEventListener('keydown', onKey); };
}

export function mountToggle(target, input, opts = {}) {
  return mountItem(target, renderToggle, input, opts, (el) => wireControls(el, opts));
}

export function mountTileSlicer(target, input, opts = {}) {
  return mountItem(target, renderTileSlicer, input, opts, (el) => wireControls(el, opts));
}

// ---------------------------------------------------------------- examples (fictional ferry network)
export const EXAMPLE_TOGGLE = Object.freeze({ ariaLabel: 'Chart view', active: 'trend', options: [{ id: 'trend', label: 'Trend' }, { id: 'routes', label: 'Routes' }, { id: 'fleet', label: 'Fleet' }] });

export const EXAMPLE_TILE_SLICER = Object.freeze({
  title: 'Select a Metric Below to Begin',
  subtitle: 'Choose a measure to explore how the network is running',
  active: 'punctuality',
  tiles: [
    { id: 'punctuality', label: 'Punctuality', colors: ['#0D2238', '#1C5D7E'] },
    { id: 'ridership', label: 'Ridership', colors: ['#24364F', '#5D6E86'] },
    { id: 'availability', label: 'Fleet availability', colors: ['#1F4A44', '#5E7F7A'] },
    { id: 'emissions', label: 'Emissions per crossing', colors: ['#3F4B5C', '#8796A3'] },
  ],
});
