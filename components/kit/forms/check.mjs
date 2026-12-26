/** Forms kit, without a page: reads the description of a form and checks answers against it. The same check runs in the page and on a server. */
import { esc, fail, text, OverlayError } from '../overlays/core.mjs';

export { esc, fail, text, OverlayError as FormError };
export const FIELD_TYPES = Object.freeze(['text', 'email', 'tel', 'url', 'number', 'range', 'date', 'time', 'textarea', 'select', 'radio', 'checks', 'check', 'file']);
export const LIMITS = Object.freeze({ fields: 60, options: 300 });
export const LABELS = Object.freeze({
  optional: 'optional', choose: 'Choose', submit: 'Send', sending: 'Sending…', sent: 'Sent. Thank you.', failed: 'It was not sent. Your answers are still here; try again.', problems: 'One answer needs a change', problemsMany: '{n} answers need a change',
  left: '{n} characters left', leftOne: '1 character left', over: '{n} characters too many', overOne: '1 character too many', error: 'Error:',
  missing: 'An answer is needed', missingChoice: 'Choose one', missingChecks: 'Choose at least one', missingFile: 'Add a file', email: 'Write an address like name@example.com', tel: 'Write a telephone number with its digits', url: 'Write an address that begins with https://',
  number: 'Write a number, for example {example}', whole: 'Write a whole number', min: '{min} or more', max: '{max} or less', date: 'Write a date that exists', time: 'Write a time like 14:30', from: '{min} or later', to: '{max} or earlier',
  short: 'At least {min} characters', long: 'At most {max} characters', option: 'Choose from the list', size: '{name} is larger than {max} MB', kind: '{name} is not one of {accept}',
});
const KEYS = ['id', 'type', 'label', 'hint', 'required', 'options', 'min', 'max', 'step', 'minLength', 'maxLength', 'whole', 'unit', 'before', 'size', 'autocomplete', 'when', 'messages', 'accept', 'maxMb', 'multiple', 'rows'];
const CHOICE = ['select', 'radio', 'checks']; const WRITTEN = ['text', 'email', 'tel', 'url', 'textarea'];
const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const maybe = (v, path) => (v === undefined ? undefined : text(v, path));
export const fill = (template, values) => template.replace(/\{(\w+)\}/g, (all, k) => (Object.hasOwn(values, k) ? String(values[k]) : all));

export const isDate = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); if (!m) return false; const d = new Date(Date.UTC(+m[1], m[2] - 1, +m[3])); d.setUTCFullYear(+m[1]); return d.getUTCMonth() === m[2] - 1 && d.getUTCDate() === +m[3]; };
export const isTime = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

/** "1 234.5" and "1,234.5" (decimal "."), "1 234,5" and "1.234,5" (decimal ",") → 1234.5; anything unclear, such as "1,23" with ".", → NaN. */
export function readNumber(source, decimal = '.') {
  const s = String(source).trim().replace(/^[\u2212\u2013]/, '-'); const group = decimal === '.' ? ',' : '\\.'; const point = decimal === '.' ? '\\.' : ',';
  const m = new RegExp(`^([-+]?)(\\d+|\\d{1,3}(?:([ \\u00A0\\u202F']|${group})\\d{3})(?:\\3\\d{3})*)?(?:${point}(\\d+))?$`).exec(s); if (!m || (m[2] === undefined && m[4] === undefined)) return NaN;
  return Number(`${m[1]}${(m[2] ?? '0').replace(/\D/g, '')}.${m[4] ?? '0'}`);
}

/** Checks a form's description and fills in what may be left out. */
export function readForm(form) {
  if (!plain(form)) fail('form must be an object'); for (const k of Object.keys(form)) if (!['title', 'text', 'fields', 'sections', 'submit'].includes(k)) fail(`form.${k} is not a member; use title, text, fields or sections, submit`);
  if ((form.fields === undefined) === (form.sections === undefined)) fail('form needs either fields or sections'); const given = form.sections ?? [{ fields: form.fields }]; if (!Array.isArray(given) || !given.length) fail('form.sections must be a list with at least 1');
  const seen = new Map();
  const sections = given.map((s, i) => {
    const at = form.sections ? `sections[${i}]` : ''; if (!plain(s)) fail(`${at} must be an object`); for (const k of Object.keys(s)) if (!['title', 'text', 'fields'].includes(k)) fail(`${at}.${k} is not a member; use title, text, fields`);
    if (!Array.isArray(s.fields) || !s.fields.length) fail(`${at ? `${at}.` : ''}fields must be a list with at least 1`);
    return { title: maybe(s.title, `${at}.title`), text: maybe(s.text, `${at}.text`), fields: s.fields.map((f, n) => { const field = readField(f, `${at ? `${at}.` : ''}fields[${n}]`, seen); seen.set(field.id, field); return field; }) };
  });
  if (seen.size > LIMITS.fields) fail(`the form has ${seen.size} fields; the limit is ${LIMITS.fields}. Nobody finishes a longer page: make it several`);
  return { title: maybe(form.title, 'form.title'), text: maybe(form.text, 'form.text'), submit: form.submit === false ? false : maybe(form.submit, 'form.submit'), sections, fields: [...seen.values()] };
}

function readField(f, at, seen) {
  if (!plain(f)) fail(`${at} must be an object`); for (const k of Object.keys(f)) if (!KEYS.includes(k)) fail(`${at}.${k} is not a member; use ${KEYS.join(', ')}`);
  if (typeof f.id !== 'string' || !/^[A-Za-z]\w*(-\w+)*$/.test(f.id) || f.id in {}) fail(`${at}.id must begin with a letter and hold letters, digits, _ and single - only`); if (seen.has(f.id)) fail(`${at}.id "${f.id}" is used twice`);
  const type = f.type ?? 'text'; if (!FIELD_TYPES.includes(type)) fail(`${at}.type must be one of ${FIELD_TYPES.join(', ')}`);
  const only = (key, types) => { if (f[key] !== undefined && !types.includes(type)) fail(`${at}.${key} is for ${types.join(', ')}, not for ${type}`); return f[key]; };
  const flag = (key) => { if (f[key] !== undefined && typeof f[key] !== 'boolean') fail(`${at}.${key} must be true or false`); return f[key] ?? false; }; const count = (key, types) => { const v = only(key, types); if (v !== undefined && !(Number.isInteger(v) && v > 0)) fail(`${at}.${key} must be a whole number above 0`); return v; };
  const bound = (key) => { const v = only(key, ['number', 'range', 'date', 'time']); if (v === undefined) return v; if (type === 'number' || type === 'range' ? !Number.isFinite(v) : !(type === 'date' ? isDate : isTime)(v)) fail(`${at}.${key} must be ${type === 'number' || type === 'range' ? 'a number' : type === 'date' ? 'a date like "2027-03-01"' : 'a time like "14:30"'}`); return v; };
  const out = { id: f.id, type, label: text(f.label, `${at}.label`), hint: maybe(f.hint, `${at}.hint`), required: flag('required'), whole: (only('whole', ['number']), flag('whole')), multiple: (only('multiple', ['file']), flag('multiple')), min: bound('min'), max: bound('max'), minLength: count('minLength', WRITTEN), maxLength: count('maxLength', WRITTEN), rows: count('rows', ['textarea']) ?? 4, unit: maybe(only('unit', ['number', 'range', 'text']), `${at}.unit`), before: maybe(only('before', ['number', 'range', 'text']), `${at}.before`), autocomplete: maybe(f.autocomplete, `${at}.autocomplete`) };
  if (out.min !== undefined && out.max !== undefined && out.min > out.max) fail(`${at}.min is above max`); if (type === 'range' && !(out.min < out.max)) fail(`${at} needs min and max, min below max`); if (only('step', ['range']) !== undefined && !(Number.isFinite(f.step) && f.step > 0)) fail(`${at}.step must be a number above 0`); if (type === 'range') out.step = f.step ?? 1; if (out.minLength > out.maxLength) fail(`${at}.minLength is above maxLength`);
  out.size = f.size ?? (['number', 'date', 'time'].includes(type) ? 'short' : 'full'); if (!['short', 'half', 'full'].includes(out.size)) fail(`${at}.size must be "short", "half" or "full"`);
  if (CHOICE.includes(type)) {
    if (!Array.isArray(f.options) || !f.options.length || f.options.length > LIMITS.options) fail(`${at}.options must be a list of 1 to ${LIMITS.options}`); const used = new Set();
    out.options = f.options.map((o, i) => { const p = typeof o === 'string' ? { value: o, label: o } : o; const w = `${at}.options[${i}]`; if (!plain(p)) fail(`${w} must be a text or { value, label, hint }`); const value = text(p.value, `${w}.value`); if (used.has(value)) fail(`${w}.value "${value}" is used twice`); used.add(value); return { value, label: text(p.label ?? value, `${w}.label`), hint: maybe(p.hint, `${w}.hint`) }; });
  } else only('options', CHOICE);
  if (only('accept', ['file']) !== undefined) { if (!Array.isArray(f.accept) || !f.accept.length || !f.accept.every((a) => /^\.[a-z\d]+$/i.test(a))) fail(`${at}.accept must be a list of endings like ".pdf"`); out.accept = f.accept.map((a) => a.toLowerCase()); }
  if (only('maxMb', ['file']) !== undefined && !(f.maxMb > 0)) fail(`${at}.maxMb must be a number above 0`); out.maxMb = f.maxMb;
  if (f.when !== undefined) {
    const w = f.when; if (!plain(w) || Object.keys(w).some((k) => !['field', 'is'].includes(k))) fail(`${at}.when must be { field, is }`); const on = seen.get(w.field); if (!on) fail(`${at}.when.field must be the id of a field above this one`);
    if (!CHOICE.includes(on.type) && on.type !== 'check') fail(`${at}.when.field must be a field with a choice`); const is = Array.isArray(w.is) ? w.is : [w.is]; const known = on.type === 'check' ? [true, false] : on.options.map((x) => x.value); if (!is.length || !is.every((v) => known.includes(v))) fail(`${at}.when.is must be one of the answers of "${on.id}"`); out.when = { field: on.id, is };
  }
  if (f.messages !== undefined) { if (!plain(f.messages)) fail(`${at}.messages must be an object`); out.messages = Object.fromEntries(Object.entries(f.messages).map(([k, v]) => { if (!Object.hasOwn(LABELS, k)) fail(`${at}.messages.${k} is not a message; use ${Object.keys(LABELS).slice(Object.keys(LABELS).indexOf('missing')).join(', ')}`); return [k, text(v, `${at}.messages.${k}`)]; })); }
  return out;
}

const empty = (v) => v === undefined || v === null || v === false || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && !v.length);
/** Is a field asked for, with these answers? A field under one that is not asked for is not asked for either. */
export function asked(form, field, values) {
  if (!field.when) return true; const on = form.fields.find((f) => f.id === field.when.field); if (!asked(form, on, values)) return false;
  const v = on.type === 'check' ? values[on.id] === true : values[on.id]; return field.when.is.some((is) => (Array.isArray(v) ? v.includes(is) : v === is));
}

/** One answer: { value, error }. `raw` is what stands in the control; numbers come out as numbers, nothing as null. */
export function checkField(field, raw, labels, decimal = '.') {
  const say = (key, more) => ({ value: null, error: fill(field.messages?.[key] ?? labels[key], { label: field.label, ...more }) });
  if (empty(raw)) return field.required ? say({ select: 'missingChoice', radio: 'missingChoice', checks: 'missingChecks', file: 'missingFile' }[field.type] ?? 'missing') : { value: field.type === 'check' ? false : field.type === 'checks' ? [] : null };
  if (field.type === 'check') return raw === true ? { value: true } : say('option');
  if (field.type === 'checks') return Array.isArray(raw) && raw.every((v) => field.options.some((o) => o.value === v)) ? { value: field.options.map((o) => o.value).filter((v) => raw.includes(v)) } : say('option');
  if (field.type === 'file') {
    const files = Array.isArray(raw) ? raw : [raw];
    for (const file of files) { const name = String(file?.name ?? ''); if (field.accept && !field.accept.some((a) => name.toLowerCase().endsWith(a))) return say('kind', { name, accept: field.accept.join(', ') }); if (field.maxMb && !(file.size <= field.maxMb * 1e6)) return say('size', { name, max: field.maxMb }); }
    return { value: field.multiple ? files : files[0] };
  }
  if (field.type === 'number' || field.type === 'range') {
    const n = typeof raw === 'number' ? raw : readNumber(raw, field.type === 'range' ? '.' : decimal); const show = (v) => String(v).replace('.', decimal); if (!Number.isFinite(n)) return say('number', { example: field.whole ? '12' : show(12.5) }); if (field.whole && !Number.isInteger(n)) return say('whole');
    if (field.min !== undefined && n < field.min) return say('min', { min: show(field.min) }); if (field.max !== undefined && n > field.max) return say('max', { max: show(field.max) }); return { value: n };
  }
  if (typeof raw !== 'string') return say('missing'); const s = field.type === 'textarea' ? raw.trimEnd() : raw.trim();
  if (field.options) return field.options.some((o) => o.value === raw) ? { value: raw } : say('option');
  if (field.type === 'date' || field.type === 'time') { if (!(field.type === 'date' ? isDate : isTime)(s)) return say(field.type); if (field.min !== undefined && s < field.min) return say('from', { min: field.min }); if (field.max !== undefined && s > field.max) return say('to', { max: field.max }); return { value: s }; }
  const size = [...s].length; if (size < field.minLength) return say('short', { min: field.minLength }); if (size > field.maxLength) return say('long', { max: field.maxLength });
  if (field.type === 'email' && !/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(s)) return say('email'); if (field.type === 'tel' && (!/^[\d\s()+./-]+(\s*(x|ext\.?)\s*\d+)?$/i.test(s) || s.replace(/\D/g, '').length < 5)) return say('tel');
  if (field.type === 'url') { let u; try { u = new URL(s); } catch { return say('url'); } if (!['http:', 'https:'].includes(u.protocol)) return say('url'); }
  return { value: s };
}

export function readLabels(given) { const labels = { ...LABELS }; for (const [k, v] of Object.entries(given ?? {})) { if (!Object.hasOwn(LABELS, k)) fail(`options.labels.${k} is not a label`); labels[k] = text(v, `options.labels.${k}`); } return labels; }

/** All answers against a form: { values, errors }. Answers to fields that are not asked for, and to unknown ones, are left out. */
export function checkForm(form, answers, { labels, decimal = '.' } = {}) {
  const f = readForm(form); if (!plain(answers)) fail('answers must be an object'); if (!['.', ','].includes(decimal)) fail('options.decimal must be "." or ","'); const words = readLabels(labels); const values = {}; const errors = {};
  for (const field of f.fields) if (asked(f, field, answers)) { const r = checkField(field, Object.hasOwn(answers, field.id) ? answers[field.id] : undefined, words, decimal); if (r.error) errors[field.id] = r.error; else values[field.id] = r.value; }
  return { values, errors };
}
