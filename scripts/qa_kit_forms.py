#!/usr/bin/env python3
"""Check of the forms kit in headless Chromium without a network: filling in by keyboard and pointer, when errors come and go, the list of
errors and its links, questions that depend on an answer, sending, a refusal by the server, a failure, a press too many, names and ties for
a screen reader, sizes at four widths, contrast, the form without script.

Usage: python scripts/qa_kit_forms.py     (pictures and report: .qa-output/kit-forms/)
"""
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


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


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

        def open_page(width=1000, height=900, query='', **options):
            page = browser.new_page(viewport={'width': width, 'height': height}, **options)
            page.set_default_timeout(12000)
            page.trouble = []
            page.on('pageerror', lambda e: page.trouble.append(str(e)))
            page.on('request', lambda r: page.trouble.append(r.url) if not r.url.startswith((base, 'data:', 'blob:')) else None)
            page.goto(f'{base}/{PAGE}{query}', wait_until='networkidle')
            page.wait_for_function("document.documentElement.dataset.ready === '1'")
            return page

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
        send.dblclick()
        busy = [send.get_attribute('aria-disabled'), page.locator('.kf-state').inner_text()]
        page.wait_for_function("!document.querySelector('form').hasAttribute('aria-busy')")
        sent = page.evaluate("window.sent.map((s) => ({ ...s, photos: s.photos.map((f) => f.name) }))")
        want = {'quay': 'Tidewater', 'day': '2027-01-05', 'kind': 'damage', 'photos': ['quay.JPG'], 'story': '<b>The gate</b> is stuck', 'answer': True, 'name': None, 'email': 'a@b.ca'}
        check('two presses send once, with these answers', sent == [want] and busy == ['true', 'Sending…'], (sent, busy))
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
        check('without script the browser checks and sends', stays and 'quay=Tidewater' in page.url and 'story=Fog' in page.url and 'minutes' not in page.url, page.url)
        context.close()
        version = browser.version
        browser.close()
    server.shutdown()
    failed = sum(not r['pass'] for r in results)
    (OUT / 'report.json').write_text(json.dumps({'chromium': version, 'checks': results}, indent=2), encoding='utf-8')
    print(f'{len(results)} checks, {failed} failure(s)')
    sys.exit(1 if failed or len(results) < 32 else 0)


if __name__ == '__main__':
    main()
