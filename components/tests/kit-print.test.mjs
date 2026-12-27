import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderDocument, renderLetter, renderReport, renderOnePager, renderStandalone, richText, DocumentError, EXAMPLE_LETTER, EXAMPLE_REPORT, EXAMPLE_ONE_PAGER } from '../kit/print/index.mjs';
import { rulesOf, winner } from './css-weight.mjs';

const report = (body, more = {}) => renderReport({ title: 'T', sections: [{ title: 'S', body }], ...more });
const refused = (run, message) => assert.throws(run, (e) => e instanceof DocumentError && message.test(e.message), String(message));

test('richText: bold and links, everything else escaped, no other addresses', () => {
  assert.equal(richText('a **b c** <i> & "q"'), 'a <strong>b c</strong> &lt;i&gt; &amp; &quot;q&quot;');
  assert.equal(richText('[site](https://example.org/a?b=1&c=2)'), '<a href="https://example.org/a?b=1&amp;c=2">site</a>');
  for (const bad of ['[x](javascript:alert(1))', '[x](data:text/html,1)', '[x](//host)', '[x](https://a" onclick="1)']) assert.doesNotMatch(richText(bad), /<a /, bad);
  assert.equal(richText('[Pier](https://a.org/Pier_(b)) (see [x](https://a.org/x)).'), '<a href="https://a.org/Pier_(b)">Pier</a> (see <a href="https://a.org/x">x</a>).');
  assert.equal(richText('**[x](https://a.org/?q=2**3**4)** and [**y**](mailto:a@example.org)'), '<strong><a href="https://a.org/?q=2**3**4">x</a></strong> and <a href="mailto:a@example.org"><strong>y</strong></a>');
  assert.equal(richText('2 ** 3 ** 4'), '2 ** 3 ** 4'); assert.equal(richText('5 * 3'), '5 * 3');
});

test('a caller\'s texts are escaped in every field of every kind', () => {
  const evil = '<img src=x onerror=1>"\'';
  const swap = (v, key) => (typeof v === 'string' && !['kind', 'size', 'align', 'src'].includes(key) ? evil : Array.isArray(v) ? v.map((x) => swap(x)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, swap(x, k)])) : v);
  for (const example of [EXAMPLE_LETTER, EXAMPLE_REPORT, EXAMPLE_ONE_PAGER]) {
    const html = renderDocument(swap(example)); assert.doesNotMatch(html, /<img/, example.kind); assert.ok(html.includes('&lt;img src=x onerror=1&gt;&quot;&#39;'));
  }
  const page = renderStandalone(renderLetter(EXAMPLE_LETTER), { title: '</title><script>', footer: '"; } </style><script>\\' });
  assert.doesNotMatch(page, /<script/); assert.match(page, /content: "\\22 ; } \\3c \/style>\\3c script>\\5c "/);
  assert.doesNotMatch(renderStandalone(renderLetter(EXAMPLE_LETTER), { title: 'T', styles: [{ css: 'a{}</style><script>' }] }), /<\/style><script/);
});

test('tables: heading cells, alignment, total as the last row of the body, cell count checked', () => {
  const html = report([{ table: { caption: 'C', columns: ['A', { label: 'B', align: 'right' }], rows: [['x', 1], ['y', null]], total: ['z', '3'] } }]);
  assert.match(html, /<caption>C<\/caption><thead><tr><th scope="col">A<\/th><th scope="col" class="kp-right">B<\/th><\/tr><\/thead>/);
  assert.match(html, /<tr><th scope="row">y<\/th><td class="kp-right"><\/td><\/tr><tr class="kp-total"><th scope="row">z<\/th><td class="kp-right">3<\/td><\/tr><\/tbody>/);
  assert.match(report([{ table: { columns: ['**A**', '[b](https://b.org)'], rows: [] } }]), /<th scope="col"><strong>A<\/strong><\/th><th scope="col"><a href="https:\/\/b\.org">b<\/a><\/th>/);
  refused(() => report([{ table: { columns: ['A', 'B'], rows: [['x']] } }]), /^sections\[0\]\.body\[0\]\.table\.rows\[0\] has 1 cells, the table has 2 columns/);
  refused(() => report([{ table: { columns: ['A'], rows: [[NaN]] } }]), /rows\[0\]\[0\] must be a text, a number or null/); refused(() => report([{ table: { columns: [], rows: [] } }]), /columns must be a list with at least 1/);
});

test('report: contents and numbers follow the sections, links in a title do not nest', () => {
  const html = renderReport({ title: 'T', contents: true, numbered: true, sections: [{ title: 'One [x](https://a.org)', body: ['p'] }, { title: 'Two', body: [{ heading: 'H' }], newPage: true }] });
  assert.match(html, /<li><a href="#section-1-\w+"><span class="kp-no">1<\/span> One x<\/a><\/li><li><a href="#section-2-\w+">/); assert.match(html, /<section id="section-2-\w+" class="kp-newpage"><h2><span class="kp-no">2<\/span> Two<\/h2><h3>H<\/h3>/);
  const ids = (s) => [...s.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]); const links = (s) => [...s.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
  const other = renderReport({ title: 'Another', contents: true, sections: [{ title: 'One', body: ['p'] }] }); assert.deepEqual(links(html), ids(html)); assert.deepEqual(links(other), ids(other));
  assert.equal(ids(html).filter((id) => ids(other).includes(id)).length, 0, 'two reports on one page do not share ids');
  assert.doesNotMatch(renderReport({ title: 'T', sections: [{ title: 'S', body: [] }] }), /kp-contents|kp-no|kp-summary/);
});

test('figures: trusted markup or a picture with a text alternative; script addresses are refused', () => {
  assert.match(report([{ figure: { src: 'chart one.png', alt: 'A "b"', caption: 'C' } }]), /<img src="chart one\.png" alt="A &quot;b&quot;"><figcaption>C</);
  assert.match(report([{ figure: { html: '<svg></svg>' } }]), /<figure class="kp-figure"><svg><\/svg><\/figure>/);
  for (const src of ['javascript:alert(1)', 'data:text/html,x', '//host/x.png', '\\\\host\\x.png', '/\\host/x.png', 'file:///C:/x.png', 5]) refused(() => report([{ figure: { src, alt: '' } }]), /figure\.src/);
  refused(() => report([{ figure: { src: 'a.png' } }]), /figure\.alt must say/); refused(() => report([{ figure: { src: 'a.png', html: 'x', alt: '' } }]), /either html/);
});

test('wrong input is refused with the path of the field', () => {
  refused(() => renderDocument({ kind: 'memo' }), /^kind must be one of/); refused(() => renderDocument(null), /^kind/);
  refused(() => renderLetter({ ...EXAMPLE_LETTER, cc: 'x' }), /^cc is not a field here/); refused(() => renderLetter({ ...EXAMPLE_LETTER, from: undefined }), /^from must be an object/); refused(() => renderLetter({ ...EXAMPLE_LETTER, body: [] }), /^body must be a list with at least 1/);
  refused(() => renderLetter({ ...EXAMPLE_LETTER, to: { lines: ['a', ''] } }), /^to\.lines\[1\] must be a text/); refused(() => renderLetter({ ...EXAMPLE_LETTER, size: 'A5' }), /^size must be one of "A4", "Letter", "A3", "Tabloid"/);
  refused(() => report([{ heading: 'a', note: 'b' }]), /exactly one of/); refused(() => report([{ quote: 'a', by: 5 }]), /by must be a text/); refused(() => report([{ note: 'a', by: 'b' }]), /exactly one of/); refused(() => report([['a']]), /must be a text or an object/); refused(() => report([{ pageBreak: 1 }]), /pageBreak must be true/);
  refused(() => renderOnePager({ ...EXAMPLE_ONE_PAGER, figures: [{ label: 'a', value: 5 }] }), /^figures\[0\]\.value must be a text/);
  refused(() => report(['a'], { contents: 'no' }), /^contents must be true or false/); refused(() => report(['a'], { numbered: 'false' }), /^numbered must be/); refused(() => report(['a'], { contents: true, contentsLabel: { a: 1 } }), /^contentsLabel must be a text/);
  refused(() => renderReport({ title: 'T', sections: [{ title: 'S', body: [], newPage: 'true' }] }), /^sections\[0\]\.newPage must be/);
  refused(() => renderStandalone(renderLetter(EXAMPLE_LETTER), { title: 'T', size: 'Letter' }), /^options\.size is not a field here/); refused(() => renderStandalone(renderLetter(EXAMPLE_LETTER), { title: 'T', pageNumbers: 'no' }), /^options\.pageNumbers must be/);
  refused(() => renderStandalone('<p>', { title: 'T' }), /^html must come from/); refused(() => renderStandalone(renderLetter(EXAMPLE_LETTER), { title: 'T', lang: '"' }), /options\.lang/); refused(() => renderStandalone(renderLetter(EXAMPLE_LETTER)), /options\.title/);
});

test('the title of a page has no marks, the example report adds up', () => {
  assert.match(renderStandalone(report(['a']), { title: '**Winter** & season [2026](https://a.org/(b))' }), /<title>Winter &amp; season 2026<\/title>/);
  const { rows, total } = EXAMPLE_REPORT.sections[0].body[1].table; const number = (t) => Number(t.replace(',', '').replace('−', '-').replace(' %', ''));
  const all = rows.reduce((a, r) => a + number(r[1]), 0); assert.equal(all, number(total[1]));
  for (const i of [2, 3]) assert.equal((rows.reduce((a, r) => a + number(r[1]) * number(r[i]), 0) / all).toFixed(1), number(total[i]).toFixed(1), `column ${i} is the mean by departures`);
});

test('every paper size lies upright or on its side, each with a page of its own', () => {
  const css = readFileSync(new URL('../kit/print/kit-print.css', import.meta.url), 'utf8'); const page = (more) => renderReport({ title: 'T', sections: [{ title: 'S', body: ['a'] }], ...more });
  for (const size of ['A4', 'Letter', 'A3', 'Tabloid']) { const at = size === 'A4' ? '.kp' : `.kp[data-size='${size}']`; assert.ok(page({ size, landscape: true }).startsWith(`<article class="kp kp--report" data-size="${size}" data-landscape>`)); assert.ok(css.includes(`${at}[data-landscape] { page: kp-${size.toLowerCase()}-wide;`), size); assert.ok(css.includes(`@page kp-${size.toLowerCase()}-wide { size: `)); assert.match(renderStandalone(page({ size }), { title: 'T', footer: 'F' }), new RegExp(`@page kp-${size.toLowerCase()} \\{ @bottom-left \\{ content: "F"`)); }
  refused(() => renderLetter({ ...EXAMPLE_LETTER, landscape: true }), /^landscape is not a field here/); refused(() => page({ landscape: 'yes' }), /^landscape must be true or false/);
});

// Where another kit draws, the sheet's rules for bare elements end. For the rest they read as without this part, which has no weight.
const END = ':not(:where(.kc, .ks, .kw, .kx) *)'; const SHEET = rulesOf(readFileSync(new URL('../kit/print/kit-print.css', import.meta.url), 'utf8'));

test('a rule for bare elements ends where another kit draws, or it would move bars away from their dates', () => {
  assert.deepEqual(rulesOf(`p${END} {}`)[0].weight, [0, 0, 1], 'the end has no weight');
  // Bare: no class of a part of the sheet, but for three that stand in a rule for bare elements. Where a page may break is said for drawings too.
  const bare = SHEET.filter((r) => !/\.kp-/.test(r.selector.replace(/:where\(\.kp-scroll\)|\.kp-note|:not\(\.kp-lines\)/g, '')) && / .*(\*|\b(p|ul|ol|li|h[1-6]|a|figure|table)\b)/.test(r.selector) && !/^(break-|orphans)/.test(r.body));
  assert.ok(bare.length >= 14, `${bare.length} rules`); assert.deepEqual(bare.filter((r) => !r.selector.includes(END)).map((r) => r.selector), []);
});

test('the distance after a text, a list or a table gives way to the one of a heading and of the name under a quote', () => {
  const rules = SHEET.filter((r) => /(^|[ ;])margin(-top)?:/.test(r.body)).map((r) => ({ ...r, selector: r.selector.replace(END, '') })); const of = (selector) => rules.find((r) => r.selector === selector) ?? assert.fail(`no rule ${selector}`);
  const after = rules.find((r) => r.selector.endsWith('+ *') && r.selector.includes('blockquote')); for (const kind of ['p', 'ul', 'ol', '.kp-scroll', 'figure', 'aside', 'pre']) assert.ok(new RegExp(`[(, ]${kind.replace('.', '\\.')}[,)]`).test(after.selector), `${kind} keeps its distance`);
  assert.equal(winner(rules.find((r) => r.selector.includes('h1, h2, h3, p, ul')), after), after, 'before the margins that are taken away');
  assert.ok(!rules.some((r) => r.selector === '.kp .kp-code'), 'a block of code keeps the distance to the text above it');
  for (const [selector, size] of [['.kp h2', '8mm'], ['.kp h3', '5mm'], ['.kp :is(h1, h2, h3) + *', '2mm'], ['.kp blockquote footer', '1.5mm']]) { assert.ok(of(selector).body.includes(`margin-top: ${size}`), selector); assert.equal(winner(after, of(selector)), of(selector), selector); }
});

test('photos: whole pictures in frames of one shape, wrong input is named', () => {
  const draw = (photos) => renderReport({ title: 'T', sections: [{ title: 'S', body: [{ photos }] }] }); const items = [{ src: 'a.jpg', alt: 'Quay "A"', caption: 'Before' }, { src: 'b.jpg', alt: '' }];
  assert.match(draw({ items }), /<div class="kp-photos" style="--kp-ratio:4\/3"><figure class="kp-figure"><img src="a.jpg" alt="Quay &quot;A&quot;"><figcaption>Before<\/figcaption><\/figure><figure class="kp-figure"><img src="b.jpg" alt=""><\/figure><\/div>/);
  refused(() => draw({ items: [] }), /photos\.items must be a list with at least 1/); refused(() => draw({ items, columns: 5 }), /photos\.columns must be a whole number from 1 to 4/); refused(() => draw({ items, ratio: '4:3' }), /photos\.ratio must be width\/height/); refused(() => draw({ items: [{ src: 'a.jpg' }] }), /photos\.items\[0\]\.alt must say/); refused(() => draw({ items: [{ html: 'x' }] }), /photos\.items\[0\]\.html is not a field here/);
});

test('a drawing tells the width it was made for, a table stands in a box that can scroll', () => {
  const one = (block) => renderDocument({ kind: 'report', title: 'T', sections: [{ title: 'S', body: [block] }] });
  assert.match(one({ figure: { html: "<div class='kc'><svg class='a' viewBox='0 0 640 260'></svg></div>" } }), /<figure class="kp-figure" style="--kp-own:640px">/);
  for (const box of ['0,0,640,400', '0, 0, 640, 400', ' 0 0 640 400 ', '-10-10 640,400', '0 0 6.4e2 400']) assert.match(one({ figure: { html: `<svg data-viewBox="1" height="400" viewBox="${box}"></svg>` } }), /--kp-own:640px/, box);
  assert.match(one({ figure: { html: '<svg viewBox="" width="120"></svg>' } }), /--kp-own:120px/);
  assert.match(one({ figure: { html: '<svg width="120" height="40"></svg>' } }), /--kp-own:120px/); assert.match(one({ figure: { html: '<svg width="100%"></svg>' } }), /<figure class="kp-figure"><svg/);
  assert.match(one({ table: { columns: ['a'], rows: [['b']] } }), /<div class="kp-scroll"><table class="kp-table">.*<\/table><\/div>/); assert.match(one({ photos: { columns: 4, items: [{ src: 'a.jpg', alt: '' }] } }), /style="--kp-photos:4;--kp-ratio/);
});
