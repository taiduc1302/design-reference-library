#!/usr/bin/env python3
"""What looks different since a commit: draws the same pages of that commit and of the working tree in the same Chromium and compares them
pixel by pixel. Every example of every item of the workbench, the recipes and the main pages, at 1440 and 390 px, light and dark where there are both.

    python scripts/visual_regression.py HEAD                          # before a commit: what do my changes change?
    python scripts/visual_regression.py main --only kit-forms,recipes  # items, recipes, pages, or their names
    python scripts/visual_regression.py --prove                       # finds one shade and one pixel, and nothing in a commit beside itself

There is no tolerance: one pixel that differs by one shade counts. The browser draws some pages in two ways, so a page that differs is drawn
again, up to three times on each side, and it is the same as soon as one picture of each side agrees. A place that also changes from one
drawing of the same state to the next says nothing and is left out; a page that differs only there is drawn up to six times and then listed
as unsteady. A page that differs by a few pixels of one or two shades is drawn up to six times too: the browser rounds a corner now and then
in another way.
Prints a short list and writes .qa-output/visual/report.html with before, after and difference. No picture belongs in the repository.
A look at what changed, no verdict: whether a change is meant is for you to say. No network, no service, nothing is installed.
Ends with 0 when nothing looks different, 1 when something does or was not drawn, 2 when the call was wrong or named nothing to compare.
"""
from __future__ import annotations

import argparse
import base64
import html
import io
import json
import queue
import re
import subprocess
import sys
import tarfile
import tempfile
import threading
import time
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / '.qa-output' / 'visual'
WIDTHS = (1440, 390)
DRAWS, MOST_DRAWS = 3, 6
TALLEST = 40000  # px of a page in one picture; a longer page is compared in several
WITH_PICTURES = 150  # changes that the report shows; the others it lists

# Two changes that a reader would hardly see: what is done to a file, and the item that must be named for it.
PROOF = {
    'one shade of one colour': ('components/kit/forms/kit-forms.css', '\n.kf label, .kf legend { color: #1F2329; }\n', '\n.kf label, .kf legend { color: #1F232A; }\n', 'kit-forms'),
    'one small mark one pixel to the right': ('components/kit/schedule/kit-schedule.css', '\n.ks .ks-diamond { translate: 0; }\n', '\n.ks .ks-diamond { translate: 1px; }\n', 'kit-schedule'),
}
UNTOUCHED = 'kit-diagram'

# ---------------------------------------------------------------- in the page
# The frame of the workbench, opened as a page of its own: it then takes messages from itself. The examples are those that this state lists.
ITEM_JS = """async (id) => {
  const model = await import('/gallery/workbench-model.mjs'); const item = (await (await fetch('/catalog/library-index.json')).json()).items.find((i) => i.id === id);
  const files = model.filesOf(item); const [mod, fixtures] = await Promise.all([import(`/${files.entry}`), import(`/${files.fixtures}`)]); const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const views = window.__views = {};
  for (const e of model.examplesOf(item, fixtures, mod)) {
    const light = [e.input, e.options]; views[`${e.id} light`] = [e, ...light];
    // Dark where the item takes a theme, among the options or in the data. Ids that count up are no difference.
    const drawn = (a) => { try { return String(mod[e.render](...(a[1] === undefined ? [a[0]] : a))).replace(/\\d+/g, ''); } catch { return null; } }; const as = drawn(light);
    for (const dark of [[e.input, { ...e.options, theme: 'dark' }], ...(plain(e.input) ? [[{ ...e.input, theme: 'dark' }, e.options]] : [])]) { const now = drawn(dark); if (now !== null && now !== as) { views[`${e.id} dark`] = [e, ...dark]; break; } }
  }
  return Object.keys(views); }"""
DRAW_JS = """([name, turn]) => new Promise((ok) => {
  const [e, input, options] = window.__views[name];
  const heard = (event) => { if (event.data?.turn !== turn || event.data.from !== 'workbench-frame') return; removeEventListener('message', heard); ok(event.data.ok ? '' : event.data.error); };
  addEventListener('message', heard); scrollTo(0, 0);
  postMessage({ to: 'workbench-frame', turn, render: e.render, mount: e.mount, before: e.before, input: JSON.parse(JSON.stringify(input)), options, still: true }, location.origin); })"""
# Fonts, pictures and movement at rest, and the page the same in three looks, one after the other.
STILL_JS = """async () => {
  for (const e of document.querySelectorAll('[loading=lazy]')) e.loading = 'eager';
  const nap = (ms) => new Promise((ok) => setTimeout(ok, ms)); const end = performance.now() + 8000; let last = ''; let same = 0;
  while (performance.now() < end && same < 2) {
    await document.fonts.ready; await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
    const moving = document.getAnimations().some((a) => a.playState === 'running' && a.effect?.getComputedTiming().endTime !== Infinity) || [...document.images].some((i) => !i.complete) || document.querySelector('[aria-busy=true]');
    const now = `${document.documentElement.scrollHeight} ${document.documentElement.outerHTML}`; same = !moving && now === last ? same + 1 : 0; last = now; await nap(30);
  }
  return Math.max(document.documentElement.scrollHeight, innerHeight); }"""


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def handle(self):
        try:
            super().handle()
        except ConnectionError:
            pass  # a page was left while a file was on its way


class Server(ThreadingHTTPServer):
    request_queue_size = 128  # with the usual five a busy computer refuses connections that it only had to answer later


def serve(folder: Path) -> str:
    server = Server(('127.0.0.1', 0), partial(Quiet, directory=str(folder)))
    server.daemon_threads = True
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return f'http://127.0.0.1:{server.server_port}'


# ---------------------------------------------------------------- the two states
def git(*args: str) -> subprocess.CompletedProcess:
    return subprocess.run(['git', *args], cwd=ROOT, capture_output=True)


def export(commit: str, folder: Path) -> None:
    """The files of a commit, without a worktree that somebody would have to remove."""
    done = git('archive', '--format=tar', commit)
    if done.returncode:
        raise SystemExit(done.stderr.decode('utf-8', 'replace'))
    with tarfile.open(fileobj=io.BytesIO(done.stdout)) as tar:
        tar.extractall(folder, filter='data')


def jobs_of(files: set[str], read) -> dict[str, tuple[str, str]]:
    """What a state has to show: name -> (kind, address). `files` are its paths, `read` gives the text of one. A state older than the workbench has no items here."""
    jobs = {}
    if 'gallery/workbench-frame.html' in files:
        items = json.loads(read('catalog/library-index.json'))['items']
        jobs |= {i['id']: ('item', i['id']) for i in items if (i.get('primary') or {}).get('render') and i['primary'].get('fixture')}
    jobs |= {f"recipe {f.split('/')[1]}": ('recipe', f) for f in sorted(files) if re.fullmatch(r'recipes/[^/]+/index\.html', f)}
    page = re.compile(r'gallery/(?!workbench-frame)[^/]+\.html|components/demo/index\.html|components/kit/[^/]+/examples/[^/]+\.html')
    return jobs | {f'page {f}': ('page', f) for f in sorted(files) if page.fullmatch(f)}


def in_folder(folder: Path) -> dict[str, tuple[str, str]]:
    files = {p.relative_to(folder).as_posix() for part in ('gallery', 'recipes', 'components') for p in (folder / part).rglob('*.html')}
    return jobs_of(files, lambda f: (folder / f).read_text(encoding='utf-8'))


def in_commit(commit: str) -> dict[str, tuple[str, str]]:
    files = set(git('ls-tree', '-r', '-z', '--name-only', commit).stdout.decode('utf-8').split('\0'))
    return jobs_of(files, lambda f: git('show', f'{commit}:{f}').stdout.decode('utf-8'))


def chosen(names: list[str], only: str | None) -> list[str]:
    """`only` holds names, parts of the names of recipes and pages, or "items", "recipes", "pages"."""
    if only is None:
        return names
    if not only.replace(',', ' ').strip():
        print('--only names nothing', file=sys.stderr)
        raise SystemExit(2)
    kinds = {'items': lambda n: ' ' not in n, 'recipes': lambda n: n.startswith('recipe '), 'pages': lambda n: n.startswith('page ')}
    out = []
    for word in (w.strip() for w in only.split(',') if w.strip()):
        fits = kinds.get(word) or (lambda n, w=word: n == w or ' ' in n and w in n)
        found = [n for n in names if fits(n)]
        if not found:
            print(f'--only: nothing is called {word}', file=sys.stderr)
            raise SystemExit(2)
        out += [n for n in found if n not in out]
    return out


# ---------------------------------------------------------------- drawing
def shoot(page, view: str) -> dict[str, bytes]:
    """The pictures of a page as it stands: one, or one for every TALLEST px."""
    high = page.evaluate(STILL_JS)
    if page.frames[1:]:  # what a frame shows comes later, and the page takes its height from it
        for frame in page.frames[1:]:
            frame.wait_for_load_state()
            frame.evaluate(STILL_JS)
        high = page.evaluate(STILL_JS)
    size = page.viewport_size
    return {f'{view}, from {y:,} px' if y else view: page.screenshot(full_page=True, clip={'x': 0, 'y': y, 'width': size['width'], 'height': min(high - y, TALLEST)}, caret='hide') for y in range(0, high, TALLEST)}


def draw(browser, base: str, kind: str, address: str, width: int, wanted=None) -> dict[str, bytes | str]:
    """The pictures of one page at one width: view -> PNG, or a sentence where it is not drawn."""
    context = browser.new_context(viewport={'width': width, 'height': 900}, reduced_motion='reduce', color_scheme='light')
    page = context.new_page()
    page.set_default_timeout(45000)  # a busy computer is not a fault of the page
    out, trouble = {}, []
    page.on('pageerror', lambda e: trouble.append(str(e)))
    page.on('console', lambda m: trouble.append(m.text) if m.type == 'error' else None)
    try:
        if kind == 'item':
            page.add_init_script("addEventListener('message', (e) => { if (e.data?.ready === false) document.documentElement.dataset.failed = e.data.error; })")  # an item that cannot be loaded says why
            page.goto(f'{base}/gallery/workbench-frame.html?id={address}')
            page.locator('html[data-failed], body[data-host]').first.wait_for(state='attached')
            if failed := page.evaluate('document.documentElement.dataset.failed'):
                raise RuntimeError(failed)
            for turn, view in enumerate(page.evaluate(ITEM_JS, address), 1):
                if wanted is None or view in {w.split(', from ')[0] for w in wanted}:
                    failed = page.evaluate(DRAW_JS, [view, turn])
                    out |= {view: failed} if failed else shoot(page, view)
            return out
        page.goto(f'{base}/{address}', wait_until='networkidle')
        if kind == 'recipe':
            page.wait_for_function("document.documentElement.dataset.ready === '1' || document.querySelector('[role=alert]')")
        out |= shoot(page, 'light')
        if kind == 'recipe':  # the theme stands in data.json, on top or in the part for the site kit; a page that knows no theme says so or stays as it was
            def dark(route):
                came = route.fetch()
                try:
                    data = came.json()
                except ValueError:  # the page itself says what is wrong with its file
                    return route.fulfill(response=came)
                (data['site'] if isinstance(data.get('site'), dict) else data)['theme'] = 'dark'
                return route.fulfill(json=data)
            page.route('**/data.json', dark)
            page.reload(wait_until='networkidle')
            page.wait_for_function("document.documentElement.dataset.ready === '1' || document.querySelector('[role=alert]')")
            out |= shoot(page, 'dark') if page.evaluate("document.documentElement.dataset.ready === '1'") else {v.replace('light', 'dark'): out[v] for v in list(out)}
        else:
            page.emulate_media(color_scheme='dark')
            out |= shoot(page, 'dark')
        return out
    except Exception as error:  # what the page says tells more than what was waited for in vain
        said = [t for t in trouble if 'favicon' not in t]
        raise RuntimeError(f'{said[0].splitlines()[0]} ({str(error).splitlines()[0]})' if said else str(error)) from error
    finally:
        context.close()


def tried(*args) -> dict[str, bytes | str]:
    """What draw() gives, or {'': the reason} when nothing of the page could be drawn."""
    for last in (False, True):
        try:
            return draw(*args)
        except Exception as error:  # noqa: BLE001 - one page must not hide the others
            if last:
                return {'': (str(error).splitlines() or [type(error).__name__])[0][:200]}
    return {}


# ---------------------------------------------------------------- comparing
def pixels(picture: bytes):
    import numpy as np
    from PIL import Image
    return np.asarray(Image.open(io.BytesIO(picture)).convert('RGB'))


def judge(before: list[bytes], after: list[bytes]) -> dict:
    """All drawings of one view on both sides -> {'is': 'same' | 'changed' | 'unsteady', ...}. For a change also the number of pixels, their box and the mask."""
    import numpy as np
    if set(before) & set(after):
        return {'is': 'same'}
    a, b = [[pixels(p) for p in side] for side in (before, after)]
    if any(x.shape == y.shape and (x == y).all() for x in a for y in b):
        return {'is': 'same'}
    high, wide = (max(x.shape[i] for x in a + b) for i in (0, 1))

    def on_sheet(x):  # what one picture lacks is a colour of its own
        sheet = np.full((high, wide, 3), -1, dtype=np.int16)
        sheet[:x.shape[0], :x.shape[1]] = x
        return sheet
    a, b = [on_sheet(x) for x in a], [on_sheet(x) for x in b]
    loose = np.zeros((high, wide), dtype=bool)
    for side in (a, b):
        for other in side[1:]:
            loose |= (other != side[0]).any(axis=2)
    mask = (a[-1] != b[-1]).any(axis=2) & ~loose
    if not mask.any():
        return {'is': 'unsteady'}
    rows, cols = np.flatnonzero(mask.any(axis=1)), np.flatnonzero(mask.any(axis=0))
    most = min(255, int(np.abs(a[-1] - b[-1]).max(axis=2)[mask].max()))
    return {'is': 'changed', 'pixels': int(mask.sum()), 'most': most, 'box': [int(cols[0]), int(rows[0]), int(cols[-1]) + 1, int(rows[-1]) + 1], 'sizes': [list(pixels(p).shape[1::-1]) for p in (before[-1], after[-1])], 'mask': mask}


def unsettled(before: list, after: list) -> bool:
    """Differs only where drawings of one state differ too, or by as little as the browser does by itself: another drawing may show that both states draw the same pictures."""
    if not all(isinstance(x, bytes) for x in before + after):
        return False
    told = judge(before, after)
    return told['is'] == 'unsteady' or told['is'] == 'changed' and told['most'] <= 2 and told['pixels'] < 100


def undrawn(before, after) -> dict:
    """What to tell when a side has a reason instead of a picture."""
    return {'is': 'not drawn', 'why': ' | '.join(f'not drawn in the {where}: {x}' for where, x in (('commit', before), ('working tree', after)) if isinstance(x, str))}


def compare(browser, bases, sides, name: str, width: int) -> list[dict]:
    """One page at one width on both sides -> what is to be told."""
    if None in sides:
        return [{'name': name, 'width': width, 'view': '', 'is': 'new' if sides[0] is None else 'gone'}]
    first = [tried(browser, base, *side, width) for base, side in zip(bases, sides)]
    if any('' in f for f in first):  # its views are neither new nor gone
        return [{'name': name, 'width': width, 'view': '', **undrawn(*(f.get('') for f in first))}]
    if not any(first):
        return [{'name': name, 'width': width, 'view': '', **undrawn('it shows no example', 'it shows no example')}]
    drawings = {v: ([first[0].get(v)], [first[1].get(v)]) for v in dict.fromkeys([*first[0], *first[1]])}
    for more in range(1, MOST_DRAWS):
        open_ = [v for v, (a, b) in drawings.items() if a[0] is not None and b[0] is not None and not set(a) & set(b) and (more < DRAWS or unsettled(a, b))]
        if not open_:
            break
        for n, (base, side) in enumerate(zip(bases, sides)):
            again = tried(browser, base, *side, width, open_)
            for v in open_:
                if v in again:
                    drawings[v][n].append(again[v])
    for view in [v for v in drawings if v.split(',')[0] == 'dark']:
        if all(view in f and f[view] == f.get(view.replace('dark', 'light')) for f in first):
            del drawings[view]  # a page without a dark theme
    out = []
    for view, (a, b) in drawings.items():
        row = {'name': name, 'width': width, 'view': view, 'drawn': len(a)}
        if a[0] is None or b[0] is None:
            row['is'] = 'new' if a[0] is None else 'gone'
        elif isinstance(a[-1], str) or isinstance(b[-1], str):
            row |= undrawn(a[-1], b[-1])
        else:
            row |= judge([x for x in a if isinstance(x, bytes)], [x for x in b if isinstance(x, bytes)])
            if row['is'] == 'changed':
                row['pictures'] = cut(a[-1], b[-1], row)
            row.pop('mask', None)
        out.append(row)
    return out


# ---------------------------------------------------------------- telling
def cut(before: bytes, after: bytes, row: dict) -> list[str]:
    """Before, after and difference around the changed place, in their own size, as addresses for a page."""
    import numpy as np
    from PIL import Image
    left, top, right, bottom = row['box']
    high, wide = row['mask'].shape
    left, top = max(0, left - 40), max(0, top - 40)
    right, bottom = min(right + 40, left + 1440, wide), min(bottom + 40, top + 900, high)
    mask = row['mask'][top:bottom, left:right]
    out = []

    def part(picture):  # where one page is shorter than the other there is grey
        sheet = Image.new('RGB', (right - left, bottom - top), '#c8c8c4')
        sheet.paste(Image.open(io.BytesIO(picture)).convert('RGB'), (-left, -top))
        return sheet
    a, b = part(before), part(after)
    pale = np.repeat((205 + np.asarray(b.convert('L'), dtype=np.uint16) * 50 // 255)[:, :, None], 3, axis=2).astype('uint8')
    near = mask.copy()  # one pixel alone is hard to see: its neighbours are marked with it
    for shift, axis in ((1, 0), (-1, 0), (1, 1), (-1, 1)):
        near |= np.roll(mask, shift, axis=axis)
    pale[near] = (240, 150, 190)
    pale[mask] = (200, 0, 90)
    for picture in (a, b, Image.fromarray(pale)):
        held = io.BytesIO()
        picture.save(held, 'PNG', optimize=True)
        out.append('data:image/png;base64,' + base64.b64encode(held.getvalue()).decode())
    return out


def sentence(row: dict) -> str:
    where = ' '.join(filter(None, (row['name'], row['view'], f"{row['width']} px")))
    if row['is'] == 'changed':
        x, y, right, bottom = row['box']
        a, b = row['sizes']
        size = f", height {a[1]} -> {b[1]}" if a != b else ''
        return f"{where}: {row['pixels']:,} px differ, by {row['most']} of 255 at most, in {right - x} x {bottom - y} at {x}, {y}{size}"
    return f"{where}: {({'new': 'only in the working tree', 'gone': 'only in the commit', 'unsteady': 'draws itself in several ways, not to be judged'}).get(row['is'], row.get('why'))}"


def report(rows: list[dict], head: str) -> str:
    esc = html.escape
    told = [r for r in rows if r['is'] != 'same']
    parts = []
    for n, row in enumerate(sorted(told, key=lambda r: r['is'] != 'changed')):
        shown = ''.join(f'<figure><figcaption>{what}</figcaption><img src="{src}" alt="{what}: {esc(row["name"])}"></figure>' for what, src in zip(('Before', 'After', 'Difference'), row.get('pictures', []))) if n < WITH_PICTURES else ''
        parts.append(f'<section><h2>{esc(sentence(row))}</h2><div class="three">{shown}</div></section>')
    return f"""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>What looks different</title>
<style>body{{margin:0;padding:24px;font:15px/1.5 system-ui,sans-serif;color:#1a1a1a;background:#f4f4f2}}h1{{font-size:22px;margin:0}}h2{{font-size:15px;margin:0 0 8px}}section{{margin:20px 0;padding:16px;background:#fff;border:1px solid #d5d5d0}}
.three{{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));gap:12px}}figure{{margin:0;overflow:auto;max-height:80vh}}figcaption{{font-size:13px;color:#555}}img{{display:block;max-width:100%;border:1px solid #ddd}}</style>
<h1>What looks different</h1><p>{esc(head)}</p>{''.join(parts) or '<p>Nothing.</p>'}</html>"""


def run(before: Path, after: Path, only: str | None, workers: int) -> list[dict]:
    from playwright.sync_api import sync_playwright
    known = [in_folder(before), in_folder(after)]
    names = chosen(list(dict.fromkeys([*known[1], *known[0]])), only)
    bases = [serve(before), serve(after)]
    todo, rows, broken = queue.Queue(), [], []
    for name in names:
        for width in WIDTHS:
            todo.put((name, width))

    def work():
        try:
            with sync_playwright() as p:
                # Nothing leaves the computer: a page that asks elsewhere gets no answer, on both sides.
                browser = p.chromium.launch(args=['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'])
                while True:
                    try:
                        name, width = todo.get_nowait()
                    except queue.Empty:
                        break
                    rows.extend(compare(browser, bases, [k.get(name) for k in known], name, width))
                browser.close()
        except Exception as error:  # noqa: BLE001
            broken.append(error)
    threads = [threading.Thread(target=work) for _ in range(workers)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    if broken:
        raise broken[0]
    order = {n: i for i, n in enumerate(names)}
    return sorted(rows, key=lambda r: (order[r['name']], -r['width'], r['view']))


def prove(workers: int) -> int:
    """The script tried on itself: a commit beside itself, then beside itself with one shade and one pixel changed."""
    only = ','.join([*(item for *_, item in PROOF.values()), UNTOUCHED])
    bad = 0
    with tempfile.TemporaryDirectory(prefix='drl-visual-', ignore_cleanup_errors=True) as held:
        a, b = Path(held) / 'a', Path(held) / 'b'
        export('HEAD', a)
        export('HEAD', b)
        for change in (False, True):
            for file, was, now, _ in PROOF.values():
                for folder, rule in ((a, was), (b, now if change else was)):
                    clean = git('show', f'HEAD:{file}').stdout.decode('utf-8')
                    (folder / file).write_text(clean + rule, encoding='utf-8', newline='')
            rows = run(a, b, only, workers)
            found = {r['name'] for r in rows if r['is'] != 'same'}
            if not change:
                checks = {f'the same files twice, {len(rows)} views: nothing differs': not found}
            else:
                changed = {r['name'] for r in rows if r['is'] == 'changed'}
                checks = {f'{what} is found in {item}': item in changed for what, (*_, item) in PROOF.items()} | {f'nothing is said of {UNTOUCHED}': UNTOUCHED not in found}
            for what, ok in checks.items():
                bad += not ok
                print(f"{'PASS' if ok else 'FAIL'} {what}")
            for item in sorted(found):
                print('     ' + sentence(next(r for r in rows if r['name'] == item and r['is'] != 'same')))
    return 1 if bad else 0


def main() -> int:
    sys.stdout.reconfigure(encoding='utf-8')
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('commit', nargs='?', help='the state before: a commit, a branch or a tag')
    parser.add_argument('--only', help='names separated by commas: items (kit-forms), parts of the names of recipes and pages, or items, recipes, pages')
    parser.add_argument('--jobs', type=int, default=4, help='browsers at the same time (default 4)')
    parser.add_argument('--prove', action='store_true', help='try the script on itself')
    args = parser.parse_args()
    if args.jobs < 1:
        parser.error('--jobs must be 1 or more')
    if args.prove:
        return prove(args.jobs)
    if not args.commit:
        parser.error('name the commit to compare with, for example HEAD')
    found = git('rev-parse', '--verify', '--quiet', f'{args.commit}^{{commit}}')
    if found.returncode:
        parser.error(f'no such commit: {args.commit}')
    sha = found.stdout.decode().strip()
    if args.only is not None:  # a wrong name is told now, not after the commit was written out
        chosen([*in_folder(ROOT), *in_commit(sha)], args.only)
    started = time.time()
    with tempfile.TemporaryDirectory(prefix='drl-visual-', ignore_cleanup_errors=True) as held:
        export(sha, Path(held))
        rows = run(Path(held), ROOT, args.only, args.jobs)
    if not rows:
        print('nothing was compared', file=sys.stderr)
        return 2
    told = [r for r in rows if r['is'] != 'same']
    own = len(git('status', '--porcelain').stdout.splitlines())
    changed = sum(r['is'] == 'changed' for r in told)
    head = f"{sha[:7]} beside the working tree ({own} file(s) not committed): {len(rows)} views, {changed} look different, {len(told) - changed} other remarks."
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / 'report.html').write_text(report(rows, head), encoding='utf-8')
    for row in told[:40]:
        print(sentence(row))
    if len(told) > 40:
        print(f'... and {len(told) - 40} more in the report')
    again = [r for r in rows if r['is'] == 'same' and r.get('drawn', 1) > 1]
    print(f"{head} {len(again)} drawn again before they agreed. {time.time() - started:.0f} s. {(OUT / 'report.html').relative_to(ROOT).as_posix()}")
    return 1 if [r for r in told if r['is'] != 'unsteady'] else 0


if __name__ == '__main__':
    sys.exit(main())
