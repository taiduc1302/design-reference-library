/**
 * Peaches Tutorial Guide - source adaptation (VF-04).
 *
 * Adapted from "The World of Peaches" by Gus Bavia (MIT License, Copyright (c)
 * 2026 Gus Bavia): gusbavia/the-world-of-peaches at
 * 0692068e53acf75550c0290824f0fc0aa6090a8a, measures "Page 1 - Tutorial Guide" …
 * "Page 4 - Tutorial Guide" (dax/Page-{1..4}---Tutorial-Guide.dax), shown in the
 * report by the "How to Read" image button (bookmark "Tutorial N") and hidden by
 * the "Close Icon" image (bookmark "Close N"). One parameterised component: the
 * side-panel guide of pages 1-3 (`variant: 'panel'`) and the card guide of page 4
 * (`variant: 'card'`). Markup, styles and copy follow the measures; see SOURCE.md
 * for observations and deviations.
 */
import { escapeHtml, idStem } from '../peaches-kpi-row/peaches-kpi-row.mjs';
import { TUTORIAL_GUIDES, GUIDE_KEYS, GUIDE_ICONS, CARD_PALETTE, BUTTON_ART } from './guides.mjs';

export { TUTORIAL_GUIDES, GUIDE_KEYS, GUIDE_ICONS, CARD_PALETTE, BUTTON_ART };

export const SOURCE = Object.freeze({
  repository: 'gusbavia/the-world-of-peaches',
  commit: '0692068e53acf75550c0290824f0fc0aa6090a8a',
  paths: Object.freeze([
    'dax/Page-1---Tutorial-Guide.dax', 'dax/Page-2---Tutorial-Guide.dax', 'dax/Page-3---Tutorial-Guide.dax', 'dax/Page-4---Tutorial-Guide.dax',
    'dax/Page-0---0031---How-to-Read-Hover.dax', 'dax/Page-0---0041---Close-Icon-Hover-SVG.dax',
    'src/StaticResources/RegisteredResources/Peach.Themee8249776197099797.json',
    'src/Report/bookmarks/{Tutorial 1..4,Close 1..4}/', 'src/Report/sections/00{1..4}_*/visualContainers/*/config.json',
  ]),
  license: 'MIT',
  copyright: 'Copyright (c) 2026 Gus Bavia',
});

/** .tg-panel width in the page 1-3 measures. */
export const PANEL_WIDTH = 340;

export const DEFAULT_LABELS = Object.freeze({
  close: 'Close guide',
  contents: 'Guide contents',
  trigger: 'How to read: Learn how to use this report',
});

/** The accessible names: null and missing give the default; anything else must be readable text (a button without a name cannot be used). */
function labelsOf(labels) {
  if (labels == null) return DEFAULT_LABELS;
  if (typeof labels !== 'object' || Array.isArray(labels)) throw new TypeError('labels must be an object');
  return Object.fromEntries(Object.entries(DEFAULT_LABELS).map(([key, fallback]) => [key, labels[key] == null ? fallback : text(labels[key], `labels.${key}`)]));
}

const TONES = Object.freeze({
  // .item-icon inline styles of the page 4 measure
  mark: { warm: [CARD_PALETTE._BgWarm, CARD_PALETTE._Sub], accentStrong: ['rgba(201,106,58,0.15)', CARD_PALETTE._Accent], accentSoft: ['rgba(201,106,58,0.1)', CARD_PALETTE._Accent], green: ['rgba(74,122,59,0.1)', CARD_PALETTE._Green] },
  pill: { accent: true, warm: true, ink: true },
  text: { accent: true, green: true, red: true },
  rag: { green: true, amber: true, red: true },
});

const text = (value, path) => {
  if (typeof value !== 'string' || value.trim() === '') throw new TypeError(`${path} must be a non-empty string`);
  return value;
};
const optionalText = (value, path) => (value == null ? null : text(value, path));
const oneOf = (value, allowed, path) => {
  if (!Object.hasOwn(allowed, value)) throw new RangeError(`${path} must be one of ${Object.keys(allowed).join(', ')}`);
  return value;
};

/** Rich text of the page 4 measure: strings, pills, coloured spans and <b> runs. */
function richText(list, path) {
  if (typeof list === 'string') return [list];
  if (!Array.isArray(list) || list.length === 0) throw new TypeError(`${path} must be a string or a non-empty array`);
  return list.map((seg, i) => {
    const p = `${path}[${i}]`;
    if (typeof seg === 'string') return seg;
    if (seg && typeof seg === 'object') {
      if ('pill' in seg) return { pill: text(seg.pill, `${p}.pill`), tone: oneOf(seg.tone ?? 'warm', TONES.pill, `${p}.tone`) };
      if ('strong' in seg) return { strong: text(seg.strong, `${p}.strong`) };
      if ('text' in seg) {
        const weight = seg.weight ?? 500;
        if (weight !== 500 && weight !== 600) throw new RangeError(`${p}.weight must be 500 or 600`);
        return { text: text(seg.text, `${p}.text`), tone: oneOf(seg.tone, TONES.text, `${p}.tone`), weight };
      }
    }
    throw new TypeError(`${p} must be a string, {pill}, {strong} or {text, tone}`);
  });
}

function panelItems(list) {
  if (!Array.isArray(list) || list.length === 0) throw new TypeError('items must be a non-empty array');
  return list.map((it, i) => ({
    icon: oneOf(it?.icon ?? 'plusSquare', GUIDE_ICONS, `items[${i}].icon`),
    title: text(it?.title, `items[${i}].title`),
    description: text(it?.description, `items[${i}].description`),
    tip: optionalText(it?.tip, `items[${i}].tip`),
  }));
}

function cardSections(list) {
  if (!Array.isArray(list) || list.length === 0) throw new TypeError('sections must be a non-empty array');
  return list.map((s, i) => {
    const p = `sections[${i}]`;
    if (!Array.isArray(s?.items) || s.items.length === 0) throw new TypeError(`${p}.items must be a non-empty array`);
    return {
      icon: oneOf(s.icon ?? 'grid', GUIDE_ICONS, `${p}.icon`),
      title: text(s.title, `${p}.title`),
      items: s.items.map((it, j) => {
        const q = `${p}.items[${j}]`;
        if (Array.isArray(it?.rag)) {
          if (it.rag.length === 0) throw new TypeError(`${q}.rag must not be empty`);
          return { rag: it.rag.map((r, k) => ({ tone: oneOf(r?.tone, TONES.rag, `${q}.rag[${k}].tone`), label: text(r?.label, `${q}.rag[${k}].label`), text: text(r?.text, `${q}.rag[${k}].text`) })) };
        }
        const out = { description: richText(it?.description, `${q}.description`) };
        if (it?.mark != null || it?.label != null) {
          out.mark = text(it.mark, `${q}.mark`);
          out.tone = oneOf(it.tone ?? 'warm', TONES.mark, `${q}.tone`);
          out.label = text(it.label, `${q}.label`);
        }
        return out;
      }),
    };
  });
}

/**
 * Close-icon box relative to the dialog (the 340 px panel, or the card), from
 * the report geometry: the image visual's offset inside the guide visual.
 */
function closeBox(variant, report) {
  if (!report) return null;
  const { visual: v, close: c } = report;
  const left = variant === 'panel' ? (c.x - v.x) - (v.width - PANEL_WIDTH) : c.x - v.x;
  const round = (n) => Math.round(n * 100) / 100;
  return { left: round(left), top: round(c.y - v.y), width: c.width, height: c.height };
}

/**
 * Normalise a guide.
 * @param {string|object} input  a key of TUTORIAL_GUIDES ('overview', 'production', 'trade', 'tabular'),
 *   `{ guide: key }`, or a custom guide: `{ variant: 'panel', title, subtitle?, badge?, items: [{icon, title, description, tip?}], note? }`
 *   or `{ variant: 'card', title, subtitle?, badge?, sections: [{icon, title, items: [...]}], tip? }` (see SOURCE.md "Use").
 */
export function computeTutorialModel(input) {
  const key = typeof input === 'string' ? input : input?.guide;
  if (key !== undefined) {
    if (!Object.hasOwn(TUTORIAL_GUIDES, key)) throw new RangeError(`guide must be one of ${GUIDE_KEYS.join(', ')}`);
    const g = TUTORIAL_GUIDES[key];
    return {
      key, custom: false, variant: g.variant, page: g.page, measure: g.measure, path: g.path,
      badge: g.badge, title: g.title, subtitle: g.subtitle,
      items: g.items ? panelItems(g.items) : null, note: g.note ?? null,
      sections: g.sections ? cardSections(g.sections) : null,
      tip: g.tip ? { icon: g.tip.icon, text: richText(g.tip.text, 'tip.text') } : null,
      report: g.report, close: closeBox(g.variant, g.report),
      referenceSize: { width: g.report.visual.width, height: g.report.visual.height },
    };
  }
  if (!input || typeof input !== 'object') throw new TypeError('input must be a guide key or a guide object');
  const variant = input.variant ?? 'panel';
  if (variant !== 'panel' && variant !== 'card') throw new RangeError('variant must be "panel" or "card"');
  return {
    key: 'custom', custom: true, variant, page: null, measure: null, path: null,
    badge: input.badge == null ? 'HOW TO READ' : text(input.badge, 'badge'),
    title: text(input.title, 'title'),
    subtitle: optionalText(input.subtitle, 'subtitle'),
    items: variant === 'panel' ? panelItems(input.items) : null,
    note: variant === 'panel' ? optionalText(input.note, 'note') : null,
    sections: variant === 'card' ? cardSections(input.sections) : null,
    tip: variant === 'card' && input.tip != null ? { icon: input.tip.icon == null ? '\u{1F4A1}' : text(input.tip.icon, 'tip.icon'), text: richText(input.tip.text, 'tip.text') } : null,
    report: null, close: null, referenceSize: null,
  };
}

// ---------------------------------------------------------------- markup
const e = escapeHtml;

function icon(name, cls, strokeWidth) {
  const ic = GUIDE_ICONS[name];
  const cap = ic.round ? ' stroke-linecap="round"' : '';
  const join = ic.join ? ' stroke-linejoin="round"' : '';
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke-width="${strokeWidth}"${cap}${join} aria-hidden="true" focusable="false">${ic.body}</svg>`;
}

function rich(segments) {
  return segments.map((s) => {
    if (typeof s === 'string') return e(s);
    if (s.pill) return `<span class="wpt-pill" data-tone="${s.tone}">${e(s.pill)}</span>`;
    if (s.strong) return `<b>${e(s.strong)}</b>`;
    return `<span class="wpt-em" data-tone="${s.tone}" data-weight="${s.weight}">${e(s.text)}</span>`;
  }).join('');
}

const art = (kind, alt = '') => ['default', 'hover', 'press'].map((state) => {
  const { width, height } = BUTTON_ART[kind].size;
  return `<img class="wpt-art wpt-art-${state}" src="${e(BUTTON_ART[kind][state])}" alt="${state === 'default' ? e(alt) : ''}" width="${width}" height="${height}" draggable="false">`;
}).join('');

function closeButton(labels) {
  return `<button type="button" class="wpt-close" data-wpt-close aria-label="${e(labels.close)}">${art('close')}</button>`;
}

function panelMarkup(m, id, labels) {
  const items = m.items.map((it, i) => `<li class="wpt-item"><div class="wpt-left" aria-hidden="true"><div class="wpt-n">${i + 1}</div></div><div class="wpt-right">`
    + `<h3 class="wpt-h">${icon(it.icon, 'wpt-h-icon', 1.5)}${e(it.title)}</h3><p class="wpt-d">${e(it.description)}</p>`
    + (it.tip ? `<p class="wpt-t">${e(it.tip)}</p>` : '') + '</div></li>').join('');
  return `<div class="wpt-overlay" data-wpt-overlay aria-hidden="true"></div>`
    + `<section class="wpt-panel" id="${id}-dialog" role="dialog" aria-modal="true" aria-labelledby="${id}-title"${m.subtitle ? ` aria-describedby="${id}-sub"` : ''}>`
    + `<header class="wpt-header"><div class="wpt-badge">${icon('info', 'wpt-badge-icon', 2)}${e(m.badge)}</div>`
    + `<h2 class="wpt-title" id="${id}-title">${e(m.title)}</h2>`
    + (m.subtitle ? `<p class="wpt-sub" id="${id}-sub">${e(m.subtitle)}</p>` : '')
    + `${closeButton(labels)}</header>`
    + `<div class="wpt-body" data-wpt-scroll role="region" aria-label="${e(labels.contents)}"><ol class="wpt-items">${items}</ol>`
    + (m.note ? `<p class="wpt-note">${e(m.note)}</p>` : '') + '</div></section>';
}

function cardItem(it) {
  if (it.rag) {
    const rows = it.rag.map((r) => `<li class="wpt-rag-row"><span class="wpt-rag-dot" data-tone="${r.tone}"></span><span class="wpt-rag-label" data-tone="${r.tone}">${e(r.label)}</span><span class="wpt-rag-text">${e(r.text)}</span></li>`).join('');
    return `<div class="wpt-citem"><ul class="wpt-ctext wpt-rag">${rows}</ul></div>`;
  }
  const mark = it.mark ? `<div class="wpt-mark" data-tone="${it.tone}" aria-hidden="true">${e(it.mark)}</div>` : '';
  const label = it.label ? `<h4 class="wpt-label">${e(it.label)}</h4>` : '';
  return `<div class="wpt-citem">${mark}<div class="wpt-ctext">${label}<p class="wpt-desc">${rich(it.description)}</p></div></div>`;
}

function cardMarkup(m, id, labels) {
  const sections = m.sections.map((s) => `<section class="wpt-section"><h3 class="wpt-stitle">${icon(s.icon, 'wpt-stitle-icon', 2)}${e(s.title)}</h3>${s.items.map(cardItem).join('')}</section>`)
    .join('<div class="wpt-divider" aria-hidden="true"></div>');
  const tip = m.tip ? `<div class="wpt-divider" aria-hidden="true"></div><div class="wpt-tip"><div class="wpt-tip-icon" aria-hidden="true">${e(m.tip.icon)}</div><p class="wpt-tip-text">${rich(m.tip.text)}</p></div>` : '';
  return `<section class="wpt-card" id="${id}-dialog" role="dialog" aria-modal="true" aria-labelledby="${id}-title"${m.subtitle ? ` aria-describedby="${id}-sub"` : ''}>`
    + `<header class="wpt-hdr"><div class="wpt-cbadge">${icon('book', 'wpt-cbadge-icon', 2)}<span>${e(m.badge)}</span></div>`
    + `<h2 class="wpt-h1" id="${id}-title">${e(m.title)}</h2>`
    + (m.subtitle ? `<p class="wpt-hsub" id="${id}-sub">${e(m.subtitle)}</p>` : '')
    + `${closeButton(labels)}</header>`
    + `<div class="wpt-cbody" data-wpt-scroll role="region" aria-label="${e(labels.contents)}">${sections}${tip}</div></section>`;
}

let counter = 0;
const nextId = () => `wpt-${++counter}`;

/**
 * HTML of the guide layer (`.wpt`), hidden unless `open: true`. It covers its
 * positioned container (the report's guide visual box).
 */
export function renderTutorialGuide(input, options = {}) {
  const { idPrefix, labels, open = false } = options ?? {};
  const m = computeTutorialModel(input);
  const id = idStem(idPrefix, nextId());
  const l = labelsOf(labels);
  return `<div class="wpt" id="${e(id)}" data-variant="${m.variant}" data-guide="${e(m.key)}"${open ? '' : ' hidden'}>`
    + (m.variant === 'panel' ? panelMarkup(m, e(id), l) : cardMarkup(m, e(id), l)) + '</div>';
}

/** The report's "How to Read" image button as a disclosure button (theme art; press = measure 003.1). */
export function renderHowToReadButton(options = {}) {
  const { id, controls, expanded = false, label } = options ?? {};
  const name = label == null ? DEFAULT_LABELS.trigger : text(label, 'label');
  return `<button type="button" class="wpt-trigger"${id ? ` id="${e(id)}"` : ''} aria-haspopup="dialog" aria-expanded="${expanded ? 'true' : 'false'}"${controls ? ` aria-controls="${e(controls)}"` : ''} aria-label="${e(name)}">${art('trigger')}</button>`;
}

// ---------------------------------------------------------------- behaviour
const mounted = new WeakSet(); // guide layers that a live mount owns
const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

/**
 * Mount a guide over `host` (the area the report's guide visual covers; it is
 * made a containing block if static). The guide opens from `options.trigger`
 * (an existing button) or from a built-in "How to read" button rendered into
 * `options.triggerHost`, closes with its close button or Esc, and returns focus.
 * Other content of the host stays; a server-rendered guide in it (renderTutorialGuide) is replaced.
 *
 * @param {HTMLElement} host
 * @param {string|object} input  see computeTutorialModel
 * @param {{trigger?: HTMLElement, triggerHost?: HTMLElement, idPrefix?: string, labels?: object,
 *   open?: boolean, closeOnOverlay?: boolean, onToggle?: (open: boolean) => void}} [options]
 * @returns {{isOpen: boolean, element: HTMLElement, trigger: HTMLElement|null, open(): void, close(): void, toggle(): void,
 *   update(input: string|object): void, destroy(): void}}
 */
export function mountTutorialGuide(host, input, options = {}) {
  if (!host || typeof host.append !== 'function') throw new TypeError('host must be a DOM element');
  options ??= {}; // null means no options
  const labels = labelsOf(options.labels); // before the host is touched
  const doc = host.ownerDocument;
  const win = doc.defaultView;
  const id = idStem(options.idPrefix, nextId());
  let current = input;
  let isOpen = false;
  let root = [...host.children].find((el) => el.classList.contains('wpt') && !mounted.has(el)) ?? null; // server-rendered
  let returnTo = null;
  const inerted = new Map();
  const restorePosition = win && win.getComputedStyle(host).position === 'static' ? host.style.position : null;
  if (restorePosition !== null) host.style.position = 'relative';

  let trigger = options.trigger ?? null;
  let ownTrigger = null;
  if (!trigger && options.triggerHost) {
    const t = doc.createElement('template');
    t.innerHTML = renderHowToReadButton({ id: `${id}-trigger`, controls: `${id}-dialog`, label: labels.trigger });
    ownTrigger = t.content.firstElementChild;
    options.triggerHost.append(ownTrigger);
    trigger = ownTrigger;
  }
  if (trigger) {
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-controls', `${id}-dialog`);
    trigger.setAttribute('aria-expanded', 'false');
  }

  const scrollers = () => [...root.querySelectorAll('[data-wpt-scroll]')];
  const syncScrollable = () => {
    for (const el of scrollers()) {
      if (el.scrollHeight > el.clientHeight + 1) el.setAttribute('tabindex', '0');
      else el.removeAttribute('tabindex');
    }
  };
  const resize = win && 'ResizeObserver' in win ? new win.ResizeObserver(() => isOpen && syncScrollable()) : null;

  const render = (data) => {
    const t = doc.createElement('template');
    t.innerHTML = renderTutorialGuide(data, { idPrefix: id, labels, open: isOpen }); // all text escaped
    const next = t.content.firstElementChild;
    const stops = () => [...root.querySelectorAll(FOCUSABLE)];
    const held = isOpen && root.contains(doc.activeElement) ? stops().indexOf(doc.activeElement) : null; // an open guide keeps the focus
    if (root) { resize?.unobserve(root); root.replaceWith(next); } else host.append(next);
    root = next;
    mounted.add(root);
    resize?.observe(root);
    if (isOpen) syncScrollable();
    if (held !== null) (stops()[held] ?? root.querySelector('[data-wpt-close]'))?.focus({ preventScroll: true });
  };

  const setInert = (on) => {
    if (on) {
      for (const child of host.children) {
        if (child === root || inerted.has(child)) continue;
        inerted.set(child, child.inert === true);
        child.inert = true;
      }
    } else {
      for (const [child, was] of inerted) child.inert = was;
      inerted.clear();
    }
  };

  const onKeydown = (event) => {
    if (!isOpen) return;
    if (event.key === 'Escape' && !event.defaultPrevented) {
      event.preventDefault();
      api.close();
      return;
    }
    if (event.key !== 'Tab' || !root.contains(event.target)) return;
    const items = [...root.querySelectorAll(FOCUSABLE)].filter((el) => el.getClientRects().length > 0);
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && doc.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && doc.activeElement === last) { event.preventDefault(); first.focus(); }
  };
  const onClick = (event) => {
    if (event.target.closest?.('[data-wpt-close]')) api.close();
    else if (options.closeOnOverlay && event.target.closest?.('[data-wpt-overlay]')) api.close();
  };
  const onTrigger = () => api.toggle();

  const api = {
    get isOpen() { return isOpen; }, // `open` is the method below
    get element() { return root; },
    get trigger() { return trigger; },
    open() {
      if (isOpen) return;
      isOpen = true;
      returnTo = doc.activeElement;
      root.hidden = false;
      setInert(true);
      trigger?.setAttribute('aria-expanded', 'true');
      syncScrollable();
      root.querySelector('[data-wpt-close]')?.focus({ preventScroll: true });
      options.onToggle?.(true);
    },
    close() {
      if (!isOpen) return;
      isOpen = false;
      root.hidden = true;
      setInert(false);
      trigger?.setAttribute('aria-expanded', 'false');
      const target = trigger ?? returnTo;
      if (target && target.isConnected && typeof target.focus === 'function' && (root.contains(doc.activeElement) || doc.activeElement === doc.body || !doc.activeElement)) target.focus({ preventScroll: true });
      options.onToggle?.(false);
    },
    toggle() { if (isOpen) api.close(); else api.open(); },
    update(data) { current = data; render(current); },
    destroy() {
      if (isOpen) { isOpen = false; setInert(false); }
      doc.removeEventListener('keydown', onKeydown);
      host.removeEventListener('click', onClick);
      trigger?.removeEventListener('click', onTrigger);
      resize?.disconnect();
      root?.remove();
      ownTrigger?.remove();
      if (options.trigger) { options.trigger.removeAttribute('aria-controls'); options.trigger.removeAttribute('aria-expanded'); }
      if (restorePosition !== null) host.style.position = restorePosition;
    },
  };

  render(current);
  doc.addEventListener('keydown', onKeydown);
  host.addEventListener('click', onClick);
  trigger?.addEventListener('click', onTrigger);
  if (options.open) api.open();
  return api;
}
