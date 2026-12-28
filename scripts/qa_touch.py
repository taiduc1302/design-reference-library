#!/usr/bin/env python3
"""The kits, the recipes and the pages of the gallery as a phone and a tablet would use them: a finger taps, swipes and pans, nothing works by
hover alone, targets are 24 px at least and 44 px where the main thing is done, a field does not make the phone zoom in, a panel scrolls
without the page behind it, turning the phone keeps what was there, and text at 200 % stays inside.

    python scripts/qa_touch.py [--only targets,charts]        # Chromium: also swipes and pinches, sent as the browser gets them from a screen
    python scripts/qa_in_browser.py webkit qa_touch.py        # WebKit: taps, sizes, turning; swipes and text at 200 % cannot be asked there and are counted as not run

This is an emulation: the window, the touch events and the coarse pointer of a phone in a browser on this computer. It has no thumb, no
keyboard that covers half the page, no address bar that comes and goes. It does not replace a phone in the hand.
Pictures and report: .qa-output/touch/
"""
from __future__ import annotations

import argparse
import json
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / '.qa-output' / 'touch'
PHONE, TABLET = 'iPhone 13', 'iPad Mini'
KITS = 'components/kit/'
# Every page of the kits, the recipes and the gallery, and what must be opened on it to see all its targets.
PAGES = {
    f'{KITS}charts/examples/gallery.html': [], f'{KITS}dashboard/examples/items.html': [], f'{KITS}dashboard/examples/ferry-dashboard.html': ['[aria-label^="Filters"]'],
    f'{KITS}deck/examples/deck.html': [], f'{KITS}diagram/examples/gallery.html': [], f'{KITS}forms/examples/form.html': ['.kf-send'], f'{KITS}icons/examples/gallery.html': [],
    f'{KITS}map/examples/map.html': ['.kx-list summary'], f'{KITS}map/examples/map.html?show=kinds': [], f'{KITS}motion/examples/motion.html': [], f'{KITS}overlays/examples/overlays.html': ['#menu', '#rename', '#search', '#save'],
    f'{KITS}print/examples/documents.html': [], f'{KITS}schedule/examples/schedule.html': [], f'{KITS}site/examples/site.html': [], f'{KITS}site/examples/site.html?page=article': [],
    f'{KITS}skeleton/examples/skeleton.html': [], f'{KITS}tour/examples/tour.html': ['.help'], f'{KITS}type/examples/specimen.html': [],
    **{f'recipes/{p.parent.name}/index.html': [] for p in sorted(ROOT.glob('recipes/*/index.html'))},
    'gallery/index.html': [], 'gallery/knowledge.html': ['.card summary'], 'gallery/opportunities.html': [], 'gallery/workbench.html': ['details summary'], 'gallery/fidelity.html': ['.details summary', '.details details:nth-of-type(3) summary'], 'components/demo/index.html': [],
}
# What a page is there for: to go on, to send, to choose, to close. Everything else needs 24 px and is listed when it is under 44.
MAIN = ('.kf :is(button, select, textarea), .kf input:not([type=radio], [type=checkbox]), .kf-choice label, .ku :is(nav a, .ku-first, .ku-second, summary), .ku-look-bar button, .ko-button, .ko-item, .ko-tab, .kg-button, .kk-bar button, '
        '.kx-buttons button, .kx-key button, .kd-table__btn, .kd-table__search input, .kd-table__sortby select, .kd-filter__btn, .kd-empty__btn, .cty-close, .cty-nav__item, .cty-ico, '
        '#filters :is(input, select, button), #more, #retry, .items :is(input, select), .tools select, #widths label, .actions button, .load, .hero-actions a, .dr-button, .dr-table__search')
# A port in the fidelity gallery (.live-host) keeps the sizes of its source, and a link that jumps over the head shows with a keyboard only.
AUDIT = """(main) => {
  const own = (e) => { const all = new Set([e, ...(e.labels ?? [])]); return (n) => { for (; n; n = n.parentElement) if (all.has(n)) return true; return false; }; };
  const name = (e) => { const c = String(e.className?.baseVal ?? e.className ?? '').split(' ')[0]; return e.tagName.toLowerCase() + (c ? `.${c}` : '') + (e.type && e.type !== 'button' ? `[${e.type}]` : ''); };
  const said = (e) => (e.getAttribute('aria-label') ?? e.textContent ?? '').trim().replace(/\\s+/g, ' ').slice(0, 24);
  const out = { small: {}, main: {}, listed: {}, zoom: {}, under: {}, over: document.documentElement.scrollWidth - document.documentElement.clientWidth, seen: 0 }; const add = (k, e, what) => { (out[k][name(e)] ??= []).push(`${what} "${said(e)}"`); };
  const top = [...document.querySelectorAll('dialog:modal, [popover]:popover-open, [aria-modal=true]')].filter((e) => e.checkVisibility()).pop();
  for (const e of document.querySelectorAll('a[href], button, input, select, textarea, summary, label:has(input), [tabindex="0"]:is([role=button], [role=tab], [role=option]), [role=menuitem], [role=option]')) {
    if (!e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && !e.labels?.length || e.disabled || e.closest('[inert], .ku-skip, .skip, .skip-link, .live-host') || top && !top.contains(e)) continue;
    if (e.matches('select, textarea, input:not([type=radio], [type=checkbox], [type=range], [type=file], [type=color], [type=submit], [type=button])') && parseFloat(getComputedStyle(e).fontSize) < 16) add('zoom', e, getComputedStyle(e).fontSize);
    if (e.tagName === 'LABEL' && !e.matches(main)) continue;
    // A link in a line of text has the height of its line.
    if (e.tagName === 'A' && getComputedStyle(e).display === 'inline' && (e.closest('sup') || [...e.parentElement.childNodes].some((n) => n.nodeType === 3 && n.data.trim()))) continue;
    e.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); const mine = own(e); const at = (x, y) => { const t = document.elementFromPoint(x, y); return Boolean(t) && mine(t); };
    // What a finger hits, not the box that is drawn: from the middle outwards as long as it is this target. A link that breaks into two lines is measured in its first.
    const r = e.getClientRects()[0]; if (!r) continue; const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
    if (!at(x, y)) { const t = document.elementFromPoint(x, y); add('under', e, t ? name(t) : 'nothing'); continue; } out.seen += 1; // something else lies over it, and a finger does not reach it
    const reach = (dx, dy) => { let n = 0; while (n < 24 && at(x + dx * (n + 1), y + dy * (n + 1))) n += 1; return n; };
    const [w, h] = [reach(-1, 0) + reach(1, 0) + 1, reach(0, -1) + reach(0, 1) + 1];
    if (Math.min(w, h) < 24) add('small', e, `${w}x${h}`); else if (h < 43.5 || w < 43.5) add(e.matches(main) ? 'main' : 'listed', e, `${w}x${h}`);
  }
  scrollTo(0, 0); return out; }"""
# What larger letters do to a page, text by text, without what is so at 100 % already: a text is cut off by a box that hides what is too long; it lies on another text (measured on the
# middle half of the lines: two boxes may touch, their letters may not); two numbers of a table stand without a gap and read as one; a number leaves the circle drawn around it; a day is
# longer than its field. The pictures of recipes/pictures have a size of their own: no reader enlarges the letters in a PNG. The time axis of a schedule leaves out a year that has no room.
TEXTS = """(first) => {
  const all = { left: -1e9, right: 1e9, top: -1e9, bottom: 1e9 }, parts = new Map(), lines = [], out = [], known = (window.__known ??= new Set());
  const say = (key, words) => { if (known.has(key)) return; known.add(key); if (!first) out.push(words); }, short = (t) => `"${t.data.trim().slice(0, 24)}"`;
  const inside = (a, b, x, y) => ({ left: x ? Math.max(a.left, b.left) : a.left, right: x ? Math.min(a.right, b.right) : a.right, top: y ? Math.max(a.top, b.top) : a.top, bottom: y ? Math.min(a.bottom, b.bottom) : a.bottom });
  // Of an element: what is seen now (null for what stays while the page scrolls: that lies over other texts by its nature), and what can be seen once every box that scrolls was scrolled.
  const boxes = (e) => { if (!e || e === document.documentElement) return [all, all]; if (parts.has(e)) return parts.get(e); let [now, ever] = boxes(e.parentElement); const s = getComputedStyle(e), r = e.getBoundingClientRect(), [x, y] = [s.overflowX, s.overflowY];
    if (/fixed|sticky/.test(s.position)) now = null; if (s.position === 'fixed') ever = all;
    if (e !== document.body) { if (now && !/visible/.test(x + y)) now = inside(now, r, true, true); ever = /auto|scroll/.test(x + y) ? all : inside(ever, r, x !== 'visible', y !== 'visible'); } parts.set(e, [now, ever]); return parts.get(e); };
  const range = document.createRange(), walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), keeps = (l) => getComputedStyle(l.e).webkitTextSizeAdjust === '100%';
  while (walk.nextNode()) { const t = walk.currentNode, e = t.parentElement; if (!t.data.trim() || e.closest('svg, .picture, option, script, style') || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
    t.no ??= (window.__texts = (window.__texts ?? 0) + 1); range.selectNodeContents(t); const [now, ever] = boxes(e);
    for (const r of range.getClientRects()) { const l = { left: r.left, right: r.right, top: r.top + r.height / 4, bottom: r.bottom - r.height / 4 }; if (!e.closest('.ks-axis') && (l.left < ever.left - 2 || l.right > ever.right + 2 || l.top < ever.top - 1 || l.bottom > ever.bottom + 1)) say(`cut ${t.no}`, `${short(t)} is cut off`);
      const seen = now && inside(l, now, true, true); if (seen && seen.right - seen.left > 2 && seen.bottom - seen.top > 2) lines.push({ t, e, cell: e.closest('td, th'), ...seen }); } }
  lines.sort((a, b) => a.top - b.top);
  lines.forEach((a, i) => { for (let k = i + 1; k < lines.length && lines[k].top < a.bottom - 1; k += 1) { const b = lines[k], over = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    if (a.t !== b.t && (over > 2 || over > -2 && a.cell && b.cell && a.cell !== b.cell) && !(keeps(a) && keeps(b))) say([a.t.no, b.t.no].sort().join(), `${short(a.t)} ${over > 2 ? 'on' : 'without a gap before'} ${short(b.t)}`); } });
  document.querySelectorAll('li').forEach((e, i) => { const s = getComputedStyle(e, '::before'); if (/counter/.test(s.content) && e.checkVisibility() && parseFloat(s.lineHeight) > parseFloat(s.height) + 1) say(`number ${i}`, `a number with a line of ${s.lineHeight} in a circle of ${s.height}`); });
  document.querySelectorAll('input[type=date]').forEach((e, i) => { const c = e.cloneNode(); c.style.cssText = 'position:absolute;width:max-content;min-width:0;max-width:none'; e.after(c); const need = c.offsetWidth; c.remove(); if (e.checkVisibility() && need > e.offsetWidth + 1) say(`day ${i}`, `a day of ${need} px in a field of ${e.offsetWidth}`); });
  return out.slice(0, 8); }"""
# Which texts did not grow: those whose style refuses it, those that are drawn (a browser leaves the letters inside an svg as they are), and any other, which nobody meant.
HEIGHT = "const height = (t) => { const r = document.createRange(); r.selectNodeContents(t); return r.getClientRects()[0]?.height ?? 0; };"
MARK = "() => { " + HEIGHT + """ window.__high = []; const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) { const t = walk.currentNode, e = t.parentElement; if (t.data.trim() && !e.closest('script, style, option') && e.checkVisibility({ visibilityProperty: true }) && height(t)) window.__high.push([t, height(t)]); } }"""
KEPT = "() => { " + HEIGHT + """ const out = { all: 0, refuses: 0, drawn: 0, other: [] };
  for (const [t, was] of window.__high) { const now = t.isConnected && height(t); if (!now) continue; out.all += 1; if (now > was * 1.3) continue; const e = t.parentElement;
    if (e.closest('svg')) out.drawn += 1; else if (getComputedStyle(e).webkitTextSizeAdjust === '100%') out.refuses += 1; else out.other.push(`"${t.data.trim().slice(0, 24)}" does not grow`); }
  return out; }"""
# Files that are there are not yet a page that is drawn: on a busy computer the gallery of the ports goes on for seconds. Ready is what says so and has not changed for a while.
READY = """() => { const at = performance.now(), now = `${document.querySelectorAll('*').length} ${document.documentElement.scrollHeight}`, seen = (window.__seen ??= { now: '', at });
  if (seen.now !== now) { seen.now = now; seen.at = at; }
  return at - seen.at > 300 && !document.querySelector(':is(main, #cards)[aria-busy=true]') && ![...document.querySelectorAll('#status, #result-status')].some((e) => /^Loading/.test(e.textContent)); }"""
LARGE = 'html { -webkit-text-size-adjust: 200% !important; text-size-adjust: 200% !important; }'
STAND = '''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>x</title>{css}
<body style="margin:0;padding:16px;padding-bottom:2400px;font:16px/1.5 system-ui"><p id="beside">A line of the page.</p><main id="h"></main></body></html>'''


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def handle(self):
        try:
            super().handle()
        except ConnectionError:
            pass


class Touch:
    def __init__(self, p, browser, base, results):
        self.p, self.browser, self.base, self.results, self.skipped = p, browser, base, results, []
        self.real = browser.browser_type.name == 'chromium'

    def check(self, name, ok, detail=''):
        self.results.append({'check': name, 'pass': bool(ok), 'detail': str(detail)})
        print(f"{'PASS' if ok else 'FAIL'} {name}{'' if ok else f': {detail}'}", flush=True)

    def open(self, address, device=PHONE, landscape=False, **more):
        page = self.browser.new_context(**self.p.devices[f'{device} landscape' if landscape else device], **more).new_page()
        page.set_default_timeout(30000)
        page.trouble = []
        page.on('pageerror', lambda e: page.trouble.append(str(e)))
        page.goto(f'{self.base}/{address}', wait_until='networkidle')
        page.evaluate('document.fonts.ready.then(() => true)')
        page.wait_for_function(READY)
        return page

    def stand(self, *kits, device=PHONE, landscape=False):
        """An empty, tall page with the stylesheets of some kits."""
        css = ''.join(f'<link rel="stylesheet" href="/{k}">' for k in kits)
        page = self.browser.new_context(**self.p.devices[f'{device} landscape' if landscape else device]).new_page()
        page.set_default_timeout(30000)
        page.trouble = []
        page.on('pageerror', lambda e: page.trouble.append(str(e)))
        page.route('**/stand.html', lambda r: r.fulfill(content_type='text/html; charset=utf-8', body=STAND.replace('{css}', css)))
        page.goto(f'{self.base}/stand.html')
        return page

    def turn(self, page):
        size = page.viewport_size
        page.set_viewport_size({'width': size['height'], 'height': size['width']})
        page.wait_for_timeout(250)

    def drag(self, page, start, end, steps=12, hold=120):
        """One finger, through the browser's own input, which may take the gesture away for scrolling. False where it cannot be sent."""
        return self.fingers(page, [start], [end], steps, hold)

    def fingers(self, page, start, end, steps=12, hold=120):
        if not self.real:
            return False
        page.finger = getattr(page, 'finger', None) or page.context.new_cdp_session(page)
        send = lambda kind, points: page.finger.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in enumerate(points)]})  # noqa: E731
        send('touchStart', start)
        for n in range(1, steps + 1):
            send('touchMove', [(a[0] + (b[0] - a[0]) * n / steps, a[1] + (b[1] - a[1]) * n / steps) for a, b in zip(start, end)])
            page.wait_for_timeout(16)
        # It rests before it lifts: a page that rolls on takes the next tap for a hand that stops it.
        page.wait_for_timeout(hold)
        send('touchMove', end)
        send('touchEnd', [])
        page.wait_for_timeout(350)
        return True

    def leave_out(self, name, why):
        self.skipped.append(name)
        print(f'NOT_RUN {name}: this browser {why}')

    def need_finger(self, name):
        """True in Chromium. Elsewhere the check is written down as not run."""
        if not self.real:
            self.leave_out(name, 'takes no swipe from a script')
        return self.real


def middle(page, selector, fx=0.5, fy=0.5):
    box = page.locator(selector).first.bounding_box()
    return box['x'] + box['width'] * fx, box['y'] + box['height'] * fy


def tap(page, selector, fx=0.5, fy=0.5):
    page.locator(selector).first.scroll_into_view_if_needed()
    page.touchscreen.tap(*middle(page, selector, fx, fy))
    page.wait_for_timeout(120)


# ---------------------------------------------------------------- sizes
def part_targets(t: Touch):
    """Every page on both devices, as it opens and with what it opens."""
    listed = {}
    for device in (PHONE, TABLET):
        for address, opens in PAGES.items():
            name = f"{address.removeprefix(KITS).replace('examples/', '').replace('/index.html', '')} {device}"
            found = {'small': {}, 'main': {}, 'zoom': {}, 'under': {}, 'over': 0, 'seen': 0}
            for press in (None, *opens):
                page = t.open(address, device)
                if press:
                    if not page.locator(press).count():
                        t.check(f'{name}: {press} is there to be opened', False)
                        page.context.close()
                        continue
                    page.locator(press).first.tap()
                    page.wait_for_timeout(300)
                one = page.evaluate(AUDIT, MAIN)
                for k in ('small', 'main', 'zoom', 'under'):
                    found[k] |= one[k]
                for k, v in one['listed'].items():
                    listed.setdefault(k, v[0])
                found['over'], found['seen'] = max(found['over'], one['over']), found['seen'] + one['seen']
                page.screenshot(path=str(OUT / f"{name.replace('/', '-').replace(' ', '-').replace('?', '-')}{'-' + ''.join(c for c in press if c.isalnum()) if press else ''}.png"))
                trouble = page.trouble
                page.context.close()
                if trouble:
                    t.check(f'{name}: no error', False, trouble[:2])
            first = lambda d: {k: (len(v), v[0]) for k, v in d.items()}  # noqa: E731
            wrong = {k: first(found[k]) for k in ('small', 'main', 'zoom', 'under') if found[k]} | ({'wider by': found['over']} if found['over'] > 0 else {})
            t.check(f"{name}: {found['seen']} targets, nothing lies over one, none under 24 px, the main ones 44; no field that makes the phone zoom; nothing wider than the window", not wrong, wrong)
    for k, v in sorted(listed.items()):
        print(f'     24 to 43 px, not a main action: {k} {v}')
    t.listed = listed


def part_text(t: Touch):
    """The text at 200 %, as Safari's own button and Android's font size do it: letters of every unit grow, the window stays. The City look holds its letters in fixed boxes
    and refuses (`text-size-adjust: 100%`), so do the ports with the size of their source: and so does every letter that is drawn inside an svg, as in charts,
    diagrams and maps: how many texts of a page keep their size is said, not counted as a fault. Any other text that does not grow is one."""
    page = t.stand()
    line = "document.querySelector('#beside').getBoundingClientRect().height"
    was = page.evaluate(line)
    page.add_style_tag(content=LARGE)
    grown = page.evaluate(line) / was
    page.context.close()
    if grown < 1.5:
        t.leave_out('text at 200 %', 'does not enlarge the letters of a page')
        return
    for address in PAGES:
        page = t.open(address)
        was = page.evaluate("document.body.innerText.length && document.documentElement.scrollHeight")
        page.evaluate("document.getAnimations().forEach((a) => { try { a.finish(); } catch { a.cancel(); } })")  # a card that is still sliding in is wider than its list
        page.evaluate(TEXTS, True)
        page.evaluate(MARK)
        page.add_style_tag(content=LARGE)
        page.wait_for_timeout(300)
        page.wait_for_function(READY)
        over, wrong, grown = page.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth'), page.evaluate(TEXTS, False), page.evaluate('document.documentElement.scrollHeight') / was
        name = address.removeprefix(KITS).replace('examples/', '').replace('/index.html', '')
        kept = page.evaluate(KEPT)
        said = ''.join(f'; {kept[k]} of {kept["all"]} texts {why}' for k, why in (('refuses', 'refuse it'), ('drawn', 'are drawn and keep their size')) if kept[k])
        t.check(f'{name}: text at 200 % ({grown:.1f} times as high{said}) stays inside and apart, and all other text grows', over <= 0 and not wrong and not kept['other'], (over, wrong, kept['other'][:5]))
        # A picture of the whole page would set the letters back to 100 %. So the window is made tall and goes down the page, four pictures at most.
        high = page.evaluate('document.documentElement.scrollHeight')
        tall = min(high, 4000)
        page.set_viewport_size({'width': page.viewport_size['width'], 'height': tall})
        for i in range(min(4, -(-high // tall))):
            page.evaluate('(y) => scrollTo({ top: y, behavior: "instant" })', i * tall)
            page.wait_for_timeout(100)
            page.screenshot(path=str(OUT / f"text-{name.replace('/', '-').replace('?', '-')}-{i + 1}.png"))
        page.context.close()


# ---------------------------------------------------------------- what a finger does
def part_charts(t: Touch):
    page = t.stand('components/kit/charts/kit-charts.css')
    page.evaluate("""async () => { const K = await import('/components/kit/charts/index.mjs'); const host = document.querySelector('#h'); const months = ['Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar'];
      const add = (id, mount, data, options) => { const e = document.createElement('div'); e.id = id; e.style.margin = '0 0 32px'; host.append(e); K[mount](e, data, { animate: false, title: id, ...options }); };
      const one = { categories: months, series: [{ name: 'Trips', values: [310, 280, 260, 240, 265, 330] }] };
      add('line', 'mountLineChart', one, { style: 'plain' }); add('bar', 'mountBarChart', one, { style: 'plain' }); add('city', 'mountBarChart', one, { style: 'city' }); add('donut', 'mountDonutChart', { categories: months, series: [{ name: 'Trips', values: [31, 28, 26, 24, 26, 33] }] }, { style: 'plain' }); }""")
    tip = "(id) => { const e = document.querySelector(`#${id} .kc-tip[data-on]`); return e && getComputedStyle(e).visibility === 'visible' ? e.innerText.replace(/\\s+/g, ' ').trim() : ''; }"
    for name, fx, fy in (('line', 0.55, 0.5), ('bar', 0.55, 0.6), ('city', 0.4, 0.5), ('donut', 0.42, 0.25)):
        tap(page, f'#{name} .kc__canvas svg' if page.locator(f'#{name} .kc__canvas svg').count() else f'#{name} [data-kc-i="2"]', fx, fy)
        first = page.evaluate(tip, name)
        page.wait_for_timeout(500)
        t.check(f'{name} chart: a tap shows the value, and it stays to be read', first and page.evaluate(tip, name) == first, (first, page.evaluate(tip, name)))
        if name == 'line':
            page.screenshot(path=str(OUT / 'chart-tapped.png'))
            tap(page, '#line .kc__canvas svg', 0.9)
            t.check('line chart: a tap on another place shows that one', page.evaluate(tip, name) not in ('', first), page.evaluate(tip, name))
        page.touchscreen.tap(*middle(page, '#beside')) if name == 'line' else tap(page, '#beside', 0.5)
        page.wait_for_timeout(100)
        t.check(f'{name} chart: a tap beside it takes the value away', page.evaluate(tip, name) == '', page.evaluate(tip, name))
    page.evaluate('scrollTo(0, 0)')
    if t.need_finger('charts: a finger that scrolls over a chart'):
        x, y = middle(page, '#line .kc__canvas', 0.5, 0.8)
        t.drag(page, (x, y), (x, y - 150))
        t.check('a finger that goes up over a chart scrolls the page and leaves no value behind', page.evaluate('scrollY') > 80 and page.evaluate(tip, 'line') == '', (page.evaluate('scrollY'), page.evaluate(tip, 'line')))
    t.check('charts: no error', not page.trouble, page.trouble)
    page.context.close()


def part_dashboard(t: Touch):
    page = t.open(f'{KITS}dashboard/examples/items.html?item=stat-card')
    tile = page.locator('.cty-card[tabindex]').first
    if tile.count():
        tile.tap()
        opened = tile.get_attribute('data-open')
        tile.tap()
        t.check('stat card: a tap opens the explanation, a second closes it', (opened, tile.get_attribute('data-open')) == ('true', 'false'), (opened, tile.get_attribute('data-open')))
    else:
        t.check('stat card: there is one with an explanation', False)
    page.context.close()

    page = t.stand('components/kit/dashboard/kit-dashboard.css', device=TABLET)
    page.evaluate("""async () => { const K = await import('/components/kit/dashboard/index.mjs'); const columns = [{ key: 'name', label: 'Route' }, ...Array.from({ length: 12 }, (_, i) => ({ key: `m${i}`, label: `Month number ${i + 1}`, format: { decimals: 0 } }))];
      const rows = Array.from({ length: 40 }, (_, r) => ({ id: `r${r}`, name: `Line ${r + 1}`, ...Object.fromEntries(columns.slice(1).map((c, i) => [c.key, r * 10 + i])) }));
      window.table = K.mountDataTable(document.querySelector('#h'), { caption: 'Trips', columns, rows, state: { pageSize: 10 }, features: { selection: true } }); }""")
    across = "document.querySelector('.kd-table__scroll').scrollLeft"
    if t.need_finger('data table: swipes'):
        x, y = middle(page, '.kd-table__scroll', 0.8)
        t.drag(page, (x, y), (x - 300, y + 4))
        t.check('data table: a swipe to the side moves the columns, not the page', page.evaluate(across) > 100 and page.evaluate('[scrollX, scrollY]') == [0, 0], (page.evaluate(across), page.evaluate('[scrollX, scrollY]')))
        t.drag(page, (x, y), (x, y - 200))
        t.check('data table: a swipe up over it scrolls the page', page.evaluate('scrollY') > 100, page.evaluate('scrollY'))
    page.locator('.kd-table input[type=search]').fill('Line 1')
    page.locator('.kd-table__sort').nth(1).tap()
    page.locator('.kd-table__sort').nth(1).tap()
    page.locator('.kd-table tbody input[type=checkbox]').nth(1).tap()
    state = "[document.querySelector('.kd-table input[type=search]').value, [...document.querySelectorAll('.kd-table tbody tr')].map((r) => r.querySelector('th').innerText).join(), document.querySelectorAll('.kd-table tbody input:checked').length]"
    was = page.evaluate(state)
    page.set_viewport_size({'width': 390, 'height': 664})
    page.wait_for_timeout(250)
    now = page.evaluate(state)
    t.check('data table: search, order and the chosen row outlast a turn to a narrow window', was == now and was[0] == 'Line 1' and was[2] == 1, (was, now))
    page.context.close()

    page = t.open(f'{KITS}dashboard/examples/ferry-dashboard.html')
    page.locator('.cty-nav__item', has_text='Fleet').tap()
    page.wait_for_timeout(200)
    head = "document.querySelector('.cty-nav__item[aria-current]')?.innerText"
    was = page.evaluate(head)
    t.turn(page)
    t.check('report shell: the open page stays when the phone is turned', was == 'Fleet' and page.evaluate(head) == was, (was, page.evaluate(head)))
    page.context.close()


def part_overlays(t: Touch):
    css = ('components/kit/type/type.css', 'components/kit/overlays/kit-overlays.css', 'components/kit/icons/kit-icons.css')
    page = t.stand(*css)
    page.evaluate("""async () => { window.O = await import('/components/kit/overlays/index.mjs'); window.toaster = O.createToaster({ duration: 1000 }); const b = document.createElement('button'); b.id = 'open'; b.textContent = 'Menu'; b.style.cssText = 'height:44px'; document.querySelector('#h').append(b);
      O.attachMenu(b, { items: Array.from({ length: 30 }, (_, i) => ({ id: `i${i}`, label: `Quay number ${i + 1}` })), onSelect: (id) => { window.picked = id; } }); }""")
    page.locator('#open').tap()
    page.wait_for_timeout(200)
    t.check('menu: a tap opens it', page.locator('.ko-menu').is_visible())
    if t.need_finger('menu: a long one scrolls alone'):
        x, y = middle(page, '.ko-menu', 0.5, 0.8)
        t.drag(page, (x, y), (x, y - 200))
        at = page.evaluate("document.querySelector('.ko-menu').scrollTop")
        for _ in range(6):
            t.drag(page, (x, y), (x, y - 250), 6)
        t.check('menu: a long one scrolls, at its end the page behind stays', at > 50 and page.evaluate('scrollY') == 0 and page.locator('.ko-menu').is_visible(), (at, page.evaluate('scrollY')))
    page.locator('.ko-item').last.tap()
    t.check('menu: a tap chooses', page.evaluate('window.picked') == 'i29', page.evaluate('window.picked'))
    page.locator('#open').tap()
    page.touchscreen.tap(300, 500)
    page.wait_for_timeout(150)
    t.check('menu: a tap beside it closes it', page.locator('.ko-menu').count() == 0)

    page.evaluate("""() => { const b = document.querySelector('#open'); const icon = b.cloneNode(); icon.id = 'print'; icon.innerHTML = '<svg width="20" height="20"></svg>'; icon.onclick = () => { window.printed = (window.printed ?? 0) + 1; };
      b.after(icon); O.attachTooltip(icon, { text: 'Print the plan', names: true, delay: 100 }); }""")
    named = page.get_by_role('button', name='Print the plan').count()
    page.locator('#print').tap()
    page.wait_for_timeout(600)
    t.check('tooltip: a tap does the work of the button and leaves no tooltip; the button has its name without it', named == 1 and page.evaluate("window.printed === 1 && !document.querySelector('.ko-tip:popover-open')"), (named, page.evaluate('window.printed')))

    page.evaluate("void toaster.show({ text: 'Plan saved', duration: 1200 })")
    tap(page, '.ko-toast__text')
    page.wait_for_timeout(2600)
    t.check('message: one that was touched leaves in its time all the same', page.locator('.ko-toast').count() == 0, page.locator('.ko-toast').count())

    page.evaluate("void O.openDialog({ title: 'Close the quay?', text: 'The boats go to Tidewater.', actions: [{ id: 'no', label: 'Keep it' }, { id: 'yes', label: 'Close it', kind: 'primary' }] })")
    page.wait_for_timeout(200)
    if t.need_finger('dialog: the page behind stays'):
        for spot in (middle(page, '.ko-dialog'), (200, 620)):
            t.drag(page, spot, (spot[0], spot[1] - 250))
        t.check('dialog: a swipe on it or beside it does not move the page behind', page.evaluate('scrollY') == 0 and page.locator('.ko-dialog').is_visible(), page.evaluate('scrollY'))
    t.turn(page)
    box = page.locator('.ko-dialog').bounding_box()
    t.check('dialog: stays open and inside the window when the phone is turned', box and box['y'] >= 0 and box['y'] + box['height'] <= page.viewport_size['height'], box)
    t.turn(page)
    page.locator('.ko-dialog button', has_text='Close it').tap()

    page.evaluate("void O.openCommandMenu({ items: Array.from({ length: 40 }, (_, i) => ({ id: `c${i}`, label: `Open quay ${i + 1}` })), onSelect: (id) => { window.picked = id; } })")
    page.wait_for_timeout(200)
    if t.need_finger('command menu: scrolls alone'):
        x, y = middle(page, '.ko-command__list')
        t.drag(page, (x, y + 80), (x, y - 120))
        t.check('command menu: the list scrolls, the page behind stays', page.evaluate("document.querySelector('.ko-command__list').scrollTop") > 80 and page.evaluate('scrollY') == 0, page.evaluate("[document.querySelector('.ko-command__list').scrollTop, scrollY]"))
    page.locator('.ko-command .ko-item').nth(12).tap()
    t.check('command menu: a tap chooses the row under the finger', page.evaluate('window.picked') == 'c12', page.evaluate('window.picked'))

    page.evaluate("""() => { const host = document.querySelector('#h'); host.innerHTML = '<div id="t"></div>'; O.mountTabs(document.querySelector('#t'), { label: 'Quays', tabs: Array.from({ length: 9 }, (_, i) => ({ id: `t${i}`, label: `Quay number ${i + 1}`, text: `Text ${i + 1}` })) }); scrollTo(0, 0); }""")
    if t.need_finger('tabs: a long row'):
        x, y = middle(page, '.ko-tablist')
        t.drag(page, (x + 100, y), (x - 120, y))
        t.check('tabs: a row that is too long moves under the finger, the page does not', page.evaluate("document.querySelector('.ko-tablist').scrollLeft") > 80 and page.evaluate('scrollX') == 0, page.evaluate("document.querySelector('.ko-tablist').scrollLeft"))
    page.locator('.ko-tab').nth(3).tap()
    t.turn(page)
    t.check('tabs: the open tab stays when the phone is turned', page.locator('.ko-tab[aria-selected=true]').inner_text() == 'Quay number 4' and page.locator('.ko-panel >> visible=true').inner_text() == 'Text 4', page.evaluate("document.querySelector('#h').innerText"))
    t.check('overlays: no error', not page.trouble, page.trouble)
    page.context.close()


def part_map(t: Touch):
    page = t.open(f'{KITS}map/examples/map.html')
    view = lambda: page.evaluate('(() => { const v = window.map.view; return [v.center ?? [v.x, v.y], v.zoom].flat(); })()')  # noqa: E731
    before = view()
    tap(page, '[data-do=in]')
    t.check('map: the button brings it closer', abs(view()[-1] - before[-1] - 1) < 0.01, (before, view()))
    if t.need_finger('map: a double tap, a swipe'):
        was = view()
        x, y = middle(page, '.kx-place')
        for _ in range(2):
            page.finger = getattr(page, 'finger', None) or page.context.new_cdp_session(page)
            page.finger.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
            page.finger.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
            page.wait_for_timeout(60)
        page.wait_for_timeout(300)
        t.check('map: a double tap brings it closer', abs(view()[-1] - was[-1] - 1) < 0.01, (was, view()))
        was = view()
        t.drag(page, (x, y), (x + 100, y + 5))
        t.check('map: it follows a finger to the side', view()[:2] != was[:2], (was, view()))
    was = view()
    t.turn(page)
    t.check('map: place and zoom stay when the phone is turned', all(abs(a - b) < 1e-6 for a, b in zip(view(), was)), (was, view()))
    page.context.close()


def part_deck(t: Touch):
    page = t.open(f'{KITS}deck/examples/deck.html')
    third = "(n) => document.querySelectorAll('.kk-slide')[n].scrollIntoView({ block: 'start', behavior: 'instant' })"
    top = "(n) => Math.round(document.querySelectorAll('.kk-slide')[n].getBoundingClientRect().top)"
    state = 'window.deck.player.mode + " " + window.deck.player.index'
    page.evaluate(third, 4)
    page.wait_for_timeout(200)
    read = page.evaluate(state)
    t.turn(page)
    t.check('deck: turned on its side, the phone shows the slide that was being read', (read.split()[0], page.evaluate(state)) == ('read', 'present 4'), (read, page.evaluate(state)))
    page.screenshot(path=str(OUT / 'deck-turned.png'))
    page.evaluate('window.deck.player.go(6)')
    t.turn(page)
    at = page.evaluate(top, 6)
    t.check('deck: upright again, the page stands at the slide that was shown', page.evaluate(state) == 'read 6' and -200 < at < 300, (page.evaluate(state), at))
    page.context.close()

    # Turned six times, a deck stays at its slide: as it opens, opened at an address, and at every slide the reader scrolls to. The slides of a talk are lower than the window, so several are in it.
    current = "[...document.querySelectorAll('.kk-slide')].findIndex((s) => s.hasAttribute('data-current'))"

    def turned(page, times=6):
        seen = []
        for _ in range(times):
            t.turn(page)
            seen.append(page.evaluate(current))
        return seen
    talk, example = 'recipes/talk/index.html', f'{KITS}deck/examples/deck.html'
    for device in (PHONE, 'Pixel 7'):
        for address, want in ((talk, 0), (example, 0), (f'{example}#closed', 2), (f'{example}#ask', 6), (f'{example}#end', 7)):
            page = t.open(address, device)
            seen = turned(page)
            t.check(f"deck: {address.removeprefix(KITS)} opened on a {device} and turned six times stays at slide {want + 1}", seen == [want] * 6, seen)
            page.context.close()
        page = t.open(talk, device)
        n, wrong = page.locator('.kk-slide').count(), []
        for i in range(n):
            page.evaluate('scrollTo({ top: 0, behavior: "instant" })')
            page.wait_for_timeout(100)
            page.evaluate(third, i)
            page.wait_for_timeout(200)
            # The end of the page is the last slide, also where that is too low to reach the top of the window.
            want = i if page.evaluate(top, i) == 0 and page.evaluate('scrollY + innerHeight < document.documentElement.scrollHeight - 2') else n - 1
            seen = turned(page)
            if seen != [want] * 6:
                wrong.append((i, want, seen))
        t.check(f'deck: every slide of the talk that is read on a {device} is still there after six turns', n > 4 and not wrong, wrong)
        page.context.close()
    # The browser puts a page back where it was read. The slide in view counts there too, and the address names no other one: after a reload, after Back, after a turn and more scrolling.
    ready = "document.querySelectorAll('.kk[data-mode] .kk-slide').length > 4"
    state = "[document.querySelector('.kk').dataset.mode, [...document.querySelectorAll('.kk-slide')].findIndex((s) => s.hasAttribute('data-current')), [...document.querySelectorAll('.kk-slide')].findIndex((s) => '#' + s.id === location.hash)]"
    for address in (example, talk):
        for way in ('a reload', 'Back', 'a turn, more scrolling and a reload'):
            page, i = t.open(address), 3
            if way.startswith('a turn'):
                page.evaluate(third, 1)
                page.wait_for_timeout(200)
                turned(page, 2)
            page.evaluate(third, i)
            page.wait_for_timeout(200)
            named = page.evaluate(state)[2]
            if way == 'Back':
                page.goto(f'{t.base}/recipes/README.md')
                page.go_back(wait_until='networkidle')
            else:
                page.reload(wait_until='networkidle')
            page.wait_for_function(ready)
            page.wait_for_timeout(400)
            at, seen = page.evaluate(top, i), []
            for _ in range(6):
                t.turn(page)
                seen.append(page.evaluate(state))
            t.check(f'deck: {address.removeprefix(KITS)} after {way} stands at slide {i + 1} and keeps it through six turns, and the address names it', named == i and abs(at) < 3 and seen == [['present', i, i], ['read', i, i]] * 3, (named, at, seen))
            page.context.close()
    # Between other content: on its side the deck is lower than half of the upright window, and is in view all the same. Who reads something else is left alone, with the address.
    page = t.stand('components/kit/type/type.css', f'{KITS}deck/kit-deck.css')
    page.evaluate(f"import('/{KITS}deck/index.mjs').then((k) => {{ document.querySelector('#beside').style.height = '900px'; document.body.style.paddingInline = 0; window.deck = k.mountDeck(document.querySelector('#h'), k.EXAMPLE_DECK, {{ address: true }}); }})")
    page.wait_for_timeout(300)
    page.evaluate(third, 4)
    page.wait_for_timeout(200)
    seen = []
    for _ in range(3):
        t.turn(page)
        seen.append([page.evaluate(current), page.evaluate("(() => { const r = document.querySelector('.kk').getBoundingClientRect(); return r.top > -2 && r.bottom < innerHeight + 2; })()")])
        t.turn(page)
        seen.append([page.evaluate(current), abs(page.evaluate(top, 4)) < 3])
    t.check('deck: between other content, the slide that is read stays in the window through six turns', seen == [[4, True]] * 6, seen)
    page.evaluate("scrollTo({ top: 0, behavior: 'instant' }); history.replaceState(null, '', '#beside')")
    page.wait_for_timeout(200)
    turned(page, 2)
    t.check('deck: who reads the words above it keeps the place and the address when the phone is turned', page.evaluate('[scrollY, location.hash]') == [0, '#beside'], page.evaluate('[scrollY, location.hash]'))
    page.context.close()
    page = t.browser.new_page(viewport={'width': 1200, 'height': 800})
    page.goto(f'{t.base}/{talk}', wait_until='networkidle')
    page.wait_for_function("document.documentElement.dataset.ready === '1'")
    page.keyboard.press('ArrowRight')
    seen = []
    for width in (500, 1200) * 3:
        page.set_viewport_size({'width': width, 'height': 800})
        page.wait_for_timeout(250)
        seen.append(page.evaluate(current))
    t.check('deck: a window made narrow and wide again three times stays at its slide', seen == [1] * 6, seen)
    page.context.close()

    page = t.open(f'{KITS}deck/examples/deck.html', TABLET, landscape=True)
    index = 'window.deck.player.index'
    if t.need_finger('deck: swipes'):
        t.drag(page, (700, 300), (300, 310))
        t.check('deck: a swipe goes on', page.evaluate(index) == 1, page.evaluate(index))
    page.wait_for_function("document.querySelector('.kk').hasAttribute('data-quiet')")
    was = page.evaluate(index)
    page.wait_for_timeout(300)
    tap(page, '.kk-bar [data-do=next]')
    woke = page.evaluate("getComputedStyle(document.querySelector('.kk-bar')).opacity") != '0', page.evaluate(index)
    t.check('deck: a tap where the bar has faded brings it back and presses nothing', woke == (True, was), (woke, was))
    tap(page, '.kk-bar [data-do=next]')
    t.check('deck: the next tap there goes on', page.evaluate(index) == was + 1, page.evaluate(index))
    page.wait_for_timeout(3200)
    t.check('deck: after a tap on its button the bar fades again', page.evaluate("getComputedStyle(document.querySelector('.kk-bar')).opacity") == '0')
    tap(page, '.kk-bar [data-do=next]')
    page.evaluate("document.querySelector('.kk-bar [data-do=next]').click()")
    t.check('deck: only that one tap is lost, not a click that comes without a finger, as from a screen reader', page.evaluate(index) == was + 2, (was, page.evaluate(index)))
    if t.need_finger('deck: a swipe while the bar has faded'):
        page.evaluate('window.deck.player.go(0)')
        page.wait_for_function("document.querySelector('.kk').hasAttribute('data-quiet')")
        t.drag(page, (700, 300), (300, 310))
        seen = [page.evaluate(index)] + [page.evaluate(f"document.querySelector('.kk-bar [data-do=next]').click() ?? {index}") for _ in range(2)]
        t.check('deck: a swipe while the bar has faded goes on, and no click after it is lost', seen == [1, 2, 3], seen)
    if t.need_finger('deck: enlarged with two fingers'):
        was = page.evaluate(index)
        t.fingers(page, [(480, 350), (540, 350)], [(330, 350), (690, 350)])
        large, left = page.evaluate('[visualViewport.scale, visualViewport.offsetLeft]')
        t.drag(page, (600, 350), (350, 355))
        after = page.evaluate('visualViewport.offsetLeft')
        t.check('deck: enlarged with two fingers, a swipe moves the picture and not on to the next slide', large > 1.5 and after > left + 50 and page.evaluate(index) == was, (large, left, after, was, page.evaluate(index)))
    page.context.close()


def part_site(t: Touch):
    page = t.stand('components/kit/type/type.css', 'components/kit/site/kit-site.css')
    page.evaluate("""async () => { const S = await import('/components/kit/site/index.mjs'); const E = await import('/components/kit/site/enlarge.mjs'); const box = (c) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500"><rect width="800" height="500" fill="${c}"/></svg>`)}`;
      const colours = ['#234', '#456', '#678']; const host = document.querySelector('#h'); host.innerHTML = `<div class="ku"><div class="ku-pictures">${colours.map((c, i) => `<figure><a class="ku-enlarge" href="${box(c)}"><img src="${box(c)}" alt="Quay ${i + 1}" width="800" height="500" style="width:100%;height:auto"></a><figcaption>Quay ${i + 1}</figcaption></figure>`).join('')}</div></div>`; E.enlargePictures(host); }""")
    tap(page, 'a.ku-enlarge')
    shown = lambda: page.evaluate("document.querySelector('.ku-look[open] img')?.alt")  # noqa: E731
    t.check('pictures: a tap enlarges one', shown() == 'Quay 1', shown())
    page.wait_for_timeout(200)
    one = page.evaluate(AUDIT, MAIN)
    t.check('pictures: the three buttons under it are 44 px and free', one['seen'] == 3 and not any(one[k] for k in ('small', 'main', 'listed', 'under')), one)
    if t.need_finger('pictures: swipes'):
        was = page.evaluate('scrollY')
        t.drag(page, (300, 300), (80, 310))
        on = shown()
        t.drag(page, (80, 300), (300, 310))
        t.check('pictures: a swipe goes to the next one, and back', (on, shown()) == ('Quay 2', 'Quay 1'), (on, shown()))
        t.drag(page, (200, 400), (205, 200))
        t.check('pictures: a swipe up changes nothing and the page behind stays', shown() == 'Quay 1' and page.evaluate('scrollY') == was, (shown(), was, page.evaluate('scrollY')))
        t.fingers(page, [(180, 300), (210, 300)], [(100, 300), (290, 300)])
        t.drag(page, (300, 300), (80, 310))
        t.check('pictures: one that is enlarged with two fingers moves under the finger and stays', page.evaluate('visualViewport.scale') > 1.5 and shown() == 'Quay 1', (page.evaluate('visualViewport.scale'), shown()))
    page.context.close()

    page = t.open(f'{KITS}site/examples/site.html')
    page.locator('.ku-questions summary').first.tap()
    page.wait_for_timeout(100)
    t.turn(page)
    t.check('questions: a tap opens one, and it stays open when the phone is turned', page.locator('.ku-questions details[open]').count() == 1)
    page.context.close()


def part_tour(t: Touch):
    page = t.open(f'{KITS}tour/examples/tour.html')
    page.locator('.help').tap()
    page.wait_for_timeout(200)
    page.locator('.kg-button--main').tap()
    page.wait_for_timeout(200)
    if t.need_finger('tour: the page behind stays'):
        was = page.evaluate('scrollY')
        t.drag(page, (30, 300), (30, 100))
        t.drag(page, middle(page, '.kg-card .kg-text'), (200, 100))
        t.check('tour: a swipe does not take the page away from under the step', page.evaluate('scrollY') == was, (was, page.evaluate('scrollY')))
    t.turn(page)
    box, size = page.locator('.kg-card').bounding_box(), page.viewport_size
    lit = page.evaluate("(() => { const r = document.querySelector('#closed').getBoundingClientRect(); return [r.top, r.bottom, innerHeight]; })()")
    t.check('tour: turned, the step is the same and its card stands in the window beside a target that can be seen', page.evaluate('window.tour.index') == 1 and box['y'] >= 0 and box['y'] + box['height'] <= size['height'] and lit[0] < lit[2] - 20 and lit[1] > 20, (page.evaluate('window.tour.index'), box, size, lit))
    page.context.close()


def part_forms(t: Touch):
    page = t.stand('components/kit/type/type.css', 'components/kit/forms/kit-forms.css')
    page.evaluate("""async () => { const F = await import('/components/kit/forms/index.mjs'); window.f = F.mountForm(document.querySelector('#h'), { title: 'Trip', fields: [
      { id: 'boat', type: 'radio', label: 'Boat', required: true, options: [{ value: 'a', label: 'Heron' }, { value: 'b', label: 'Harbour Queen' }] }, { id: 'food', type: 'check', label: 'With food' },
      { id: 'hours', type: 'range', label: 'Hours', min: 0, max: 100, step: 1 }, { id: 'name', type: 'text', label: 'Name', required: true }, { id: 'mail', type: 'email', label: 'E-mail' }] }, { onSubmit: async () => ({}) }); }""")
    # Between the button and its words, and at the far end of the line.
    for what, kind, n in (('radio button', 'radio', 0), ('radio button', 'radio', 1), ('check box', 'checkbox', 0)):
        box = page.locator(f'.kf input[type={kind}]').nth(n).bounding_box()
        page.touchscreen.tap(box['x'] + box['width'] + 5, box['y'] + box['height'] / 2)
        t.check(f'form: a tap between a {what} and its words counts ({n + 1})', page.locator(f'.kf input[type={kind}]').nth(n).is_checked())
    if t.need_finger('form: a slider'):
        slide = page.locator('.kf input[type=range]')
        slide.scroll_into_view_if_needed()
        was = page.evaluate('scrollY')
        x, y = middle(page, '.kf input[type=range]')
        t.drag(page, (x, y), (x + 80, y + 6))
        t.check('form: a slider follows the finger, the page stays', float(slide.input_value()) > 60 and page.evaluate('scrollY') == was, (slide.input_value(), was, page.evaluate('scrollY')))
    page.locator('.kf-send').tap()
    page.wait_for_timeout(200)
    page.locator('.kf-summary a').first.tap()
    page.wait_for_timeout(200)
    t.check('form: a tap in the list of errors leads to the question', page.evaluate("document.activeElement.closest('.kf-field')?.dataset.field") == 'name', page.evaluate("document.activeElement.outerHTML.slice(0, 90)"))
    page.locator('.kf input[type=email]').fill('a@b.example')
    values = "[...document.querySelectorAll('.kf input')].map((e) => (/radio|checkbox/.test(e.type) ? e.checked : e.value)).join()"
    was = page.evaluate(values)
    t.turn(page)
    t.check('form: the answers and the errors stay when the phone is turned', page.evaluate(values) == was and 'a@b.example' in was and page.locator('.kf-summary').is_visible(), (was, page.evaluate(values)))
    page.context.close()


def part_schedule(t: Touch):
    page = t.open(f'{KITS}schedule/examples/schedule.html')
    task = page.locator('button.ks-label')
    if task.count():
        task.nth(2).tap()
        on = task.nth(2).get_attribute('aria-pressed')
        t.turn(page)
        kept = task.nth(2).get_attribute('aria-pressed')
        t.turn(page)
        task.nth(2).tap()
        t.check('schedule: a tap picks a task, it stays picked when the phone is turned, a second tap lets it go', (on, kept, task.nth(2).get_attribute('aria-pressed')) == ('true', 'true', 'false'), (on, kept, task.nth(2).get_attribute('aria-pressed')))
    else:
        t.check('schedule: there is a task to pick', False)
    page.context.close()


def part_recipes(t: Touch):
    page = t.open('recipes/dashboard/index.html')
    page.locator('.filters select').nth(0).select_option('Night Ferry')
    said = "document.querySelector('.said').innerText"
    was = page.evaluate(said)
    tap(page, '.chart svg', 0.6, 0.5)
    shown = page.locator('.chart .kc-tip[data-on]').count()
    t.turn(page)
    t.check('dashboard: a tap on a chart shows its value; the filter stays when the phone is turned', shown == 1 and page.evaluate(said) == was and page.locator('.filters select').nth(0).input_value() == 'Night Ferry', (shown, was, page.evaluate(said)))
    page.context.close()
    page = t.open('recipes/calculator/index.html')
    page.get_by_label('Guests').fill('38')
    was = page.locator('.kf-result').inner_text()
    t.turn(page)
    t.check('calculator: the answers and the price stay when the phone is turned', page.get_by_label('Guests').input_value() == '38' and page.locator('.kf-result').inner_text() == was, was)
    page.context.close()


def part_gallery(t: Touch):
    page = t.open('gallery/fidelity.html')
    page.locator('.live-button', has_text='Open tutorial').tap()
    page.wait_for_timeout(200)
    sheet = page.evaluate("document.elementFromPoint(innerWidth / 2, 80)?.closest('.ctu')?.dataset.layout")
    page.locator('.ctu-btn[data-kind=close]').tap()
    free = page.evaluate("!document.querySelector('.ctu') && scrollY > 0")
    t.check('gallery: a tap opens the tutorial as a sheet over the page, closing it gives the page back at the same place', sheet == 'sheet' and free, (sheet, free))
    page.context.close()


PARTS = {n: globals()[f'part_{n}'] for n in ('targets', 'text', 'charts', 'dashboard', 'overlays', 'map', 'deck', 'site', 'tour', 'forms', 'schedule', 'recipes', 'gallery')}


def main() -> int:
    sys.stdout.reconfigure(encoding='utf-8')
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--only', help=f"parts separated by commas: {', '.join(PARTS)}")
    names = [n for n in (parser.parse_args().only or ','.join(PARTS)).split(',') if n]
    wrong = [n for n in names if n not in PARTS]
    if wrong:
        parser.error(f"--only: unknown {', '.join(wrong)}; use {', '.join(PARTS)}")
    OUT.mkdir(parents=True, exist_ok=True)
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=str(ROOT)))
    Thread(target=server.serve_forever, daemon=True).start()
    results = []
    with sync_playwright() as p:
        browser = p.chromium.launch()
        t = Touch(p, browser, f'http://127.0.0.1:{server.server_port}', results)
        for name in names:
            try:
                PARTS[name](t)
            except Exception as error:  # noqa: BLE001 - the other parts are still told
                t.check(f'{name}: runs to its end', False, str(error)[:400])
        told = {'browser': f'{browser.browser_type.name} {browser.version}', 'devices': [PHONE, TABLET], 'emulated': True, 'checks': results, 'not_run': t.skipped, 'targets_from_24_to_43_px': getattr(t, 'listed', {})}
        browser.close()
    server.shutdown()
    failed = sum(not r['pass'] for r in results)
    (OUT / 'report.json').write_text(json.dumps(told, indent=2), encoding='utf-8')
    print(f"{len(results)} checks, {failed} failure(s), {len(t.skipped)} not run in this browser. Emulated devices, no phone.")
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main())
