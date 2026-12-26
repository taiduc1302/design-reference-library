import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fillSiteFile, renderSite, renderSiteFile, SiteError, EXAMPLE_ARTICLE, EXAMPLE_FERRY, SECTION_TYPES } from '../kit/site/index.mjs';

const refused = (run, message) => assert.throws(run, (e) => e instanceof SiteError && message.test(e.message), String(message)); const small = (more, section) => ({ name: 'N', hero: { title: 'T' }, sections: [section ?? { type: 'text', title: 'A', body: 'B' }], ...more });

test('the examples: one h1, no skipped level, every link inside leads somewhere, every type is shown', () => {
  for (const page of [EXAMPLE_FERRY, EXAMPLE_ARTICLE]) {
    const html = renderSite(page); const levels = [...html.matchAll(/<h([1-6])/g)].map((m) => +m[1]); assert.equal(levels.filter((l) => l === 1).length, 1); levels.reduce((a, b) => { assert.ok(b <= a + 1, `${a} to ${b}`); return b; }, 0);
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]); assert.equal(new Set(ids).size, ids.length); for (const [, to] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(to), to); for (const [img] of html.matchAll(/<img[^>]*>/g)) assert.match(img, /alt="[^"]+" width="\d+" height="\d+"/); assert.doesNotMatch(html, /<script|undefined|\[object|<!--/);
  }
  const shown = new Set([EXAMPLE_FERRY, EXAMPLE_ARTICLE].flatMap((p) => p.sections.map((s) => s.type))); assert.deepEqual(SECTION_TYPES.filter((x) => !shown.has(x)), ['pictures', 'place']);
});

test('article: blocks, contents and notes', () => {
  const text = (body, more = []) => renderSite(small({ sections: [{ type: 'text', title: 'A', body }, ...more] })); const notes = { type: 'notes', items: ['one', 'two'] };
  assert.match(text([{ code: '\n<b>&</b>  \n' }]), /<pre class="kp-code" tabindex="0"><code>&lt;b&gt;&amp;&lt;\/b&gt;<\/code><\/pre>/); refused(() => text([{ html: '<b>x</b>' }]), /body\[0\] must have exactly one of heading, list, steps, table, figure, note, quote, code$/); refused(() => text([{ figure: { html: '<b>' } }]), /figure\.html is not a field/); refused(() => text([]), /body must be a list with at least 1/); refused(() => text([{ code: ' ' }]), /code must be a text/);
  const html = text(['a[^2] b[^2] c[^1]', { code: 'x[^1]' }], [notes]); assert.equal(html.match(/id="note-2-from"/g).length, 1); assert.equal(html.match(/href="#note-2"/g).length, 2); assert.match(html, /<code>x\[\^1\]<\/code>/); assert.match(html, /<li id="note-1">one <a href="#note-1-from"/); assert.match(text(['a[^1]'], [notes]), /<li id="note-2">two<\/li>/);
  refused(() => text(['a[^3]'], [notes]), /"\[\^3\]" has no note; .* has 2/); refused(() => text(['a[^1]']), /has no note; .* has 0/); refused(() => text(['a'], [notes, notes]), /one section of the type "notes"/);
  const listed = text(['a'], [{ type: 'text', id: 'own', title: '<B>', body: 'x' }, { type: 'contents' }, { type: 'quote', quote: 'q', by: 'b' }]); assert.match(listed, /<ol><li><a href="#part-1">A<\/a><\/li><li><a href="#own">&lt;B&gt;<\/a><\/li><\/ol>/); assert.doesNotMatch(text(['a']), /part-1/);
});

test('pictures: one shape, links, enlarging, films', () => {
  const pic = { src: 'a.png', alt: 'A', width: 4, height: 3 }; const draw = (more, items = [pic]) => renderSite(small({}, { type: 'pictures', items, ...more }));
  assert.match(draw({ ratio: '4/3', enlarge: true }), /<div class="ku-pictures" style="--ku-ratio:4\/3"><figure><a href="a\.png" class="ku-enlarge"><img/); assert.match(draw({ enlarge: true }, [{ ...pic, href: '/one' }]), /<a href="\/one"><img/); assert.doesNotMatch(draw({}), /<a [^>]*><img/); refused(() => draw({ ratio: '4/3;x' }), /ratio must be one of/); refused(() => draw({ enlarge: true }, [{ ...pic, alt: '' }]), /alt must say what the picture shows: it is the name of the link/); refused(() => draw({}, [{ ...pic, href: 'javascript:x' }]), /items\[0\]\.href/);
  const film = { video: 'a.mp4', title: 'The "tour"', poster: 'p.jpg', captions: 'a.vtt', width: 16, height: 9 }; assert.match(draw({}, [film]), /<video controls playsinline preload="none" src="a\.mp4" poster="p\.jpg" width="16" height="9" aria-label="The &quot;tour&quot;"><track kind="captions" src="a\.vtt" default><\/video>/); refused(() => draw({}, [{ ...film, title: undefined }]), /title must be a text/); refused(() => draw({}, [{ ...film, video: 'javascript:x' }]), /video must be/);
});

test('compare: the best value and the choice are said in words', () => {
  const draw = (more) => renderSite(small({}, { type: 'compare', title: 'C', columns: ['a', 'b'], rows: [['Price', { value: '9', best: true }, { value: '12' }]], ...more })); const html = draw({ pick: 'b' }); assert.match(html, /<td><strong>9<\/strong> <span class="ku-tag">best<\/span><\/td><td>12<\/td>/); assert.match(html, /<th scope="col">b <span class="ku-tag">Our choice<\/span><\/th>/);
  refused(() => draw({ pick: 'c' }), /pick must be one of the columns/); refused(() => draw({ rows: [['P', { value: '9', best: 'x' }, '1']] }), /rows\[0\]\[1\]\.best/); refused(() => draw({ columns: Array(7).fill('x') }), /limit is 6/);
});

test('texts are texts, addresses are addresses', () => {
  const evil = '"><img src=x onerror=alert(1)>'; const pic = { src: 'a.png', alt: evil, width: 4, height: 3, caption: evil }; const link = { label: evil, href: '/a' };
  const html = renderSite({ name: evil, logo: { ...pic, caption: undefined }, nav: [link], hero: { title: evil, text: evil, actions: [link], picture: pic }, footer: { text: evil, links: [link] }, labels: { skip: evil, nav: evil, yes: evil }, sections: [
    { type: 'text', title: evil, text: evil, body: [evil] }, { type: 'figures', items: [{ value: evil, label: evil, note: evil }] }, { type: 'rows', title: evil, items: [{ title: evil, text: evil, picture: pic, link }] }, { type: 'list', title: evil, items: [{ title: evil, text: evil, link }] }, { type: 'steps', title: evil, items: [{ title: evil }, { title: evil }] }, { type: 'quote', quote: evil, by: evil }, { type: 'pictures', items: [pic] },
    { type: 'compare', title: evil, columns: [evil, evil], rows: [[evil, true, evil]] }, { type: 'questions', title: evil, items: [{ question: evil, answer: evil }] }, { type: 'place', place: 'chart' }, { type: 'call', title: evil, actions: [link] }] });
  assert.equal([...html.matchAll(/<img/g)].length, 4); assert.doesNotMatch(html, /<img src=x/); assert.match(html, /<div class="ku-place" id="chart"><\/div>/);
  for (const href of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', '//host/x', '/\\host', 'data:text/html,x', ' https://a', 'java\nscript:x', 'vbscript:x', '', 5, 'https://', 'https:///x']) refused(() => renderSite(small({ nav: [{ label: 'x', href }] })), /^nav\[0\]\.href must be/); for (const href of ['https://a.ca/b?c#d', 'mailto:a@b.ca', 'tel:+1555', '/a', './a', '../a', 'a.html', '?a=1', '#a']) assert.doesNotThrow(() => renderSite(small({ nav: [{ label: 'x', href }], sections: [{ type: 'text', id: 'a', title: 'A', body: 'B' }] })), href);
  for (const src of ['javascript:x', 'data:text/html,x', '//h/x.png']) refused(() => renderSite(small({ hero: { title: 'T', picture: { ...pic, src } } })), /^hero\.picture\.src/);
});

test('a link in a text leads wherever a link of the page may lead', () => {
  const places = [{ type: 'list', id: 'prices', title: 'P', items: [{ title: 'x' }] }]; const draw = (body) => renderSite(small({ sections: [{ type: 'text', title: 'A', body }, ...places] }));
  const [prices, terms, call, pier] = ['See [our **prices**](#prices)', '[the terms](/terms.html)', '[us](tel:+1555)', '[a](https://en.wikipedia.org/wiki/Pier_(disambiguation))']; const links = ['<a href="#prices">our <strong>prices</strong></a>', '<a href="/terms.html">the terms</a>', '<a href="tel:+1555">us</a>', '<a href="https://en.wikipedia.org/wiki/Pier_(disambiguation)">a</a>'];
  for (const body of [`${prices} ${terms} ${call} ${pier}`, [`${prices} ${terms}`, { list: [call] }, { note: pier }], [{ table: { columns: ['a', 'b'], rows: [[prices, terms]] } }, { quote: call, by: pier }]]) for (const a of links) assert.ok(draw(body).includes(a), a);
  assert.match(draw([{ code: prices }]), /<code>See \[our/); assert.match(renderSite(small({ hero: { title: 'T', text: terms, meta: call }, footer: { text: prices }, sections: places })), /ku-meta"><a href="tel:/); assert.match(draw('a [sic] (x) and f[0]'), /a \[sic\] \(x\) and f\[0\]/);
  assert.match(renderSite(small({ hero: { title: 'T', picture: { src: 'a.png', alt: '[x](/y)', width: 1, height: 1 } } })), /alt="\[x\]\(\/y\)"/); refused(() => draw('[x](#nowhere)'), /"#nowhere" leads nowhere/); refused(() => draw('[x](javascript:alert(1))'), /^sections\[0\]\.body: the link "x" must be an https/); refused(() => draw(['a', '[x](my terms.html)']), /the link "x" must be .*; write %20 for a space/);
});

test('an address that cannot work is refused, and the message says why', () => {
  const pic = { src: 'a.png', alt: '', width: 4, height: 3 }; const to = (href) => () => renderSite(small({ nav: [{ label: 'x', href }] })); const from = (src) => () => renderSite(small({ hero: { title: 'T', picture: { ...pic, src } } }));
  for (const href of ['www.example.com', 'example.com', 'example.com/prices', 'info@example.com']) refused(to(href), /put https:\/\/ or mailto: before ".*example\.com/); for (const href of ['./example.com', 'über-uns.html', 'a.js', 'page.html#x', '/example.com']) assert.doesNotThrow(to(href), href); refused(to('bild 1.html'), /write %20 for a space/);
  for (const src of ['mailto:a@b.ca', 'tel:123', '#a']) refused(from(src), /^hero\.picture\.src must be an https address or the path of a file$/); for (const src of ['bild.png', 'ü.png', 'icon@2x.png', 'https://a.ca/x.png']) assert.doesNotThrow(from(src), src);
});

test('what the kit writes itself is guarded: ids, notes in titles, the head', () => {
  const notes = { type: 'notes', items: ['one'] }; const text = { type: 'text', title: 'A', body: 'x[^1]' };
  refused(() => renderSite(small({ sections: [{ ...text, id: 'note-1-from' }, notes] })), /the id "note-1-from" twice: the kit gives it itself/); refused(() => renderSite(small({ sections: [{ type: 'contents' }, text, { ...text, id: 'part-2' }, notes] })), /the id "part-2" twice: the kit gives it itself/);
  for (const site of [small({ sections: [{ ...text, title: 'Wind[^1]' }, notes] }), small({ nav: [{ label: 'Wind[^1]', href: '/' }], sections: [text, notes] }), small({ sections: [text, { type: 'questions', title: 'Q', items: [{ question: 'Why[^1]', answer: 'x' }] }, notes] })]) refused(() => renderSite(site), /(title|label|question) cannot hold a note: put \[\^1\] into a text/);
  refused(() => renderSite(small({ logo: { src: 'a.png', alt: '', width: 1, height: 1, href: '/home' } })), /^logo\.href is not for a logo/); refused(() => renderSite(small({ labels: { Skip: 'x' } })), /^labels\.Skip is not a label; use skip, nav, footer, yes, no, best, pick, contents, notes, note, back, table$/);
  const beside = (...more) => /class="ku-article"/.test(renderSite(small({ sections: [{ type: 'contents' }, { ...text, body: 'x' }, ...more] }))); assert.deepEqual([beside(), beside(notes), beside({ type: 'quote', quote: 'q', by: 'b' })], [true, true, false]);
  refused(() => renderSite(small({}, { type: 'pictures', enlarge: true, items: [{ src: 'data:image/png;base64,x', alt: 'A', width: 1, height: 1 }] })), /items\[0\]\.src is embedded/);
});

test('a page file: title, description, language, preview', () => {
  const file = renderSiteFile({ ...EXAMPLE_FERRY, lang: 'en-CA', address: 'https://example.com/', preview: 'https://example.com/p.png' }, { styles: ['type.css'], scripts: ['./app.mjs'], css: '.ku{--ku-accent:#0B6B53}' });
  for (const want of [/^<!DOCTYPE html>\n<html lang="en-CA">/, /<title>Harbourline: ferries between five quays<\/title>/, /<meta name="description" content="Two ferry lines/, /property="og:image" content="https:\/\/example\.com\/p\.png"/, /<link rel="canonical" href="https:\/\/example\.com\/">/, /<script type="module" src="\.\/app\.mjs">/]) assert.match(file, want);
  refused(() => renderSiteFile(small()), /^description must be a text/); refused(() => renderSiteFile(small({ description: 'D', preview: '/p.png' })), /^preview must be an https address/); refused(() => renderSiteFile(small({ description: 'D', lang: '"x' })), /^lang/); refused(() => renderSiteFile(small({ description: 'D' }), { css: '</style><script>' }), /css must not end/);
  const at = small({ description: 'D' }); refused(() => renderSiteFile(at, { style: ['a.css'] }), /^options\.style is not a field here; use styles, scripts, css$/); refused(() => renderSiteFile(at, null), /^options must be an object/); for (const css of [null, { a: 1 }]) refused(() => renderSiteFile(at, { css }), /^options\.css must be a text/);
});

test('a page in a file of your own: the head says what it is, the rest stays, a second time changes nothing', () => {
  const own = '<!DOCTYPE html>\n<html class="x" lang="en">\n<head>\n<title>Old</title>\n<link rel="icon" href="i.svg">\n</head>\n<body data-x>\n<noscript>No.</noscript>\n<script type="module" src="./app.mjs"></script>\n</body>\n</html>\n'; const site = small({ title: '$& "Neu"', description: 'D', lang: 'de', address: 'https://example.com/', preview: 'https://example.com/p.png' });
  const once = fillSiteFile(own, site); for (const want of ['<html lang="de" class="x">', '<title>$&amp; &quot;Neu&quot;</title>', '<meta name="description" content="D">', 'content="https://example.com/p.png"', '<link rel="canonical" href="https://example.com/">\n<link rel="icon" href="i.svg">', '<body data-x>\n<div class="ku"', '</footer></div>\n<script type="module" src="./app.mjs">']) assert.ok(once.includes(want), want); assert.doesNotMatch(once, /noscript|Old/);
  assert.equal(fillSiteFile(once, site), once); const next = fillSiteFile(once, small({ description: 'E' })); assert.equal(next.match(/<title>|name="description"|class="ku"|og:title/g).length, 4); assert.doesNotMatch(next, /example\.com|Neu/); refused(() => fillSiteFile('<p>x</p>', site), /^html has no <html>/);
});

test('the figures of the two examples are of one winter', () => {
  const late = EXAMPLE_ARTICLE.sections[1].body[2].table.rows.find((r) => r[0] === '5 minutes'); assert.equal(EXAMPLE_FERRY.sections[0].items[0].value, `${(100 - parseFloat(late[2])).toFixed(1)} %`);
});

test('refusals name the place', () => {
  const pic = { src: 'a.png', alt: '', width: 4, height: 3 };
  for (const [site, message] of [[null, /^input must be an object/], [small({ x: 1 }), /^x is not a field/], [small({ sections: [] }), /^sections must be a list/], [small({}, { type: 'hero' }), /^sections\[0\]\.type must be one of/], [small({}, { type: 'constructor' }), /type must be one of/], [small({}, { type: 'text', body: 'B' }), /^sections\[0\]\.title must be a text/], [small({}, { type: 'text', title: 'A' }), /^sections\[0\]\.body/], [small({}, { type: 'text', title: 'A', body: 'B', tone: 'loud' }), /tone must be one of/], [small({}, { type: 'text', title: 'A', body: 'B', items: [] }), /items is not a field/], [small({}, { type: 'text', id: true, title: 'A', body: 'B' }), /^sections\[0\]\.id must be a letter/],
    [small({ hero: { title: 'T', picture: { ...pic, width: undefined } } }), /^hero\.picture\.width/], [small({ hero: { title: 'T', picture: { src: 'a.png', width: 1, height: 1 } } }), /^hero\.picture\.alt/], [small({ hero: { title: 'T', wide: true } }), /^hero\.wide needs a picture/], [small({ nav: [{ label: 'x', href: '#nowhere' }] }), /"#nowhere" leads nowhere; the sections have no ids/], [small({ nav: Array(8).fill({ label: 'x', href: '/' }) }), /limit is 7/],
    [small({ sections: [{ type: 'text', id: 'a', title: 'A', body: 'B' }, { type: 'place', place: 'a' }] }), /the id "a" twice/], [small({}, { type: 'text', id: 'content', title: 'A', body: 'B' }), /the id "content" twice/], [small({}, { type: 'compare', title: 'A', columns: ['x', 'y'], rows: [['a', true]] }), /has 2 cells; .* make 3/], [small({}, { type: 'steps', title: 'A', items: [{ title: 'x' }] }), /at least 2/], [small({}, { type: 'call', title: 'A' }), /actions/], [small({ theme: 'blue' }), /^theme/], [small({ logo: { ...pic, caption: 'x' } }), /^logo\.caption/], [small({ labels: { x: 'y' } }), /^labels\.x/]]) refused(() => renderSite(site), message);
});

test('the stylesheet asks for nothing from outside', () => assert.doesNotMatch(readFileSync(new URL('../kit/site/kit-site.css', import.meta.url), 'utf8'), /https?:|@import|url\(/));
