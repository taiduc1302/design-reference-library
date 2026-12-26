/**
 * Forms kit: a form from plain JSON, with labels, hints, checks and errors that say what to do.
 *   renderForm(form, options) → HTML string
 *   mountForm(host, form, options) → { values, read, check, set, setErrors, destroy }
 *   checkForm(form, answers, options) → { values, errors }     the same check without a page, for a server
 * An answer is checked when the reader leaves the field after a change, a missing one only when the form is sent; an error goes away as soon as
 * it is repaired. Original code.
 */
import { callback, element, nextId } from '../overlays/core.mjs';
import { asked, checkField, esc, fail, fill, readForm, readLabels, text as words } from './check.mjs';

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

const errorHtml = (o, error) => (error ? `<span class="kf-unseen">${esc(o.labels.error)} </span>${esc(error)}` : '');
/** The list at the top names the question; at the question itself the message stands alone. */
const inList = (label, error) => (/[?!.:]$/.test(label) ? `${label} ${error}` : `${label}: ${error}`);
const summaryInner = (form, o, errors) => { const list = form.fields.filter((f) => errors[f.id]); if (!list.length && !errors['']) return ''; const H = `h${o.headingLevel + 1}`; const head = errors[''] ?? (list.length === 1 ? o.labels.problems : fill(o.labels.problemsMany, { n: list.length })); return `<${H}>${esc(head)}</${H}>${list.length ? `<ul>${list.map((f) => `<li><a href="#${o.id}-${f.id}" data-to="${f.id}">${esc(inList(f.label, errors[f.id]))}</a></li>`).join('')}</ul>` : ''}`; };
const countText = (o, field, value) => { const n = field.maxLength - [...String(value ?? '')].length; return fill(n >= 0 ? (n === 1 ? o.labels.leftOne : o.labels.left) : n === -1 ? o.labels.overOne : o.labels.over, { n: Math.abs(n) }); };

const slideText = (field, value, o) => [field.before, String(value).replace('.', o.decimal), field.unit].filter(Boolean).join(' ');
/** What `result` returned: a text, or { value, label, text, rows: [[name, value]] }. */
function resultHtml(r) {
  if (r === null || r === undefined || r === '') return ''; if (typeof r === 'string') return `<p>${esc(r)}</p>`; if (typeof r !== 'object') fail('options.result must return a text or { value, label, text, rows }'); for (const k of Object.keys(r)) if (!['value', 'label', 'text', 'rows'].includes(k)) fail(`the result's ${k} is not a member; use value, label, text, rows`);
  return `${r.label === undefined ? '' : `<span class="kf-result-label">${esc(r.label)}</span>`}${r.value === undefined ? '' : `<strong>${esc(r.value)}</strong>`}${r.rows === undefined ? '' : `<dl>${r.rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`}${r.text === undefined ? '' : `<p>${esc(r.text)}</p>`}`;
}

function fieldHtml(form, field, o) {
  const id = `${o.id}-${field.id}`; const value = o.values[field.id]; const error = Object.hasOwn(o.errors, field.id) ? o.errors[field.id] : ''; const group = ['radio', 'checks'].includes(field.type); const hint = field.hint ? `<p class="kf-hint" id="${id}--hint">${esc(field.hint)}</p>` : '';
  const described = [field.hint && `${id}--hint`, field.type !== 'range' && field.unit && `${id}--unit`, field.type !== 'range' && field.before && `${id}--before`, `${id}--error`, field.type === 'textarea' && field.maxLength && `${id}--count`].filter(Boolean).join(' ');
  const same = `name="${field.id}" aria-describedby="${described}"${error ? ' aria-invalid="true"' : ''}`; const on = asked(form, field, o.values);
  // A field that is not asked for is out of reach for the browser too: not required, not sent.
  const need = !on ? ' disabled' : field.required ? ' required' : ''; const auto = field.autocomplete ? ` autocomplete="${esc(field.autocomplete)}"` : ''; const shown = on ? '' : ' hidden';
  const optional = field.required || ['check', 'range'].includes(field.type) ? '' : ` <span class="kf-optional">(${esc(o.labels.optional)})</span>`; const wrong = `<p class="kf-error" id="${id}--error">${errorHtml(o, error)}</p>`; const open = `class="kf-field kf-${field.size}" data-field="${field.id}"${error ? ' data-wrong' : ''}${shown}`; const text = value === undefined || value === null ? '' : field.type === 'number' ? String(value).replace('.', o.decimal) : String(value);
  if (group) {
    const picked = field.type === 'radio' ? [value] : Array.isArray(value) ? value : [];
    return `<fieldset ${open} id="${id}--group" aria-describedby="${described}"><legend>${esc(field.label)}${optional}</legend>${hint}${wrong}${field.options.map((c, i) => `<div class="kf-choice"><input type="${field.type === 'radio' ? 'radio' : 'checkbox'}" id="${id}${i ? `--${i}` : ''}" name="${field.id}" value="${esc(c.value)}"${picked.includes(c.value) ? ' checked' : ''}${field.type === 'radio' || !on ? need : ''}${c.hint ? ` aria-describedby="${id}--${i}-hint"` : ''}><label for="${id}${i ? `--${i}` : ''}">${esc(c.label)}</label>${c.hint ? `<p class="kf-hint" id="${id}--${i}-hint">${esc(c.hint)}</p>` : ''}</div>`).join('')}</fieldset>`;
  }
  if (field.type === 'check') return `<div ${open}>${wrong}<div class="kf-choice"><input type="checkbox" id="${id}" value="yes" ${same}${value === true ? ' checked' : ''}${need}><label for="${id}">${esc(field.label)}</label>${hint}</div></div>`;
  let control;
  if (field.type === 'select') control = `<select id="${id}" ${same}${need}${auto}><option value="">${esc(o.labels.choose)}</option>${field.options.map((c) => `<option value="${esc(c.value)}"${c.value === value ? ' selected' : ''}>${esc(c.label)}</option>`).join('')}</select>`;
  else if (field.type === 'range') { const now = value ?? field.min; control = `<span class="kf-slide"><input type="range" id="${id}" ${same} min="${field.min}" max="${field.max}" step="${field.step}" value="${esc(now)}"${need}><output for="${id}">${esc(slideText(field, now, o))}</output></span>`; }
  else if (field.type === 'textarea') control = `<textarea id="${id}" ${same} rows="${field.rows}"${need}${auto}>\n${esc(text)}</textarea>${field.maxLength ? `<p class="kf-count" id="${id}--count">${esc(countText(o, field, text))}</p>` : ''}`;
  else if (field.type === 'file') control = `<input type="file" id="${id}" ${same}${need}${field.multiple ? ' multiple' : ''}${field.accept ? ` accept="${field.accept.join(',')}"` : ''}>`;
  else {
    const [kind, mode] = { number: ['text', field.whole && !(field.min < 0) ? 'numeric' : 'decimal'], email: ['email', ''], tel: ['tel', ''], url: ['url', ''], date: ['date', ''], time: ['time', ''], text: ['text', ''] }[field.type]; const edge = ['date', 'time'].includes(field.type) ? `${field.min ? ` min="${field.min}"` : ''}${field.max ? ` max="${field.max}"` : ''}` : '';
    control = `<input type="${kind}" id="${id}" ${same} value="${esc(text)}"${mode ? ` inputmode="${mode}"` : ''}${edge}${need}${auto}>`; if (field.unit || field.before) control = `<span class="kf-with">${field.before ? `<span id="${id}--before">${esc(field.before)}</span>` : ''}${control}${field.unit ? `<span id="${id}--unit">${esc(field.unit)}</span>` : ''}</span>`;
  }
  return `<div ${open}><label for="${id}">${esc(field.label)}${optional}</label>${hint}${wrong}${control}</div>`;
}

function html(form, o) {
  const H = `h${o.headingLevel}`; const S = `h${o.headingLevel + 1}`; const wide = form.fields.some((f) => f.type === 'file') ? ' enctype="multipart/form-data"' : ''; const summary = summaryInner(form, o, o.errors);
  return `<form class="kf${o.className ? ` ${o.className}` : ''}" id="${o.id}" data-theme="${o.theme}"${form.title ? ` aria-labelledby="${o.id}--title"` : ''}${o.action ? ` action="${esc(o.action)}" method="${o.method}"${o.method === 'post' ? wide : ''}` : ''}>${form.title ? `<${H} class="kf-title" id="${o.id}--title">${esc(form.title)}</${H}>` : ''}${form.text ? `<p class="kf-text">${esc(form.text)}</p>` : ''}<div class="kf-summary" tabindex="-1"${summary ? '' : ' hidden'}>${summary}</div>${form.sections.map((s) => `<div class="kf-section"${s.title ? ' role="group"' : ''}${s.title ? ` aria-label="${esc(s.title)}"` : ''}>${s.title ? `<${S}>${esc(s.title)}</${S}>` : ''}${s.text ? `<p class="kf-text">${esc(s.text)}</p>` : ''}<div class="kf-grid">${s.fields.map((f) => fieldHtml(form, f, o)).join('')}</div></div>`).join('')}${o.result ? '<div class="kf-result" role="status" hidden></div>' : ''}<div class="kf-end">${form.submit === false ? '' : `<button type="submit" class="kf-send">${esc(form.submit ?? o.labels.submit)}</button>`}<p class="kf-state" role="status"></p></div></form>`;
}

export function renderForm(form, options) { return html(readForm(form), readOptions(options)); }

export function mountForm(host, input, options) {
  element(host, 'host'); const form = readForm(input); const doc = host.ownerDocument; const o = readOptions({ ...options, id: options?.id ?? nextId(doc).replace(/^ko/, 'kf') }, true); let errors = { ...o.errors }; let busy = false; let gone = false; const changed = new Set(); let speak = 0;
  host.innerHTML = html(form, o); const root = host.querySelector('form'); root.noValidate = true; const summary = root.querySelector('.kf-summary'); const state = root.querySelector('.kf-state'); const send = root.querySelector('.kf-send'); const result = root.querySelector('.kf-result'); const win = doc.defaultView;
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
  const slide = (field) => { if (field.type === 'range') box(field.id).querySelector('output').textContent = slideText(field, raw(field), o); };
  const answer = () => { if (!o.result) return; const { values, errors: wrong } = read(); const inner = resultHtml(o.result(values, wrong)); if (result.innerHTML !== inner) result.innerHTML = inner; result.hidden = !inner; };
  const sum = () => { const inner = summaryInner(form, o, errors); summary.innerHTML = inner; summary.hidden = !inner; };
  const reveal = () => { const now = all(); for (const f of form.fields) if (f.when) { const on = asked(form, f, now); if (box(f.id).hidden === on) { box(f.id).hidden = !on; for (const c of controls(f.id)) { c.disabled = !on; c.required = on && f.required && f.type !== 'checks'; } if (!on && errors[f.id]) { show(f.id); sum(); } } } };
  const count = (field) => { if (field.type !== 'textarea' || !field.maxLength) return; const p = root.querySelector(`#${o.id}-${field.id}--count`); const said = countText(o, field, raw(field)); p.textContent = said; p.toggleAttribute('data-over', [...raw(field)].length > field.maxLength); win.clearTimeout(speak); speak = win.setTimeout(() => { if (!gone && field.maxLength - [...raw(field)].length <= field.maxLength * 0.1) state.textContent = said; }, 1000); };
  const check = () => { const now = all(); const values = {}; for (const f of form.fields) { if (!asked(form, f, now)) { if (errors[f.id]) show(f.id); continue; } const r = checkField(f, now[f.id], o.labels, o.decimal); show(f.id, r.error); if (!r.error) values[f.id] = r.value; } delete errors['']; sum(); return { values, errors: { ...errors } }; };
  const setErrors = (next) => { if (next === null || typeof next !== 'object') fail('errors must be an object'); for (const [id, e] of Object.entries(next)) { words(e, `errors.${id}`); if (id && !byId(id)) fail(`errors.${id} is not a field of this form`); } for (const f of form.fields) if (errors[f.id] || next[f.id]) show(f.id, next[f.id]); if (next['']) errors[''] = next['']; else delete errors['']; sum(); if (Object.keys(errors).length) summary.focus(); };

  const onInput = (event) => {
    const id = event.target.closest('[data-field]')?.dataset.field; if (!id) return; const field = byId(id); changed.add(id); count(field); slide(field); reveal(); state.textContent = '';
    if (errors[id]) { const r = checkField(field, raw(field), o.labels, o.decimal); if (r.error !== errors[id]) { if (!r.error) { show(id); sum(); } else { show(id, r.error); sum(); } } } answer(); o.onChange?.(id, raw(field), read());
  };
  const onLeave = (event) => { const b = event.target.closest('[data-field]'); if (!b || b.contains(event.relatedTarget)) return; const field = byId(b.dataset.field); if (!changed.has(field.id) || errors[field.id]) return; const r = checkField({ ...field, required: false }, raw(field), o.labels, o.decimal); if (r.error) show(field.id, r.error); };
  const onClick = (event) => { const a = event.target.closest('a[data-to]'); if (!a) return; event.preventDefault(); const c = controls(a.dataset.to); const to = c.find((x) => x.checked) ?? c[0]; to.focus(); box(a.dataset.to).scrollIntoView({ block: 'center' }); };
  const onSend = async (event) => {
    if (busy) { event.preventDefault(); return; } const r = check(); if (Object.keys(r.errors).length) { event.preventDefault(); state.textContent = ''; summary.focus(); return; } if (!o.onSubmit) return;
    event.preventDefault(); busy = true; send?.setAttribute('aria-disabled', 'true'); root.setAttribute('aria-busy', 'true'); state.textContent = o.labels.sending; let next = {}; let done = o.labels.sent;
    try { const answer = await o.onSubmit(r.values); if (answer?.errors) next = answer.errors; else if (typeof answer?.message === 'string') done = answer.message; } catch { next = { '': o.labels.failed }; }
    busy = false; if (gone) return; send?.removeAttribute('aria-disabled'); root.removeAttribute('aria-busy'); const wrong = Object.keys(next).length > 0; state.textContent = wrong ? '' : done; if (wrong) setErrors(next); else changed.clear();
  };
  const set = (values) => {
    for (const [id, v] of Object.entries(values ?? {})) { const f = byId(id); if (!f) fail(`values.${id} is not a field of this form`); if (f.type === 'file') continue; const c = controls(id); if (['radio', 'checks'].includes(f.type)) for (const x of c) x.checked = Array.isArray(v) ? v.includes(x.value) : x.value === v; else if (f.type === 'check') c[0].checked = v === true; else c[0].value = v === null || v === undefined ? '' : f.type === 'number' ? String(v).replace('.', o.decimal) : String(v); if (errors[id]) show(id); count(f); slide(f); }
    reveal(); sum(); answer();
  };
  const on = [['input', onInput], ['focusout', onLeave], ['click', onClick], ['submit', onSend]]; for (const [name, run] of on) root.addEventListener(name, run); reveal(); answer();
  return { get values() { return all(); }, read, check, set, setErrors, destroy() { gone = true; win.clearTimeout(speak); for (const [name, run] of on) root.removeEventListener(name, run); host.replaceChildren(); } };
}
