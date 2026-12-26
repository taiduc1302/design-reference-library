#!/usr/bin/env python3
"""Browser check of the overlay kit (headless Chromium, no network): every part by keyboard and by pointer.

Tooltip (wait, hover on it, Escape, no touch), menu (arrows, letters, disabled item, focus back, outside press, near an
edge), dialog (focus kept inside, answers, Enter in a field, press beside it), tabs, toasts (clock, hover, action, limit,
announcement), command menu (search, no result, shortcut); contrast light and dark, 390 and 320 px, forced colours.

Usage: python scripts/qa_kit_overlays.py     (report and pictures: .qa-output/kit-overlays/)
"""
import json
import sys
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
    results = []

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
            page.goto(f'{base}/{PAGE}{query}', wait_until='networkidle')
            page.wait_for_function("document.documentElement.dataset.ready === '1'")
            return page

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
        page.hover('#print')
        page.wait_for_timeout(120)
        early = tip.is_visible()
        page.wait_for_timeout(450)
        check('tooltip: waits, then shows on hover', not early and tip.is_visible(), (early, tip.is_visible()))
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
        page.click('#rename')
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
        check('command menu: arrows move, Enter runs the first', log(page) == 'command: print' and second != 'Print' and page.locator('dialog').count() == 0, (log(page), second))
        page.keyboard.press('Control+k')
        page.keyboard.press('Control+k')
        check('command menu: the shortcut does not open a second one', page.locator('dialog').count() == 1)
        page.keyboard.press('Escape')
        check('nothing went wrong on the page', not page.trouble, page.trouble[:3])
        page.close()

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
    print(f'{len(results)} checks, {failed} failure(s)')
    sys.exit(1 if failed or len(results) < 65 else 0)


if __name__ == '__main__':
    main()
