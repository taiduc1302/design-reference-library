import { renderIcon } from '../icons/index.mjs';
import { fail, nextId, text } from './core.mjs';

/**
 * Modal dialog on the native <dialog>: the browser keeps the focus inside, makes the page behind it inert and gives the
 * focus back. Returns { result, element, close }; `result` is a promise of { action, data }: the id of the pressed action
 * (null when the dialog was dismissed) and the fields of the content by name.
 *
 * openDialog({ title, text?, content?, actions?, kind?, closeLabel?, theme? })
 *   content: a DOM node, for example a <div> with form fields. actions: [{ id, label, kind?: 'primary'|'danger'|'plain' }].
 *   kind 'danger': announced as an alert, a click beside the dialog does not close it, and the focus starts on the safe action.
 * Enter in a field presses the primary action, never a dangerous one.
 */
export function openDialog(options) {
  const doc = globalThis.document;
  const { content = null, kind = 'plain', closeLabel = 'Close', theme = 'light' } = options ?? {};
  text(options?.title, 'options.title'); text(closeLabel, 'options.closeLabel');
  if (options.text !== undefined) text(options.text, 'options.text');
  if (content !== null && typeof content?.nodeType !== 'number') fail('options.content must be a DOM node; pass words as text');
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
  if (body.childNodes.length) form.append(body);
  const foot = make('div', 'ko-dialog__foot');
  const buttons = actions.map((a) => { const b = make('button', `ko-button ko-button--${a.kind ?? 'plain'}`, a.label); b.type = a.kind === 'primary' ? 'submit' : 'button'; b.dataset.action = a.id; foot.append(b); return b; });
  form.append(foot); dialog.append(form); doc.body.append(dialog);

  let answer; const result = new Promise((resolve) => { answer = resolve; });
  let action = null;
  const close = (id = null) => { action = id; if (dialog.open) dialog.close(); };
  cross.addEventListener('click', () => close());
  foot.addEventListener('click', (event) => { const b = event.target.closest('button[type=button]'); if (b) close(b.dataset.action); });
  form.addEventListener('submit', (event) => { event.preventDefault(); const by = event.submitter?.dataset.action ?? actions.find((a) => a.kind === 'primary')?.id; if (by) close(by); });
  let pressedBeside = false;
  const beside = (event) => event.target === dialog;
  dialog.addEventListener('pointerdown', (event) => { pressedBeside = beside(event); });
  dialog.addEventListener('click', (event) => { if (kind !== 'danger' && pressedBeside && beside(event)) close(); });
  dialog.addEventListener('close', () => {
    const data = {};
    for (const [name, value] of new FormData(form)) data[name] = name in data ? [].concat(data[name], value) : value;
    dialog.remove(); answer({ action, data });
  }, { once: true });
  dialog.showModal();
  const field = content?.nodeType === 1 ? (content.matches('input, select, textarea') ? content : content.querySelector('[autofocus], input:not([type=hidden]):not([disabled]), select:not([disabled]), textarea:not([disabled])')) : null;
  const safe = buttons.find((b) => !b.classList.contains('ko-button--danger'));
  (field ?? (kind === 'danger' ? safe ?? cross : buttons.find((b) => b.type === 'submit') ?? buttons[0])).focus();
  return { result, element: dialog, close };
}
