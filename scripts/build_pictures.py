#!/usr/bin/env python3
"""Save parts of a page as PNG files: a picture for a link preview, for a post, for a slide of another program.

Usage:
    python scripts/start_page.py --recipe pictures --out ../my-pictures      # three sizes of one message to start from
    python scripts/build_pictures.py ../my-pictures --out ../my-pictures/png
    python scripts/build_pictures.py ../my-page --page report.html --out png --scale 2

Every element with data-picture="name" becomes <out>/name.png in its own size (times --scale). The folder is served on this computer only;
requests to other addresses are refused. The command fails when a picture is missing, text runs out of its picture, or a file is not found.

Requires the Python Playwright package with its Chromium.
"""
import argparse
import re
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

# What a reader would not see: content wider or higher than its picture, or text cut off by a parent inside it.
CUT = """(box) => { const r = box.getBoundingClientRect(); const out = []; if (box.scrollWidth > box.clientWidth + 1 || box.scrollHeight > box.clientHeight + 1) out.push('its content is ' + Math.max(box.scrollWidth - box.clientWidth, 0) + ' px too wide and ' + Math.max(box.scrollHeight - box.clientHeight, 0) + ' px too high');
  const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT); while (walk.nextNode()) { const t = walk.currentNode; if (!t.data.trim() || t.parentElement.closest('style, script, .kc-sr, [hidden]')) continue; const range = document.createRange(); range.selectNodeContents(t); const q = range.getBoundingClientRect(); if (q.width > 1 && (q.left < r.left - 1 || q.right > r.right + 1 || q.top < r.top - 1 || q.bottom > r.bottom + 1)) out.push('"' + t.data.trim().slice(0, 40) + '" runs out of it'); }
  return out; }"""


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('folder', type=Path, help='folder of the page')
    parser.add_argument('--page', default='index.html')
    parser.add_argument('--out', type=Path, required=True, help='folder for the PNG files')
    parser.add_argument('--scale', type=float, default=1, help='1 to 4; 2 gives twice as many pixels')
    args = parser.parse_args()
    if not (args.folder / args.page).is_file():
        parser.error(f'{args.folder / args.page} is not there')
    if not 1 <= args.scale <= 4:
        parser.error('--scale must be from 1 to 4')
    from playwright.sync_api import sync_playwright
    problems, made = [], []
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=str(args.folder.resolve())))
    Thread(target=server.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}'
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={'width': 1600, 'height': 1000}, device_scale_factor=args.scale, reduced_motion='reduce')
        page.on('pageerror', lambda e: problems.append(f'script error: {e}'))
        page.on('response', lambda r: problems.append(f'{r.url} answered {r.status}') if r.status >= 400 and 'favicon' not in r.url else None)

        def only_here(route):
            if route.request.url.startswith((base + '/', 'data:', 'blob:')):
                return route.continue_()
            problems.append(f'refused: {route.request.url} is not in the folder')
            return route.abort()
        page.route('**/*', only_here)
        page.goto(f'{base}/{args.page}', wait_until='networkidle')
        page.evaluate('Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode().catch(() => {}))]).then(() => {})')
        found = page.locator('[data-picture]')
        for i in range(found.count()):
            box = found.nth(i)
            name = box.get_attribute('data-picture') or ''
            if not re.fullmatch(r'[\w-]+', name) or name.lower() in (m[0].lower() for m in made):
                problems.append(f'data-picture="{name}" must be a name of its own, of letters, digits, - and _')
                continue
            problems.extend(f'{name}: {what}' for what in box.evaluate(CUT))
            file = args.out / f'{name}.png'
            box.screenshot(path=str(file), animations='disabled')
            size = box.evaluate('(e) => { const r = e.getBoundingClientRect(); return [r.width, r.height]; }')
            made.append((name, file, [round(v * args.scale) for v in size]))
        browser.close()
    server.shutdown()
    for _, file, (w, h) in made:
        print(f'wrote {file}: {w} x {h} px, {file.stat().st_size // 1024} KB')
    if not made:
        problems.append('no element with data-picture="name" on the page')
    for problem in dict.fromkeys(problems):
        print(f'PROBLEM: {problem}', file=sys.stderr)
    return 1 if problems else 0


if __name__ == '__main__':
    sys.exit(main())
