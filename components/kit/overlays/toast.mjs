import { renderIcon } from '../icons/index.mjs';
import { callback, fail, nextId, text, themeName } from './core.mjs';

const KINDS = { info: 'info', success: 'circle-check', warning: 'triangle-alert', error: 'circle-alert' };

/**
 * Short messages in a corner. createToaster({ limit?, duration?, label?, closeLabel?, theme? }) → { show, clear, destroy }.
 * show({ text, kind?, action?: { label, onPress }, duration? }) → close().
 *
 * A message leaves after `duration` (5 s, at least 50 ms per character). The clock stands still while the pointer or the
 * focus is on the messages or the tab is hidden. A message with an action, a warning or an error stays until it is closed: nobody
 * should lose the only way to undo something, so `limit` counts only against those that leave by themselves. Errors are announced at once, the rest when the reader is idle.
 * Do not use it for what must be answered (openDialog) or what stays true (text in the page).
 */
export function createToaster(options) {
  const doc = globalThis.document;
  const { limit = 3, duration = 5000, label = 'Notifications', closeLabel = 'Close', theme = 'light' } = options ?? {};
  if (!Number.isInteger(limit) || limit < 1 || limit > 10) fail('options.limit must be a whole number from 1 to 10');
  if (!(duration >= 1000 && duration <= 60000)) fail('options.duration must be a number of milliseconds from 1000 to 60000');
  text(label, 'options.label'); text(closeLabel, 'options.closeLabel'); themeName(theme);
  const region = doc.createElement('section');
  region.className = 'ko ko-toasts'; region.dataset.theme = theme; region.id = nextId(doc); region.setAttribute('aria-label', label); region.tabIndex = -1; region.setAttribute('popover', 'manual');
  // Two live regions that exist before any message: a region that arrives with its text is often not read.
  const polite = doc.createElement('div'); polite.className = 'ko-sr'; polite.setAttribute('role', 'status');
  const urgent = doc.createElement('div'); urgent.className = 'ko-sr'; urgent.setAttribute('role', 'alert');
  const list = doc.createElement('ol'); list.className = 'ko-toasts__list'; list.setAttribute('role', 'list');
  region.append(list); doc.body.append(polite, urgent, region);
  const live = new Map(); // node → { left, since, timer }
  let held = false; let back = null;
  // A finger that is gone leaves :hover on what it touched until the next touch elsewhere: that is no pointer on the message.
  let lifted = false; const over = (node) => !lifted && node.matches(':hover');
  const run = (node) => { const t = live.get(node); if (!t || t.left === Infinity || t.timer) return; t.since = performance.now(); t.timer = setTimeout(() => remove(node), Math.min(t.left, 2 ** 31 - 1)); }; // a longer timer would run at once
  const stop = (node) => { const t = live.get(node); if (!t?.timer) return; clearTimeout(t.timer); t.timer = 0; t.left = Math.max(800, t.left - (performance.now() - t.since)); };
  // The region itself takes the focus from a press beside a button, and in Safari from every press: that is nobody reading.
  const settle = () => { const hold = doc.hidden || over(region) || (region.contains(doc.activeElement) && doc.activeElement !== region); if (hold === held) return; held = hold; for (const n of live.keys()) (held ? stop : run)(n); };
  const remove = (node) => {
    if (!live.has(node)) return;
    stop(node); live.delete(node);
    if (node.contains(doc.activeElement)) {
      // By keyboard on to the next message; after a press with the mouse back to where the reader was, or the next one would never leave.
      const byKey = doc.activeElement.matches(':focus-visible'); const next = byKey && (node.nextElementSibling ?? node.previousElementSibling)?.querySelector('button');
      if (next) next.focus(); else if (back?.isConnected) back.focus({ preventScroll: !byKey });
    }
    node.remove();
    if (!live.size) { if (region.matches(':popover-open')) region.hidePopover(); held = false; } else settle();
  };
  // One after the other: a text that is replaced at once is not read. While a modal dialog is open everything outside it is silent, so
  // the live region stands in the dialog, and is back in the page for the first message after it.
  const waiting = new Map([[polite, []], [urgent, []]]); const busy = new Set();
  const speak = (where) => {
    const line = waiting.get(where); let next; busy.delete(where);
    do next = line.shift(); while (next && !live.has(next.node)); // closed before its turn: it takes no time
    if (!next) return;
    busy.add(where); const home = doc.activeElement?.closest('dialog:modal') ?? [...doc.querySelectorAll('dialog:modal')].pop() ?? doc.body;
    where.textContent = ''; if (where.parentNode !== home) home.append(where);
    setTimeout(() => { where.textContent = next.words; }, 50); setTimeout(speak, 400, where);
  };
  const say = (where, words, node) => { waiting.get(where).push({ words, node }); if (!busy.has(where)) speak(where); };
  const onFocus = (event) => { if (!region.contains(event.relatedTarget)) back = event.relatedTarget; settle(); };
  const later = () => setTimeout(settle, 0);
  region.addEventListener('pointerenter', () => { lifted = false; settle(); }); region.addEventListener('pointerleave', (event) => { lifted = event.pointerType === 'touch'; later(); }); region.addEventListener('focusin', onFocus); region.addEventListener('focusout', later); doc.addEventListener('visibilitychange', settle);
  return {
    show(message) {
      const m = typeof message === 'string' ? { text: message } : message ?? {};
      const kind = m.kind ?? 'info';
      text(m.text, 'text'); if (!Object.hasOwn(KINDS, kind)) fail(`kind must be ${Object.keys(KINDS).map((k) => `"${k}"`).join(', ')}`);
      if (m.action) { text(m.action.label, 'action.label'); callback(m.action.onPress, 'action.onPress'); }
      if (m.duration !== undefined && !(m.duration >= 1000)) fail('duration must be at least 1000 ms, or Infinity');
      const node = doc.createElement('li'); node.className = `ko-toast ko-toast--${kind}`;
      node.innerHTML = `<span class="ko-toast__icon">${renderIcon(KINDS[kind], { size: 18 })}</span>`;
      const words = doc.createElement('span'); words.className = 'ko-toast__text'; words.textContent = m.text; node.append(words);
      const close = () => remove(node);
      if (m.action) { const b = doc.createElement('button'); b.type = 'button'; b.className = 'ko-button ko-button--quiet'; b.textContent = m.action.label; b.addEventListener('click', () => { close(); m.action.onPress?.(); }); node.append(b); }
      const cross = doc.createElement('button'); cross.type = 'button'; cross.className = 'ko-button ko-button--icon'; cross.innerHTML = renderIcon('x', { size: 16 }); cross.setAttribute('aria-label', closeLabel); cross.addEventListener('click', close); node.append(cross);
      const stays = m.action || kind === 'error' || kind === 'warning';
      live.set(node, { left: m.duration ?? (stays ? Infinity : Math.max(duration, m.text.length * 50)), timer: 0, since: 0 });
      list.append(node);
      // Full: the oldest message that may leave by itself goes, but not one that the reader is on.
      while (live.size > limit) { const old = [...live.keys()].find((n) => n !== node && live.get(n).left !== Infinity && !over(n) && !n.contains(doc.activeElement)); if (!old) break; remove(old); }
      if (!region.matches(':popover-open')) region.showPopover();
      settle(); if (!held) region.scrollTop = region.scrollHeight;
      say(kind === 'error' ? urgent : polite, m.text, node);
      if (!held) run(node);
      return close;
    },
    clear() { for (const n of [...live.keys()]) remove(n); },
    destroy() { for (const n of [...live.keys()]) remove(n); doc.removeEventListener('visibilitychange', settle); polite.remove(); urgent.remove(); region.remove(); },
  };
}
