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
from dax_eval import DaxEval  # noqa: E402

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


def demo_checks(browser, base, report, key, url, box_sel, inner_sel, interact=None, reduce_selector=None):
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
            page.wait_for_timeout(300)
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
def quantize(src: Path, dst: Path):
    from PIL import Image
    Image.open(src).convert('RGB').quantize(256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(dst, optimize=True)


EVIDENCE_KEEP = {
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
                quantize(OUT / key / f'compare-{state}.png', EVIDENCE / f'{key}--compare-{state}.png')
            for width in (1440, 390, 320):
                if (OUT / key / f'demo-{width}.png').is_file():
                    quantize(OUT / key / f'demo-{width}.png', EVIDENCE / f'{key}--demo-{width}.png')
        (EVIDENCE / name).write_text(json.dumps(report, indent=2), encoding='utf-8')
        print(f'evidence copied to {EVIDENCE.relative_to(ROOT)}')
    print(f"{len(report['failures'])} failure(s)")
    return 1 if report['failures'] else 0


def run_ranking(browser, base, city, report):  # defined below once the component exists
    raise NotImplementedError


def run_donut(browser, base, peaches, report):  # defined below once the component exists
    raise NotImplementedError


if __name__ == '__main__':
    sys.exit(main())
