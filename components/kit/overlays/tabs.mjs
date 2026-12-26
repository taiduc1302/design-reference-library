import { callback, element, esc, fail, nextId, text, themeName } from './core.mjs';

function read(input) {
  if (!input || typeof input !== 'object') fail('input must be an object with label and tabs');
  text(input.label, 'label');
  if (!Array.isArray(input.tabs) || !input.tabs.length) fail('tabs must be a list with at least one tab');
  const ids = new Set();
  input.tabs.forEach((t, i) => {
    text(t?.id, `tabs[${i}].id`); text(t.label, `tabs[${i}].label`);
    if (!/^[\w-]+$/.test(t.id)) fail(`tabs[${i}].id must hold only letters, digits, "-" and "_"`);
    if (ids.has(t.id)) fail(`tabs[${i}].id "${t.id}" is used twice`);
    ids.add(t.id);
    if ((t.text === undefined) === (t.html === undefined)) fail(`tabs[${i}] needs either text or html (trusted markup)`);
    if (typeof (t.text ?? t.html) !== 'string') fail(`tabs[${i}].${t.text === undefined ? 'html' : 'text'} must be a string`);
  });
  const selected = input.selected ?? input.tabs[0].id;
  if (!ids.has(selected)) fail(`selected "${selected}" is the id of no tab`);
  return selected;
}

/**
 * Tabs: { label, tabs: [{ id, label, text | html }], selected? }. `html` is trusted markup.
 * options: id (prefix of the element ids; give one per page part), theme.
 */
export function renderTabs(input, options) {
  const selected = read(input); const id = options?.id ?? 'ko-tabs'; const theme = options?.theme ?? 'light';
  if (typeof id !== 'string' || !/^[A-Za-z][\w-]*$/.test(id)) fail('options.id must start with a letter and hold only letters, digits, "-" and "_"');
  themeName(theme);
  const tabs = input.tabs.map((t) => `<button type="button" role="tab" class="ko-tab" id="${id}-tab-${t.id}" aria-controls="${id}-panel-${t.id}" aria-selected="${t.id === selected}" tabindex="${t.id === selected ? 0 : -1}" data-id="${t.id}">${esc(t.label)}</button>`).join('');
  const panels = input.tabs.map((t) => `<div role="tabpanel" class="ko-panel" id="${id}-panel-${t.id}" aria-labelledby="${id}-tab-${t.id}" tabindex="0"${t.id === selected ? '' : ' hidden'}>${t.html ?? `<p>${esc(t.text)}</p>`}</div>`).join('');
  return `<div class="ko ko-tabs" data-theme="${theme}"><div role="tablist" class="ko-tablist" aria-label="${esc(input.label)}">${tabs}</div>${panels}</div>`;
}

/** Arrow keys, Home and End move and select; options.manual: they only move, Enter or Space selects. onChange(id). */
export function mountTabs(target, input, options) {
  element(target);
  const onChange = callback(options?.onChange, 'options.onChange');
  const id = options?.id ?? nextId(target.ownerDocument);
  let selected;
  // Its own tabs only: a panel may hold tabs too.
  const tabs = () => [...(target.querySelector('[role=tablist]')?.children ?? [])];
  const draw = (next) => {
    target.innerHTML = renderTabs(next, { ...options, id }); selected = read(next);
    // A panel that holds something to press needs no stop of its own.
    for (const p of target.querySelectorAll('[role=tabpanel]')) if (p.querySelector('a[href], button, input, select, textarea, [tabindex]')) p.removeAttribute('tabindex');
  };
  const reveal = (tab) => { const list = tab.parentElement; const [a, b] = [tab.getBoundingClientRect(), list.getBoundingClientRect()]; if (a.left < b.left) list.scrollLeft += a.left - b.left - 16; else if (a.right > b.right) list.scrollLeft += a.right - b.right + 16; };
  const select = (tab, tell) => {
    for (const t of tabs()) { const on = t === tab; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; target.querySelector(`#${t.getAttribute('aria-controls')}`).hidden = !on; }
    reveal(tab);
    if (tab.dataset.id !== selected) { selected = tab.dataset.id; if (tell) onChange?.(selected); }
  };
  const onClick = (event) => { const tab = event.target.closest('[role=tab]'); if (tabs().includes(tab)) select(tab, true); };
  const onKey = (event) => {
    const tab = event.target.closest('[role=tab]'); if (!tabs().includes(tab) || event.ctrlKey || event.metaKey || event.altKey) return;
    const list = tabs(); const at = list.indexOf(tab); const flip = target.ownerDocument.defaultView.getComputedStyle(target).direction === 'rtl' ? -1 : 1;
    const go = { ArrowRight: at + flip, ArrowLeft: at - flip, Home: 0, End: list.length - 1 }[event.key];
    if (go === undefined) return;
    event.preventDefault(); const next = list[(go + list.length) % list.length]; next.focus({ preventScroll: true }); reveal(next);
    if (!options?.manual) select(next, true);
  };
  draw(input);
  target.addEventListener('click', onClick); target.addEventListener('keydown', onKey);
  return {
    select(tabId) { const tab = tabs().find((t) => t.dataset.id === tabId); if (!tab) fail(`"${tabId}" is the id of no tab`); select(tab, false); },
    get selected() { return selected; },
    update(next) {
      const active = target.ownerDocument.activeElement; const had = target.contains(active) ? active.dataset.id ?? selected : null;
      draw(next?.selected === undefined && Array.isArray(next?.tabs) && next.tabs.some((t) => t?.id === selected) ? { ...next, selected } : next);
      if (had !== null) (tabs().find((t) => t.dataset.id === had) ?? tabs().find((t) => t.dataset.id === selected)).focus({ preventScroll: true });
    },
    destroy() { target.removeEventListener('click', onClick); target.removeEventListener('keydown', onKey); target.replaceChildren(); },
  };
}

export const EXAMPLE_TABS = Object.freeze({
  label: 'Harbourline service',
  tabs: [
    { id: 'today', label: 'Today', text: 'All five quays are open. The 14:20 from Tidewater leaves from berth 3 (fictional).' },
    { id: 'week', label: 'This week', text: 'North Quay closes on Thursday from 22:00 for a load test.' },
    { id: 'notes', label: 'Notes', text: 'Counts are taken at the gate, not on board.' },
  ],
});
