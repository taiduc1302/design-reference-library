#!/usr/bin/env python3
"""Browser check of the overlay kit (headless Chromium, no network): every part by keyboard and by pointer.

Tooltip (wait, hover on it, Escape, no touch), menu (arrows, letters, disabled item, focus back, outside press, near an
edge), dialog (focus kept inside, answers, Enter in a field, press beside it), tabs, toasts (clock, hover, action, limit,
announcement), command menu (search, no result, shortcut); contrast light and dark, 390 and 320 px, forced colours. Then the
harder cases: long menus, held keys, wrong input, parts inside parts, more toasts than fit, text of 200 % in small windows.

Usage: python scripts/qa_kit_overlays.py     (report and pictures: .qa-output/kit-overlays/)
"""
import json
import sys
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / '.qa-output' / 'kit-overlays'
PAGE = 'components/kit/overlays/examples/overlays.html'
INSIDE = """(q) => { const e = document.querySelector(q); if (!e) return 'missing'; const r = e.getBoundingClientRect(); const w = document.documentElement.clientWidth; return r.width > 20 && r.left >= 0 && r.top >= 0 && r.right <= w + 0.5 && r.bottom <= innerHeight + 0.5 && document.documentElement.scrollWidth <= w ? 'ok' : JSON.stringify([r.left, r.top, r.right, r.bottom, w, innerHeight].map(Math.round)); }"""
CONTRAST = """() => { const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); const rgb = (v, under) => { c.clearRect(0, 0, 1, 1); if (under) { c.fillStyle = `rgb(${under})`; c.fillRect(0, 0, 1, 1); } c.fillStyle = v; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data]; };
  const lum = (p) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(p[0]) + 0.7152 * f(p[1]) + 0.0722 * f(p[2]); };
  const back = (e) => { for (let n = e; n; n = n.parentElement) { const p = rgb(getComputedStyle(n).backgroundColor); if (p[3] === 255) return p; } return [255, 255, 255, 255]; };
  const out = []; let seen = 0;
  for (const e of document.querySelectorAll('.ko, .ko *')) { if (![...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) || !e.checkVisibility() || e.closest('.ko-sr')) continue; seen += 1;
    const [a, b] = [lum(rgb(getComputedStyle(e).color)), lum(back(e))].sort((x, y) => y - x); const r = (a + 0.05) / (b + 0.05); if (r < 4.5) out.push(`${e.className || e.tagName} "${e.textContent.trim().slice(0, 20)}" ${r.toFixed(2)}`); }
  return [seen, [...new Set(out)]]; }"""


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


# Note: page.evaluate calls a function that an expression returns, and show() returns close(): hence "void" before it.
def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=str(ROOT)))
    Thread(target=server.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}'
    results, unasked = [], []

    def check(name, ok, detail=''):
        results.append({'check': name, 'pass': bool(ok), 'detail': str(detail)})
        print(f"{'PASS' if ok else 'FAIL'} {name}{'' if ok else f': {detail}'}")

    with sync_playwright() as p:
        browser = p.chromium.launch()

        def open_page(width=1200, height=800, query='', **options):
            page = browser.new_page(viewport={'width': width, 'height': height}, **options)
            page.set_default_timeout(4000)
            page.trouble = []
            page.on('console', lambda m: page.trouble.append(m.text) if m.type == 'error' and 'favicon' not in (m.location or {}).get('url', '') else None)
            page.on('pageerror', lambda e: page.trouble.append(str(e)))
            page.on('request', lambda r: page.trouble.append(f'request {r.url}') if not r.url.startswith((base, 'data:', 'blob:')) else None)
            page.goto(f'{base}/{PAGE}{query}', timeout=30000)
            page.wait_for_function("document.documentElement.dataset.ready === '1' && document.fonts.status === 'loaded'", timeout=30000)
            return page

        @contextmanager
        def part(name, **options):
            # A group that stops half-way is a failure, and the groups after it still run.
            page = open_page(**options)
            try:
                yield page
                if page.trouble:
                    check(f'{name}: no errors on the page', False, page.trouble[:3])
            except Exception as error:
                if 'not in this browser' in str(error):  # said by qa_in_browser.py: only Chromium can be asked
                    unasked.append(name)
                    print(f'NOT_RUN {name}: {error}')
                else:
                    check(f'{name}: runs to its end', False, str(error).splitlines()[0])
            finally:
                page.close()

        def focused(page):
            return page.evaluate("(() => { const a = document.activeElement; return a.dataset.id ?? a.dataset.action ?? (a.id || a.name || a.getAttribute('aria-label') || a.tagName); })()")

        def log(page, wanted=None):
            # An answer comes with the dialog's close event, a moment after the key: wait for it, then report what is there.
            if wanted is not None:
                try:
                    page.wait_for_function("(w) => document.querySelector('#log').textContent.startsWith(w)", arg=wanted, timeout=1500)
                except Exception:
                    pass
            return page.locator('#log').inner_text()

        page = open_page()
        # Tooltip
        tip = page.locator('.ko-tip').first
        # Timed on the page itself, so a slow computer does not count.
        page.evaluate("window.times = []; for (const [q, name] of [['#print', 'pointerenter'], ['.ko-tip', 'beforetoggle']]) document.querySelector(q).addEventListener(name, () => window.times.push(performance.now()), { once: true })")
        page.hover('#print')
        page.wait_for_timeout(570)
        waited = page.evaluate('window.times[1] - window.times[0]')
        check('tooltip: waits, then shows on hover', waited and waited >= 380 and tip.is_visible(), (waited, tip.is_visible()))
        tip.hover()
        page.wait_for_timeout(300)
        check('tooltip: stays while the pointer is on it', tip.is_visible())
        page.keyboard.press('Escape')
        check('tooltip: Escape hides it', not tip.is_visible())
        page.mouse.move(5, 700)
        check('tooltip: names an icon button, describes one with a text', page.get_by_role('button', name='Print the plan').count() == 1 and page.evaluate("document.getElementById(document.querySelector('#save').getAttribute('aria-describedby')).textContent") == 'Keeps the last ten versions')
        page.locator('#menu').focus()
        page.keyboard.press('Tab')
        check('tooltip: shows at once on keyboard focus and goes with it', tip.is_visible() and focused(page) == 'print')
        page.keyboard.press('Tab')
        check('tooltip: gone after the focus moved on', not tip.is_visible())

        # Menu
        page.locator('#menu').focus()
        page.keyboard.press('ArrowDown')
        check('menu: arrow down opens on the first item', focused(page) == 'pdf' and page.locator('#menu').get_attribute('aria-expanded') == 'true', focused(page))
        steps = []
        for key in ('ArrowDown', 'ArrowDown', 'End', 'ArrowDown', 'ArrowUp', 'Home', 's'):
            page.keyboard.press(key)
            steps.append(focused(page))
        check('menu: arrows go round and skip the line, Home, End, letters', steps == ['csv', 'today', 'reset', 'pdf', 'reset', 'pdf', 'today'], steps)
        page.keyboard.press('ArrowDown')
        page.keyboard.press('Enter')
        check('menu: a disabled item can be reached but not pressed', focused(page) == 'share' and log(page) == '', (focused(page), log(page)))
        page.screenshot(animations='disabled', path=str(OUT / 'menu.png'))
        page.keyboard.press('Escape')
        check('menu: Escape closes and gives the focus back', page.locator('.ko-menu').count() == 0 and focused(page) == 'menu')
        page.keyboard.press('ArrowUp')
        check('menu: arrow up opens on the last item', focused(page) == 'reset')
        page.keyboard.press('Home')
        page.keyboard.press('Enter')
        check('menu: Enter chooses and gives the focus back', log(page) == 'menu: pdf' and focused(page) == 'menu', (log(page), focused(page)))
        page.click('#menu')
        check('menu: roles and the checked item', page.get_by_role('menu', name='Export').count() == 1 and page.get_by_role('menuitemcheckbox', checked=True).count() == 1)
        page.mouse.click(900, 700)
        check('menu: a press outside closes it', page.locator('.ko-menu').count() == 0)
        page.click('#menu')
        page.keyboard.press('Tab')
        check('menu: Tab closes it and moves on', page.locator('.ko-menu').count() == 0 and focused(page) == 'print', focused(page))
        page.evaluate("""() => { const b = document.createElement('button'); b.id = 'corner'; b.textContent = 'More'; b.style.cssText = 'position:fixed;right:2px;bottom:2px'; document.body.append(b); window.corner = ko.attachMenu(b, { items }); }""")
        page.click('#corner')
        check('menu: near the corner it turns and stays in the window', page.evaluate(INSIDE, '.ko-menu') == 'ok' and page.locator('.ko-menu').get_attribute('data-side') == 'top', page.evaluate(INSIDE, '.ko-menu'))
        page.evaluate('window.corner.destroy(); document.querySelector("#corner").remove()')

        # Dialog
        page.locator('#rename').press('Enter')  # by keyboard: Safari gives a button no focus from the mouse, so there is none to come back
        check('dialog: named by its title, the focus is in the field', page.get_by_role('dialog', name='Rename plan').count() == 1 and focused(page) == 'name', focused(page))
        around = []
        for _ in range(8):
            page.keyboard.press('Tab')
            around.append(page.evaluate("document.activeElement === document.body || !!document.activeElement.closest('dialog')"))
        check('dialog: Tab never reaches the page behind it', all(around), around)
        page.screenshot(animations='disabled', path=str(OUT / 'dialog.png'))
        page.locator('dialog input').fill('South')
        page.keyboard.press('Enter')
        check('dialog: Enter in the field presses the primary action; fields come back', log(page, 'rename: ok') == 'rename: ok South' and focused(page) == 'rename', (log(page), focused(page)))
        page.click('#rename')
        page.locator('dialog input').fill('')
        page.keyboard.press('Enter')
        check('dialog: a required field keeps it open', page.locator('dialog[open]').count() == 1)
        page.keyboard.press('Escape')
        check('dialog: Escape answers with null', log(page, 'rename: null').startswith('rename: null') and page.locator('dialog').count() == 0, log(page))
        page.click('#rename')
        page.mouse.click(8, 8)
        page.wait_for_timeout(100)
        check('dialog: a press beside it closes a plain one', page.locator('dialog').count() == 0)
        page.click('#delete')
        check('dialog: a dangerous one is an alert and starts on the safe action', page.get_by_role('alertdialog').count() == 1 and focused(page) == 'keep', focused(page))
        page.mouse.click(8, 8)
        check('dialog: a press beside a dangerous one does nothing', page.locator('dialog[open]').count() == 1)
        page.screenshot(animations='disabled', path=str(OUT / 'dialog-danger.png'))
        page.get_by_role('button', name='Delete', exact=True).click()
        check('dialog: the pressed action is the answer', log(page, 'delete') == 'delete: delete', log(page))
        page.evaluate("""() => { const box = document.createElement('div'); box.innerHTML = '<button type="button" id="inner">Inner</button>'; window.inner = ko.openDialog({ title: 'With a menu', content: box }); ko.attachMenu(box.firstChild, { items, onSelect: (id) => { document.getElementById('log').textContent = 'inner ' + id; } }); }""")
        page.click('#inner')
        page.get_by_role('menuitem', name='CSV table').click()
        check('menu inside a dialog can be used', log(page) == 'inner csv' and page.locator('dialog[open]').count() == 1, log(page))
        page.evaluate('window.inner.close()')

        # Tabs
        page.get_by_role('tab', name='Today').focus()
        page.keyboard.press('ArrowLeft')
        check('tabs: arrows go round and select', page.get_by_role('tab', name='Notes').get_attribute('aria-selected') == 'true' and page.locator('#service-panel-notes').is_visible() and not page.locator('#service-panel-today').is_visible() and log(page) == 'tab: notes', log(page))
        page.keyboard.press('Home')
        page.keyboard.press('Tab')
        check('tabs: one stop, then the panel', focused(page) == 'service-panel-today', focused(page))
        page.evaluate("window.tabs.update({ ...ko.EXAMPLE_TABS })")
        check('tabs: update keeps the selected one', page.evaluate('window.tabs.selected') == 'today')

        # Toasts
        page.click('#save')
        toast = page.locator('.ko-toast')
        page.wait_for_timeout(150)
        check('toast: shown and announced', toast.count() == 1 and page.locator('.ko-sr[role=status]').first.inner_text() == 'Plan saved', page.locator('.ko-sr[role=status]').first.inner_text())
        page.screenshot(animations='disabled', path=str(OUT / 'toast.png'))
        page.evaluate("window.toaster.clear(); void window.toaster.show({ text: 'Short', duration: 1000 })")
        page.mouse.move(5, 500)
        toast.hover()
        page.wait_for_timeout(1400)
        held = toast.count()
        page.mouse.move(5, 500)
        page.wait_for_timeout(1300)
        check('toast: its clock stands still under the pointer, then runs on', held == 1 and toast.count() == 0, (held, toast.count()))
        page.evaluate("window.done = 0; window.toaster.show({ text: 'Bar deleted', action: { label: 'Undo', onPress: () => { window.done += 1; } } }); for (const n of [1, 2, 3]) window.toaster.show({ text: `Note ${n}`, duration: 60000 }); void 0")
        texts = page.locator('.ko-toast__text').all_inner_texts()
        check('toast: over the limit an undo outlives plain notes', texts == ['Bar deleted', 'Note 2', 'Note 3'], texts)
        page.locator('#save').focus()
        page.keyboard.press('Tab')  # the reader is at the keyboard: Firefox tells it by the last key, not by the call of focus()
        page.keyboard.press('Shift+Tab')
        page.get_by_role('button', name='Undo').focus()
        page.keyboard.press('Enter')
        check('toast: the action runs once and the focus stays in the messages', page.evaluate('window.done') == 1 and page.evaluate("!!document.activeElement.closest('.ko-toast')"), focused(page))
        page.evaluate("window.toaster.clear()")
        check('toast: after the last one the focus is back on the page', focused(page) == 'save', focused(page))
        page.evaluate("void window.toaster.show({ text: 'No connection', kind: 'error' })")
        page.wait_for_timeout(150)
        check('toast: an error is an alert', page.locator('.ko-sr[role=alert]').inner_text() == 'No connection')
        page.evaluate("window.toaster.clear()")

        # Command menu
        page.keyboard.press('Control+k')
        field = page.get_by_role('combobox')
        active = "document.getElementById(document.querySelector('.ko-command input').getAttribute('aria-activedescendant'))?.querySelector('.ko-item__label').textContent"
        check('command menu: Ctrl+K opens it, all commands in groups', field.count() == 1 and page.get_by_role('option').count() == 6 and page.get_by_role('group', name='Plans').count() == 1 and page.evaluate(active) == 'Open North Quay')
        page.keyboard.type('cafe')
        check('command menu: finds without the accent', page.get_by_role('option').all_inner_texts() == ['Open Café pier'], page.get_by_role('option').all_inner_texts())
        check('command menu: says how many', page.locator('.ko-command [role=status]').inner_text() == '1 result')
        field.fill('zzz')
        check('command menu: nothing found is said and shown', page.locator('.ko-command__empty').is_visible() and page.locator('.ko-command input').get_attribute('aria-activedescendant') is None)
        page.keyboard.press('Enter')
        field.fill('p')
        page.screenshot(animations='disabled', path=str(OUT / 'command.png'))
        page.keyboard.press('ArrowDown')
        second = page.evaluate(active)
        page.keyboard.press('ArrowUp')
        page.keyboard.press('Enter')
        page.wait_for_function("!document.querySelector('dialog')")
        check('command menu: arrows move, Enter runs the first', log(page) == 'command: print' and second != 'Print' and page.locator('dialog').count() == 0, (log(page), second))
        page.keyboard.press('Control+k')
        page.keyboard.press('Control+k')
        check('command menu: the shortcut does not open a second one', page.locator('dialog').count() == 1)
        page.keyboard.press('Escape')
        check('nothing went wrong on the page', not page.trouble, page.trouble[:3])
        page.close()

        # Harder cases, each group on a page of its own: long lists, parts inside parts, keys that are held, foreign layouts
        with part('long menu', width=1200, height=600) as page:
            page.evaluate("""() => { const b = document.createElement('button'); b.id = 'long'; b.textContent = 'Long'; b.style.cssText = 'display:block;margin-bottom:2000px'; document.querySelector('main').append(b); ko.attachMenu(b, { items: Array.from({ length: 60 }, (_, i) => ({ id: `n${i}`, label: `Row ${i}` })), onSelect: (id) => { document.getElementById('log').textContent = id; } }); }""")
            page.click('#long')
            page.locator('.ko-menu').hover()
            page.mouse.wheel(0, 500)
            page.wait_for_timeout(250)
            rolled = page.evaluate("document.querySelector('.ko-menu').scrollTop")
            page.keyboard.press('End')
            page.wait_for_timeout(150)
            check('menu: one that is higher than its place can be scrolled, and the focused row is seen', rolled > 300 and focused(page) == 'n59' and page.evaluate("(() => { const a = document.activeElement.getBoundingClientRect(); const m = document.querySelector('.ko-menu').getBoundingClientRect(); return a.top >= m.top && a.bottom <= m.bottom + 0.5 && m.bottom <= innerHeight; })()"), (rolled, focused(page)))
            page.keyboard.press('Escape')
            page.mouse.move(900, 300)
            page.mouse.wheel(0, 1500)
            page.wait_for_timeout(200)
            page.keyboard.press('ArrowDown')
            page.wait_for_timeout(150)
            check('menu: a focused button that was scrolled away opens its menu in view', focused(page) == 'n0' and page.evaluate(INSIDE, '#long') == 'ok' and page.locator('#long').get_attribute('aria-expanded') == 'true', (focused(page), page.evaluate(INSIDE, '#long')))
            page.mouse.wheel(0, 1500)
            page.wait_for_timeout(200)
            check('menu: closes when its button leaves the window, and the button has the focus', page.locator('.ko-menu').count() == 0 and focused(page) == 'long' and page.evaluate('scrollY') > 800, focused(page))
        for name, key in (('Enter', 'Enter'), ('Space', ' ')):
            with part(f'{name} held down') as page:
                hold = lambda: [page.keyboard.down(key) for _ in range(3)] and page.keyboard.up(key)
                page.evaluate("window.chosen = 0; new MutationObserver(() => { window.chosen += 1; }).observe(document.querySelector('#log'), { childList: true })")
                page.locator('#menu').focus()
                hold()
                opened = (focused(page), log(page))
                hold()
                check(f'menu: {name} held down opens it once and chooses once', opened == ('pdf', '') and log(page) == 'menu: pdf' and page.locator('.ko-menu').count() == 0 and page.evaluate('window.chosen') == 1, (opened, log(page), page.evaluate('window.chosen')))
        with part('wrong input') as page:
            said = page.evaluate("""() => { const b = document.querySelector('#search'); const a = { id: 'a', label: 'A' }; const form = document.createElement('form'); form.innerHTML = '<input name="who">'; const box = document.createElement('div'); box.append(form.cloneNode(true)); const near = { left: 0, top: 0, right: 9, bottom: 9 };
              const runs = { 'options.side': [() => ko.attachMenu(b, { items: [a], side: 'below' }), () => ko.attachTooltip(b, { text: 'T', side: 'above' })], 'options.align': [() => ko.attachMenu(b, { items: [a], align: 'middle' }), () => ko.attachTooltip(b, { text: 'T', align: 'middle' })],
                'options.content': [() => ko.openDialog({ title: 'T', content: form }), () => ko.openDialog({ title: 'T', content: box })], 'options.items[0].icon': [() => ko.attachMenu(b, { items: [{ ...a, icon: 'nope' }] }), () => ko.openCommandMenu({ items: [{ ...a, icon: 'nope' }] })],
                'options.countText': [() => ko.openCommandMenu({ items: [a], countText: 'x' })], 'options.emptyText': [() => ko.openCommandMenu({ items: [a], emptyText: 5 })], 'options.items[0].keywords': [() => ko.openCommandMenu({ items: [{ ...a, keywords: [5] }] })],
                'options.theme': [() => ko.openCommandMenu({ items: [a], theme: 'Dark' }), () => ko.openDialog({ title: 'T', theme: 'Dark' }), () => ko.createToaster({ theme: 'Dark' })], 'options.items': [() => window.menu.update()], 'input': [() => window.tabs.update()], 'items': [() => ko.searchCommands(null, 'a')], 'anchor': [() => ko.placeNear()], 'size': [() => ko.placeNear(near)] };
              return Object.entries(runs).flatMap(([name, list]) => list.map((run) => { try { run(); return `${name}: taken`; } catch (e) { return e.name === 'OverlayError' && e.message.startsWith(`${name} `) ? '' : `${name}: ${e.name}: ${e.message}`; } })).filter(Boolean); }""")
            check('wrong input is refused by its name', not said, said)
            left = page.evaluate("[document.querySelectorAll('dialog').length, document.querySelector('#search').hasAttribute('aria-haspopup'), document.querySelectorAll('.ko-menu').length, document.querySelectorAll('.ko-toasts').length, document.querySelector('.ko-tab[aria-selected=true]')?.dataset.id]")
            check('wrong input leaves nothing on the page', left == [0, False, 0, 1, 'today'], left)
        with part('tooltip prepared for a dialog') as page:
            page.evaluate("""() => { const c = document.createElement('div'); c.innerHTML = '<button type="button" id="prep">Quay</button>'; ko.attachTooltip(c.firstChild, { text: 'Prepared before the dialog', side: 'bottom' }); window.d = ko.openDialog({ title: 'D', content: c }); }""")
            page.hover('#prep')
            page.wait_for_timeout(600)
            ready = page.locator('.ko-tip:popover-open')
            there = ready.count()
            if there:
                spot = ready.bounding_box()
                page.mouse.move(spot['x'] + spot['width'] / 2, spot['y'] + spot['height'] / 2, steps=4)
            page.wait_for_timeout(400)
            check('tooltip: one attached before its dialog opened stays under the pointer', there == 1 and ready.count() == 1, (there, ready.count()))
            page.evaluate("window.d.close(); window.escaped = 0; document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.defaultPrevented) window.escaped += 1; })")
            page.wait_for_timeout(50)
            page.keyboard.press('Escape')
            check('tooltip: one that went with its dialog takes no key', page.evaluate('window.escaped') == 1)
        with part('tooltip, focus and pointer') as page:
            page.locator('#menu').focus()
            page.keyboard.press('Tab')
            page.hover('#print')
            page.wait_for_timeout(100)
            page.mouse.move(700, 600)
            page.wait_for_timeout(350)
            check('tooltip: stays for the keyboard focus when the pointer has passed', focused(page) == 'print' and page.locator('.ko-tip:popover-open').count() == 1, page.locator('.ko-tip:popover-open').count())
            left = page.evaluate("""() => { const b = document.querySelector('#search'); b.setAttribute('aria-describedby', 'log'); const one = ko.attachTooltip(b, { text: 'One' }); const two = ko.attachTooltip(b, { text: 'Two' }); one.destroy(); const words = b.getAttribute('aria-describedby').split(' ').map((id) => document.getElementById(id)?.textContent); two.destroy(); return [words, b.getAttribute('aria-describedby')]; }""")
            check('tooltip: taking one away leaves the other and what was there', left == [['', 'Two'], 'log'], left)
        with part('button in the content') as page:
            page.evaluate("""() => { const c = document.createElement('div'); c.innerHTML = '<label>Way <input name="a" value="1"></label><button id="browse">Browse</button>'; window.got = null; window.d = ko.openDialog({ title: 'D', content: c, actions: [{ id: 'no', label: 'Cancel' }, { id: 'ok', label: 'Save', kind: 'primary' }] }); window.d.result.then((r) => { window.got = r; }); }""")
            page.click('#browse')
            page.wait_for_timeout(80)
            open_still = page.locator('dialog[open]').count()
            if open_still:
                page.locator('dialog input').focus()
                page.keyboard.press('Enter')
                page.wait_for_function('window.got')
            check('dialog: a button of the content does not answer it, Enter in a field does', open_still == 1 and page.evaluate('window.got.action + window.got.data.a') == 'ok1', (open_still, page.evaluate('window.got')))
        with part('dangerous action') as page:
            page.evaluate("""() => { const c = document.createElement('input'); c.name = 'confirm'; c.required = true; window.d = ko.openDialog({ title: 'D', kind: 'danger', content: c, actions: [{ id: 'keep', label: 'Keep' }, { id: 'delete', label: 'Delete', kind: 'danger' }] }); }""")
            page.locator('dialog').get_by_role('button', name='Delete').click()
            page.wait_for_timeout(80)
            guarded = page.locator('dialog[open]').count()
            if guarded:
                page.locator('dialog').get_by_role('button', name='Keep').click()
                page.wait_for_timeout(80)
            check('dialog: a dangerous action asks for the required field, the safe one does not', guarded == 1 and page.locator('dialog').count() == 0, guarded)
        with part('answers at the edges') as page:
            edge = page.evaluate("""async () => { const c = document.createElement('div'); c.innerHTML = ['constructor', 'toString', '__proto__'].map((n) => `<input name="${n}" value="v">`).join(''); const d = ko.openDialog({ title: 'D', content: c }); d.close('saved'); d.close(); const { action, data } = await d.result; return [action, ['constructor', 'toString', '__proto__'].map((n) => String(data[n]))]; }""")
            check('dialog: fields with any name come back, a second close changes nothing', edge == ['saved', ['v', 'v', 'v']], edge)
        with part('selection and wheel') as page:
            page.evaluate("document.body.style.minHeight = '3000px'; window.d = ko.openDialog({ title: 'D', text: 'Words that somebody selects to copy them.' })")
            words = page.locator('dialog .ko-dialog__text').bounding_box()
            page.mouse.move(words['x'] + 60, words['y'] + 8)
            page.mouse.down()
            page.mouse.move(20, words['y'] + 8, steps=5)
            page.mouse.up()
            page.wait_for_timeout(80)
            check('dialog: a selection that ends outside does not close it', page.locator('dialog[open]').count() == 1)
            page.mouse.move(600, 700)
            page.mouse.wheel(0, 400)
            page.wait_for_timeout(150)
            check('dialog: the page behind it does not scroll', page.evaluate('scrollY') == 0, page.evaluate('scrollY'))
        with part('toast over a dialog') as page:
            page.evaluate("window.d = ko.openDialog({ title: 'D' }); void window.toaster.show({ text: 'Not saved', kind: 'error' })")
            page.wait_for_timeout(250)
            nodes = [n for n in page.context.new_cdp_session(page).send('Accessibility.getFullAXTree')['nodes'] if not n.get('ignored')]
            check('toast: heard while a dialog is open', [n for n in nodes if n.get('role', {}).get('value') == 'alert'] and any(n.get('name', {}).get('value') == 'Not saved' for n in nodes), sorted({n.get('role', {}).get('value') for n in nodes}))
            page.evaluate("window.d.close(); window.toaster.clear(); void 0")
            page.wait_for_timeout(500)
            page.evaluate("void window.toaster.show({ text: 'Not sent', kind: 'error' })")
            page.wait_for_timeout(250)
            check('toast: heard again after the dialog has gone', page.locator('body > .ko-sr[role=alert]').inner_text() == 'Not sent')
        with part('command menu and shortcut') as page:
            page.keyboard.press('Control+k')
            page.keyboard.type('alpha beta gamma')
            check('command menu: not expanded while nothing is found', page.locator('.ko-command input').get_attribute('aria-expanded') == 'false')
            field = page.locator('.ko-command input').bounding_box()
            page.mouse.move(field['x'] + 90, field['y'] + 25)
            page.mouse.down()
            page.mouse.move(30, field['y'] + 25, steps=5)
            page.mouse.up()
            page.wait_for_timeout(80)
            check('command menu: a selection that ends outside does not close it', page.locator('dialog[open]').count() == 1)
            page.keyboard.press('Escape')
            ran = page.evaluate("""() => { let n = 0; const off = ko.bindHotkey('j', () => { n += 1; }); const send = (key, code) => document.dispatchEvent(new KeyboardEvent('keydown', { key, code, ctrlKey: true, bubbles: true, cancelable: true })); const out = []; for (const [k, c] of [['j', 'KeyJ'], ['о', 'KeyJ'], ['h', 'KeyJ'], ['о', 'KeyF']]) { n = 0; send(k, c); out.push(n); } document.dispatchEvent(new Event('keydown', { bubbles: true })); off(); return out; }""")
            check('shortcut: works on a layout without Latin letters, follows the letter on one with them', ran == [1, 1, 0, 0], ran)
            check('shortcut: an event without a key is no error', not page.trouble, page.trouble[:3])
        with part('tabs inside tabs') as page:
            page.evaluate("""() => { const t = document.createElement('div'); t.id = 'outer'; document.querySelector('main').append(t); window.told = []; window.outer = ko.mountTabs(t, { label: 'Outer', tabs: [{ id: 'one', label: 'One', html: '<p>outer one</p><div id="in"></div>' }, { id: 'two', label: 'Two', text: 'outer two' }] }, { onChange: (id) => window.told.push(`outer ${id}`) }); ko.mountTabs(document.querySelector('#in'), { label: 'Inner', tabs: [{ id: 'x', label: 'X', text: 'inner x' }, { id: 'y', label: 'Y', text: 'inner y' }] }, { onChange: (id) => window.told.push(`inner ${id}`) }); }""")
            page.get_by_role('tab', name='Y', exact=True).click()
            page.keyboard.press('ArrowRight')
            page.keyboard.press('ArrowRight')
            inner = (page.evaluate('window.told'), page.locator('#outer').inner_text().split())
            check('tabs: tabs inside a panel leave the outer ones alone', inner == (['inner y', 'inner x', 'inner y'], ['One', 'Two', 'outer', 'one', 'X', 'Y', 'inner', 'y']) and page.locator('#outer [role=tab]').first.get_attribute('aria-selected') == 'true', inner)
        with part('tabs, update and direction') as page:
            page.get_by_role('tab', name='This week').click()
            page.evaluate('window.tabs.update(ko.EXAMPLE_TABS)')
            check('tabs: update keeps the focus', focused(page) == 'week', focused(page))
            page.get_by_role('tab', name='This week').focus()
            page.evaluate("document.documentElement.dir = 'rtl'")
            page.keyboard.press('ArrowLeft')
            check('tabs: right to left, arrow left goes to the next one', focused(page) == 'notes', focused(page))
        with part('toasts over the limit') as page:
            page.evaluate("for (const n of [1, 2, 3]) window.toaster.show({ text: `Deleted ${n}`, action: { label: `Undo ${n}` } }); void window.toaster.show('Plan saved')")
            texts = page.locator('.ko-toast__text').all_inner_texts()
            check('toast: a message that stays is never pushed out', texts == ['Deleted 1', 'Deleted 2', 'Deleted 3', 'Plan saved'], texts)
            for way in ('focus', 'pointer'):
                page.evaluate("window.toaster.clear(); for (const n of [1, 2, 3]) window.toaster.show({ text: `Note ${n}`, duration: 60000 }); void 0")
                first = page.locator('.ko-toast').first
                first.get_by_role('button').focus() if way == 'focus' else first.hover()
                page.evaluate("void window.toaster.show({ text: 'Note 4', duration: 60000 })")
                texts = page.locator('.ko-toast__text').all_inner_texts()
                check(f'toast: the one with the {way} on it is not pushed out', texts == ['Note 1', 'Note 3', 'Note 4'] and (way == 'pointer' or page.evaluate("document.activeElement.closest('.ko-toast')?.textContent") == 'Note 1'), texts)
        with part('the clock of a toast') as page:
            page.evaluate("void window.toaster.show({ text: 'Held', duration: 1000 })")
            page.locator('.ko-toast button').focus()
            page.wait_for_timeout(1400)
            check('toast: its clock stands still while it has the focus', page.locator('.ko-toast').count() == 1)
            page.evaluate("window.toaster.clear(); document.activeElement.blur(); for (const t of ['One', 'Two']) window.toaster.show({ text: t, duration: 1000 }); void 0")
            page.locator('.ko-toast').first.get_by_role('button').click()
            page.mouse.move(5, 500)
            page.wait_for_timeout(1800)
            check('toast: closing one with the mouse does not hold the next', page.locator('.ko-toast').count() == 0, page.locator('.ko-toast').count())
            page.evaluate("document.activeElement.blur(); window.toaster.clear(); void window.toaster.show({ text: 'Long', duration: 3e9 })")
            page.wait_for_timeout(100)
            check('toast: a very long duration is long', page.locator('.ko-toast').count() == 1)
        with part('toasts, one after the other') as page:
            # The third is closed before its turn: it is not said and holds nobody up.
            said = page.evaluate("""async () => { const out = []; const s = document.querySelector('.ko-sr[role=status]'); const o = new MutationObserver(() => { if (s.textContent) out.push([s.textContent, performance.now()]); }); o.observe(s, { childList: true, characterData: true, subtree: true }); window.toaster.show('First'); window.toaster.show('Second'); window.toaster.show('Closed')(); window.toaster.show('Last'); await new Promise((r) => setTimeout(r, 1200)); o.disconnect(); return [out.map((k) => k[0]), out.slice(1).map((k, i) => Math.round(k[1] - out[i][1]))]; }""")
            check('toast: some at the same moment are said one after the other', said[0] == ['First', 'Second', 'Last'] and all(300 <= gap <= 600 for gap in said[1]), said)

        # Large text in a small window: every part can be brought into view and pressed there; one that is higher than its box is seen from its first to its last line.
        reach = """(q) => [...document.querySelectorAll(q)].map((e) => { const hit = (y) => { const r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.left + Math.min(12, r.width / 2), y(r))); }; const frame = () => { const b = e.closest('dialog, .ko-toasts').getBoundingClientRect(); return [Math.max(0, b.top), Math.min(innerHeight, b.bottom)]; }; const [first, last] = [(r) => r.top + Math.min(12, r.height / 2), (r) => r.bottom - Math.min(12, r.height / 2)];
          e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); const [top, bottom] = frame(); if (r.left < 0 || r.right > innerWidth) return false; if (r.height <= bottom - top) return ['center', 'start', 'end'].some((block) => { e.scrollIntoView({ block }); const now = e.getBoundingClientRect(); return now.top >= top - 1 && now.bottom <= bottom + 1 && hit(first) && hit(last); }); e.scrollIntoView({ block: 'start' }); const start = hit(first); e.scrollIntoView({ block: 'end' }); return start && hit(last); })"""
        for width, height, many in ((390, 320, 2), (320, 568, 3), (390, 640, 3)):
            with part(f'large text at {width}x{height}', width=width, height=height) as page:
                page.add_style_tag(content='html { font-size: 200% }')
                page.evaluate("(many) => { window.d = ko.openDialog({ kind: 'danger', title: 'Delete the plan for North Quay and all its bars?', text: 'This cannot be undone.', actions: [{ id: 'keep', label: 'Keep it' }, { id: 'move', label: 'Move' }, { id: 'delete', label: 'Delete', kind: 'danger' }].slice(3 - many) }); }", many)
                page.screenshot(animations='disabled', path=str(OUT / f'dialog-large-text-{width}x{height}.png'))
                got = page.evaluate(reach, 'dialog :is(h2, p, button)')
                check(f'dialog at {width}x{height} with text of 200 %: every part can be reached', len(got) == many + 3 and all(got), got)
                page.screenshot(animations='disabled', path=str(OUT / f'dialog-large-text-{width}x{height}-end.png'))
                page.evaluate("window.d.close(); for (const n of [1, 2, 3]) window.toaster.show({ text: `Bar ${n} could not be saved, because the plan is open in another window. Close it there.`, kind: 'error', action: { label: 'Try again' } }); void 0")
                page.wait_for_timeout(250)
                page.screenshot(animations='disabled', path=str(OUT / f'toast-large-text-{width}x{height}.png'))
                page.mouse.move(width / 2, height / 2)
                before = page.evaluate("document.querySelector('.ko-toasts').scrollTop")
                page.mouse.wheel(0, -200)
                page.wait_for_timeout(200)
                wheel = before - page.evaluate("document.querySelector('.ko-toasts').scrollTop")
                got = page.evaluate(reach, '.ko-toast button')
                check(f'toasts at {width}x{height} with text of 200 %: every button can be reached, also with the wheel', len(got) == 6 and all(got) and wheel > 100, (got, wheel))
        with part('form with large text', width=390, height=400) as page:
            page.add_style_tag(content='html { font-size: 200% }')
            page.evaluate("""() => { const c = document.createElement('label'); c.innerHTML = 'Name <input name="n" value="North Quay" style="width:100%">'; window.d = ko.openDialog({ title: 'Rename the plan', content: c, actions: [{ id: 'no', label: 'Cancel' }, { id: 'ok', label: 'Rename', kind: 'primary' }] }); }""")
            got = page.evaluate(reach, 'dialog :is(h2, input, button)')
            check('dialog with a form at 390x400 with text of 200 %: every part can be reached', len(got) == 5 and all(got), got)
        with part('long text') as page:
            page.evaluate("window.d = ko.openDialog({ title: 'Long', text: 'Many words about the plan. '.repeat(300) }); void 0")
            fixed = page.evaluate("(() => { const f = document.querySelector('.ko-dialog__form'); const s = f.scrollHeight > f.clientHeight ? f : document.querySelector('.ko-dialog__body'); s.scrollTop = 500; const seen = (q) => { const r = document.querySelector(q).getBoundingClientRect(); return document.querySelector(q).contains(document.elementFromPoint(r.left + 5, r.top + 5)); }; return [s.scrollTop, seen('.ko-dialog__title'), seen('dialog [data-action]')]; })()")
            check('dialog: a long text scrolls between its title and its buttons', fixed == [500, True, True], fixed)
            page.screenshot(animations='disabled', path=str(OUT / 'dialog-long.png'))
        if browser.browser_type.name == 'chromium':  # the only one that can be told to show its scrollbars
            bars = p.chromium.launch(ignore_default_args=['--hide-scrollbars'])
            page = bars.new_page(viewport={'width': 1000, 'height': 700})
            page.goto(f'{base}/{PAGE}')
            page.wait_for_function("document.documentElement.dataset.ready === '1'")
            wide = page.evaluate("""() => { const w = () => document.body.getBoundingClientRect().width; const out = []; for (const h of ['100px', '3000px']) { document.body.style.cssText = `min-height:${h};padding:0`; const a = w(); const d = ko.openDialog({ title: 'D' }); out.push([a, w()]); d.close(); } return out; }""")
            check('dialog: the page behind it keeps its width, with and without a scrollbar', all(a == b for a, b in wide) and wide[0][0] == 1000 and wide[1][0] < 1000, wide)
            bars.close()

        parts = {'menu': ("document.querySelector('#menu').click()", '.ko-menu'), 'dialog': ("document.querySelector('#delete').click()", 'dialog'), 'command': ("document.querySelector('#search').click()", 'dialog'), 'toast': ("void window.toaster.show({ text: 'Bar deleted from the plan for North Quay', kind: 'warning', action: { label: 'Undo' } })", '.ko-toast'), 'tooltip': ('window.tipSave.open()', '.ko-tip:popover-open')}
        for width in (390, 320):
            for name, (start, box) in parts.items():
                page = open_page(width, 640)
                page.evaluate(start)
                page.wait_for_timeout(200)
                check(f'{name} at {width}: inside the window', page.evaluate(INSIDE, box) == 'ok', page.evaluate(INSIDE, box))
                page.screenshot(animations='disabled', path=str(OUT / f'{name}-{width}.png'))
                page.close()
        for query in ('', '?theme=dark'):
            for name, (start, box) in parts.items():
                page = open_page(query=query)
                page.evaluate(start)
                page.wait_for_timeout(250)
                seen, low = page.evaluate(CONTRAST)
                check(f'{name} {"dark" if query else "light"}: text contrast 4.5', seen > 5 and not low, (seen, low[:4]))
                if query:
                    page.screenshot(animations='disabled', path=str(OUT / f'{name}-dark.png'))
                page.close()
        page = open_page(390, 640, has_touch=True, is_mobile=True)
        page.locator('#save').tap()
        page.wait_for_timeout(600)
        check('touch: no tooltip, the action runs', page.locator('.ko-tip:popover-open').count() == 0 and page.locator('.ko-toast').count() == 1)
        page.locator('.ko-toast .ko-button--icon').tap()
        page.locator('#menu').tap()
        check('touch: menu rows are at least 44 px high', page.evaluate("Math.min(...[...document.querySelectorAll('.ko-menu .ko-item')].map((e) => e.getBoundingClientRect().height))") >= 44)
        page.close()
        page = open_page(forced_colors='active')
        page.locator('#menu').focus()
        page.keyboard.press('ArrowDown')
        check('forced colours: the focused row has an outline', page.evaluate("getComputedStyle(document.activeElement).outlineStyle") == 'solid')
        page.close()
        version = browser.version
        browser.close()
    server.shutdown()
    failed = sum(not r['pass'] for r in results)
    (OUT / 'report.json').write_text(json.dumps({'chromium': version, 'checks': results}, indent=2), encoding='utf-8')
    print(f"{len(results)} checks, {failed} failure(s){f', {len(unasked)} group(s) not run in this browser' if unasked else ''}")
    sys.exit(1 if failed or len(results) < 106 and not unasked else 0)


if __name__ == '__main__':
    main()
