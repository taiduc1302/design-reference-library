/**
 * Forms kit: a form from plain JSON, with labels, hints, checks and errors that say what to do.
 *   renderForm(form, options) → HTML string
 *   mountForm(host, form, options) → { values, read, check, set, setErrors, destroy }
 *   checkForm(form, answers, options) → { values, errors }     the same check without a page, for a server
 *   readPosted(form, formData) → answers                       what a browser posts by itself, for checkForm
 * An answer is checked when the reader leaves the field after a change, a missing one only when the form is sent; an error goes away as soon as
 * it is repaired. Original code.
 */
import { callback, element, nextId } from '../overlays/core.mjs';
import { asked, checkField, esc, fail, fill, readForm, readLabels, text as words, written } from './check.mjs';

export { checkForm, readPosted, readNumber, FormError, FIELD_TYPES, LABELS, LIMITS } from './check.mjs';
export { EXAMPLE_REPORT } from './examples.mjs';

function readOptions(options, live) {
  const o = options ?? {}; const allowed = ['id', 'theme', 'className', 'labels', 'decimal', 'values', 'errors', 'headingLevel', 'action', 'method', ...(live ? ['onSubmit', 'onChange', 'result'] : [])];
  for (const k of Object.keys(o)) if (!allowed.includes(k)) fail(`options.${k} is not an option; use ${allowed.join(', ')}`);
  const { id = 'kf', theme = 'light', className = '', decimal = '.', values = {}, errors = {}, headingLevel = 2, method = 'post' } = o;
  if (typeof id !== 'string' || !/^[A-Za-z][\w-]*$/.test(id)) fail('options.id must begin with a letter and hold letters, digits, - and _ only'); if (!['light', 'dark', 'auto'].includes(theme)) fail('options.theme must be "light", "dark" or "auto"'); if (typeof className !== 'string' || !/^[\w -]*$/.test(className)) fail('options.className must be class names'); if (!['.', ','].includes(decimal)) fail('options.decimal must be "." or ","');
  if (![1, 2, 3, 4, 5].includes(headingLevel)) fail('options.headingLevel must be 1 to 5'); if (!['get', 'post'].includes(method)) fail('options.method must be "get" or "post"'); for (const [k, v] of Object.entries({ values, errors })) if (v === null || typeof v !== 'object' || Array.isArray(v)) fail(`options.${k} must be an object`);
  if (o.action !== undefined && (typeof o.action !== 'string' || !/^(https:\/\/|\/(?![\/\\])|\.{1,2}\/|[\w.-]+(\/|\?|$))/.test(o.action) || /[\s\\]/.test(o.action))) fail('options.action must be an https address or a path');
  return { id, theme, className, decimal, values, errors, headingLevel, method, action: o.action, labels: readLabels(o.labels), onSubmit: callback(o.onSubmit, 'options.onSubmit'), onChange: callback(o.onChange, 'options.onChange'), result: callback(o.result, 'options.result') };
}

/** Answers to put into the fields, by id, each of the kind its field holds. */
const fits = (form, values, path) => {
  for (const [id, v] of Object.entries(values)) {
    const f = form.fields.find((x) => x.id === id); if (!f) fail(`${path}.${id} is not a field of this form`); if (v === null || v === undefined || f.type === 'file') continue;
    const [right, kind] = f.type === 'checks' ? [Array.isArray(v) && v.every((x) => typeof x === 'string'), 'a list of texts'] : f.type === 'check' ? [typeof v === 'boolean', 'true or false'] : [['string', 'number'].includes(typeof v), 'a text or a number']; if (!right) fail(`${path}.${id} must be ${kind}`);
  }
};
const named = (form, errors, path) => { for (const [id, e] of Object.entries(errors)) { words(e, `${path}.${id}`); if (id && !form.fields.some((f) => f.id === id)) fail(`${path}.${id} is not a field of this form`); } };
/** What stands in a field for an answer. A number is written for the reader; a text is the reader's own and stays as it is. */
const standing = (field, v, o) => (v === null || v === undefined ? '' : field.type === 'number' && typeof v === 'number' ? written(v, o.decimal) : String(v));
/** What a slider holds for an answer, as the browser does it: inside min and max, on the nearest step. */
const slot = (field, v) => { const n = v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? field.min : Math.min(Math.max(Number(v), field.min), field.max); const last = Math.floor((field.max - field.min) / field.step + 1e-9); return Number((field.min + Math.min(Math.round((n - field.min) / field.step), last) * field.step).toPrecision(12)); };

const errorHtml = (o, error) => (error ? `<span class="kf-unseen">${esc(o.labels.error)} </span>${esc(error)}` : '');
/** The list at the top names the question; at the question itself the message stands alone. A question that is not there gets no link. */
const inList = (label, error) => (/[?!.:]$/.test(label) ? `${label} ${error}` : `${label}: ${error}`);
const summaryInner = (form, o, errors, there) => { const list = form.fields.filter((f) => errors[f.id]); if (!list.length && !errors['']) return ''; const H = `h${o.headingLevel + 1}`; const head = errors[''] ?? (list.length === 1 ? o.labels.problems : fill(o.labels.problemsMany, { n: list.length })); return `<${H} id="${o.id}--problems">${esc(head)}</${H}>${list.length ? `<ul>${list.map((f) => { const said = esc(inList(f.label, errors[f.id])); return `<li>${there(f) ? `<a href="#${o.id}-${f.id}" data-to="${f.id}">${said}</a>` : said}</li>`; }).join('')}</ul>` : ''}`; };
const countText = (o, field, value) => { const n = field.maxLength - [...String(value ?? '')].length; return fill(n >= 0 ? (n === 1 ? o.labels.leftOne : o.labels.left) : n === -1 ? o.labels.overOne : o.labels.over, { n: Math.abs(n) }); };

const slideText = (field, value, o) => [field.before, written(value, o.decimal), field.unit].filter(Boolean).join(' ');
/** What `result` returned: a text, or { value, label, text, rows: [[name, value]] }. */
function resultHtml(r) {
  if (r === null || r === undefined || r === '') return ''; if (typeof r === 'string') return `<p>${esc(r)}</p>`; if (typeof r !== 'object') fail('options.result must return a text or { value, label, text, rows }'); for (const k of Object.keys(r)) if (!['value', 'label', 'text', 'rows'].includes(k)) fail(`the result's ${k} is not a member; use value, label, text, rows`); if (r.rows !== undefined && !(Array.isArray(r.rows) && r.rows.every((row) => Array.isArray(row) && row.length === 2))) fail("the result's rows must be a list of [name, value]");
  return `${r.label === undefined ? '' : `<span class="kf-result-label">${esc(r.label)}</span>`}${r.value === undefined ? '' : `<strong>${esc(r.value)}</strong>`}${r.rows === undefined ? '' : `<dl>${r.rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`}${r.text === undefined ? '' : `<p>${esc(r.text)}</p>`}`;
}

function fieldHtml(form, field, o) {
  const id = `${o.id}-${field.id}`; const value = o.values[field.id]; const error = Object.hasOwn(o.errors, field.id) ? o.errors[field.id] : ''; const group = ['radio', 'checks'].includes(field.type); const hint = field.hint ? `<p class="kf-hint" id="${id}--hint">${esc(field.hint)}</p>` : '';
  const described = [field.hint && `${id}--hint`, field.type !== 'range' && field.unit && `${id}--unit`, field.type !== 'range' && field.before && `${id}--before`, `${id}--error`, field.type === 'textarea' && field.maxLength && `${id}--count`].filter(Boolean).join(' ');
  const same = `name="${field.id}" aria-describedby="${described}"${error ? ' aria-invalid="true"' : ''}`; const on = asked(form, field, o.values);
  // A field that is not asked for is out of reach for the browser too: not required, not sent.
  const need = !on ? ' disabled' : field.required ? ' required' : ''; const auto = field.autocomplete ? ` autocomplete="${esc(field.autocomplete)}"` : ''; const shown = on ? '' : ' hidden';
  const optional = field.required || ['check', 'range'].includes(field.type) ? '' : ` <span class="kf-optional">(${esc(o.labels.optional)})</span>`; const wrong = `<p class="kf-error" id="${id}--error">${errorHtml(o, error)}</p>`; const open = `class="kf-field kf-${field.size}" data-field="${field.id}"${error ? ' data-wrong' : ''}${shown}`; const text = standing(field, value, o);
  if (group) {
    const picked = field.type === 'radio' ? [value] : Array.isArray(value) ? value : [];
    return `<fieldset ${open} id="${id}--group" aria-describedby="${described}"><legend>${esc(field.label)}${optional}</legend>${hint}${wrong}${field.options.map((c, i) => `<div class="kf-choice"><input type="${field.type === 'radio' ? 'radio' : 'checkbox'}" id="${id}${i ? `--${i}` : ''}" name="${field.id}" value="${esc(c.value)}"${picked.includes(c.value) ? ' checked' : ''}${field.type === 'radio' || !on ? need : ''}${c.hint ? ` aria-describedby="${id}--${i}-hint"` : ''}><label for="${id}${i ? `--${i}` : ''}">${esc(c.label)}</label>${c.hint ? `<p class="kf-hint" id="${id}--${i}-hint">${esc(c.hint)}</p>` : ''}</div>`).join('')}</fieldset>`;
  }
  if (field.type === 'check') return `<div ${open}>${wrong}<div class="kf-choice"><input type="checkbox" id="${id}" value="yes" ${same}${value === true ? ' checked' : ''}${need}><label for="${id}">${esc(field.label)}</label>${hint}</div></div>`;
  let control;
  if (field.type === 'select') control = `<select id="${id}" ${same}${need}${auto}><option value="">${esc(o.labels.choose)}</option>${field.options.map((c) => `<option value="${esc(c.value)}"${c.value === value ? ' selected' : ''}>${esc(c.label)}</option>`).join('')}</select>`;
  else if (field.type === 'range') { const now = slot(field, value); control = `<span class="kf-slide"><input type="range" id="${id}" ${same} min="${field.min}" max="${field.max}" step="${field.step}" value="${now}"${need}><output for="${id}">${esc(slideText(field, now, o))}</output></span>`; }
  else if (field.type === 'textarea') control = `<textarea id="${id}" ${same} rows="${field.rows}"${need}${auto}>\n${esc(text)}</textarea>${field.maxLength ? `<p class="kf-count" id="${id}--count">${esc(countText(o, field, text))}</p><span class="kf-unseen" role="status"></span>` : ''}`;
  else if (field.type === 'file') control = `<input type="file" id="${id}" ${same}${need}${field.multiple ? ' multiple' : ''}${field.accept ? ` accept="${field.accept.join(',')}"` : ''}>`;
  else {
    // The number pads of a phone have no minus.
    const [kind, mode] = { number: ['text', field.min < 0 ? '' : field.whole ? 'numeric' : 'decimal'], email: ['email', ''], tel: ['tel', ''], url: ['url', ''], date: ['date', ''], time: ['time', ''], text: ['text', ''] }[field.type]; const edge = ['date', 'time'].includes(field.type) ? `${field.min ? ` min="${field.min}"` : ''}${field.max ? ` max="${field.max}"` : ''}` : '';
    control = `<input type="${kind}" id="${id}" ${same} value="${esc(text)}"${mode ? ` inputmode="${mode}"` : ''}${edge}${need}${auto}>`; if (field.unit || field.before) control = `<span class="kf-with">${field.before ? `<span id="${id}--before">${esc(field.before)}</span>` : ''}${control}${field.unit ? `<span id="${id}--unit">${esc(field.unit)}</span>` : ''}</span>`;
  }
  return `<div ${open}><label for="${id}">${esc(field.label)}${optional}</label>${hint}${wrong}${control}</div>`;
}

function html(form, o) {
  fits(form, o.values, 'options.values'); named(form, o.errors, 'options.errors');
  const H = `h${o.headingLevel}`; const S = `h${o.headingLevel + 1}`; const wide = form.fields.some((f) => f.type === 'file') ? ' enctype="multipart/form-data"' : ''; const summary = summaryInner(form, o, o.errors, (f) => asked(form, f, o.values));
  return `<form class="kf${o.className ? ` ${o.className}` : ''}" id="${o.id}" data-theme="${o.theme}"${form.title ? ` aria-labelledby="${o.id}--title"` : ''}${o.action ? ` action="${esc(o.action)}"` : ''} method="${o.method}"${o.method === 'post' ? wide : ''}>${form.title ? `<${H} class="kf-title" id="${o.id}--title">${esc(form.title)}</${H}>` : ''}${form.text ? `<p class="kf-text">${esc(form.text)}</p>` : ''}<div class="kf-summary" role="group" aria-labelledby="${o.id}--problems" tabindex="-1"${summary ? '' : ' hidden'}>${summary}</div>${form.sections.map((s) => `<div class="kf-section"${s.title ? ' role="group"' : ''}${s.title ? ` aria-label="${esc(s.title)}"` : ''}>${s.title ? `<${S}>${esc(s.title)}</${S}>` : ''}${s.text ? `<p class="kf-text">${esc(s.text)}</p>` : ''}<div class="kf-grid">${s.fields.map((f) => fieldHtml(form, f, o)).join('')}</div></div>`).join('')}${o.result ? '<div class="kf-result" role="status" hidden></div>' : ''}<div class="kf-end">${form.submit === false ? '' : `<button type="submit" class="kf-send">${esc(form.submit ?? o.labels.submit)}</button>`}<p class="kf-state" role="status"></p></div></form>`;
}

export function renderForm(form, options) { return html(readForm(form), readOptions(options)); }

export function mountForm(host, input, options) {
  element(host, 'host'); const form = readForm(input); const doc = host.ownerDocument; const win = doc.defaultView;
  // Built in a template, because the parser drops a <form> inside a <form>, such as the one of a dialog. An id that is on the page already would lead a label to the other form.
  const build = (id) => { const o = readOptions({ ...options, id }, true); const made = doc.createElement('template'); made.innerHTML = html(form, o); const taken = [...made.content.querySelectorAll('[id]')].some((e) => { const there = doc.getElementById(e.getAttribute('id')); return there && !host.contains(there); }); return { o, made: made.content, taken }; };
  let built; if (options?.id === undefined) do built = build(nextId(doc).replace(/^ko/, 'kf')); while (built.taken); else { built = build(options.id); if (built.taken) fail(`options.id "${options.id}" is taken on this page; give each form its own`); }
  const { o } = built; const errors = { ...o.errors }; const changed = new Set(); const left = new Set(); let busy = false; let sent = false; let tried = Object.keys(errors).length > 0; let gone = false; let pressed = false; let told = ''; let speak = 0;
  host.replaceChildren(built.made); const root = host.querySelector('form'); root.noValidate = true; root.dataset.sends = 'self'; /* read by the dialog of the overlay kit */ const summary = root.querySelector('.kf-summary'); const state = root.querySelector('.kf-state'); const send = root.querySelector('.kf-send'); const result = root.querySelector('.kf-result'); const sections = root.querySelectorAll('.kf-section');
  const box = (id) => root.querySelector(`[data-field="${id}"]`); const controls = (id) => [...box(id).querySelectorAll('input, select, textarea')]; const byId = (id) => form.fields.find((f) => f.id === id);

  const raw = (field) => { const c = controls(field.id); if (field.type === 'radio') return c.find((x) => x.checked)?.value; if (field.type === 'checks') return c.filter((x) => x.checked).map((x) => x.value); if (field.type === 'check') return c[0].checked; if (field.type === 'file') return [...c[0].files]; if (field.type === 'range') return Number(c[0].value); return c[0].validity?.badInput ? '?' : c[0].value; };
  const all = () => Object.fromEntries(form.fields.map((f) => [f.id, raw(f)]));
  const show = (id, error) => {
    if (error) errors[id] = error; else delete errors[id]; const b = box(id); b.toggleAttribute('data-wrong', Boolean(error)); root.querySelector(`#${o.id}-${id}--error`).innerHTML = errorHtml(o, error);
    // A group carries its error in its description; aria-invalid belongs on single controls and on boxes of a list.
    for (const c of controls(id)) if (error) c.setAttribute('aria-invalid', 'true'); else c.removeAttribute('aria-invalid');
  };
  /** All answers as they stand, checked, without showing an error. */
  const read = () => { const now = all(); const values = {}; const wrong = {}; for (const f of form.fields) if (asked(form, f, now)) { const r = checkField(f, now[f.id], o.labels, o.decimal); if (r.error) wrong[f.id] = r.error; else values[f.id] = r.value; } return { values, errors: wrong }; };
  // The slider says its value with unit; the text beside it would say the same once more.
  const slide = (field) => { if (field.type !== 'range') return; const said = slideText(field, raw(field), o); const out = box(field.id).querySelector('output'); out.setAttribute('aria-live', 'off'); out.textContent = said; controls(field.id)[0].setAttribute('aria-valuetext', said); };
  /** If `result` throws, the old result goes: it belongs to other answers. */
  const answer = () => { if (!o.result) return; const { values, errors: wrong } = read(); let inner = ''; try { inner = resultHtml(o.result(values, wrong)); } finally { if (inner !== told) { told = inner; result.innerHTML = inner; } result.hidden = !inner; } };
  const sum = () => { const inner = summaryInner(form, o, errors, (f) => !box(f.id).hidden); summary.innerHTML = inner; summary.hidden = !inner; };
  /** The list opens when the form is sent; from then on it follows. */
  const follow = () => { if (!summary.hidden) sum(); };
  const reveal = () => { const now = all(); let moved = false; for (const f of form.fields) if (f.when) { const on = asked(form, f, now); if (box(f.id).hidden === on) { moved = true; box(f.id).hidden = !on; for (const c of controls(f.id)) { c.disabled = !on; c.required = on && f.required && f.type !== 'checks'; } if (!on && errors[f.id]) show(f.id); } } if (moved) follow(); };
  const count = (field) => { if (field.type !== 'textarea' || !field.maxLength) return; const p = root.querySelector(`#${o.id}-${field.id}--count`); p.textContent = countText(o, field, raw(field)); p.toggleAttribute('data-over', [...raw(field)].length > field.maxLength); };
  /** Near the limit the count is also said, a second after the last letter; in a place of its own, not over what became of the sending. */
  const say = (field) => { win.clearTimeout(speak); const p = box(field.id).querySelector('.kf-count + [role=status]'); if (!p) return; p.textContent = ''; speak = win.setTimeout(() => { if (field.maxLength - [...raw(field)].length <= field.maxLength * 0.1) p.textContent = countText(o, field, raw(field)); }, 1000); };
  const check = () => { tried = true; const now = all(); const values = {}; for (const f of form.fields) { if (!asked(form, f, now)) { if (errors[f.id]) show(f.id); continue; } const r = checkField(f, now[f.id], o.labels, o.decimal); show(f.id, r.error); if (!r.error) values[f.id] = r.value; } delete errors['']; sum(); return { values, errors: { ...errors } }; };
  const setErrors = (next) => { if (next === null || typeof next !== 'object') fail('errors must be an object'); named(form, next, 'errors'); for (const f of form.fields) if (errors[f.id] || next[f.id]) show(f.id, next[f.id]); if (next['']) errors[''] = next['']; else delete errors['']; sum(); if (Object.keys(errors).length) { sent = false; summary.focus(); } };
  /** The errors onSubmit returned. A server may answer in any shape; what has no place in the form still has to tell the reader that nothing was stored. */
  const heard = (given) => {
    const next = {}; let odd = false; for (const [id, e] of typeof given === 'object' ? Object.entries(given) : [[null, given]]) { const said = Array.isArray(e) && e.every((x) => typeof x === 'string') ? e.join(' ') : e; if ((id === '' || byId(id)) && typeof said === 'string' && said.trim()) next[id] = said; else odd = true; }
    if (odd) { console.error('Forms kit: onSubmit returned errors that are not { id of a field: text }', given); next[''] ??= o.labels.failed; } return next;
  };

  /** A wrong answer is named when its field was left; a missing one is not. */
  const look = (id) => { if (gone || !changed.has(id) || errors[id] || box(id).hidden) return; const field = byId(id); const r = checkField({ ...field, required: false }, raw(field), o.labels, o.decimal); if (r.error) { show(id, r.error); follow(); } };
  // An error makes the page longer. While a button or a finger is down it waits, or the thing being pressed would move away and miss its click.
  const onPress = (event) => { pressed = event.type === 'mousedown'; if (!pressed) win.setTimeout(() => { if (pressed) return; const at = root.getRootNode().activeElement; for (const id of left) if (!box(id).contains(at)) look(id); left.clear(); if (!root.contains(at)) presses(false); }); };
  // The press may be anywhere on the page, so the page is listened to, but only while the reader is in the form.
  const presses = (on) => { for (const name of ['mousedown', 'mouseup']) if (on) doc.addEventListener(name, onPress, true); else doc.removeEventListener(name, onPress, true); }; const onEnter = () => presses(true);
  const onLeave = (event) => { const b = event.target.closest('[data-field]'); if (!b || b.contains(event.relatedTarget)) return; if (pressed) left.add(b.dataset.field); else look(b.dataset.field); };
  const onInput = (event) => {
    const id = event.target.closest('[data-field]')?.dataset.field; if (!id) return; if (pressed) onPress(event); const field = byId(id); changed.add(id); sent = false; count(field); say(field); slide(field); reveal(); if (!busy) state.textContent = '';
    // Before the first sending a field that is emptied again is not wrong, only empty.
    if (errors[id]) { const r = checkField(tried ? field : { ...field, required: false }, raw(field), o.labels, o.decimal); if (r.error !== errors[id]) { show(id, r.error); follow(); } } try { answer(); } finally { o.onChange?.(id, raw(field), read()); }
  };
  const onClick = (event) => { const a = event.target.closest('a[data-to]'); if (!a) return; event.preventDefault(); const c = controls(a.dataset.to); const to = c.find((x) => x.checked) ?? c[0]; to.focus(); box(a.dataset.to).scrollIntoView({ block: 'center' }); };
  const onSend = async (event) => {
    // A form around this one, such as the one of a dialog, is not being sent. Without onSubmit and without an address nothing leaves the page, not even by Enter.
    if (host.closest('form')) event.stopPropagation(); if (o.onSubmit || o.action === undefined) event.preventDefault(); if (busy || sent) return;
    win.clearTimeout(speak); const r = check(); if (Object.keys(r.errors).length) { event.preventDefault(); state.textContent = ''; summary.focus(); return; } if (!o.onSubmit) return;
    // What is on its way can no longer be changed. WebKit would still take letters in the field that has the focus.
    const at = doc.activeElement; if (at !== send && root.contains(at)) at.blur(); const hold = (on) => { busy = on; for (const s of sections) s.inert = on; if (on) { send?.setAttribute('aria-disabled', 'true'); root.setAttribute('aria-busy', 'true'); } else { send?.removeAttribute('aria-disabled'); root.removeAttribute('aria-busy'); } };
    hold(true); state.textContent = o.labels.sending; let next = {}; let done = o.labels.sent;
    try { const reply = await o.onSubmit(r.values); if (reply?.errors) next = heard(reply.errors); else if (typeof reply?.message === 'string') done = reply.message; } catch (e) { console.error(e); next = { '': o.labels.failed }; }
    if (gone) return; hold(false); if (Object.keys(next).length) { state.textContent = ''; setErrors(next); return; }
    // The same answers are not sent twice: the second press of a double click may come after the reply.
    state.textContent = done; sent = true; tried = false; changed.clear(); if (doc.activeElement === doc.body) at?.focus({ preventScroll: true });
  };
  const set = (values) => {
    fits(form, values ?? {}, 'values');
    for (const [id, v] of Object.entries(values ?? {})) { const f = byId(id); if (f.type === 'file') continue; const c = controls(id); if (['radio', 'checks'].includes(f.type)) for (const x of c) x.checked = Array.isArray(v) ? v.includes(x.value) : x.value === v; else if (f.type === 'check') c[0].checked = v === true; else c[0].value = f.type === 'range' ? slot(f, v) : standing(f, v, o); if (errors[id]) show(id); count(f); slide(f); }
    sent = false; reveal(); follow(); answer();
  };
  // The browser puts the first answers back after this event.
  const onReset = (event) => win.setTimeout(() => { if (gone || event.defaultPrevented) return; for (const f of form.fields) { show(f.id); count(f); slide(f); } delete errors['']; changed.clear(); sent = false; tried = false; state.textContent = ''; reveal(); sum(); answer(); });
  for (const f of form.fields) slide(f); reveal(); answer();
  const on = [['input', onInput], ['focusin', onEnter], ['focusout', onLeave], ['click', onClick], ['submit', onSend], ['reset', onReset]]; for (const [name, run] of on) root.addEventListener(name, run);
  return { get values() { return all(); }, read, check, set, setErrors, destroy() { gone = true; win.clearTimeout(speak); for (const [name, run] of on) root.removeEventListener(name, run); presses(false); host.replaceChildren(); } };
}
