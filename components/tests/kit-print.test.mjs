import test from 'node:test';
import assert from 'node:assert/strict';
import { renderDocument, renderLetter, renderReport, renderOnePager, renderStandalone, richText, DocumentError, EXAMPLE_LETTER, EXAMPLE_REPORT, EXAMPLE_ONE_PAGER } from '../kit/print/index.mjs';

const report = (body, more = {}) => renderReport({ title: 'T', sections: [{ title: 'S', body }], ...more });
const refused = (run, message) => assert.throws(run, (e) => e instanceof DocumentError && message.test(e.message), String(message));

test('richText: bold and links, everything else escaped, no other addresses', () => {
  assert.equal(richText('a **b c** <i> & "q"'), 'a <strong>b c</strong> &lt;i&gt; &amp; &quot;q&quot;');
  assert.equal(richText('[site](https://example.org/a?b=1&c=2)'), '<a href="https://example.org/a?b=1&amp;c=2">site</a>');
  for (const bad of ['[x](javascript:alert(1))', '[x](data:text/html,1)', '[x](//host)', '[x](https://a" onclick="1)']) assert.doesNotMatch(richText(bad), /<a /, bad);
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
  refused(() => report([{ table: { columns: ['A', 'B'], rows: [['x']] } }]), /^sections\[0\]\.body\[0\]\.table\.rows\[0\] has 1 cells, the table has 2 columns/);
  refused(() => report([{ table: { columns: ['A'], rows: [[NaN]] } }]), /rows\[0\]\[0\] must be a text, a number or null/); refused(() => report([{ table: { columns: [], rows: [] } }]), /columns must be a list with at least 1/);
});

test('report: contents and numbers follow the sections, links in a title do not nest', () => {
  const html = renderReport({ title: 'T', contents: true, numbered: true, sections: [{ title: 'One [x](https://a.org)', body: ['p'] }, { title: 'Two', body: [{ heading: 'H' }], newPage: true }] });
  assert.match(html, /<li><a href="#section-1"><span class="kp-no">1<\/span> One x<\/a><\/li><li><a href="#section-2">/); assert.match(html, /<section id="section-2" class="kp-newpage"><h2><span class="kp-no">2<\/span> Two<\/h2><h3>H<\/h3>/);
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
  refused(() => renderLetter({ ...EXAMPLE_LETTER, to: { lines: ['a', ''] } }), /^to\.lines\[1\] must be a text/); refused(() => renderLetter({ ...EXAMPLE_LETTER, size: 'A5' }), /^size must be "A4" or "Letter"/);
  refused(() => report([{ heading: 'a', note: 'b' }]), /exactly one of/); refused(() => report([{ quote: 'a', by: 5 }]), /by must be a text/); refused(() => report([{ note: 'a', by: 'b' }]), /exactly one of/); refused(() => report([['a']]), /must be a text or an object/); refused(() => report([{ pageBreak: 1 }]), /pageBreak must be true/);
  refused(() => renderOnePager({ ...EXAMPLE_ONE_PAGER, figures: [{ label: 'a', value: 5 }] }), /^figures\[0\]\.value must be a text/);
  refused(() => renderStandalone('<p>', { title: 'T' }), /^html must come from/); refused(() => renderStandalone(renderLetter(EXAMPLE_LETTER), { title: 'T', lang: '"' }), /options\.lang/); refused(() => renderStandalone(renderLetter(EXAMPLE_LETTER)), /options\.title/);
});
