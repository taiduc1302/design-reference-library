import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkForm, renderForm, readNumber, FormError, FIELD_TYPES, EXAMPLE_REPORT } from '../kit/forms/index.mjs';

const one = (field) => ({ fields: [{ id: 'a', label: 'A', ...field }] }); const refused = (run, message) => assert.throws(run, (e) => e instanceof FormError && message.test(e.message), String(message));
const answer = (field, raw, options) => { const r = checkForm(one(field), raw === undefined ? {} : { a: raw }, options); return Object.hasOwn(r.errors, 'a') ? `! ${r.errors.a}` : r.values.a; };

test('numbers as people write them; nothing is guessed', () => {
  for (const [s, want] of [['12', 12], [' 12.5 ', 12.5], ['1,234.5', 1234.5], ['1 234 567', 1234567], ['1\u00A0234', 1234], ["1'234.5", 1234.5], ['.5', 0.5], ['-3', -3], ['\u22123', -3], ['007', 7], ['0.10', 0.1]]) assert.equal(readNumber(s), want, s);
  for (const s of ['', '1,23', '12.', '1,234,56', '1,234 567', '1e5', '0x10', 'Infinity', '--1', '1.2.3', '12 m', '1 23']) assert.ok(Number.isNaN(readNumber(s)), s);
  assert.equal(readNumber('1.234,5', ','), 1234.5); assert.equal(readNumber('12,5', ','), 12.5); assert.ok(Number.isNaN(readNumber('12.5', ',')));
  let seed = 7; const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; }; for (let i = 0; i < 2000; i += 1) { const n = Number(((rnd() - 0.5) * 10 ** (1 + Math.floor(rnd() * 8))).toFixed(Math.floor(rnd() * 4))); assert.equal(readNumber(n.toLocaleString('en-CA', { maximumFractionDigits: 4 })), n === 0 ? readNumber(n.toLocaleString('en-CA')) : n); assert.equal(readNumber(n.toLocaleString('de-DE', { maximumFractionDigits: 4 }), ',') || 0, n || 0); }
});

test('each type takes what is right and says what to do about the rest', () => {
  for (const [field, raw, want] of [
    [{}, ' x ', 'x'], [{}, '', null], [{ required: true }, '  ', '! An answer is needed'], [{ required: true }, undefined, '! An answer is needed'], [{ minLength: 3 }, 'ab', '! At least 3 characters'], [{ maxLength: 2 }, '\u{1F6A2}\u{1F6A2}', '\u{1F6A2}\u{1F6A2}'], [{ maxLength: 2 }, 'abc', '! At most 2 characters'],
    [{ type: 'email' }, 'a@b.ca', 'a@b.ca'], [{ type: 'email' }, 'a@b', '! Write an address like name@example.com'], [{ type: 'email' }, 'a b@c.ca', '! Write an address like name@example.com'], [{ type: 'email' }, 'a@b..ca', '! Write an address like name@example.com'],
    [{ type: 'tel' }, '+1 (555) 010-0199 ext. 4', '+1 (555) 010-0199 ext. 4'], [{ type: 'tel' }, 'call me', '! Write a telephone number with its digits'], [{ type: 'url' }, 'https://example.com/a?b', 'https://example.com/a?b'], [{ type: 'url' }, 'javascript:alert(1)', '! Write an address that begins with https://'], [{ type: 'url' }, 'example.com', '! Write an address that begins with https://'],
    [{ type: 'number', min: 1, max: 600, whole: true }, '1', 1], [{ type: 'number', min: 1 }, '0', '! 1 or more'], [{ type: 'number', max: 600 }, '601', '! 600 or less'], [{ type: 'number', whole: true }, '1.5', '! Write a whole number'], [{ type: 'number' }, 'ten', '! Write a number, for example 12.5'], [{ type: 'number' }, 0, 0], [{ type: 'number', required: true }, '0', 0],
    [{ type: 'date' }, '2028-02-29', '2028-02-29'], [{ type: 'date' }, '2027-02-29', '! Write a date that exists'], [{ type: 'date', min: '2027-01-01' }, '2026-12-31', '! 2027-01-01 or later'], [{ type: 'date', max: '2027-01-01' }, '2027-01-02', '! 2027-01-01 or earlier'], [{ type: 'time' }, '24:00', '! Write a time like 14:30'], [{ type: 'time', min: '06:00' }, '06:00', '06:00'],
    [{ type: 'select', options: ['x', 'y'], required: true }, '', '! Choose one'], [{ type: 'radio', options: ['x', 'y'] }, 'z', '! Choose from the list'], [{ type: 'checks', options: ['x', 'y'] }, ['y', 'x'], ['x', 'y']], [{ type: 'checks', options: ['x'] }, undefined, []], [{ type: 'checks', options: ['x'], required: true }, [], '! Choose at least one'], [{ type: 'checks', options: ['x'] }, ['x', 'z'], '! Choose from the list'],
    [{ type: 'check' }, undefined, false], [{ type: 'check', required: true }, false, '! An answer is needed'], [{ type: 'check' }, 'yes', '! Choose from the list'], [{ type: 'textarea' }, ' a\n b \n', ' a\n b'], [{}, ['x'], '! An answer is needed'], [{}, { a: 1 }, '! An answer is needed'],
    [{ type: 'file', accept: ['.pdf'], maxMb: 1 }, [{ name: 'A.PDF', size: 1e6 }], { name: 'A.PDF', size: 1e6 }], [{ type: 'file', accept: ['.pdf'] }, [{ name: 'a.exe', size: 1 }], '! a.exe is not one of .pdf'], [{ type: 'file', maxMb: 1 }, [{ name: 'a', size: 1000001 }], '! a is larger than 1 MB'], [{ messages: { missing: 'Tell us A' }, required: true }, '', '! Tell us A'],
  ]) assert.deepEqual(answer(field, raw), want, JSON.stringify([field, raw]));
  assert.equal(answer({ type: 'number', min: 2.5 }, '2,4', { decimal: ',' }), '! 2,5 or more'); assert.equal(answer({ required: true }, '', { labels: { missing: '{label}: нужен ответ' } }), '! A: нужен ответ');
});

test('questions that depend on an answer', () => {
  const base = { quay: 'Tidewater', day: '2027-01-05', kind: 'delay', story: 'Late' }; const none = checkForm(EXAMPLE_REPORT, base); assert.deepEqual(Object.keys(none.errors), ['minutes']);
  const other = checkForm(EXAMPLE_REPORT, { ...base, kind: 'other', minutes: '5', email: 'nobody' }); assert.deepEqual(other.errors, {}); assert.equal('minutes' in other.values, false); assert.equal('email' in other.values, false); assert.deepEqual(Object.keys(checkForm(EXAMPLE_REPORT, { ...base, minutes: 5, answer: true }).errors), ['email']);
  const chain = { fields: [{ id: 'a', type: 'check', label: 'A' }, { id: 'b', type: 'radio', label: 'B', options: ['x', 'y'], when: { field: 'a', is: true } }, { id: 'c', label: 'C', required: true, when: { field: 'b', is: 'x' } }] };
  assert.deepEqual(checkForm(chain, { a: false, b: 'x' }).errors, {}); assert.deepEqual(Object.keys(checkForm(chain, { a: true, b: 'x' }).errors), ['c']);
});

test('the page: names, ties, no markup from texts, unique ids', () => {
  const evil = '"><img src=x onerror=alert(1)>'; const fields = FIELD_TYPES.map((type, i) => ({ id: `f${i}`, type, label: evil, hint: evil, required: i % 2 === 0, ...(['select', 'radio', 'checks'].includes(type) ? { options: [{ value: evil, label: evil, hint: evil }, 'b'] } : {}), ...(['number', 'range'].includes(type) ? { unit: evil, before: evil } : {}), ...(type === 'range' ? { min: 0, max: 9 } : {}), ...(type === 'textarea' ? { maxLength: 5 } : {}) }));
  const html = renderForm({ title: evil, text: evil, submit: evil, sections: [{ title: evil, text: evil, fields }] }, { values: Object.fromEntries(fields.map((f) => [f.id, evil])), errors: { f0: evil, '': evil }, action: '/send' });
  assert.doesNotMatch(html, /<img/); const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]); assert.equal(new Set(ids).size, ids.length);
  for (const [, list] of html.matchAll(/(?:aria-describedby|aria-labelledby|for)="([^"]+)"/g)) for (const id of list.split(' ')) assert.ok(ids.includes(id), id); for (const [, id] of html.matchAll(/<a href="#([^"]+)"/g)) assert.ok(ids.includes(id), id);
  assert.match(html, /enctype="multipart\/form-data"/); assert.match(html, /<textarea[^>]*>\n/); const hidden = renderForm(EXAMPLE_REPORT); assert.match(hidden, /data-field="minutes" hidden/); assert.match(hidden, /id="kf-minutes"[^>]* disabled/); assert.doesNotMatch(renderForm(EXAMPLE_REPORT, { values: { kind: 'delay' } }), /data-field="minutes" hidden/);
});

test('wrong descriptions are refused by name', () => {
  for (const [form, message] of [
    [null, /^form must be an object/], [{}, /either fields or sections/], [{ fields: [] }, /^fields must be a list/], [{ fields: [{ id: 'a' }] }, /^fields\[0\]\.label must be a text/], [one({ id: '1' }), /\.id must begin/], [one({ id: 'a--b' }), /\.id must begin/], [one({ id: 'constructor' }), /\.id must begin/], [one({ type: 'password' }), /\.type must be one of/], [one({ placeholder: 'x' }), /\.placeholder is not a member/],
    [{ fields: [{ id: 'a', label: 'A' }, { id: 'a', label: 'B' }] }, /"a" is used twice/], [one({ type: 'select' }), /\.options must be a list/], [one({ options: ['x'] }), /\.options is for select, radio, checks, not for text/], [one({ type: 'radio', options: ['x', 'x'] }), /"x" is used twice/], [one({ type: 'number', min: 5, max: 1 }), /min is above max/], [one({ type: 'date', min: '2027-02-30' }), /\.min must be a date/], [one({ min: 1 }), /\.min is for number, range, date, time/],
    [one({ when: { field: 'b', is: 1 } }), /field above this one/], [{ fields: [{ id: 'b', label: 'B' }, { id: 'a', label: 'A', when: { field: 'b', is: 'x' } }] }, /field with a choice/], [{ fields: [{ id: 'b', type: 'check', label: 'B' }, { id: 'a', label: 'A', when: { field: 'b', is: 'x' } }] }, /one of the answers of "b"/], [one({ required: 'yes' }), /\.required must be true or false/], [one({ messages: { nope: 'x' } }), /\.messages\.nope is not a message/], [one({ type: 'file', accept: ['image/*'] }), /endings like/], [{ fields: Array.from({ length: 61 }, (_, i) => ({ id: `f${i}`, label: 'x' })) }, /limit is 60/],
  ]) refused(() => renderForm(form), message);
  for (const [options, message] of [[{ nope: 1 }, /^options\.nope/], [{ id: 'a b' }, /^options\.id/], [{ theme: 'blue' }, /^options\.theme/], [{ action: 'javascript:alert(1)' }, /^options\.action/], [{ action: '//host/x' }, /^options\.action/], [{ action: '/\\host' }, /^options\.action/], [{ method: 'put' }, /^options\.method/], [{ labels: { nope: 'x' } }, /labels\.nope/], [{ values: [] }, /^options\.values/], [{ className: '"x' }, /className/]]) refused(() => renderForm(EXAMPLE_REPORT, options), message);
  for (const action of ['https://example.com/a', '/send', './send', '../send', 'send', 'send.php?x=1', 'a/b']) assert.doesNotThrow(() => renderForm(EXAMPLE_REPORT, { action }), action); refused(() => checkForm(EXAMPLE_REPORT, null), /^answers must be an object/);
});

test('the stylesheet asks for nothing from outside', () => assert.doesNotMatch(readFileSync(new URL('../kit/forms/kit-forms.css', import.meta.url), 'utf8'), /https?:|@import|url\(/));

test('range: a slider with a value from the start, checked like a number', () => {
  const form = { submit: false, fields: [{ id: 'n', type: 'range', label: 'N', min: 0.5, max: 4, step: 0.5, unit: 't', before: 'about' }] }; const html = renderForm(form, { values: { n: 1.5 }, decimal: ',' });
  assert.match(html, /<input type="range" id="kf-n" name="n" aria-describedby="kf-n--error" min="0\.5" max="4" step="0\.5" value="1\.5"><output for="kf-n">about 1,5 t<\/output>/); assert.match(renderForm(form), /value="0\.5"/); assert.doesNotMatch(html, /kf-send|optional/);
  assert.deepEqual(checkForm(form, { n: '2.5' }, { decimal: ',' }), { values: { n: 2.5 }, errors: {} }); assert.deepEqual(checkForm(form, { n: 9 }).errors, { n: '4 or less' });
  for (const [more, message] of [[{ max: undefined }, /needs min and max/], [{ max: 0.5 }, /min below max/], [{ step: 0 }, /step must be a number above 0/]]) assert.throws(() => renderForm({ fields: [{ ...form.fields[0], ...more }] }), message); assert.throws(() => renderForm({ fields: [{ id: 'a', label: 'A', step: 1 }] }), /step is for range/);
});
