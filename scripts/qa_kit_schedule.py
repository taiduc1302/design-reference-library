#!/usr/bin/env python3
"""Browser check of the schedule kit (headless Chromium, no network).

- Example page at 1440, 1000, 700, 390 and 320 px: no overflow, axis labels apart, names not cut, no console error.
- Geometry against the resolved dates: every bar's edges stand where its dates say (0.6 px).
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
        page.keyboard.press('Escape')
        check('Escape clears it', page.evaluate(state) == [0, 0, False], page.evaluate(state))
        small = page.evaluate("[...document.querySelectorAll('button.ks-label')].filter((b) => b.getBoundingClientRect().height < 24).length")
        check('every name is at least 24 px high to press', small == 0, small)
        tree = page.locator('#json').aria_snapshot()
        check('screen readers get heading, groups and nine tasks with words', len(re.findall(r'- listitem', tree)) == 9 + 5 and 'heading "Marine works"' in tree and 'after Dredging' in tree, tree[:600])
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
    sys.exit(1 if failed or len(results) < 32 else 0)


if __name__ == '__main__':
    main()
