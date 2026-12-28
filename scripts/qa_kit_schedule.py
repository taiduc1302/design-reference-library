#!/usr/bin/env python3
"""Browser check of the schedule kit (headless Chromium, no network).

- Example page at 1440, 1000, 700, 390 and 320 px: no overflow, axis labels apart, names not cut, no console error.
- Geometry against the resolved dates: every bar's edges stand where its dates say (0.6 px); axis labels, grid, today line,
  shaded days, baselines and progress as well, on a page from left to right and from right to left.
- Links: each one is an unbroken line from the end of its first bar to the start of the next, and enters it from outside.
- Picking a task by pointer and keyboard, Escape, update that keeps the pick, destroy.
- Text contrast in light and dark, forced colours, print, and the string render without a script.

Usage: python scripts/qa_kit_schedule.py     (report and pictures: .qa-output/kit-schedule/)
"""
import json
import re
import subprocess
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / '.qa-output' / 'kit-schedule'
PAGE = 'components/kit/schedule/examples/schedule.html'
LAYOUT = """() => { const w = document.documentElement.clientWidth; const out = [];
  if (document.documentElement.scrollWidth > w) out.push(`page ${document.documentElement.scrollWidth} of ${w}`);
  for (const ks of document.querySelectorAll('.ks')) { const k = ks.getBoundingClientRect();
    for (const e of ks.querySelectorAll('*')) { const r = e.getBoundingClientRect(); if (r.width > 1 && (r.left < k.left - 0.5 || r.right > k.right + 0.5)) out.push(`${e.className} ${Math.round(r.left)}..${Math.round(r.right)}`); }
    for (const e of ks.querySelectorAll('.ks-label, .ks-detail, .ks-group__name, .ks-title')) if (e.scrollWidth > e.clientWidth + 1) out.push(`cut: ${e.textContent.slice(0, 30)}`);
    const axes = [...ks.querySelectorAll('.ks-axis:not(.ks-axis--today)')].filter((a) => a.getClientRects().length);
    if (axes.length !== 1) out.push(`${axes.length} axes shown`);
    const labels = [...axes[0].querySelectorAll('span')].map((s) => s.getBoundingClientRect());
    if (labels.length < 2) out.push('fewer than two axis labels');
    labels.forEach((r, i) => { if (i && r.left < labels[i - 1].right + 2) out.push(`axis labels ${i - 1} and ${i} meet`); }); }
  return out.slice(0, 6); }"""
BARS = """() => [window.first, window.second].flatMap((h, k) => { const root = document.querySelectorAll('.ks')[k]; const day = (s) => Date.parse(s) / 864e5; const t = h.schedule.tasks;
  const lo = Math.min(...t.flatMap((x) => [x.start, x.baseline?.start ?? x.start]).map(day)); const hi = Math.max(...t.flatMap((x) => [x.end, x.baseline?.end ?? x.end]).map(day)) + 1;
  return t.flatMap((x) => { const row = [...root.querySelectorAll('.ks-row')].find((r) => r.dataset.task === x.id); const track = row.querySelector('.ks-track').getBoundingClientRect(); const at = (n) => track.left + (n - lo) / (hi - lo) * track.width;
    const b = row.querySelector('.ks-bar, .ks-diamond').getBoundingClientRect();
    const off = x.milestone ? Math.abs((b.left + b.right) / 2 - at(day(x.end) + 0.5)) : Math.max(Math.abs(b.left - at(day(x.start))), Math.abs(b.right - at(day(x.end) + 1)));
    return off > 0.6 ? [`${x.name}: ${off.toFixed(2)} px off`] : []; }); })"""
# Measured against the plot of a row, with month names and weekdays of its own instead of those of the kit.
SCALE = """() => [window.first, window.second].flatMap((h, k) => { const root = document.querySelectorAll('.ks')[k]; const day = (s) => Date.parse(s) / 864e5; const p = h.schedule; const t = p.tasks; const out = []; const box = (e) => e.getBoundingClientRect();
  const lo = Math.min(...t.flatMap((x) => [x.start, x.baseline?.start ?? x.start]).map(day)); const hi = Math.max(...t.flatMap((x) => [x.end, x.baseline?.end ?? x.end]).map(day)) + 1;
  const plot = box(root.querySelector('.ks-row .ks-track')); const px = plot.width / (hi - lo); const at = (n) => plot.left + (n - lo) * px; const near = (what, a, b) => { if (!(Math.abs(a - b) <= 0.7)) out.push(`${what}: ${(a - b).toFixed(1)} px off`); };
  const seen = (q) => [...root.querySelectorAll(q)].filter((e) => e.getClientRects().length); const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'];
  const lines = seen('.ks-grid:not([hidden]) i').map((e) => box(e).left); let shown = 0;
  for (const s of seen('.ks-axis:not(.ks-axis--today) span')) { shown += 1; const n = Math.round((box(s).left - plot.left) / px + lo); near(`label ${s.textContent}`, box(s).left, at(n)); const d = new Date(n * 864e5); const m = M[d.getUTCMonth()];
    if (![`${d.getUTCDate()} ${m}`, ...(d.getUTCDate() === 1 ? [m, `${m} ${d.getUTCFullYear()}`] : [])].includes(s.textContent)) out.push(`label ${s.textContent} stands at ${d.toISOString().slice(0, 10)}`); if (!lines.some((x) => Math.abs(x - box(s).left) < 0.7)) out.push(`no grid line at ${s.textContent}`); }
  if (!shown) out.push('no axis label'); const today = root.querySelector('.ks-today'); if (Boolean(today) !== Boolean(p.today)) out.push('today line'); if (today) near('today', (box(today).left + box(today).right) / 2, at(day(p.today) + 0.5));
  if (p.today && !root.querySelector('.ks-axis--today').textContent.endsWith(`${Number(p.today.slice(8))} ${M[Number(p.today.slice(5, 7)) - 1]}`)) out.push('label of today');
  const off = []; for (let n = lo; n < hi; n += 1) if ([0, 6].includes(new Date(n * 864e5).getUTCDay()) || p.calendar.holidays.includes(new Date(n * 864e5).toISOString().slice(0, 10))) { if (off.at(-1)?.[1] === n) off.at(-1)[1] = n + 1; else off.push([n, n + 1]); }
  const shade = seen('.ks-off').map(box); if (shade.length !== off.length) out.push(`${shade.length} shaded parts of ${off.length}`); else shade.forEach((r, i) => { near('shaded from', r.left, at(off[i][0])); near('shaded to', r.right, at(off[i][1])); });
  for (const x of t) { const row = [...root.querySelectorAll('.ks-row')].find((r) => r.dataset.task === x.id); const base = row.querySelector('.ks-base'); if (Boolean(base) !== Boolean(x.baseline)) out.push(`baseline of ${x.name}`); if (base) { near(`baseline of ${x.name}`, box(base).left, at(day(x.baseline.start))); near(`baseline of ${x.name}`, box(base).right, at(day(x.baseline.end) + 1)); }
    const bar = row.querySelector('.ks-bar'); if (!bar) continue; const f = bar.querySelector('.ks-fill'); const [b, g] = [box(bar), f && box(f)]; if (g) near(`progress of ${x.name} from the left`, g.left, b.left + 1); near(`progress of ${x.name}`, g ? g.width : 0, (x.done ?? 0) * (b.width - 2)); }
  return out; }).slice(0, 6)"""
# The words of one text and one line must stand from left to right, as English reads; the texts of one task and their dots from right to left.
ORDER = """() => { const out = []; const rects = (n, a, b) => { const r = document.createRange(); r.setStart(n, a); r.setEnd(n, b); return r.getClientRects()[0]; };
  for (const e of document.querySelectorAll('.ks-title, .ks-range, .ks-desc, .ks-axis span, .ks-label, .ks-group__name, .ks-detail')) { if (!e.getClientRects().length) continue; const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) { let last = null; for (const m of n.data.matchAll(/[\\p{L}\\p{N}]+|[.%,–]/gu)) { const r = rects(n, m.index, m.index + m[0].length); if (last && Math.abs(r.top - last.top) < 3 && r.left < last.right - 1) { out.push(n.data); break; } last = r; } } }
  for (const e of document.querySelectorAll('.ks-detail')) { const parts = [...e.children].filter((s) => s.getBoundingClientRect().width > 2); parts.forEach((s, i) => { if (!i) return; const [a, b] = [parts[i - 1], s].map((q) => (q.firstElementChild ?? q).getClientRects()); const [x, y] = [a[a.length - 1], b[0]]; if (Math.abs(x.top - y.top) < 3 && y.right > x.left - 4) out.push(`"${s.textContent}" is not to the left of "${parts[i - 1].textContent}"`); }); }
  return [...new Set(out)].slice(0, 6); }"""
LINKS = """() => { const out = []; let n = 0; const box = (e) => e.getBoundingClientRect();
  for (const root of document.querySelectorAll('.ks')) { const pairs = new Map();
    for (const l of root.querySelectorAll('.ks-link')) { const key = l.dataset.from + '>' + l.dataset.to; pairs.set(key, [...(pairs.get(key) ?? []), l]); }
    const bar = (id) => box([...root.querySelectorAll('.ks-row')].find((r) => r.dataset.task === id).querySelector('.ks-bar, .ks-diamond'));
    for (const [key, parts] of pairs) { n += 1; const [from, to] = key.split('>').map(bar);
      const vertical = parts.filter((p) => !p.classList.contains('ks-link--out')).map(box).sort((a, b) => a.top - b.top);
      vertical.forEach((r, i) => { if (Math.abs(r.left - vertical[0].left) > 0.6) out.push(`${key} is not one straight line`); if (i && r.top > vertical[i - 1].bottom + 0.6) out.push(`${key} has a gap of ${(r.top - vertical[i - 1].bottom).toFixed(1)}`); });
      const x = vertical[0].left; const down = to.top > from.top; const end = down ? vertical[vertical.length - 1].bottom : vertical[0].top;
      if (x < to.left - 1 || x > to.right + 1) out.push(`${key} misses its bar: ${x.toFixed(1)} against ${to.left.toFixed(1)}..${to.right.toFixed(1)}`);
      const space = down ? to.top - end : end - to.bottom; if (space < -1.5 || space > 3) out.push(`${key} stops ${space.toFixed(1)} px from its bar`);
      const begin = down ? vertical[0].top : vertical[vertical.length - 1].bottom; if (Math.abs(begin - (from.top + from.bottom) / 2) > 1.6) out.push(`${key} does not start at its bar`); } }
  return [n, out.slice(0, 6)]; }"""
LARGE_AXIS = """() => { const out = []; for (const a of document.querySelectorAll('.ks-axis')) { if (!a.getClientRects().length) continue; const row = a.getBoundingClientRect(); let end = -1e9;
  for (const s of a.children) { const b = s.getBoundingClientRect(), r = document.createRange(); r.setStart(s.firstChild, 0); r.setEnd(s.firstChild, a.matches('.ks-axis--today') ? s.textContent.length : /^\\S+/.exec(s.textContent)[0].length); const w = r.getBoundingClientRect();
    if (w.top < row.top - 1 || w.bottom > row.bottom + 1) out.push(`"${s.textContent}" is ${Math.round(w.height)} px high in a row of ${Math.round(row.height)}`); if (w.right > b.right + 1) out.push(`"${s.textContent}" is cut in its first word`);
    if (b.left < end - 1) out.push(`"${s.textContent}" lies ${Math.round(end - b.left)} px under the label before it`); end = b.right; } } return out; }"""
CUT = """async ([locales, lengths, starts]) => { const cut = []; let seen = 0;
  for (const locale of locales) for (const days of lengths) for (const start of starts) { window.first.update({ title: 'Berth', tasks: [{ name: 'A', start, days }] }, { locale });
    for (const s of document.querySelectorAll('#json .ks-axis:not(.ks-axis--today) span')) { if (!s.getClientRects().length) continue; seen += 1; const b = s.getBoundingClientRect(), r = document.createRange(); r.selectNodeContents(s);
      if ([...r.getClientRects()].some((w) => w.right > b.right + 0.5 || w.left < b.left - 0.5 || (w.top + w.bottom) / 2 > b.bottom || (w.top + w.bottom) / 2 < b.top)) cut.push(`${locale} ${start} ${days} days "${s.textContent}"`); } }
  return [cut, seen]; }"""
# What can be read of a label, letter by letter: with larger letters "Mar 15" may lose its month, never its day.
LOST = """async (locales) => { const lost = []; let seen = 0;
  for (const locale of locales) for (const days of [3, 5, 8, 12, 20]) { window.first.update({ title: 'Berth', tasks: [{ name: 'A', start: '2027-05-20', days }] }, { locale });
    for (const s of document.querySelectorAll('#json .ks-axis:not(.ks-axis--today) span')) { if (!s.getClientRects().length) continue; seen += 1; const b = s.getBoundingClientRect(), walk = document.createTreeWalker(s, NodeFilter.SHOW_TEXT); let read = '';
      while (walk.nextNode()) for (let i = 0; i < walk.currentNode.length; i += 1) { const r = document.createRange(); r.setStart(walk.currentNode, i); r.setEnd(walk.currentNode, i + 1); const w = r.getBoundingClientRect(), y = (w.top + w.bottom) / 2; if (w.right <= b.right + 1 && y > b.top && y < b.bottom) read += walk.currentNode.data[i]; }
      const day = (locale === 'en-GB' ? /^\\d+/ : /\\d+(?=\\D*$)/).exec(s.textContent)[0]; if (!(read.match(/\\d+/g) ?? []).includes(day)) lost.push(`${locale} ${days} days "${s.textContent}" reads "${read}"`); } }
  return [lost, seen]; }"""
CONTRAST = """() => { const rgb = (c) => c.match(/[\\d.]+/g).map(Number); const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => { const [x, y] = [lum(rgb(a)), lum(rgb(b))].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); }; const out = [];
  for (const ks of document.querySelectorAll('.ks')) { const s = getComputedStyle(ks); const off = document.createElement('i'); off.style.color = 'var(--ks-off)'; ks.append(off); const shade = getComputedStyle(off).color; off.remove();
    for (const e of ks.querySelectorAll('.ks-title, .ks-range, .ks-desc, .ks-legend li, .ks-axis span, .ks-label, .ks-detail > span, .ks-group__name')) for (const back of [s.backgroundColor, shade]) { const c = ratio(getComputedStyle(e).color, back); if (c < 4.5) out.push(`${e.className} ${c.toFixed(2)}`); }
    for (const e of ks.querySelectorAll('.ks-bar')) { const c = ratio(getComputedStyle(e).borderTopColor, s.backgroundColor); if (c < 3) out.push(`bar edge ${c.toFixed(2)}`); } }
  return [...new Set(out)].slice(0, 6); }"""


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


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

        def open_page(width, query='', **options):
            page = browser.new_page(viewport={'width': width, 'height': 900}, **options)
            page.trouble = []
            page.on('console', lambda m: page.trouble.append(m.text) if m.type == 'error' and 'favicon' not in (m.location or {}).get('url', '') else None)
            page.on('pageerror', lambda e: page.trouble.append(str(e)))
            page.on('request', lambda r: page.trouble.append(f'request {r.url}') if not r.url.startswith((base, 'data:', 'blob:')) else None)
            page.goto(f'{base}/{PAGE}{query}', wait_until='networkidle')
            page.wait_for_function("document.documentElement.dataset.ready === '1'", timeout=5000)
            page.evaluate('document.fonts.ready')
            return page

        for width in (1440, 1000, 700, 390, 320):
            page = open_page(width)
            layout = page.evaluate(LAYOUT)
            check(f'{width}: nothing overflows, is cut or meets', not layout, layout)
            bars = page.evaluate(BARS)
            check(f'{width}: bars stand at their dates', not bars, bars)
            scale = page.evaluate(SCALE)
            check(f'{width}: axis, grid, today, shaded days, baselines and progress are right', not scale, scale)
            shown = page.evaluate("[...document.querySelectorAll('.ks-link')].filter((l) => l.getClientRects().length).length")
            if width >= 1000:
                count, wrong = page.evaluate(LINKS)
                check(f'{width}: links are unbroken and enter their bars', count == 15 and not wrong, (count, wrong))
            else:
                words = page.evaluate("[...document.querySelectorAll('.ks-after')].filter((e) => e.getBoundingClientRect().width > 10).length")
                check(f'{width}: links are words, not lines', shown == 0 and words == 12, (shown, words))
            check(f'{width}: no errors, no other origin', not page.trouble, page.trouble[:3])
            page.screenshot(path=str(OUT / f'schedule-{width}.png'), full_page=True)
            page.close()

        for width in (1440, 390):
            page = open_page(width)
            page.evaluate("document.documentElement.dir = 'rtl'")
            wrong = page.evaluate(BARS) + page.evaluate(SCALE) + page.evaluate(LAYOUT)
            check(f'{width}, right to left: the axis and the bars show the same dates', not wrong, wrong)
            order = page.evaluate(ORDER)
            check(f'{width}, right to left: dates and words keep their own order', not order, order)
            page.screenshot(path=str(OUT / f'rtl-{width}.png'), full_page=True)
            page.close()

        page = open_page(390)
        # The text size a reader sets doubles letters and lines, and no other measure of the page.
        page.add_style_tag(content='.ks .ks-axis { font-size: 1.5rem !important; line-height: 2.75rem !important; }')
        wrong = page.evaluate(LARGE_AXIS)
        check('390, letters twice as large: a label of the axis stands whole in its row up to its first word and ends before the next one', not wrong, wrong[:5])
        lost, seen = page.evaluate(LOST, ['en-GB', 'en-US', 'ja', 'ko', 'hu'])
        check(f'390, letters twice as large: of {seen} labels of days in five languages each shows its day', seen > 40 and not lost, (len(lost), lost[:5]))
        page.screenshot(path=str(OUT / 'large-390.png'))
        page.close()

        page = open_page(390)
        bare = page.evaluate("""() => import('/components/kit/schedule/index.mjs').then((m) => { const out = []; for (let d = 1; d <= 7; d += 1) for (let days = 1; days <= 8; days += 1) { window.first.update({ title: 'Short', tasks: [{ name: 'A', start: `2027-03-0${d}`, days }] });
          const l = [...document.querySelectorAll('#json .ks-axis span')].filter((s) => s.getClientRects().length).map((s) => s.getBoundingClientRect()); if (!l.length || l.some((r, i) => i && r.left < l[i - 1].right + 2)) out.push([d, days, l.length]); } return out; })""")
        check('short plans at 390: always a date on the axis, never two on each other', not bare, bare)
        page.close()

        # A label is read whole or not at all, in every language: letters of East Asia, Tamil and Malayalam are nearly twice as wide, and "5月20" is no date.
        for width in (320, 360, 390, 700, 1440):
            page = open_page(width)
            cut, seen = page.evaluate(CUT, [['en-GB', 'de', 'ja', 'zh', 'ko', 'ar', 'ru', 'ta', 'ml'], [5, 8, 12, 20, 45, 90, 150, 300, 420, 2000], ['2027-05-20', '2027-03-01', '2027-12-28', '2028-02-27']])
            check(f'{width}: the axis cuts no label in nine languages, {seen} labels of 360 plans', seen > 400 and not cut, (len(cut), cut[:5]))
            page.close()

        page = open_page(1440)
        state = """() => [document.querySelectorAll('#json .ks-row[data-near]').length, document.querySelectorAll("#json button[aria-pressed='true']").length, document.querySelector('#json .ks').hasAttribute('data-picked')]"""
        page.get_by_role('button', name='Concrete cap').click()
        check('pick by pointer marks the task, one before and two after', page.evaluate(state) == [4, 1, True], page.evaluate(state))
        near = page.evaluate("[...document.querySelectorAll('#json .ks-link[data-near]')].every((l) => [l.dataset.from, l.dataset.to].includes('cap'))")
        check('only its own links are marked', near)
        page.screenshot(path=str(OUT / 'picked.png'), full_page=True)
        page.evaluate("import('/components/kit/schedule/index.mjs').then((m) => window.first.update(m.EXAMPLE_SCHEDULE))")
        page.wait_for_function("document.querySelectorAll('#json .ks-row').length === 9")
        check('update keeps the pick', page.evaluate(state) == [4, 1, True], page.evaluate(state))
        page.get_by_role('button', name='Dredging').focus()
        page.keyboard.press('Enter')
        check('pick by keyboard', page.evaluate(state) == [3, 1, True], page.evaluate(state))
        page.evaluate("import('/components/kit/schedule/index.mjs').then((m) => { window.first.update(m.EXAMPLE_SCHEDULE); window.done = true; })")
        page.wait_for_function('window.done === true')
        check('update keeps the keyboard focus', page.evaluate('document.activeElement.textContent') == 'Dredging', page.evaluate('document.activeElement.outerHTML.slice(0, 80)'))
        page.keyboard.press('Escape')
        check('Escape clears it', page.evaluate(state) == [0, 0, False], page.evaluate(state))
        small = page.evaluate("[...document.querySelectorAll('button.ks-label')].filter((b) => b.getBoundingClientRect().height < 24).length")
        check('every name is at least 24 px high to press', small == 0, small)
        tree = page.locator('#json').aria_snapshot()
        check('screen readers get heading, groups and nine tasks with words', len(re.findall(r'- listitem', tree)) == 9 + 5 and 'heading "Marine works"' in tree and 'after Dredging' in tree, tree[:600])
        check('screen readers hear the date of today', 'Today, 17 Mar 2027' in tree, tree[:600])
        page.evaluate("window.t = (n) => ({ title: 'T', tasks: n.map((name) => ({ name, start: '2027-03-01', days: 1 })) }); void window.first.update(window.t(['Alpha', 'Beta']))")
        page.get_by_role('button', name='Beta').click()
        page.evaluate("void window.first.update(window.t(['New first', 'Alpha', 'Beta']))")
        marked = page.evaluate("[...document.querySelectorAll('#json button[aria-pressed=true]')].map((b) => b.textContent)")
        check('update keeps the mark on a task without an id', marked == ['Beta'], marked)
        page.evaluate('window.first.destroy()')
        check('destroy empties the target', page.evaluate("document.querySelector('#json').childNodes.length") == 0)
        page.close()

        for query in ('', '?theme=dark'):
            page = open_page(1440, query)
            low = page.evaluate(CONTRAST)
            check(f'contrast {query or "light"}: text 4.5, bar edges 3', not low, low)
            if query:
                page.screenshot(path=str(OUT / 'dark.png'), full_page=True)
            page.close()

        page = open_page(1440, forced_colors='active')
        seen = page.evaluate("(() => { const s = (q) => getComputedStyle(document.querySelector(q)); return [s('.ks-fill').backgroundColor !== s('.ks').backgroundColor, s('.ks-bar.ks-critical').borderTopStyle, s('.ks-bar:not(.ks-critical)').borderTopStyle]; })()")
        check('forced colours: progress is visible and critical bars differ by their edge', seen == [True, 'double', 'solid'], seen)
        page.screenshot(path=str(OUT / 'forced-colours.png'), full_page=True)
        page.emulate_media(media='print', forced_colors='none')
        check('print keeps the colours of the bars', page.evaluate("getComputedStyle(document.querySelector('.ks-bar')).printColorAdjust") == 'exact')
        page.close()

        page = browser.new_page(viewport={'width': 1000, 'height': 700}, java_script_enabled=False)
        html = subprocess.run(['node', '--input-type=module', '-e', "import { renderSchedule, EXAMPLE_SCHEDULE } from './components/kit/schedule/index.mjs'; process.stdout.write(renderSchedule(EXAMPLE_SCHEDULE));"], cwd=ROOT, capture_output=True, encoding='utf-8', check=True).stdout
        page.set_content(f'<link rel="stylesheet" href="{base}/components/kit/schedule/kit-schedule.css">{html}', wait_until='networkidle')
        check('string render: drawn without a script, names are not buttons', page.locator('.ks-bar').count() == 8 and page.locator('button').count() == 0 and page.locator('.ks-bar').first.bounding_box()['width'] > 20)
        version = browser.version
        browser.close()
    server.shutdown()
    failed = sum(not r['pass'] for r in results)
    (OUT / 'report.json').write_text(json.dumps({'chromium': version, 'checks': results}, indent=2), encoding='utf-8')
    print(f'{len(results)} checks, {failed} failure(s)')
    sys.exit(1 if failed or len(results) < 46 else 0)


if __name__ == '__main__':
    main()
