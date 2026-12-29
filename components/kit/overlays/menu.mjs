import { renderIcon, resolveIconName } from '../icons/index.mjs';
import { callback, checkPlace, element, esc, fail, float, nextId, text } from './core.mjs';

export const iconName = (v, path) => (v === undefined || resolveIconName(v) ? v : fail(`${path} is not a name of the icon kit: ${JSON.stringify(v)}`));

function readItems(items) {
  if (!Array.isArray(items) || !items.length) fail('options.items must be a list with at least one item');
  const ids = new Set();
  return items.map((item, i) => {
    if (item === '-') return '-';
    if (!item || typeof item !== 'object') fail(`options.items[${i}] must be an object with id and label, or "-" for a line`);
    text(item.id, `options.items[${i}].id`); text(item.label, `options.items[${i}].label`);
    if (ids.has(item.id)) fail(`options.items[${i}].id "${item.id}" is used twice`);
    ids.add(item.id); iconName(item.icon, `options.items[${i}].icon`);
    if (item.checked !== undefined && typeof item.checked !== 'boolean') fail(`options.items[${i}].checked must be true or false`);
    return item;
  });
}
const row = (item) => (item === '-' ? '<div role="separator" class="ko-line"></div>'
  : `<div role="${item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'}" tabindex="-1" class="ko-item${item.danger ? ' ko-danger' : ''}" data-id="${esc(item.id)}"${item.checked === undefined ? '' : ` aria-checked="${item.checked}"`}${item.disabled ? ' aria-disabled="true"' : ''}>`
    + `<span class="ko-item__icon">${item.checked ? renderIcon('check', { size: 16 }) : item.icon ? renderIcon(item.icon, { size: 16 }) : ''}</span><span class="ko-item__label">${esc(item.label)}</span>${item.hint ? `<span class="ko-item__hint">${esc(item.hint)}</span>` : ''}</div>`);

/**
 * Menu of actions on a button (the ARIA menu button pattern). For a choice of one value use a native <select>.
 * items: [{ id, label, icon?, hint?, disabled?, danger?, checked? } | '-']; onSelect(id, item).
 * Enter, Space, a click and arrow down open it on the first item, arrow up on the last. Inside: arrows go round, Home, End,
 * letters jump, Escape closes and gives the focus back, Tab closes and moves on.
 */
export function attachMenu(button, options) {
  element(button, 'button');
  let items = readItems(options?.items);
  const onSelect = callback(options?.onSelect, 'options.onSelect');
  const { side = 'bottom', align = 'start' } = options; checkPlace(side, align, 'options.');
  const doc = button.ownerDocument; const box = doc.createElement('div');
  box.className = 'ko ko-menu'; box.id = nextId(doc); box.setAttribute('role', 'menu');
  if (!button.id) button.id = nextId(doc);
  box.setAttribute('aria-labelledby', button.id);
  button.setAttribute('aria-haspopup', 'menu'); button.setAttribute('aria-expanded', 'false');
  const draw = () => { box.innerHTML = items.map(row).join(''); };
  draw();
  let hide = null; let typed = ''; let typedAt = 0;
  const all = () => [...box.querySelectorAll('.ko-item')];
  const focus = (item) => { item?.focus({ preventScroll: true }); item?.scrollIntoView({ block: 'nearest' }); };
  const outside = (event) => { if (!box.contains(event.target) && !button.contains(event.target)) close(false); };
  const close = (back) => {
    if (!hide) return;
    const inside = box.contains(doc.activeElement);
    hide(); hide = null; box.remove();
    button.setAttribute('aria-expanded', 'false'); button.removeAttribute('aria-controls');
    doc.removeEventListener('pointerdown', outside, true);
    if (back || (back === undefined && inside)) button.focus({ preventScroll: true });
  };
  const open = (which = 'first') => {
    if (hide) return;
    box.dataset.theme = button.closest('[data-theme]')?.dataset.theme ?? 'light';
    // The focus can be on a button that the reader has scrolled away.
    button.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    hide = float(box, button, { side, align }, () => close());
    button.setAttribute('aria-expanded', 'true'); button.setAttribute('aria-controls', box.id);
    doc.addEventListener('pointerdown', outside, true);
    const list = all(); focus(which === 'last' ? list[list.length - 1] : list[0]);
  };
  const choose = (node) => {
    if (!node || node.getAttribute('aria-disabled') === 'true') return;
    const item = items.find((k) => k !== '-' && k.id === node.dataset.id);
    close(true); onSelect?.(item.id, item);
  };
  // A key that is held down opens and chooses once.
  const heldDown = (event) => event.repeat && (event.key === 'Enter' || event.key === ' ');
  const onButtonKey = (event) => { if (heldDown(event)) event.preventDefault(); else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); open(event.key === 'ArrowUp' ? 'last' : 'first'); } };
  const onButton = () => (hide ? close(true) : open());
  const onKey = (event) => {
    const list = all(); const at = list.indexOf(doc.activeElement);
    const go = { ArrowDown: (at + 1) % list.length, ArrowUp: (at - 1 + list.length) % list.length, Home: 0, End: list.length - 1 }[event.key];
    if (heldDown(event)) { event.preventDefault(); return; }
    if (go !== undefined) focus(list[go]);
    else if (event.key === 'Escape') { event.stopPropagation(); close(true); }
    else if (event.key === 'Tab') { close(true); return; }
    else if (event.key === 'Enter' || event.key === ' ') choose(list[at]);
    else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      typed = event.timeStamp - typedAt < 700 ? typed + event.key.toLowerCase() : event.key.toLowerCase(); typedAt = event.timeStamp;
      const same = [...typed].every((c) => c === typed[0]);
      const word = same ? typed[0] : typed; const from = at + (typed.length === 1 || same ? 1 : 0);
      focus([...list.slice(from), ...list.slice(0, from)].find((k) => k.querySelector('.ko-item__label').textContent.trim().toLowerCase().startsWith(word)));
    } else return;
    event.preventDefault();
  };
  const onClick = (event) => choose(event.target.closest('.ko-item'));
  let spot = ''; // Safari sends a move also when the rows scroll under a pointer that lies still: End would lose its row
  const onMove = (event) => { const now = `${event.screenX} ${event.screenY}`; if (now === spot) return; spot = now; const item = event.target.closest('.ko-item'); if (item && item !== doc.activeElement) item.focus({ preventScroll: true }); };
  button.addEventListener('click', onButton); button.addEventListener('keydown', onButtonKey);
  box.addEventListener('keydown', onKey); box.addEventListener('click', onClick); box.addEventListener('pointermove', onMove);
  return {
    open, close: () => close(),
    update(next) { items = readItems(next?.items); const id = doc.activeElement?.dataset?.id; draw(); if (hide) focus(all().find((k) => k.dataset.id === id) ?? all()[0]); },
    destroy() {
      close(); button.removeEventListener('click', onButton); button.removeEventListener('keydown', onButtonKey);
      button.removeAttribute('aria-haspopup'); button.removeAttribute('aria-expanded');
    },
  };
}
