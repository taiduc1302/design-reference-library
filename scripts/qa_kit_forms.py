#!/usr/bin/env python3
"""Check of the forms kit in headless Chromium without a network: filling in by keyboard and pointer, when errors come and go, the list of
errors and its links, questions that depend on an answer, sending, a refusal by the server in any shape, a failure, a press too many, a press
while an error appears, drafts, sliders, reset, names and ties for a screen reader, sizes at four widths and in seven kinds of parent, inside
another form and a dialog, contrast, what the browser posts by itself, the form without script.

Usage: python scripts/qa_kit_forms.py     (pictures and report: .qa-output/kit-forms/)
"""
import base64
import json
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / '.qa-output' / 'kit-forms'
PAGE = 'components/kit/forms/examples/form.html'
# An empty page with the kit (K), the overlay kit (O) and mount(form, options, host), which leaves the form in window.f.
BLANK = '''<!doctype html><html lang="en"><meta charset="utf-8"><title>x</title><link rel="stylesheet" href="/components/kit/type/type.css"><link rel="stylesheet" href="/components/kit/forms/kit-forms.css"><link rel="stylesheet" href="/components/kit/overlays/kit-overlays.css">
<body style="margin:1rem"><main id="h"></main><script type="module">import * as K from '/components/kit/forms/index.mjs'; import * as O from '/components/kit/overlays/index.mjs'; window.K = K; window.O = O; window.sent = []; window.q = (s) => document.querySelector(s);
window.mount = (form, options = {}, host = q('#h')) => { window.f = K.mountForm(host, Array.isArray(form) ? { fields: form } : form, options); }; window.write = (s, v) => { q(s).value = v; q(s).dispatchEvent(new Event('input', { bubbles: true })); }; window.wait = (ms) => new Promise((ok) => setTimeout(ok, ms)); document.documentElement.dataset.ready = '1';</script>'''


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        self.server.taken = [self.headers['content-type'], base64.b64encode(self.rfile.read(int(self.headers['content-length']))).decode()]
        self.send_response(200)
        self.send_header('content-length', '0')
        self.end_headers()


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    results = []

    def check(name, ok, detail=''):
        results.append({'check': name, 'pass': bool(ok), 'detail': str(detail)})
        print(f"{'PASS' if ok else 'FAIL'} {name}{'' if ok else f': {detail}'}")

    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=str(ROOT)))
    Thread(target=server.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}'
    with sync_playwright() as p:
        browser = p.chromium.launch()

        def open_page(width=1000, height=900, query='', address=PAGE, **options):
            page = browser.new_page(viewport={'width': width, 'height': height}, **options)
            page.set_default_timeout(12000)
            page.trouble = []
            page.on('pageerror', lambda e: page.trouble.append(str(e)))
            page.on('request', lambda r: page.trouble.append(r.url) if not r.url.startswith((base, 'data:', 'blob:')) else None)
            page.route('**/blank.html*', lambda r: r.fulfill(content_type='text/html; charset=utf-8', body=BLANK))
            page.goto(f'{base}/{address}{query}', wait_until='networkidle')
            page.wait_for_function("document.documentElement.dataset.ready === '1'")
            return page

        def blank(**options):
            return open_page(address='blank.html', **options)

        page = open_page()
        page.screenshot(path=str(OUT / 'start-1000.png'), full_page=True)
        error = lambda field: page.locator(f'[data-field={field}] .kf-error').inner_text()  # noqa: E731
        page.get_by_label('What did you see?').focus()
        page.keyboard.press('Tab')
        check('leaving an untouched field says nothing', error('story') == '')
        page.get_by_role('button', name='Send the report').click()
        summary = page.locator('.kf-summary')
        check('sending an empty form: a list of all errors has the focus', page.evaluate("document.activeElement.className") == 'kf-summary' and summary.locator('li').count() == 4 and summary.inner_text().startswith('4 answers need a change'), summary.inner_text())
        check('the list names the question, the question only the fault', 'What did you see? An answer is needed' in summary.inner_text() and 'Quay: Choose one' in summary.inner_text() and error('quay').endswith('Choose one') and 'Quay' not in error('quay'), (summary.inner_text(), error('quay')))
        check('nothing was sent', page.evaluate('window.sent.length') == 0)
        page.screenshot(path=str(OUT / 'errors-1000.png'), full_page=True)
        ties = page.evaluate("""() => { const c = document.querySelector('[name=quay]'); const said = c.getAttribute('aria-describedby').split(' ').map((i) => document.getElementById(i).textContent).join(' '); return [c.getAttribute('aria-invalid'), said, c.required]; }""")
        check('the field is marked and tied to its error', ties[0] == 'true' and ties[1].startswith('Error:') and ties[2] is True, ties)
        group = page.evaluate("""() => { const g = document.querySelector('[data-field=kind]'); return (g.getAttribute('aria-describedby') ?? '').split(' ').map((i) => document.getElementById(i)?.textContent).join(' '); }""")
        check('a group is tied to its error too, and the list has a name', 'Choose one' in group and page.get_by_role('group', name='4 answers need a change').count() == 1, group)
        summary.get_by_role('link', name='Kind of problem').click()
        check('a link of the list goes to the first choice of the group', page.evaluate("[document.activeElement.type, document.activeElement.name]") == ['radio', 'kind'])
        page.keyboard.press('Space')
        check('a repaired answer loses its error at once, the list gets shorter', error('kind') == '' and summary.locator('li').count() == 3, summary.inner_text())
        minutes = page.get_by_label('How late')
        check('the question that depends on it is there', minutes.is_visible() and minutes.is_enabled() and minutes.get_attribute('required') is not None and page.get_by_label('Photos').is_hidden())
        minutes.fill('1,2')
        check('no error while writing', error('minutes') == '')
        page.keyboard.press('Tab')
        check('an unclear number is named on leaving', 'Write a number, for example 12' in error('minutes'), error('minutes'))
        minutes.fill('12')
        check('and the error goes while it is repaired', error('minutes') == '')
        page.get_by_label('Something is broken').check()
        check('another answer changes the questions', minutes.is_hidden() and minutes.is_disabled() and page.get_by_label('Photos').is_visible())
        page.set_input_files('[name=photos]', files=[{'name': 'quay.pdf', 'mimeType': 'application/pdf', 'buffer': b'x'}])
        page.locator('[name=quay]').select_option('Tidewater')
        page.get_by_label('Day').fill('2027-01-05')
        story = page.get_by_label('What did you see?')
        story.fill('x' * 603)
        check('a text may run over and is told by how much', page.locator('.kf-count').inner_text() == '3 characters too many' and len(story.input_value()) == 603, page.locator('.kf-count').inner_text())
        page.get_by_role('button', name='Send the report').click()
        check('file and length are checked', summary.locator('li').count() == 2 and 'quay.pdf is not one of .jpg, .jpeg, .png' in summary.inner_text(), summary.inner_text())
        page.set_input_files('[name=photos]', files=[{'name': 'quay.JPG', 'mimeType': 'image/jpeg', 'buffer': b'x'}])
        story.fill('<b>The gate</b> is stuck')
        page.get_by_label('Send me an answer').check()
        page.get_by_label('E-mail').fill('a@b')
        page.keyboard.press('Enter')
        check('Enter sends, the last error stands in the list', summary.locator('li').count() == 1 and summary.inner_text().startswith('One answer needs a change') and page.evaluate('window.sent.length') == 0, summary.inner_text())
        page.get_by_label('E-mail').fill('a@b.ca')

        page.evaluate("void (window.answer = () => ({ errors: { day: 'No boats ran on that day' } }))")
        send = page.get_by_role('button', name='Send the report')
        page.evaluate("""() => { window.log = []; const s = document.querySelector('.kf-state'); new MutationObserver(() => window.log.push([s.textContent, document.querySelector('.kf-send').getAttribute('aria-disabled')])).observe(s, { childList: true }); }""")
        send.dblclick()
        page.wait_for_function("window.sent.length && !document.querySelector('form').hasAttribute('aria-busy')")
        busy = page.evaluate('window.log')
        sent = page.evaluate("window.sent.map((s) => ({ ...s, photos: s.photos.map((f) => f.name) }))")
        want = {'quay': 'Tidewater', 'day': '2027-01-05', 'kind': 'damage', 'photos': ['quay.JPG'], 'story': '<b>The gate</b> is stuck', 'answer': True, 'name': None, 'email': 'a@b.ca'}
        check('two presses send once, with these answers', sent == [want] and ['Sending…', 'true'] in busy, (sent, busy))
        check("the server's error stands at its field and has the focus in the list", 'No boats ran on that day' in error('day') and page.evaluate("document.activeElement.className") == 'kf-summary')
        page.get_by_label('Day').fill('2027-01-06')
        page.evaluate("void (window.answer = () => { throw new Error('offline'); })")
        send.click()
        page.wait_for_function("!document.querySelector('.kf-summary').hidden")
        check('a failure: said at the top, the answers are still there', 'It was not sent' in summary.inner_text() and story.input_value() == '<b>The gate</b> is stuck', summary.inner_text())
        page.evaluate('window.answer = undefined')
        send.click()
        page.wait_for_function("document.querySelector('.kf-state').textContent.startsWith('Thank you')")
        check('sent: said in a status, no list of errors', summary.is_hidden() and page.locator('.kf-state').get_attribute('role') == 'status')
        page.evaluate("window.form.set({ kind: 'delay', minutes: 7, story: null })")
        check('set changes answers and questions', page.evaluate("[window.form.values.minutes, window.form.values.story, document.querySelector('[data-field=minutes]').hidden]") == ['7', '', False])
        page.evaluate('window.form.destroy()')
        check('no errors, no requests, nothing left', not page.trouble and page.locator('form').count() == 0, page.trouble[:3])
        page.close()

        page = open_page()
        names = page.evaluate("[...document.querySelectorAll('input, select, textarea')].filter((e) => !e.labels?.length).length")
        roles = page.get_by_role('group', name='Kind of problem').get_by_role('radio').count()
        check('every control has a label, a choice its question', names == 0 and roles == 3, (names, roles))
        stops = []
        page.locator('.kf-title').click()
        for _ in range(9):
            page.keyboard.press('Tab')
            stops.append(page.evaluate("document.activeElement.name || document.activeElement.className || document.activeElement.tagName"))
        order = [s for i, s in enumerate(stops) if s not in stops[:i]]
        check('Tab goes in the order of the page, past what is not asked', order[:6] == ['quay', 'day', 'kind', 'story', 'answer', 'kf-send'], stops)
        page.close()

        for width in (1000, 700, 390, 320):
            page = open_page(width)
            page.get_by_label('A late departure').check()
            page.get_by_label('Send me an answer').check()
            page.get_by_role('button', name='Send the report').click()
            bad = page.evaluate("""() => { const out = []; if (document.documentElement.scrollWidth > innerWidth) out.push('page is wider'); const f = document.querySelector('form').getBoundingClientRect();
              for (const e of document.querySelectorAll('form *')) { const r = e.getBoundingClientRect(); if (r.width && !e.classList.contains('kf-unseen') && (r.right > f.right + 1 || r.left < f.left - 1)) out.push(e.className || e.tagName); }
              for (const e of document.querySelectorAll('select, textarea, button, input:not([type=radio], [type=checkbox])')) { const r = e.getBoundingClientRect(); if (r.width && r.height < 44) out.push(['low', e.name, r.height]); }
              for (const e of document.querySelectorAll('.kf-choice label')) if (e.getBoundingClientRect().height && e.getBoundingClientRect().height < 44) out.push(['low label', e.textContent]); return out; }""")
            check(f'{width} px: everything inside, targets 44 px', not bad, bad[:5])
            page.screenshot(path=str(OUT / f'errors-{width}-open.png'), full_page=True)
            page.close()

        for name, query in (('light', ''), ('dark', '?theme=dark')):
            page = open_page(query=query)
            low = page.evaluate("""() => { const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); const rgb = (v) => { c.clearRect(0, 0, 1, 1); c.fillStyle = v; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data]; };
              const lum = (p) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(p[0]) + 0.7152 * f(p[1]) + 0.0722 * f(p[2]); }; const v = (k) => k === 'page' ? getComputedStyle(document.body).backgroundColor : getComputedStyle(document.querySelector('.kf')).getPropertyValue(k).trim(); const out = [];
              for (const [a, b, least] of [['--kf-text', 'page', 4.5], ['--kf-text', '--kf-surface', 4.5], ['--kf-muted', 'page', 4.5], ['--kf-wrong', 'page', 4.5], ['--kf-wrong', '--kf-wrong-soft', 4.5], ['--kf-text', '--kf-wrong-soft', 4.5], ['--kf-on-accent', '--kf-accent', 4.5], ['--kf-edge', '--kf-surface', 3], ['--kf-edge', 'page', 3], ['--kf-accent', 'page', 3]]) { const [x, y] = [lum(rgb(v(a))), lum(rgb(v(b)))].sort((p, q) => q - p); if ((x + 0.05) / (y + 0.05) < least) out.push([a, b, ((x + 0.05) / (y + 0.05)).toFixed(2)]); } return out; }""")
            check(f'contrast {name}', not low, low)
            page.get_by_role('button', name='Send the report').click()
            page.screenshot(path=str(OUT / f'{name}.png'), full_page=True)
            page.close()

        # A calculator: the result follows every change and takes checked numbers.
        page = open_page()
        page.evaluate("""import('/components/kit/forms/index.mjs').then((m) => { document.body.innerHTML = '<main id="calc" style="max-width:40rem;padding:1rem"></main>'; window.seen = [];
          m.mountForm(document.querySelector('#calc'), { title: 'Trip', submit: false, fields: [{ id: 'children', type: 'range', label: 'Children', min: 1, max: 32 }, { id: 'price', type: 'number', label: 'Price', required: true }] }, { values: { children: 10, price: 6 }, onChange: (id, raw, now) => window.seen.push([id, raw, now.values.price ?? null]), result: ({ children, price }) => (price === undefined ? 'Write a price.' : { label: 'Together', value: String(children * price), rows: [['Children', children]] }) }); document.documentElement.dataset.calc = '1'; })""")
        page.wait_for_function("document.documentElement.dataset.calc === '1'")
        result = page.locator('.kf-result')
        first = result.inner_text()
        page.get_by_label('Children').focus()
        page.keyboard.press('ArrowRight')
        moved = (result.locator('strong').inner_text(), page.locator('.kf-slide output').inner_text())
        page.get_by_label('Price').fill('1,200')
        big = result.locator('strong').inner_text()
        page.get_by_label('Price').fill('x')
        unclear = result.inner_text()
        check('a result follows the slider and the checked number', 'Together' in first and '60' in first and moved == ('66', '11') and big == '13200' and unclear == 'Write a price.' and page.evaluate('window.seen')[1] == ['price', '1,200', 1200], (first, moved, big, unclear))
        check('the slider is 44 px high, no button to send', page.locator('.kf-slide input').bounding_box()['height'] >= 44 and page.get_by_role('button').count() == 0)
        page.get_by_label('Price').fill('6')
        page.screenshot(path=str(OUT / 'calculator.png'))
        page.close()

        # Enter in a calculator, and a form that nobody listens to: the page stays, the answers stay out of the address.
        page = blank()
        page.evaluate("void (window.here = 1, mount({ submit: false, fields: [{ id: 'days', type: 'number', label: 'Days' }] }, { values: { days: 1 }, result: ({ days }) => `${days} days` }))")
        page.get_by_label('Days').fill('3')
        page.keyboard.press('Enter')
        page.wait_for_timeout(150)
        stays = page.evaluate("[window.here, q('[name=days]')?.value, q('.kf-result')?.textContent, location.search]")
        page.evaluate("mount([{ id: 'name', label: 'Name' }])")
        page.get_by_label('Name').fill('Ann')
        page.get_by_role('button', name='Send').click()
        page.wait_for_timeout(150)
        check('Enter in a calculator and a form without onSubmit leave the page alone', stays == [1, '3', '3 days', ''] and page.evaluate("[window.here, location.search]") == [1, ''], (stays, page.url))

        # What a server may answer: the reader always learns that nothing was stored.
        page.evaluate("void (console.error = () => {})")
        for reply, want in ((("{ errors: { detail: [{ loc: ['late'] }] } }"), 'It was not sent'), ("{ errors: 'late is wrong' }", 'It was not sent'), ("{ errors: ['x'] }", 'It was not sent'), ("{ errors: true }", 'It was not sent'), ("{ errors: { a: null } }", 'It was not sent'), ("{ errors: { a: ['Too many', 'Too late'] } }", 'Name: Too many Too late'), ("{ errors: { a: 'Taken', other: 'x' } }", 'Name: Taken'), ("{ errors: { n: 'Too many' } }", 'Number: Too many')):
            page.evaluate(f"mount([{{ id: 'a', label: 'Name' }}, {{ id: 'k', type: 'check', label: 'More' }}, {{ id: 'n', label: 'Number', when: {{ field: 'k', is: true }} }}], {{ onSubmit: async () => ({reply}) }})")
            page.get_by_role('button', name='Send').click()
            page.wait_for_function("!q('form').hasAttribute('aria-busy')")
            told = page.evaluate("[q('.kf-summary').hidden, q('.kf-summary').textContent, q('.kf-state').textContent, q('.kf-summary a[data-to=n]')]")
            check(f'answer of the server {reply}: said, no dead link', told[0] is False and want in told[1] and told[2:] == ['', None], told)
        for reply in ('undefined', '{ errors: {} }', '{ errors: null }', '{ message: 5 }'):
            page.evaluate(f"mount([{{ id: 'a', label: 'Name' }}], {{ onSubmit: async () => ({reply}) }})")
            page.get_by_role('button', name='Send').click()
            page.wait_for_function("q('.kf-state').textContent === 'Sent. Thank you.'")
        page.close()

        # The press that takes the focus away is not lost when the error it brings moves the page.
        for touch in (False, True):
            page = blank(**({'has_touch': True} if touch else {}))
            def press(place, page=page, touch=touch):
                box = place.bounding_box()
                if touch:
                    page.touchscreen.tap(box['x'] + 12, box['y'] + 4)
                else:
                    page.mouse.move(box['x'] + 12, box['y'] + 4)
                    page.mouse.down()
                    page.wait_for_timeout(80)
                    page.mouse.up()
            page.evaluate("mount([{ id: 'n', type: 'number', label: 'Number' }, { id: 'k', type: 'radio', label: 'Kind', options: ['One', 'Two'] }, { id: 'm', type: 'email', label: 'Mail' }], { onSubmit: (v) => { window.sent.push(v); } })")
            page.get_by_label('Number').fill('1,2')
            press(page.locator('label', has_text='One'))
            page.wait_for_function("q('[data-field=n] .kf-error').textContent.includes('Write a number')")
            first = page.get_by_label('One').is_checked()
            page.get_by_label('Number').fill('12')
            page.get_by_label('Mail').fill('a@b')
            press(page.get_by_role('button', name='Send'))
            page.wait_for_timeout(100)
            check(f"a press at the edge counts while an error appears ({'finger' if touch else 'mouse'})", first and page.evaluate("document.activeElement.className") == 'kf-summary', (first, page.evaluate("document.activeElement.outerHTML.slice(0, 80)")))
            page.close()

        # Sending: the counter does not cover the result, one report is one report, what is on its way stays as it is.
        page = blank()
        page.evaluate("() => { mount([{ id: 's', type: 'textarea', label: 'Story', maxLength: 100 }], { onSubmit: async (v) => { window.sent.push(v); return { message: 'Thank you.' }; } }); write('textarea', 'x'.repeat(95)); q('.kf-send').click(); }")
        page.wait_for_timeout(1300)
        kept = page.evaluate("[q('.kf-state').textContent, q('.kf-count + [role=status]').textContent]")
        page.evaluate("write('textarea', 'x'.repeat(96))")
        page.wait_for_timeout(1300)
        later = page.evaluate("[q('.kf-state').textContent, q('.kf-count + [role=status]').textContent]")
        check('the counter speaks in its own place, not over the confirmation', kept == ['Thank you.', ''] and later == ['', '4 characters left'], (kept, later))
        send = page.get_by_role('button', name='Send')
        page.evaluate("void (window.sent = [])")
        send.click()
        page.wait_for_timeout(150)
        send.click()
        page.keyboard.press('Enter')
        page.wait_for_timeout(100)
        once = page.evaluate("[window.sent.length, q('.kf-state').textContent]")
        page.get_by_label('Story').fill('Another one')
        send.click()
        page.wait_for_function("window.sent.length > 1")
        check('the same answers are sent once, changed ones again', once == [1, 'Thank you.'] and page.evaluate('window.sent.length') == 2, once)
        page.evaluate("mount([{ id: 'a', label: 'Name' }], { onSubmit: (v) => { window.sent = [v]; return new Promise((ok) => { window.go = ok; }); } })")
        page.get_by_label('Name').fill('one')
        page.keyboard.press('Enter')
        page.evaluate("new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))")
        page.keyboard.type('two')
        meanwhile = page.evaluate("[q('input').value, q('.kf-state').textContent]")
        page.evaluate("void window.go({ message: 'Stored.' })")
        page.wait_for_function("q('.kf-state').textContent === 'Stored.'")
        check('while it is sent the answers stand still, then the focus is back', meanwhile == ['one', 'Sending…'] and page.evaluate("[window.sent[0].a, document.activeElement.name]") == ['one', 'a'], meanwhile)

        # A draft: the texts as they stand, given back by set() or at the start.
        draft = page.evaluate("""() => { const out = []; const form = [{ id: 'n', type: 'number', label: 'N' }, { id: 'c', type: 'checks', label: 'C', options: ['x', 'y', 'z'] }, { id: 'o', type: 'check', label: 'O' }, { id: 'r', type: 'range', label: 'R', min: 0, max: 2, step: 0.5 }];
          for (const s of ['1.234', '1.234,5', '12,5', '0,125', '7']) { mount(form, { decimal: ',' }); f.set({ n: s, c: ['z', 'x'], o: true, r: 1.5 }); const a = JSON.stringify(f.read()); const saved = JSON.parse(JSON.stringify(f.values)); f.set(saved); const b = JSON.stringify(f.read()); mount(form, { decimal: ',', values: saved }); out.push([s, f.read().values, a === b && b === JSON.stringify(f.read())]); }
          mount(form, { decimal: ',', values: { n: 1234.5 } }); out.push(q('[name=n]').value); f.set({ n: 1e-7 }); out.push(q('[name=n]').value, f.read().values.n); mount(form, { decimal: ',' }); f.set({ n: '12.5' }); out.push(f.check().errors.n); return out; }""")
        check('with decimal "," answers read, saved and given back are the same', [d[1].get('n') for d in draft[:5]] == [1234, 1234.5, 12.5, 0.125, 7] and all(d[2] and d[1]['c'] == ['x', 'z'] and d[1]['o'] is True and d[1]['r'] == 1.5 for d in draft[:5]) and draft[5:] == ['1234,5', '0,0000001', 1e-07, 'Write a number, for example 12,5'], draft)

        slider = page.evaluate("""() => { const out = []; for (const [opt, n] of [[{ min: 0, max: 9 }, 100], [{ min: 0, max: 10, step: 2.5 }, 3], [{ min: 1, max: 32, step: 10 }, 32], [{ min: 0, max: 1, step: 0.1 }, 0.3], [{ min: 2, max: 8 }, null]]) { mount([{ id: 'n', type: 'range', label: 'N', unit: '%', ...opt }], { values: { n } }); const first = new DOMParser().parseFromString(K.renderForm({ fields: [{ id: 'n', type: 'range', label: 'N', unit: '%', ...opt }] }, { values: { n } }), 'text/html').querySelector('output').textContent; out.push([q('output').textContent, first, `${f.read().values.n} %`, q('input').getAttribute('aria-valuetext')]); }
          f.set({ n: 7 }); f.set({ n: null }); out.push(f.read().values.n); return out; }""")
        check('a slider shows and says what it holds, with its unit', all(len(set(v)) == 1 for v in slider[:5]) and [v[0] for v in slider[:5]] == ['9 %', '2.5 %', '31 %', '0.3 %', '2 %'] and slider[5] == 2, slider)

        page.evaluate("mount([{ id: 'a', label: 'Aaa', required: true }, { id: 'n', type: 'number', label: 'Number' }, { id: 'e', type: 'email', label: 'Mail', required: true }])")
        page.get_by_label('Mail').fill('a@b')
        page.keyboard.press('Tab')
        page.get_by_label('Mail').fill('')
        quiet = page.evaluate("[q('[data-field=e] .kf-error').textContent, q('.kf-summary').hidden]")
        page.get_by_role('button', name='Send').click()
        page.get_by_label('Number').fill('x')
        page.keyboard.press('Tab')
        check('a missing answer waits for the sending; from then on the list follows', quiet == ['', True] and page.locator('.kf-summary li').count() == 3, (quiet, page.locator('.kf-summary').inner_text()))

        said = page.evaluate("""async () => { const out = []; let calls = 0; const count = async (t) => { mount([{ id: 'n', label: 'N' }], { result: () => t }); let m = 0; new MutationObserver((l) => { m += l.length; }).observe(q('.kf-result'), { childList: true, subtree: true }); for (let i = 0; i < 3; i += 1) write('[name=n]', String(i)); await wait(20); return m; };
          out.push(await count("Don't forget the days.")); mount([{ id: 'n', type: 'number', label: 'N' }], { values: { n: 2 }, onChange: () => { calls += 1; }, result: ({ n }) => { if (n === 3) throw new Error('three'); return `for ${n}`; } }); const quiet = (e) => e.preventDefault(); window.addEventListener('error', quiet); write('[name=n]', '3'); out.push(q('.kf-result').hidden, calls); write('[name=n]', '4'); out.push(q('.kf-result').textContent); return out; }""")
        page.trouble = [t for t in page.trouble if 'three' not in t]
        check('an unchanged result is not said again, a failed one goes', said == [0, True, 1, 'for 4'], said)

        moved = page.evaluate("""async () => { const out = []; const form = [{ id: 'k', type: 'radio', label: 'K', options: ['a', 'b'] }, { id: 'n', label: 'N', required: true, when: { field: 'k', is: 'a' } }, { id: 'r', type: 'range', label: 'R', min: 0, max: 9 }, { id: 't', type: 'textarea', label: 'T', maxLength: 9 }]; mount(form, { result: (v) => `r ${v.r}` });
          try { f.set({ k: 'a', nope: 1 }); } catch (e) { out.push(e.message, f.values.k ?? null); } f.set({ k: 'a', r: 7, t: '1234' }); f.check(); const at = () => [q('[data-field=n]').hidden, q('output').textContent, q('.kf-count').textContent, q('.kf-result').textContent, q('.kf-summary').hidden]; out.push(at()); q('form').reset(); await wait(20); out.push(at()); return out; }""")
        check('set takes all or nothing; reset puts everything back', moved == ['values.nope is not a field of this form', None, [False, '7', '5 characters left', 'r 7', False], [True, '0', '9 characters left', 'r 0', True]], moved)

        ids = page.evaluate("""async () => { const form = { fields: [{ id: 'a', label: 'A' }] }; const mk = () => document.body.appendChild(document.createElement('div')); f.destroy(); const next = K.mountForm(mk(), form); const n = Number(q('form').id.slice(3)); mk().innerHTML = K.renderForm(form, { id: `kf-${n + 1}` }); mk().innerHTML = K.renderForm(form); K.mountForm(mk(), form); const same = mk(); K.mountForm(same, form, { id: 'mine' }); K.mountForm(same, form, { id: 'mine' });
          const all = [...document.querySelectorAll('[id]')].map((e) => e.id); let refused = ''; try { K.mountForm(mk(), form, { id: 'mine' }); } catch (e) { refused = e.message; } next.destroy(); return [all.filter((x, i) => all.indexOf(x) !== i), refused]; }""")
        check('every form has ids of its own, a taken one is refused', ids[0] == [] and ids[1].startswith('options.id "mine" is taken'), ids)
        check('no errors in all this', not page.trouble, page.trouble[:3])
        page.close()

        # Nothing is left behind.
        page = blank()
        left = page.evaluate("""async () => { let open = 0; let calls = 0; const add = document.addEventListener; const drop = document.removeEventListener; document.addEventListener = function (...a) { open += 1; return add.apply(this, a); }; document.removeEventListener = function (...a) { open -= 1; return drop.apply(this, a); };
          mount([{ id: 't', type: 'textarea', label: 'T', maxLength: 9 }], { onChange: () => { calls += 1; }, onSubmit: () => { calls += 100; } }); const form = q('form'); const area = q('textarea'); area.focus(); const during = open; write('textarea', '12345678'); f.destroy(); area.dispatchEvent(new Event('input', { bubbles: true })); form.dispatchEvent(new Event('submit', { cancelable: true })); await wait(1200); return [during, open, calls, form.querySelector('.kf-count + [role=status]').textContent, q('#h').childNodes.length]; }""")
        check('destroy takes listeners and timers with it', left == [2, 0, 1, '', 0], left)
        page.close()

        # Where a form may stand.
        for width in (900, 390):
            page = blank(width=width)
            sizes = page.evaluate("""async () => { const out = {}; const parents = { block: '', flex: 'display:flex', 'flex centre': 'display:flex;justify-content:center', 'grid centre': 'display:grid;place-items:center', inline: 'display:inline-block', float: 'float:left', dialog: null };
              for (const [name, css] of Object.entries(parents)) { const p = document.body.appendChild(document.createElement(css === null ? 'dialog' : 'div')); if (css) p.style.cssText = css; const host = p.appendChild(document.createElement('div')); if (name.startsWith('flex')) host.style.display = 'contents'; mount(K.EXAMPLE_REPORT, {}, host); if (css === null) p.showModal(); f.check(); const r = host.querySelector('form').getBoundingClientRect(); const [a, b] = ['quay', 'story'].map((i) => host.querySelector(`[data-field=${i}]`).getBoundingClientRect().width); out[name] = [Math.round(r.width), Math.round((a / b) * 10) / 10, r.right <= innerWidth && document.documentElement.scrollWidth <= innerWidth]; f.destroy(); p.remove(); } return out; }""")
            check(f'{width} px: a form has its width in every parent, two columns where there is room', all(w >= (500 if width == 900 else 300) and part == (0.5 if width == 900 else 1) and inside for w, part, inside in sizes.values()), sizes)
            page.close()

        page = blank(width=700)
        page.evaluate("""() => { const outer = document.createElement('form'); outer.id = 'outer'; window.outer = 0; outer.addEventListener('submit', (e) => { e.preventDefault(); window.outer += 1; }); outer.append(document.createElement('div')); document.body.append(outer); mount([{ id: 'a', label: 'Name', required: true }], { onSubmit: (v) => { window.sent.push(v); } }, outer.firstChild); }""")
        page.get_by_label('Name').fill('Ann')
        page.keyboard.press('Enter')
        page.wait_for_function('window.sent.length === 1')
        nested = page.evaluate('() => { f.destroy(); return window.outer; }')
        for order in ('before', 'after'):
            page.evaluate("""(order) => { window.sent = []; window.closed = false; const g = document.createElement('div'); const put = () => mount({ title: 'Report', fields: [{ id: 'b', label: 'Boat', required: true }, { id: 'n', type: 'number', label: 'Seats', size: 'half' }] }, { headingLevel: 3, onSubmit: (v) => { window.sent.push(v); } }, g); if (order === 'before') put(); window.d = O.openDialog({ title: 'A form in a dialog', content: g, actions: [{ id: 'close', label: 'Close it', kind: 'primary' }] }); window.d.result.then(() => { window.closed = true; }); if (order === 'after') put(); }""", order)
            page.get_by_role('button', name='Send').click()
            empty = page.evaluate("[window.closed, window.sent.length, document.activeElement.className]")
            page.get_by_label('Boat').fill('Grebe')
            page.keyboard.press('Enter')
            page.wait_for_function('window.sent.length === 1')
            check(f'in a dialog, put in {order} it opens: Send belongs to the form', nested == 0 and empty == [False, 0, 'kf-summary'] and page.evaluate('window.closed') is False, (nested, empty))
            page.wait_for_timeout(300)
            page.screenshot(path=str(OUT / f'dialog-{order}.png'))
            page.evaluate('window.d.close()')
        page.close()

        # Right to left, and the high contrast of the system.
        page = blank(width=700)
        page.evaluate("void (document.documentElement.dir = 'rtl', document.body.offsetWidth, requestAnimationFrame(() => requestAnimationFrame(() => { mount(K.EXAMPLE_REPORT); f.check(); window.turned = true; })))")
        page.wait_for_function('window.turned')
        sides = page.evaluate("['.kf-field[data-wrong]', '.kf-summary'].map((s) => { const c = getComputedStyle(q(s)); return [c.borderRightWidth, c.borderLeftWidth]; })")
        check('right to left: the bar stands on the side of the text', sides == [['3px', '0px'], ['4px', '1px']], sides)
        page.screenshot(path=str(OUT / 'rtl.png'), full_page=True)
        page.close()
        page = blank(width=700, forced_colors='active')
        page.evaluate("void (mount(K.EXAMPLE_REPORT), f.check())")
        bar = page.evaluate("""() => { const lum = (v) => { const [a, b, c] = v.match(/[\\d.]+/g).map((x) => { x /= 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * a + 0.7152 * b + 0.0722 * c; }; const [x, y] = [getComputedStyle(q('[data-wrong]')).borderInlineStartColor, getComputedStyle(document.body).backgroundColor === 'rgba(0, 0, 0, 0)' ? 'rgb(255, 255, 255)' : getComputedStyle(document.body).backgroundColor].map(lum).sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); }""")
        check('forced colours: the bar beside an error can be seen', bar >= 3, bar)
        page.screenshot(path=str(OUT / 'forced-colours.png'), full_page=True)
        page.close()

        # What the browser posts by itself, and what onSubmit sends as a FormData, is read back as the answers of the page.
        everything = "[{ id: 'ok', type: 'check', label: 'I agree', required: true }, { id: 'c', type: 'checks', label: 'Extras', options: ['ice', 'wine'], required: true }, { id: 'n', type: 'number', label: 'Pieces', whole: true }, { id: 't', type: 'textarea', label: 'Text', maxLength: 5 }, { id: 'hidden', label: 'Not asked', when: { field: 'c', is: 'wine' } }, { id: 'none', type: 'select', label: 'Quay', options: ['Tidewater'] }%s]"
        for name, more in (('urlencoded', ''), ('multipart', ", { id: 'f', type: 'file', label: 'Paper', accept: ['.pdf'], maxMb: 1, multiple: true }, { id: 'g', type: 'file', label: 'Second paper' }")):
            page = blank()
            fields = everything % more
            page.evaluate(f"mount({fields}, {{ action: '/taken' }})")
            page.get_by_label('I agree').check()
            page.get_by_label('ice').check()
            page.get_by_label('Pieces').fill('1,200')
            page.get_by_label('Text').fill('ab\ncd')
            if more:
                page.set_input_files('[name=f]', files=[{'name': 'a.pdf', 'mimeType': 'application/pdf', 'buffer': b'one'}, {'name': 'b.PDF', 'mimeType': 'application/pdf', 'buffer': b'three'}])
            own = page.evaluate("async () => { const back = await new Response(new FormData(q('form'))).formData(); window.plain = (v) => JSON.stringify(v, (k, x) => (x instanceof File ? [x.name, x.size] : x)); return [plain(f.read()), back.has('hidden')]; }")
            again = page.evaluate("async (fields) => plain(K.checkForm({ fields: eval(fields) }, K.readPosted({ fields: eval(fields) }, await new Response(new FormData(q('form'))).formData())))", fields)
            page.get_by_role('button', name='Send').click()
            page.wait_for_url('**/taken')
            page.close()
            page = blank()
            posted = page.evaluate("async ([fields, type, body]) => { const form = { fields: eval(fields) }; const data = await new Response(Uint8Array.from(atob(body), (c) => c.charCodeAt(0)), { headers: { 'content-type': type } }).formData(); return JSON.stringify(K.checkForm(form, K.readPosted(form, data)), (k, x) => (x instanceof File ? [x.name, x.size] : x)); }", [fields, *server.taken])
            same = json.loads(posted)
            check(f'posted by the browser ({name}), read back: the answers of the page', name in server.taken[0] and json.loads(own[0]) == same == json.loads(again) and same['errors'] == {} and same['values']['n'] == 1200 and same['values']['t'] == 'ab\ncd' and same['values']['c'] == ['ice'] and 'hidden' not in same['values'] and own[1] is False and (not more or same['values']['f'] == [['a.pdf', 3], ['b.PDF', 5]]), (own, again, posted))
            page.close()

        # Without script: the string alone, checked by the browser, sent to its address.
        page = open_page()
        html = page.evaluate("import('/components/kit/forms/index.mjs').then((m) => m.renderForm(m.EXAMPLE_REPORT, { action: '/taken', method: 'get', values: { quay: 'Tidewater', kind: 'other' } }))")
        page.close()
        context = browser.new_context(java_script_enabled=False)
        page = context.new_page()
        page.route('**/plain.html', lambda r: r.fulfill(content_type='text/html; charset=utf-8', body=f'<!doctype html><title>x</title><link rel="stylesheet" href="/components/kit/forms/kit-forms.css">{html}'))
        page.goto(f'{base}/plain.html')
        page.get_by_role('button', name='Send the report').click()
        stays = page.url.endswith('/plain.html')
        page.fill('[name=day]', '2027-01-05')
        page.fill('[name=story]', 'Fog')
        page.get_by_role('button', name='Send the report').click()
        page.wait_for_url('**/taken?*')
        page.route('**/slide.html', lambda r: r.fulfill(content_type='text/html; charset=utf-8', body=BLANK.replace('<main id="h"></main>', '<span class="kf"><span class="kf-slide"><output>1</output></span></span>')))
        url = page.url
        page.goto(f'{base}/slide.html')
        check('without script no value stands beside a slider, it would not follow', page.locator('output').is_hidden())
        check('without script the browser checks and sends', stays and 'quay=Tidewater' in url and 'story=Fog' in url and 'minutes' not in url, url)
        context.close()
        version = browser.version
        browser.close()
    server.shutdown()
    failed = sum(not r['pass'] for r in results)
    (OUT / 'report.json').write_text(json.dumps({'chromium': version, 'checks': results}, indent=2), encoding='utf-8')
    print(f'{len(results)} checks, {failed} failure(s)')
    sys.exit(1 if failed or len(results) < 64 else 0)


if __name__ == '__main__':
    main()
