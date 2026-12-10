#!/usr/bin/env python3
"""VF-04 browser QA for the misc template ports (branch vf/04-peaches-tutorial-ranking-cells).

Components (``--only`` keys):
  tutorial  components/fidelity/peaches-tutorial/   (Peaches Page-{1..4}---Tutorial-Guide)
  ranking   components/fidelity/city-ranking-cells/ (City Page-1 ranking gap / sparkline / YoY cells)
  donut     components/fidelity/peaches-test-donut/ (Peaches _Test-Donut-SVG)

Method (same as qa_fidelity_peaches_kpi.py / qa_fidelity_city_components.py): for every state the
pinned DAX measure is evaluated by scripts/dax_eval.py with inputs computed here in Python from the
fixtures' raw data (not from the JavaScript models), rendered next to the adaptation in the same
Chromium at the report size of the visual (DPR 2; table images DPR 4) and pixel-diffed
(changed = share of pixels whose max channel difference > 24). Reconstruction substitutions are
explicit and listed per component below. Nothing from the upstream checkouts is executed; the HTML
Content visual's stylesheet is read from the Peaches checkout as data.

Usage
    python scripts/qa_fidelity_misc_templates.py --peaches PATH --city PATH [--only tutorial,ranking,donut] [--evidence]
"""
from __future__ import annotations

import argparse
import json
import math
import re
import shutil
import subprocess
import sys
from pathlib import Path
from urllib.parse import quote, unquote

sys.path.insert(0, str(Path(__file__).resolve().parent))
from qa_fidelity_peaches_kpi import compare, serve, ROOT  # noqa: E402
from dax_eval import DaxEval as _DaxEval, BLANK, _num  # noqa: E402


class DaxEval(_DaxEval):
    """scripts/dax_eval.DaxEval, extended here without touching the shared module:
    * outer_only=True keeps only column-0 VAR/RETURN (measures with nested VAR ... RETURN inside ADDCOLUMNS;
      the measure's RETURN is the last column-0 one);
    * INT(x) (floor; BLANK stays BLANK);
    * arithmetic computes only the requested operator (an eager table overflows on x ** y for years)."""

    def __init__(self, source: str, values: dict, outer_only: bool = False):
        super().__init__(source, values)
        if outer_only:
            src = '\n'.join(line for line in source.splitlines() if not line.strip().startswith(('//', '--')))
            last = None
            for last in re.finditer(r'^RETURN\b', src, flags=re.MULTILINE):
                pass
            body, ret = (src[:last.start()], src[last.end():]) if last else ('', src)
            pieces = re.split(r'^VAR\s+(\w+)\s*=\s*', body, flags=re.MULTILINE)
            self.defs = {pieces[i]: pieces[i + 1].strip() for i in range(1, len(pieces), 2)}
            self.ret = ret.strip()

    def call(self, n):
        if n.value == 'INT':
            v = self.ev(n.args[0])
            return BLANK if v is BLANK else float(math.floor(_num(v)))
        return super().call(n)

    def binary(self, n):
        if n.value in ('+', '-', '*', '/', '^'):
            a, b = self.ev(n.args[0]), self.ev(n.args[1])
            if a is BLANK and b is BLANK:
                return BLANK
            x, y = _num(a), _num(b)
            return {'+': lambda: x + y, '-': lambda: x - y, '*': lambda: x * y, '/': lambda: (x / y if y else math.inf), '^': lambda: x ** y}[n.value]()
        return super().binary(n)

PEACHES_PIN = '0692068e53acf75550c0290824f0fc0aa6090a8a'
CITY_PIN = '87020be37c73b8b5e34c91407919987e55e75780'
OUT = ROOT / '.qa-output' / 'vf-04-misc'
EVIDENCE = ROOT / 'docs' / 'evidence' / 'vf-04-misc'
FIX = '/components/fidelity'
FONTS = '/components/fidelity/fonts/fonts.css'
WIDTHS = [(1440, 900), (1024, 768), (768, 1024), (390, 844), (320, 740)]

HOSTILE_CSS = ("body{font-family:Georgia,serif;line-height:2;letter-spacing:2px;text-transform:uppercase;color:#f0f;font-size:21px}"
               " div div,div span,div p{padding:3px;margin:4px;line-height:2.2;font-size:20px;font-weight:900;background:yellow}"
               " p{margin:1em 0;line-height:1.8;font-size:18px} h2,h3,h4{font-size:24px;font-weight:800;margin:1em 0}"
               " section,header{padding:20px;background:pink;border:3px solid red} b,strong{font-weight:300;color:red}"
               " svg{width:100%;height:auto;display:block} img{display:block;width:100%;max-width:100%;height:auto}"
               " ul,ol{padding-left:40px;list-style:decimal} li{margin:6px 0;display:list-item} button{padding:12px;font-size:20px;border:2px solid red;background:pink}"
               " *{box-sizing:content-box}")


def git_check(path: Path, pin: str):
    head = subprocess.run(['git', '-C', str(path), 'rev-parse', 'HEAD'], capture_output=True, text=True, check=True).stdout.strip()
    if head != pin:
        sys.exit(f'{path}: HEAD {head} != pin {pin}')
    if subprocess.run(['git', '-C', str(path), 'status', '--porcelain'], capture_output=True, text=True, check=True).stdout.strip():
        sys.exit(f'{path}: checkout has local changes')


def new_page(browser, w, h, dpr=2, **kw):
    return browser.new_page(viewport={'width': w, 'height': h}, device_scale_factor=dpr, **kw)


def record(report, comp, name, stats, limit, extra=None):
    entry = {'state': name, 'limit': limit, **stats, **(extra or {})}
    comp['pairs'].append(entry)
    if stats['changed_pixel_ratio'] > limit:
        report['failures'].append(f"{comp['component']}/{name}: {stats['changed_pixel_ratio']:.2%} of pixels differ (limit {limit:.0%})")
    print(f"{comp['component']:9s} {name:40s} changed={stats['changed_pixel_ratio']:.4f} mean={stats['mean_abs_diff']}")


def demo_checks(browser, base, report, key, url, box_sel, inner_sel, interact=None, reduce_selector=None, settle=300):
    """Demo page at the five widths x reduced motion: overflow, requests, errors, transitions, optional interaction."""
    out = OUT / key
    for width, height in WIDTHS:
        for scheme in ('no-preference', 'reduce'):
            page = browser.new_page(viewport={'width': width, 'height': height}, reduced_motion=scheme)
            requests, errors = [], []
            page.on('request', lambda r: requests.append(r.url))
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
            page.goto(f'{base}{url}', wait_until='networkidle')
            page.wait_for_selector('body[data-ready="1"]')
            page.wait_for_timeout(settle)
            res = {'component': key, 'width': width, 'reduced_motion': scheme,
                   'page_overflow_x': page.evaluate('document.documentElement.scrollWidth - innerWidth'),
                   'external_requests': [u for u in requests if not u.startswith(base) and not u.startswith('data:')]}
            res['content_overflow'] = page.evaluate("""([boxSel, innerSel]) => {
                const out = [];
                for (const box of document.querySelectorAll(boxSel)) {
                  const b = box.getBoundingClientRect();
                  if (!b.width) continue;
                  for (const el of box.querySelectorAll(innerSel)) {
                    const r = el.getBoundingClientRect();
                    if (r.width && (r.right > b.right + 0.5 || r.left < b.left - 0.5)) out.push((el.className.baseVal ?? el.className) + ' ' + (el.textContent || '').slice(0, 30));
                  }
                }
                return [...new Set(out)].slice(0, 5);
            }""", [box_sel, inner_sel])
            problems = []
            if interact:
                problems += interact(page, res, scheme)
            if scheme == 'reduce' and reduce_selector:
                res['moving'] = page.evaluate("""(sel) => [...document.querySelectorAll(sel)].map((el) => getComputedStyle(el))
                    .filter((s) => parseFloat(s.transitionDuration) > 0 || (s.animationName !== 'none' && parseFloat(s.animationDuration) > 0)).length""", reduce_selector)
                if res['moving']:
                    problems.append(f"{res['moving']} element(s) still animate under reduced motion")
            res['errors'] = errors
            if res['page_overflow_x'] > 0:
                problems.append('horizontal page overflow')
            if res['content_overflow']:
                problems.append(f"content outside its box: {res['content_overflow'][:3]}")
            if res['external_requests'] or errors:
                problems.append(f"requests/errors {res['external_requests'][:2]} {errors[:2]}")
            if scheme == 'no-preference':
                page.screenshot(path=str(out / f'demo-{width}.png'), full_page=True)
            res['problems'] = problems
            for p in problems:
                report['failures'].append(f'{key} demo {width}px/{scheme}: {p}')
            report['viewports'].append(res)
            print(f'{key:9s} demo {width}px {scheme}: ' + ('PASS' if not problems else 'FAIL ' + '; '.join(problems)))
            page.close()


# =============================================================================== tutorial
TUT_MODULE = f'{FIX}/peaches-tutorial/peaches-tutorial.mjs'
TUT_DAX = {'overview': 'dax/Page-1---Tutorial-Guide.dax', 'production': 'dax/Page-2---Tutorial-Guide.dax',
           'trade': 'dax/Page-3---Tutorial-Guide.dax', 'tabular': 'dax/Page-4---Tutorial-Guide.dax'}
# Report geometry (catalog/visual-fidelity/report-layouts/peaches.json): guide visual and close-icon image visual.
TUT_GEO = {
    'overview': ((239.41, 121.48, 1011.72, 598.52), (1155, 186, 22, 21)),
    'production': ((241, 122, 1010, 598), (1172.22, 186.67, 21.11, 21.11)),
    'trade': ((240, 122, 1011, 598), (1111.92, 186.21, 21.28, 20.39)),
    'tabular': ((271.18, 140, 978.82, 550), (500, 193.33, 21.11, 21.11)),
}
# Deterministic synthetic page behind the guide (same on both sides; immune to host CSS via !important).
BACKDROP = ('linear-gradient(90deg,#C96A3A 0 40%,#E8906A 40% 70%,transparent 70%) 24px 24px/460px 64px no-repeat,'
            'linear-gradient(#3D2F28,#3D2F28) 24px 112px/320px 10px no-repeat,'
            'repeating-linear-gradient(90deg,#4A7A3B 0 6px,#fff 6px 14px) 24px 150px/520px 180px no-repeat,'
            'repeating-linear-gradient(0deg,#3D2F28 0 2px,transparent 2px 22px) 560px 24px/860px 520px no-repeat,'
            'radial-gradient(circle at 50% 50%,#C96A3A 0 30%,transparent 31%) 640px 360px/220px 220px no-repeat,#F5F5F4')
VIEWER_STYLE = ("font-family: 'Segoe UI', wf_segoe-ui_normal, helvetica, arial, sans-serif; font-size: {size}; "
                "color: rgb(0, 0, 0); text-align: left; user-select: none;")


def tut_visual_css(peaches: Path) -> str:
    """The HTML Content visual's own stylesheet (W3.CSS 4.10 + OverlayScrollbars + visual rules), read as data."""
    pbiviz = peaches / 'src/CustomVisuals/htmlContent443BE3AD55E043BF878BED274D3A6855/resources/htmlContent443BE3AD55E043BF878BED274D3A6855.pbiviz.json'
    css = json.loads(pbiviz.read_text(encoding='utf-8'))['content']['css']
    assert not re.search(r'url\((?!data:)', css) and '@import' not in css, 'visual CSS references external resources'
    return css


def tut_measure(peaches: Path, key: str, fonts: bool = False) -> str:
    """RETURN string of the measure, with one explicit substitution for page 4: Google Fonts <link> -> vendored fonts.css."""
    html = DaxEval((peaches / TUT_DAX[key]).read_text(encoding='utf-8'), {}).render()
    if key == 'tabular':
        html, n = re.subn(r"<link href='https://fonts\.googleapis\.com[^']*' rel='stylesheet'>", f"<link rel='stylesheet' href='{FONTS}'>", html)
        assert n == 1
    elif fonts:  # "declared fonts" state only: make the faces the measure names available
        html = f"<link rel='stylesheet' href='{FONTS}'>" + html
    assert 'https://' not in html.replace('http://www.w3.org', '')
    return html


def tut_frame_doc(visual_css: str, measure: str, size: str = '16px') -> str:
    """The visual's iframe document: its stylesheet, #htmlViewer with the default content formatting, the measure."""
    return ("<!DOCTYPE html><html><head><meta charset='utf-8'><style>" + visual_css + "</style>"
            "<style id='visualUserStylesheet' name='visualUserStylesheet' type='text/css'>  </style></head><body>"
            f"<div id='htmlViewer' style=\"{VIEWER_STYLE.format(size=size)}\"><div id='landingPage'></div><div id='statusMessage'></div>"
            f"<div tabindex='0' id='htmlContent'><div class='htmlViewerEntry'><div>{measure}</div></div></div></div></body></html>")


def tut_size(key):
    v = TUT_GEO[key][0]
    return round(v[2]), round(v[3])


def tut_close_box(key):
    """Close image box in the rounded viewport: panel guides keep the offset from the 340 px panel's left edge."""
    (vx, vy, vw, vh), (cx, cy, cw, ch) = TUT_GEO[key]
    w, _ = tut_size(key)
    left = (w - 340) + ((cx - vx) - (vw - 340)) if key != 'tabular' else cx - vx
    return round(left, 2), round(cy - vy, 2), cw, ch


def tut_upstream_page(key, frame_url, close_art):
    w, h = tut_size(key)
    x, y, cw, ch = tut_close_box(key)
    # Image visual "Close Icon": theme preset default/hover art, scaling Fit (object-fit: contain) — Power BI states emulated with :hover.
    return ("<!DOCTYPE html><html><head><meta charset='utf-8'><style>html,body{margin:0;overflow:hidden}"
            f"body{{background:{BACKDROP}}} iframe{{position:absolute;left:0;top:0;width:{w}px;height:{h}px;border:0;background:transparent}}"
            f".img{{position:absolute;left:{x}px;top:{y}px;width:{cw}px;height:{ch}px}} .img img{{display:block;width:100%;height:100%;object-fit:contain}}"
            ".img .h{display:none} .img:hover .d{display:none} .img:hover .h{display:block}</style></head><body>"
            f"<iframe src='{frame_url}' title='guide'></iframe><div class='img'><img class='d' src='{close_art['default']}' alt=''><img class='h' src='{close_art['hover']}' alt=''></div></body></html>")


TUT_HARNESS = """<!DOCTYPE html><html><head><meta charset='utf-8'><title>adaptation</title>
<link rel='stylesheet' href='{fonts}'><link rel='stylesheet' href='{fix}/peaches-tutorial/peaches-tutorial.css'>
<style>html,body{{margin:0;height:100%;overflow:hidden}} #t{{position:absolute!important;inset:0!important;margin:0!important;padding:0!important;border:0!important;background:{backdrop}!important}}
#t.declared .wpt{{--wpt-sans: Jost, 'Helvetica Neue', sans-serif; --wpt-serif: 'Cormorant Garamond', Georgia, serif}}</style></head>
<body><div id='t'></div>
<script type='module'>
const q = new URLSearchParams(location.search);
if (q.get('hostile')) {{ const css = document.createElement('style'); css.textContent = {hostile}; document.head.append(css); }}
if (q.get('declared')) document.querySelector('#t').classList.add('declared');
const m = await import('{module}');
const fx = await import('{fix}/peaches-tutorial/fixtures.mjs');
const input = q.get('guide') ? q.get('guide') : fx.TUTORIAL_STATES[q.get('state')];
window.guide = m.mountTutorialGuide(document.querySelector('#t'), input, {{ idPrefix: 'qa', open: true }});
document.activeElement && document.activeElement.blur();
await document.fonts.ready; document.body.dataset.ready = '1';
</script></body></html>"""


def tut_shot(browser, base, key, name, side, url, mode):
    w, h = tut_size(key)
    page = new_page(browser, w, h)
    page.goto(url, wait_until='networkidle')
    if side == 'adaptation':
        page.wait_for_selector('body[data-ready="1"]')
    else:
        page.frame_locator('iframe').locator('body').wait_for()
        page.evaluate("document.querySelector('iframe').contentDocument.fonts.ready")
    page.wait_for_timeout(300)
    target = page.frame_locator('iframe') if side == 'upstream' else page
    scroll_sel = ('.tg-body' if key != 'tabular' else '.body') if side == 'upstream' else '[data-wpt-scroll]'
    if mode == 'scrolled':
        target.locator(scroll_sel).first.evaluate("(el) => el.scrollTo({ top: el.scrollHeight, behavior: 'instant' })")
        page.wait_for_timeout(200)
    elif mode == 'hover-item':
        target.locator('.tg-item' if side == 'upstream' else '.wpt-item').nth(1).hover()
        page.wait_for_timeout(450)
    elif mode == 'hover-close':
        page.hover('.img' if side == 'upstream' else '.wpt-close')
        page.wait_for_timeout(200)
    elif mode == 'focus-close':
        if side == 'adaptation':
            for _ in range(4):  # keyboard focus (focus-visible) on the close button
                page.keyboard.press('Tab')
                if page.evaluate("document.activeElement.matches('.wpt-close')"):
                    break
        page.wait_for_timeout(200)
    path = OUT / 'tutorial' / f'{side}-{name}.png'
    page.screenshot(path=str(path))
    page.close()
    return path


def run_tutorial(browser, base, peaches: Path, report):
    out = OUT / 'tutorial'
    out.mkdir(parents=True, exist_ok=True)
    css = tut_visual_css(peaches)
    (out / 'harness.html').write_text(TUT_HARNESS.format(fonts=FONTS, fix=FIX, module=TUT_MODULE, hostile=json.dumps(HOSTILE_CSS), backdrop=BACKDROP), encoding='utf-8')
    page = browser.new_page()
    page.goto(f'{base}/.qa-output/vf-04-misc/tutorial/harness.html?guide=overview')
    page.wait_for_selector('body[data-ready="1"]')
    close_art = page.evaluate(f"(async () => (await import('{TUT_MODULE}')).BUTTON_ART.close)()")
    trigger_art = page.evaluate(f"(async () => (await import('{TUT_MODULE}')).BUTTON_ART.trigger)()")
    page.close()
    comp = {'component': 'tutorial', 'method': 'measure RETURN string in an iframe document with the HTML Content stylesheet and default content formatting (16 px), over a synthetic page; close icon image visual overlaid at its report offset', 'pairs': []}
    states = []
    for key in TUT_DAX:
        states += [(key, '', None), (key, '-scrolled', 'scrolled')]
        if key != 'tabular':
            states.append((key, '-hover-item', 'hover-item'))
    states += [('overview', '-hover-close', 'hover-close'), ('tabular', '-hover-close', 'hover-close'), ('overview', '-focus-close', 'focus-close'),
               ('overview', '-hostile', 'hostile'), ('tabular', '-hostile', 'hostile'), ('trade', '-declared-fonts', 'declared')]
    for key, suffix, mode in states:
        name = key + suffix
        frame = out / f'frame-{name}.html'
        frame.write_text(tut_frame_doc(css, tut_measure(peaches, key, fonts=mode == 'declared')), encoding='utf-8')
        up = out / f'upstream-{name}.html'
        up.write_text(tut_upstream_page(key, f'frame-{name}.html', close_art), encoding='utf-8')
        query = f'guide={key}' + ('&hostile=1' if mode == 'hostile' else '') + ('&declared=1' if mode == 'declared' else '')
        a = tut_shot(browser, base, key, name, 'upstream', f'{base}/.qa-output/vf-04-misc/tutorial/{up.name}', mode)
        b = tut_shot(browser, base, key, name, 'adaptation', f'{base}/.qa-output/vf-04-misc/tutorial/harness.html?{query}', mode)
        limit = 0.05 if mode == 'focus-close' else 0.01
        record(report, comp, name, compare(a, b, out / f'compare-{name}.png'), limit, {'dax': TUT_DAX[key], 'size': list(tut_size(key))})
    # Observation: sensitivity to the container font size (16 px measured on the City report vs the visual's code default 11pt).
    for key in ('overview', 'tabular'):
        for size, tag in (('16px', 'c16'), ('11pt', 'c11pt')):
            (out / f'frame-{key}-{tag}.html').write_text(tut_frame_doc(css, tut_measure(peaches, key), size), encoding='utf-8')
            (out / f'upstream-{key}-{tag}.html').write_text(tut_upstream_page(key, f'frame-{key}-{tag}.html', close_art), encoding='utf-8')
            tut_shot(browser, base, key, f'{key}-{tag}', 'upstream', f'{base}/.qa-output/vf-04-misc/tutorial/upstream-{key}-{tag}.html', None)
        stats = compare(out / f'upstream-{key}-c16.png', out / f'upstream-{key}-c11pt.png', out / f'compare-{key}-container-16px-vs-11pt.png')
        report['observations'].append({'component': 'tutorial', 'check': f'{key}: upstream at container 16px vs 11pt', **stats})
        print(f'tutorial  {key}: container 16px vs 11pt changed={stats["changed_pixel_ratio"]:.4f}')
    # Trigger: theme "How to Read" art in a 218 x 184 image visual box (Fit) vs the built-in button, default and hover.
    for state in ('default', 'hover'):
        name = f'trigger-{state}'
        (out / f'upstream-{name}.html').write_text(
            "<!DOCTYPE html><html><head><style>html,body{margin:0;background:#FFFFFF;overflow:hidden} .img{position:absolute;left:0;top:0;width:217.85px;height:183.69px}"
            " .img img{display:block;width:100%;height:100%;object-fit:contain} .img .h{display:none} .img:hover .d{display:none} .img:hover .h{display:block}</style></head>"
            f"<body><div class='img'><img class='d' src='{trigger_art['default']}' alt=''><img class='h' src='{trigger_art['hover']}' alt=''></div></body></html>", encoding='utf-8')
        (out / f'adaptation-{name}.html').write_text(
            f"<!DOCTYPE html><html><head><link rel='stylesheet' href='{FIX}/peaches-tutorial/peaches-tutorial.css'><style>html,body{{margin:0;background:#FFFFFF;overflow:hidden}}"
            " #b{position:absolute;left:0;top:0;width:217.85px;height:183.69px;display:flex;align-items:center}</style></head><body><div id='b'></div>"
            f"<script type='module'>import {{ renderHowToReadButton }} from '{TUT_MODULE}'; document.querySelector('#b').innerHTML = renderHowToReadButton(); document.body.dataset.ready='1';</script></body></html>", encoding='utf-8')
        shots = {}
        for side in ('upstream', 'adaptation'):
            pg = new_page(browser, 218, 184)
            pg.goto(f'{base}/.qa-output/vf-04-misc/tutorial/{side}-{name}.html', wait_until='networkidle')
            pg.wait_for_timeout(200)
            if state == 'hover':
                pg.mouse.move(109, 92)
                pg.wait_for_timeout(200)
            shots[side] = out / f'{side}-{name}.png'
            pg.screenshot(path=str(shots[side]))
            pg.close()
        record(report, comp, name, compare(shots['upstream'], shots['adaptation'], out / f'compare-{name}.png'), 0.01, {'size': [218, 184]})
    report['components'].append(comp)
    demo_checks(browser, base, report, 'tutorial', f'{FIX}/peaches-tutorial/demo.html', '.demo-region', '.wpt-panel, .wpt-card, .wpt-close',
                interact=tut_interact, reduce_selector='.wpt, .wpt *')


def tut_interact(page, res, scheme):
    """Behaviour on the demo page: open from the trigger (keyboard), focus, trap, Esc, return focus, inert page, close button."""
    problems = []
    trig = page.locator('.wpt-trigger').first
    trig.focus()
    page.keyboard.press('Enter')
    page.wait_for_timeout(150)
    res['opened'] = page.evaluate("!document.querySelector('.wpt').hidden")
    res['expanded'] = trig.get_attribute('aria-expanded')
    res['focus_in_dialog'] = page.evaluate("!!document.activeElement.closest('[role=dialog]') && document.activeElement.matches('.wpt-close')")
    res['focus_outline'] = page.evaluate("getComputedStyle(document.activeElement).outlineStyle")
    res['covered_inert'] = page.evaluate("[...document.querySelector('.demo-region').children].filter((c) => !c.classList.contains('wpt')).every((c) => c.inert)")
    res['dialog_in_region'] = page.evaluate("""(() => { const r = document.querySelector('.demo-region').getBoundingClientRect();
        const d = document.querySelector('.wpt [role=dialog]').getBoundingClientRect();
        return d.left >= r.left - 0.5 && d.right <= r.right + 0.5 && d.width > 0; })()""")
    names = []
    for _ in range(4):
        page.keyboard.press('Tab')
        names.append(page.evaluate("document.activeElement.closest('.wpt') ? (document.activeElement.className || document.activeElement.tagName) : 'OUTSIDE'"))
    res['tab_cycle'] = names
    page.keyboard.press('Escape')
    page.wait_for_timeout(150)
    res['esc_closes'] = page.evaluate("document.querySelector('.wpt').hidden")
    res['focus_returned'] = page.evaluate("document.activeElement.classList.contains('wpt-trigger')")
    res['inert_restored'] = page.evaluate("[...document.querySelector('.demo-region').children].every((c) => !c.inert)")
    trig.click()
    page.wait_for_timeout(150)
    page.locator('.wpt-close').first.click()
    page.wait_for_timeout(150)
    res['close_button_closes'] = page.evaluate("document.querySelector('.wpt').hidden")
    if scheme == 'reduce':
        trig.click()
        page.wait_for_timeout(100)
        item = page.locator('.wpt-item').first
        if item.count():
            item.hover()
            page.wait_for_timeout(300)
            res['hover_transform'] = item.evaluate('(el) => getComputedStyle(el).transform')
            if res['hover_transform'] not in ('none', ''):
                problems.append('item still moves on hover under reduced motion')
        page.keyboard.press('Escape')
    for k in ('opened', 'focus_in_dialog', 'covered_inert', 'dialog_in_region', 'esc_closes', 'focus_returned', 'inert_restored', 'close_button_closes'):
        if not res.get(k):
            problems.append(f'behaviour check failed: {k}')
    if res['expanded'] != 'true':
        problems.append('trigger aria-expanded not true when open')
    if res['focus_outline'] in ('none', ''):
        problems.append('no visible focus outline on the close button')
    if 'OUTSIDE' in res['tab_cycle']:
        problems.append(f"Tab leaves the dialog: {res['tab_cycle']}")
    # forced colours: the dialog keeps a visible boundary
    page.emulate_media(forced_colors='active')
    trig.click()
    page.wait_for_timeout(100)
    res['forced_colors_border'] = page.evaluate("getComputedStyle(document.querySelector('.wpt [role=dialog]')).borderTopStyle")
    if res['forced_colors_border'] in ('none', ''):
        problems.append('no dialog border in forced colours')
    page.keyboard.press('Escape')
    page.emulate_media(forced_colors='none')
    trig.click()  # leave the guide open for the demo screenshot
    page.mouse.move(0, 0)
    page.evaluate('document.activeElement && document.activeElement.blur()')
    page.wait_for_timeout(300)
    return problems


# =============================================================================== runner
def quantize(src: Path, dst: Path, scale: float = 1.0):
    from PIL import Image
    im = Image.open(src).convert('RGB')
    if scale != 1.0:  # illustrative copy only; statistics are computed on the full-resolution captures
        im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
    im.quantize(256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(dst, optimize=True)


EVIDENCE_KEEP = {
    'donut': ['base', 'base-fonts', 'other-fonts', 'three-fonts', 'base-fonts-hostile'],
    'ranking': ['gap-row0', 'gap-row1', 'gap-tie', 'gap-staleOther', 'yoy-row4', 'yoy-missingPrev', 'yoy-negativeZero', 'sparkline-row0',
                'sparkline-selected2020', 'sparkline-selected2018', 'sparkline-sparse', 'gap-row0-intrinsic', 'sparkline-selected2020-intrinsic', 'gap-row0-hostile'],
    'tutorial': ['overview', 'production', 'trade', 'tabular', 'trade-scrolled', 'tabular-scrolled', 'overview-hover-item', 'tabular-hover-close',
                 'overview-focus-close', 'overview-hostile', 'trade-declared-fonts', 'trigger-hover'],
}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--peaches', type=Path, help='checkout of gusbavia/the-world-of-peaches at the pin')
    ap.add_argument('--city', type=Path, help='checkout of gusbavia/city-sustainability-scorecard at the pin')
    ap.add_argument('--only', default='tutorial,ranking,donut')
    ap.add_argument('--evidence', action='store_true')
    args = ap.parse_args()
    keys = args.only.split(',')
    peaches = args.peaches.resolve() if args.peaches else None
    city = args.city.resolve() if args.city else None
    if {'tutorial', 'donut'} & set(keys):
        if not peaches:
            sys.exit('--peaches is required for tutorial/donut')
        git_check(peaches, PEACHES_PIN)
    if 'ranking' in keys:
        if not city:
            sys.exit('--city is required for ranking')
        git_check(city, CITY_PIN)
    for key in keys:
        if (OUT / key).exists():
            shutil.rmtree(OUT / key)
        (OUT / key).mkdir(parents=True)
    from playwright.sync_api import sync_playwright
    server, base = serve()
    report = {'upstream': {'peaches': {'repository': 'gusbavia/the-world-of-peaches', 'commit': PEACHES_PIN},
                           'city': {'repository': 'gusbavia/city-sustainability-scorecard', 'commit': CITY_PIN}},
              'method': 'DAX RETURN evaluated by scripts/dax_eval.py with inputs computed in Python from the fixtures; same Chromium, report size; changed = share of pixels whose max channel difference > 24.',
              'components': [], 'viewports': [], 'observations': [], 'failures': []}
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            report['browser'] = f'Chromium {browser.version} (Playwright, headless)'
            if 'tutorial' in keys:
                run_tutorial(browser, base, peaches, report)
            if 'ranking' in keys:
                run_ranking(browser, base, city, report)
            if 'donut' in keys:
                run_donut(browser, base, peaches, report)
            browser.close()
    finally:
        server.shutdown()
    name = 'report.json' if set(keys) == {'tutorial', 'ranking', 'donut'} else f"report-{'+'.join(keys)}.json"
    (OUT / name).write_text(json.dumps(report, indent=2), encoding='utf-8')
    if args.evidence:
        EVIDENCE.mkdir(parents=True, exist_ok=True)
        for key in keys:
            for old in EVIDENCE.glob(f'{key}--*.png'):
                old.unlink()
            for state in EVIDENCE_KEEP.get(key, []):
                quantize(OUT / key / f'compare-{state}.png', EVIDENCE / f'{key}--compare-{state}.png', 0.5 if key == 'tutorial' and not state.startswith('trigger') else 1.0)
            if key == 'ranking' and (OUT / key / 'metric-placeholders.png').is_file():
                quantize(OUT / key / 'metric-placeholders.png', EVIDENCE / 'ranking--metric-placeholders.png')
            for width in (1440, 390, 320):
                if (OUT / key / f'demo-{width}.png').is_file():
                    quantize(OUT / key / f'demo-{width}.png', EVIDENCE / f'{key}--demo-{width}.png')
        (EVIDENCE / name).write_text(json.dumps(report, indent=2), encoding='utf-8')
        print(f'evidence copied to {EVIDENCE.relative_to(ROOT)}')
    print(f"{len(report['failures'])} failure(s)")
    return 1 if report['failures'] else 0


# =============================================================================== ranking cells
RANK_MODULE = f'{FIX}/city-ranking-cells/city-ranking-cells.mjs'
RANK_FIXTURES = f'{FIX}/city-ranking-cells/fixtures.mjs'
RANK_DAX = {'gap': 'dax/09-ranking/Page-1---Ranking-Display-Gap.dax', 'yoy': 'dax/09-ranking/Page-1---Ranking-YoY-Display.dax',
            'sparkline': 'dax/06-html-visuals/Page-1---Ranking-Display-Sparkline.dax'}
RANK_FN = {'gap': ('renderGapCell', 'renderGapCellImage'), 'yoy': ('renderYoyCell', 'renderYoyCellImage'), 'sparkline': ('renderSparklineCell', 'renderSparklineCellImage')}


def py_sub(a, b):
    """DAX a - b with BLANK (None): BLANK - BLANK = BLANK, otherwise BLANK counts as 0."""
    return None if a is None and b is None else (a or 0) - (b or 0)


def py_topn(rows, key, desc):
    """TOPN(3, ..., key, DESC|ASC) with boundary ties; BLANK ranks as 0."""
    ordered = sorted(rows, key=lambda r: (key(r) or 0), reverse=desc)
    if len(ordered) <= 3:
        return ordered
    edge = key(ordered[2]) or 0
    return [r for i, r in enumerate(ordered) if i < 3 or (key(r) or 0) == edge]


def py_rank_values(kind: str, inp: dict) -> dict:
    """Model-dependent sub-expressions of the measures, computed here from the raw fixture data (independent of the JS)."""
    cities = {name: {r['year']: r['value'] for r in rows} for name, rows in inp['cities'].items()}
    city, sel = inp.get('city'), inp.get('selectedYear')
    val = lambda c, y: cities.get(c, {}).get(y)
    if kind == 'sparkline':
        if city is None:
            return {'CurrentCity': None, 'SelectedYear': sel}
        years = sorted({y for m in cities.values() for y in m if 2015 <= y <= 2024})
        present = [val(city, y) for y in years if val(city, y) is not None]
        ymin, ymax = (min(present), max(present)) if present else (None, None)
        rng = py_sub(ymax, ymin)
        safe = 1 if (rng or 0) == 0 else rng

        def y_of(v):
            d = py_sub(v, ymin)
            return 3 if d is None else 3 + math.floor(16 * (d / safe))
        points = ' '.join(f'{5 + math.floor(74 * ((y - 2015) / 9))},{22 - y_of(val(city, y))}' for y in years)
        return {'CurrentCity': city, 'SelectedYear': sel, 'YMinValue': ymin, 'YMaxValue': ymax, 'Points': points,
                'ValCurrent': val(city, sel) if sel is not None else None, 'ValPrev': val(city, sel - 1) if sel is not None else None}
    cy = sel if sel is not None else max(cities[city])
    if kind == 'gap':
        present = [m[cy] for m in cities.values() if cy in m]
        bench = sum(present) / len(present) if present else None
        rows = [{'city': c, 'k': py_sub(val(c, cy), bench)} for c in cities]
        values = {'CurrentValue': val(city, cy), 'BenchmarkValue': bench}
    else:
        rows = [{'city': c, 'k': py_sub(val(c, cy), val(c, cy - 1))} for c in cities]
        values = {'CurrentValue': val(city, cy), 'PrevValue': val(city, cy - 1)}
    values['IsTop3Positive'] = any(r['city'] == city for r in py_topn(rows, lambda r: r['k'], True))
    values['IsTop3Negative'] = any(r['city'] == city for r in py_topn(rows, lambda r: r['k'], False))
    return values


def rank_measure_uri(city_root: Path, kind: str, inp: dict) -> str:
    return DaxEval((city_root / RANK_DAX[kind]).read_text(encoding='utf-8'), py_rank_values(kind, inp), outer_only=True).render()


RANK_PAGE = ("<!DOCTYPE html><html><head><meta charset='utf-8'>{css}<style>html,body{{margin:0;height:100%;background:#FFFFFF;overflow:hidden}}</style></head>"
             "<body>{body}</body></html>")


def run_ranking(browser, base, city_root: Path, report):
    out = OUT / 'ranking'
    out.mkdir(parents=True, exist_ok=True)
    page = browser.new_page()
    page.goto(f'{base}/components/fidelity/city-ranking-cells/demo.html')
    page.wait_for_selector('body[data-ready="1"]')
    cases = page.evaluate(f"""async () => {{
        const m = await import('{RANK_MODULE}'); const f = await import('{RANK_FIXTURES}');
        const sets = [...f.RANKING_ROWS.map((inp, i) => ['row' + i, inp]), ...Object.entries(f.RANKING_STATES)];
        const out = [];
        for (const [name, inp] of sets) for (const kind of ['gap', 'yoy', 'sparkline']) {{
          if (kind !== 'sparkline' && inp.city == null) continue;
          const fn = {{ gap: ['renderGapCell', 'renderGapCellImage'], yoy: ['renderYoyCell', 'renderYoyCellImage'], sparkline: ['renderSparklineCell', 'renderSparklineCellImage'] }}[kind];
          out.push({{ name, kind, input: inp, uri: m[fn[0]](inp), img: m[fn[1]](inp), still: kind === 'sparkline' ? m.renderSparklineCell(inp, {{ animate: false }}) : null }});
        }}
        return out;
    }}""")
    page.close()
    comp = {'component': 'ranking', 'method': 'DAX RETURN evaluated (dax_eval.DaxEval, outer_only) with sub-expressions computed in Python from the fixture data; <img> at the table image size 77 x 22 (DPR 4) and at the intrinsic size', 'pairs': []}
    css = f"<link rel='stylesheet' href='{FIX}/city-ranking-cells/city-ranking-cells.css'>"
    svg_mismatch = []
    for case in cases:
        kind, name = case['kind'], case['name']
        state = f"{kind}-{name}"
        uri = rank_measure_uri(city_root, kind, case['input'])
        ours = case['uri']
        if kind == 'sparkline' and not uri:
            ok = ours == ''
            comp['pairs'].append({'state': state, 'blank': True, 'adaptation_blank': ok})
            if not ok:
                report['failures'].append(f'ranking/{state}: measure returns BLANK but the adaptation does not')
            print(f"ranking   {state:40s} BLANK on both sides: {ok}")
            continue
        # Decoded SVG text must match the measure exactly ('%23' in the measure, '#' after decoding).
        up_svg = unquote(uri.split(',', 1)[1])
        our_svg = unquote(ours.split(',', 1)[1])
        same_svg = up_svg == our_svg
        if not same_svg:
            svg_mismatch.append(state)
            report['failures'].append(f'ranking/{state}: decoded SVG differs from the measure')
        # Explicit substitution (gap/yoy only): '#' -> '%23' so the measure's URI loads in Chromium (N2).
        src = uri.replace('#', '%23') if kind != 'sparkline' else uri
        assert '"' not in src
        (out / f'upstream-{state}.html').write_text(RANK_PAGE.format(css='', body=f'<img src="{src}" width="77" height="22" style="display:block" alt="">'), encoding='utf-8')
        (out / f'adaptation-{state}.html').write_text(RANK_PAGE.format(css=css, body=case['img']), encoding='utf-8')
        shots = {}
        for side in ('upstream', 'adaptation'):
            pg = new_page(browser, 77, 22, dpr=4)
            pg.goto(f'{base}/.qa-output/vf-04-misc/ranking/{side}-{state}.html', wait_until='networkidle')
            pg.wait_for_timeout(1800 if kind == 'sparkline' else 200)
            shots[side] = out / f'{side}-{state}.png'
            pg.screenshot(path=str(shots[side]))
            pg.close()
        record(report, comp, state, compare(shots['upstream'], shots['adaptation'], out / f'compare-{state}.png'), 0.01, {'dax': RANK_DAX[kind], 'svg_equal': same_svg})
    # intrinsic sizes and the reduced-motion end state for a few cases
    for state, kind, name in (('gap-row0', 'gap', 'row0'), ('yoy-row4', 'yoy', 'row4'), ('sparkline-selected2020', 'sparkline', 'selected2020')):
        case = next(c for c in cases if c['kind'] == kind and c['name'] == name)
        w, h = (240, 75) if kind != 'sparkline' else (84, 22)
        uri = rank_measure_uri(city_root, kind, case['input'])
        src = uri.replace('#', '%23') if kind != 'sparkline' else uri
        variants = [('intrinsic', case['uri'])] + ([('still', case['still'])] if kind == 'sparkline' else [])
        for tag, ours in variants:
            st = f'{state}-{tag}'
            (out / f'upstream-{st}.html').write_text(RANK_PAGE.format(css='', body=f'<img src="{src}" width="{w}" height="{h}" style="display:block" alt="">'), encoding='utf-8')
            (out / f'adaptation-{st}.html').write_text(RANK_PAGE.format(css='', body=f'<img src="{ours}" width="{w}" height="{h}" style="display:block" alt="">'), encoding='utf-8')
            shots = {}
            for side in ('upstream', 'adaptation'):
                pg = new_page(browser, w, h, dpr=4)
                pg.goto(f'{base}/.qa-output/vf-04-misc/ranking/{side}-{st}.html', wait_until='networkidle')
                pg.wait_for_timeout(1800 if kind == 'sparkline' else 200)
                shots[side] = out / f'{side}-{st}.png'
                pg.screenshot(path=str(shots[side]))
                pg.close()
            record(report, comp, st, compare(shots['upstream'], shots['adaptation'], out / f'compare-{st}.png'), 0.01, {'size': [w, h]})
    # hostile host CSS around the <img>
    case = next(c for c in cases if c['kind'] == 'gap' and c['name'] == 'row0')
    hostile = f"<style>{HOSTILE_CSS}</style>"
    (out / 'adaptation-gap-row0-hostile.html').write_text(RANK_PAGE.format(css=css + hostile, body=f"<div style='margin:0!important;padding:0!important;background:#fff!important;line-height:0'>{case['img']}</div>"), encoding='utf-8')
    shots = {}
    for side, f in (('upstream', 'upstream-gap-row0.html'), ('adaptation', 'adaptation-gap-row0-hostile.html')):
        pg = new_page(browser, 77, 22, dpr=4)
        pg.goto(f'{base}/.qa-output/vf-04-misc/ranking/{f}', wait_until='networkidle')
        pg.wait_for_timeout(200)
        shots[side] = out / f'{side}-gap-row0-hostile.png'
        pg.screenshot(path=str(shots[side]))
        pg.close()
    record(report, comp, 'gap-row0-hostile', compare(shots['upstream'], shots['adaptation'], out / 'compare-gap-row0-hostile.png'), 0.01)
    # N2 check: does the gap measure's raw URI (unencoded '#') load in Chromium?
    raw = rank_measure_uri(city_root, 'gap', case['input'])
    pg = browser.new_page()
    pg.set_content(f'<img id="r" src="{raw}"><img id="e" src="{raw.replace("#", "%23")}">')
    pg.wait_for_timeout(300)
    widths = pg.evaluate("[document.querySelector('#r').naturalWidth, document.querySelector('#e').naturalWidth]")
    pg.close()
    report['observations'].append({'component': 'ranking', 'check': "gap measure URI with raw '#'", 'raw_natural_width': widths[0], 'encoded_natural_width': widths[1]})
    print(f'ranking   raw gap URI naturalWidth={widths[0]} (encoded {widths[1]})')
    comp['svg_text_equal_all'] = not svg_mismatch
    report['components'].append(comp)
    icon_check(browser, base, city_root, report)

    def interact(page, res, scheme):
        problems = []
        res['images'] = page.evaluate("document.querySelectorAll('img.crc').length")
        res['alts'] = page.evaluate("[...document.querySelectorAll('img.crc')].every((i) => i.alt.length > 10)")
        res['loaded'] = page.evaluate("[...document.querySelectorAll('img.crc')].every((i) => i.complete && i.naturalWidth > 0)")
        if scheme == 'reduce':
            res['sparkline_static'] = page.evaluate("[...document.querySelectorAll('img.crc[data-kind=sparkline]')].every((i) => !decodeURIComponent(i.src).includes('<animate'))")
            if not res['sparkline_static']:
                problems.append('sparkline animates under reduced motion')
        page.select_option('#year', '2020')
        page.wait_for_timeout(100)
        res['year_filter_dots'] = page.evaluate("[...document.querySelectorAll('img.crc[data-kind=sparkline]')].every((i) => decodeURIComponent(i.src).includes('<circle'))")
        page.select_option('#year', '')
        page.wait_for_timeout(2000)
        if res['images'] != 24 or not res['alts'] or not res['loaded'] or not res['year_filter_dots']:
            problems.append(f"cells: {res['images']} images, alts {res['alts']}, loaded {res['loaded']}, dots {res['year_filter_dots']}")
        return problems
    demo_checks(browser, base, report, 'ranking', f'{FIX}/city-ranking-cells/demo.html', '.demo-card', 'img, td, th', interact=interact, settle=2000)


ICON_DAX = 'dax/03-field-parameters/Field-Parameter---Icon-URL.dax'
ICON_VARS = {'livability': 'livability', 'housing': 'affordability', 'transit': 'transit', 'greenspace': 'greenSpace', 'emissions': 'emissions'}


def icon_check(browser, base, city_root: Path, report):
    """Field-Parameter---Icon-URL: the SWITCH order in the DAX vs METRIC_PARAMETER_ORDER; placeholders rendered once."""
    text = (city_root / ICON_DAX).read_text(encoding='utf-8')
    switch = text[text.index('SWITCH('):text.index(')', text.index('BLANK()')) + 1]
    pairs = re.findall(r'(\d+)\s*,\s*_(\w+?)_photo', switch)
    dax_order = [ICON_VARS[name] for _, name in sorted(pairs, key=lambda p: int(p[0]))]
    page = browser.new_page(viewport={'width': 5 * 72 + 8, 'height': 80})
    page.goto(f'{base}/components/fidelity/city-ranking-cells/demo.html')
    page.wait_for_selector('body[data-ready="1"]')
    js = page.evaluate(f"""async () => {{ const m = await import('{FIX}/city-shared/metric-image.mjs');
        document.body.innerHTML = '<div id=strip style="display:flex;gap:8px;padding:8px;background:#fff"></div>';
        for (let i = 0; i < 5; i++) {{ const img = new Image(64, 64); img.src = m.selectMetricImage(i); img.alt = m.METRIC_PARAMETER_ORDER[i]; document.querySelector('#strip').append(img); }}
        await Promise.all([...document.images].map((i) => i.decode()));
        return {{ order: [...m.METRIC_PARAMETER_ORDER], blank: [m.selectMetricImage(null), m.selectMetricImage(5)] }}; }}""")
    page.screenshot(path=str(OUT / 'ranking' / 'metric-placeholders.png'))
    page.close()
    ok = js['order'] == dax_order and js['blank'] == [None, None]
    report['observations'].append({'component': 'metric-image', 'check': 'SWITCH order of Field-Parameter---Icon-URL vs METRIC_PARAMETER_ORDER',
                                   'dax': ICON_DAX, 'dax_order': dax_order, 'js_order': js['order'], 'match': ok})
    if not ok:
        report['failures'].append(f"metric-image: order {js['order']} != DAX {dax_order}")
    print(f"metric-image SWITCH order matches the DAX: {ok}")


# =============================================================================== test donut
DONUT_DAX = 'dax/_Test-Donut-SVG.dax'
DONUT_MODULE = f'{FIX}/peaches-test-donut/peaches-test-donut.mjs'


def py_apportion(values, total=565):
    """Largest-remainder rounding (ties: earlier part first), written independently of the JS."""
    s = sum(values)
    exact = [v / s * total for v in values]
    out = [math.floor(x) for x in exact]
    left = total - sum(out)
    for i in sorted(range(len(values)), key=lambda i: (-(exact[i] - math.floor(exact[i])), i)):
        if left <= 0:
            break
        out[i] += 1
        left -= 1
    return out


def donut_measure(peaches: Path, inp: dict) -> str:
    """The static measure; for other inputs the four arcs and two texts are substituted explicitly."""
    html = DaxEval((peaches / DONUT_DAX).read_text(encoding='utf-8'), {}).render()
    lines = html.split('\n')
    arcs = [i for i, l in enumerate(lines) if "r='90'" in l]
    assert len(arcs) == 4
    lengths = py_apportion([seg['value'] for seg in inp['segments']])
    offset = 0
    for k, i in enumerate(arcs):
        if k >= len(lengths):
            lines[i] = None
            continue
        lines[i] = re.sub(r"stroke-dasharray='[^']*' stroke-dashoffset='[^']*'",
                          f"stroke-dasharray='{lengths[k]} {565 - lengths[k]}' stroke-dashoffset='{0 if offset == 0 else -offset}'", lines[i])
        offset += lengths[k]
    html = '\n'.join(l for l in lines if l is not None)
    esc = lambda t: t.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
    html = html.replace(">SHARE</text>", f">{esc(inp.get('label', 'SHARE'))}</text>").replace(">63.2%</text>", f">{esc(inp['valueText'])}</text>")
    return html


DONUT_HARNESS = """<!DOCTYPE html><html><head><meta charset='utf-8'>{fonts}<link rel='stylesheet' href='{fix}/peaches-test-donut/peaches-test-donut.css'>
<style>html,body{{margin:0;background:#FFFFFF;overflow:hidden}} #t{{width:400px!important;margin:0!important;padding:0!important;border:0!important}}</style></head><body><div id='t'></div>
<script type='module'>
const q = new URLSearchParams(location.search);
if (q.get('hostile')) {{ const css = document.createElement('style'); css.textContent = {hostile}; document.head.append(css); }}
const m = await import('{module}'); const f = await import('{fix}/peaches-test-donut/fixtures.mjs');
const input = q.get('state') === 'base' ? f.DONUT_BASE : f.DONUT_STATES[q.get('state')];
m.mountTestDonut(document.querySelector('#t'), input, {{ idPrefix: 'qa' }});
await document.fonts.ready; document.body.dataset.ready = '1';
</script></body></html>"""


def run_donut(browser, base, peaches: Path, report):
    out = OUT / 'donut'
    out.mkdir(parents=True, exist_ok=True)
    fonts_link = f"<link rel='stylesheet' href='{FONTS}'>"
    for tag, fonts in (('', ''), ('-fonts', fonts_link)):
        (out / f'harness{tag}.html').write_text(DONUT_HARNESS.format(fonts=fonts, fix=FIX, module=DONUT_MODULE, hostile=json.dumps(HOSTILE_CSS)), encoding='utf-8')
    page = browser.new_page()
    page.goto(f'{base}/.qa-output/vf-04-misc/donut/harness.html?state=base')
    page.wait_for_selector('body[data-ready="1"]')
    inputs = page.evaluate(f"(async () => {{ const f = await import('{FIX}/peaches-test-donut/fixtures.mjs'); return {{ base: f.DONUT_BASE, ...f.DONUT_STATES }}; }})()")
    page.close()
    comp = {'component': 'donut', 'method': 'static measure string (dax_eval); other states by explicit substitution of the four dash arrays/offsets and two texts; 400 x 400, DPR 2', 'pairs': []}
    states = [('base', False, False), ('base', True, False), ('other', True, False), ('three', True, False), ('one', True, False), ('base', True, True)]
    for key, fonts, hostile in states:
        name = key + ('-fonts' if fonts else '') + ('-hostile' if hostile else '')
        page_html = ("<!DOCTYPE html><html><head><meta charset='utf-8'>" + (fonts_link if fonts else '')
                     + "<style>html,body{margin:0;background:#FFFFFF;overflow:hidden}</style></head><body>" + donut_measure(peaches, inputs[key]) + '</body></html>')
        assert 'https://' not in page_html.replace('http://www.w3.org', '')
        (out / f'upstream-{name}.html').write_text(page_html, encoding='utf-8')
        shots = {}
        for side, url in (('upstream', f'upstream-{name}.html'), ('adaptation', f"harness{'-fonts' if fonts else ''}.html?state={key}" + ('&hostile=1' if hostile else ''))):
            pg = new_page(browser, 400, 400)
            pg.goto(f'{base}/.qa-output/vf-04-misc/donut/{url}', wait_until='networkidle')
            if side == 'adaptation':
                pg.wait_for_selector('body[data-ready="1"]')
            pg.evaluate('document.fonts.ready')
            pg.wait_for_timeout(200)
            shots[side] = out / f'{side}-{name}.png'
            pg.screenshot(path=str(shots[side]))
            pg.close()
        record(report, comp, name, compare(shots['upstream'], shots['adaptation'], out / f'compare-{name}.png'), 0.01, {'dax': DONUT_DAX, 'fonts': 'vendored Jost/Cormorant on both sides' if fonts else 'none (as the measure loads none)'})
    report['components'].append(comp)

    def interact(page, res, scheme):
        res['svgs'] = page.evaluate("document.querySelectorAll('.wtd-svg[role=img]').length")
        res['titled'] = page.evaluate("[...document.querySelectorAll('.wtd-svg')].every((s) => s.querySelector('title').textContent.length > 10)")
        return [] if res['svgs'] == 4 and res['titled'] else [f"donuts {res['svgs']}, titled {res['titled']}"]
    demo_checks(browser, base, report, 'donut', f'{FIX}/peaches-test-donut/demo.html', '.wtd', 'svg', interact=interact)


if __name__ == '__main__':
    sys.exit(main())
