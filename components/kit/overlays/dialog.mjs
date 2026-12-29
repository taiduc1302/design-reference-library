import { renderIcon } from '../icons/index.mjs';
import { fail, nextId, openModal, text, themeName } from './core.mjs';

/**
 * Modal dialog on the native <dialog>: the browser keeps the focus inside, makes the page behind it inert and gives the
 * focus back. Returns { result, element, close }; `result` is a promise of { action, data }: the id of the pressed action
 * (null when the dialog was dismissed) and the fields of the content by name.
 *
 * openDialog({ title, text?, content?, actions?, kind?, closeLabel?, theme? })
 *   content: a DOM node, for example a <div> with form fields; not a <form>, the dialog is one (a form with data-sends="self", as mountForm of the form kit makes, may stand in it). actions: [{ id, label, kind?: 'primary'|'danger'|'plain' }].
 *   kind 'danger': announced as an alert, a click beside the dialog does not close it, and the focus starts on the safe action.
 * Enter in a field presses the primary action, never a dangerous one. The primary action, or without one a dangerous one, asks
 * for the required fields first.
 */
export function openDialog(options) {
  const doc = globalThis.document;
  const { content = null, kind = 'plain', closeLabel = 'Close', theme = 'light' } = options ?? {};
  text(options?.title, 'options.title'); text(closeLabel, 'options.closeLabel'); themeName(theme);
  if (options.text !== undefined) text(options.text, 'options.text');
  if (content !== null && typeof content?.nodeType !== 'number') fail('options.content must be a DOM node; pass words as text');
  // A form that sends itself (mountForm of the form kit) says so; any other would leave the page on Enter and keep its fields from `data`.
  const strange = 'form:not([data-sends="self"])';
  if (content?.matches?.(strange) || content?.querySelector?.(strange)) fail('options.content must not hold a <form>: the dialog is one already, so pass the fields without it');
  if (!['plain', 'danger'].includes(kind)) fail('options.kind must be "plain" or "danger"');
  const actions = options.actions ?? [{ id: 'ok', label: 'OK', kind: 'primary' }];
  if (!Array.isArray(actions) || !actions.length) fail('options.actions must be a list with at least one action');
  actions.forEach((a, i) => {
    text(a?.id, `options.actions[${i}].id`); text(a.label, `options.actions[${i}].label`);
    if (!['primary', 'danger', 'plain', undefined].includes(a.kind)) fail(`options.actions[${i}].kind must be "primary", "danger" or "plain"`);
  });
  const make = (tag, className, words) => { const e = doc.createElement(tag); e.className = className; if (words !== undefined) e.textContent = words; return e; };
  const dialog = make('dialog', 'ko ko-dialog'); const form = make('form', 'ko-dialog__form');
  const head = make('div', 'ko-dialog__head'); const title = make('h2', 'ko-dialog__title', options.title); title.id = nextId(doc);
  const cross = make('button', 'ko-button ko-button--icon'); cross.type = 'button'; cross.innerHTML = renderIcon('x', { size: 20 }); cross.setAttribute('aria-label', closeLabel);
  dialog.setAttribute('aria-labelledby', title.id); dialog.dataset.theme = theme;
  if (kind === 'danger') dialog.setAttribute('role', 'alertdialog');
  head.append(title, cross); form.append(head);
  const body = make('div', 'ko-dialog__body');
  if (options.text !== undefined) { const p = make('p', 'ko-dialog__text', options.text); p.id = nextId(doc); dialog.setAttribute('aria-describedby', p.id); body.append(p); }
  if (content) body.append(content);
  // A button without a type would send the form in the place of the primary action.
  for (const b of body.querySelectorAll('button:not([type])')) b.type = 'button';
  if (body.childNodes.length) form.append(body);
  const foot = make('div', 'ko-dialog__foot');
  const buttons = actions.map((a) => { const b = make('button', `ko-button ko-button--${a.kind ?? 'plain'}`, a.label); b.type = a.kind === 'primary' ? 'submit' : 'button'; b.dataset.action = a.id; foot.append(b); return b; });
  form.append(foot); dialog.append(form); doc.body.append(dialog);

  let answer; const result = new Promise((resolve) => { answer = resolve; });
  let action = null;
  const close = (id = null) => { if (dialog.open) { action = id; dialog.close(); } };
  const main = actions.find((a) => a.kind === 'primary')?.id;
  cross.addEventListener('click', () => close());
  foot.addEventListener('click', (event) => { const b = event.target.closest('button[type=button]'); if (b && (main || !b.classList.contains('ko-button--danger') || form.reportValidity())) close(b.dataset.action); });
  form.addEventListener('submit', (event) => { event.preventDefault(); const by = event.submitter?.dataset.action ?? main; if (by) close(by); });
  dialog.addEventListener('close', () => {
    const data = Object.create(null); // a field may have any name, "constructor" too
    for (const [name, value] of new FormData(form)) data[name] = name in data ? [].concat(data[name], value) : value;
    dialog.remove(); answer({ action, data });
  }, { once: true });
  openModal(dialog, () => { if (kind !== 'danger') close(); });
  const field = content?.nodeType === 1 ? (content.matches('input, select, textarea') ? content : content.querySelector('[autofocus], input:not([type=hidden]):not([disabled]), select:not([disabled]), textarea:not([disabled])')) : null;
  const safe = buttons.find((b) => !b.classList.contains('ko-button--danger'));
  (field ?? (kind === 'danger' ? safe ?? cross : buttons.find((b) => b.type === 'submit') ?? buttons[0])).focus({ preventScroll: !field }); // where not all fits, the title is seen first
  return { result, element: dialog, close };
}
