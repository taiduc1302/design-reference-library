import { checkPlace, element, fail, float, nextId, text } from './core.mjs';

/**
 * Tooltip for an element that can take the focus. Shown on hover after a short wait and at once on keyboard focus;
 * it stays while the pointer is on it, and Escape hides it (WCAG 1.4.13). The text describes the element; it does not name it,
 * unless `names: true` (for a button that holds only an icon).
 * A tooltip does not exist for touch: a text the reader needs belongs in the page.
 */
export function attachTooltip(trigger, options) {
  element(trigger, 'trigger');
  const { side = 'top', align = 'center', delay = 400, names = false } = options ?? {};
  let words = text(options?.text, 'options.text');
  if (!(delay >= 0 && delay <= 5000)) fail('options.delay must be a number of milliseconds from 0 to 5000');
  checkPlace(side, align, 'options.');
  const doc = trigger.ownerDocument; const box = doc.createElement('div');
  box.className = 'ko ko-tip'; box.id = nextId(doc); box.setAttribute('role', 'tooltip'); box.textContent = words;
  const relation = names ? 'aria-labelledby' : 'aria-describedby';
  const before = trigger.getAttribute(relation);
  let hide = null; let timer = 0;
  const wait = (ms, run) => { clearTimeout(timer); timer = setTimeout(run, ms); };
  const close = () => { clearTimeout(timer); hide?.(); hide = null; if (box.parentNode !== doc.body) doc.body.append(box); doc.removeEventListener('keydown', onKey, true); };
  const open = () => { clearTimeout(timer); if (hide && box.isConnected) return; close(); box.dataset.theme = trigger.closest('[data-theme]')?.dataset.theme ?? 'light'; hide = float(box, trigger, { side, align, gap: 8 }, close); doc.addEventListener('keydown', onKey, true); };
  function onKey(event) { if (event.key !== 'Escape') return; if (box.matches(':popover-open')) { event.stopPropagation(); event.preventDefault(); } close(); } // not one that has gone with its dialog
  // The box is in the page from the start, so that the relation always points at something.
  box.setAttribute('popover', 'manual'); doc.body.append(box);
  trigger.setAttribute(relation, before && !names ? `${before} ${box.id}` : box.id);
  const enter = (e) => { if (e.pointerType !== 'touch') wait(hide ? 0 : delay, open); };
  const leave = () => wait(120, () => { if (!trigger.matches(':focus-visible')) close(); });
  const focus = () => { if (trigger.matches(':focus-visible')) open(); };
  const events = [[trigger, 'pointerenter', enter], [trigger, 'pointerleave', leave], [box, 'pointerenter', () => clearTimeout(timer)], [box, 'pointerleave', leave], [trigger, 'focus', focus], [trigger, 'blur', close], [trigger, 'click', close]];
  for (const [on, name, run] of events) on.addEventListener(name, run);
  return {
    open, close,
    update(next) { words = text(next?.text, 'text'); box.textContent = words; },
    destroy() {
      close(); for (const [on, name, run] of events) on.removeEventListener(name, run);
      // Only its own id goes: another tooltip may have joined since.
      const rest = (trigger.getAttribute(relation) ?? '').split(/\s+/).filter((id) => id && id !== box.id).join(' ') || (names ? before : null);
      if (rest) trigger.setAttribute(relation, rest); else trigger.removeAttribute(relation);
      box.remove();
    },
  };
}
