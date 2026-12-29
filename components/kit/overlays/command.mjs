import { renderIcon } from '../icons/index.mjs';
import { callback, esc, fail, nextId, openModal, text, themeName } from './core.mjs';
import { iconName } from './menu.mjs';

const fold = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/**
 * Commands that match every word of the query, best first: start of the label, start of a word, inside the label, then
 * the same in keywords. Equal ones keep their order. An empty query gives all. Upper case and accents do not matter.
 */
export function searchCommands(items, query) {
  if (!Array.isArray(items)) fail('items must be a list');
  const words = fold(String(query)).split(/\s+/).filter(Boolean);
  if (!words.length) return [...items];
  const rank = (where, word) => (where.startsWith(word) ? 0 : where.split(/[^\p{L}\p{N}]+/u).some((w) => w.startsWith(word)) ? 1 : where.includes(word) ? 2 : -1);
  const out = [];
  items.forEach((item, i) => {
    const label = fold(item.label); const more = (item.keywords ?? []).map(fold);
    let score = 0;
    for (const word of words) {
      const a = rank(label, word); const b = more.map((k) => rank(k, word)).filter((r) => r >= 0);
      if (a < 0 && !b.length) return;
      score += a >= 0 ? a : 3 + Math.min(...b);
    }
    out.push([score, i, item]);
  });
  return out.sort((x, y) => x[0] - y[0] || x[1] - y[1]).map(([, , item]) => item);
}

/**
 * Command menu: a search field over a list of actions, in a modal dialog.
 * openCommandMenu({ items: [{ id, label, group?, keywords?, icon?, hint? }], onSelect, label?, placeholder?, emptyText?, countText?, theme? }) → { close, element }
 */
export function openCommandMenu(options) {
  const doc = globalThis.document;
  const { items, label = 'Command menu', placeholder = 'Search', emptyText = 'Nothing found', countText = (n) => `${n} ${n === 1 ? 'result' : 'results'}`, theme = 'light' } = options ?? {};
  if (!Array.isArray(items)) fail('options.items must be a list');
  items.forEach((k, i) => { text(k?.id, `options.items[${i}].id`); text(k.label, `options.items[${i}].label`); if (k.keywords !== undefined && !(Array.isArray(k.keywords) && k.keywords.every((w) => typeof w === 'string'))) fail(`options.items[${i}].keywords must be a list of texts`); iconName(k.icon, `options.items[${i}].icon`); });
  if (new Set(items.map((k) => k.id)).size !== items.length) fail('options.items: an id is used twice');
  for (const [name, v] of Object.entries({ label, placeholder, emptyText })) text(v, `options.${name}`);
  callback(countText, 'options.countText'); themeName(theme);
  const onSelect = callback(options.onSelect, 'options.onSelect');
  const id = nextId(doc); const dialog = doc.createElement('dialog'); dialog.className = 'ko ko-command'; dialog.dataset.theme = theme; dialog.setAttribute('aria-label', label);
  dialog.innerHTML = `<div class="ko-command__field">${renderIcon('search', { size: 18 })}<input type="text" role="combobox" aria-expanded="true" aria-autocomplete="list" aria-controls="${id}-list" aria-label="${esc(label)}" placeholder="${esc(placeholder)}" autocomplete="off" autocapitalize="off" spellcheck="false"></div><div class="ko-command__list" id="${id}-list" role="listbox" aria-label="${esc(label)}"></div><p class="ko-command__empty" hidden></p><p class="ko-sr" role="status"></p>`;
  const [input, list, empty, status] = ['input', '[role=listbox]', '.ko-command__empty', '[role=status]'].map((q) => dialog.querySelector(q));
  let shown = []; let at = 0;
  const mark = (i) => {
    at = i; const all = [...list.querySelectorAll('[role=option]')];
    all.forEach((o, k) => o.setAttribute('aria-selected', String(k === at)));
    if (all[at]) { input.setAttribute('aria-activedescendant', all[at].id); all[at].scrollIntoView({ block: 'nearest' }); if (at === 0) list.scrollTop = 0; } else input.removeAttribute('aria-activedescendant');
  };
  const draw = () => {
    const found = searchCommands(items, input.value);
    // Groups in the order of their best command, each with its own heading once.
    const groups = new Map(); for (const k of found) groups.set(k.group ?? '', [...(groups.get(k.group ?? '') ?? []), k]);
    shown = [...groups.values()].flat(); let n = 0;
    list.innerHTML = [...groups].map(([name, some], g) => `<div role="group"${name ? ` aria-labelledby="${id}-g${g}"` : ''}>${name ? `<div class="ko-command__group" id="${id}-g${g}">${esc(name)}</div>` : ''}${some.map((k) => `<div role="option" class="ko-item" id="${id}-o${n++}" aria-selected="false"><span class="ko-item__icon">${k.icon ? renderIcon(k.icon, { size: 16 }) : ''}</span><span class="ko-item__label">${esc(k.label)}</span>${k.hint ? `<span class="ko-item__hint">${esc(k.hint)}</span>` : ''}</div>`).join('')}</div>`).join('');
    empty.hidden = shown.length > 0; empty.textContent = emptyText; list.hidden = !shown.length; input.setAttribute('aria-expanded', String(shown.length > 0));
    status.textContent = shown.length ? countText(shown.length) : emptyText;
    mark(0);
  };
  const close = () => { if (dialog.open) dialog.close(); };
  const choose = (i) => { const item = shown[i]; if (!item) return; close(); onSelect?.(item.id, item); };
  input.addEventListener('input', draw);
  input.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    const last = shown.length - 1;
    const go = { ArrowDown: at === last ? 0 : at + 1, ArrowUp: at === 0 ? last : at - 1, PageDown: Math.min(last, at + 8), PageUp: Math.max(0, at - 8) }[event.key];
    if (go !== undefined) { event.preventDefault(); if (shown.length) mark(go); } else if (event.key === 'Enter') { event.preventDefault(); choose(at); }
  });
  const index = (event) => [...list.querySelectorAll('[role=option]')].indexOf(event.target.closest('[role=option]'));
  list.addEventListener('pointerdown', (event) => { if (event.pointerType !== 'touch') event.preventDefault(); }); // the focus stays in the field; for a finger Safari would leave out the click with it
  let spot = ''; // Safari sends a move also when the rows scroll under a pointer that lies still
  list.addEventListener('pointermove', (event) => { const now = `${event.screenX} ${event.screenY}`; if (now === spot) return; spot = now; const i = index(event); if (i >= 0 && i !== at) mark(i); });
  list.addEventListener('click', (event) => choose(index(event)));
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  doc.body.append(dialog); draw(); openModal(dialog, close); input.focus();
  return { close, element: dialog };
}

/** Runs `action` on Ctrl+key, or Command+key on a Mac; on a layout without Latin letters by the place of the key. Returns a function that takes the shortcut away. */
export function bindHotkey(key, action, doc = globalThis.document) {
  if (typeof key !== 'string' || !/^[a-z0-9/]$/i.test(key)) fail('key must be one letter, digit or "/"');
  if (typeof action !== 'function') fail('action must be a function');
  const mac = /mac|iphone|ipad/i.test(doc.defaultView?.navigator?.platform ?? '');
  const wanted = key.toLowerCase(); const code = /\d/.test(key) ? `Digit${key}` : `Key${key.toUpperCase()}`;
  const on = (event) => {
    if (typeof event.key !== 'string') return; // a browser that fills in a field sends such an event
    if ((/^[!-~]$/.test(event.key) ? event.key.toLowerCase() !== wanted : event.code !== code) || event.altKey || event.shiftKey || event.repeat || (mac ? !event.metaKey || event.ctrlKey : !event.ctrlKey || event.metaKey)) return;
    if (doc.querySelector('dialog:modal')) return;
    event.preventDefault(); action(event);
  };
  doc.addEventListener('keydown', on);
  return () => doc.removeEventListener('keydown', on);
}
