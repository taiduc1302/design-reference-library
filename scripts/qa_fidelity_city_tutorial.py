#!/usr/bin/env python3
"""VF-04 browser QA for the City Sustainability Scorecard tutorial walkthrough (components/fidelity/city-tutorial).

Evidence produced:
0. Source checks: the pinned clone is at the pin with a clean tree; the adaptation's TUTORIALS geometry equals
   report-layouts/city.json (every tutorial group: HTML visual box + measure, arrow shape box + angle, image
   buttons by their decoded SVG text, Background Filter) and the step order equals the bookmark chain read from
   the clone (src/Report/bookmarks: each Next/Start button shows the next group, each Close/Finish hides all).
1. Card diffs: every page step (5 pages x 7) — the pinned DAX string (scripts/dax_eval.py) placed in an HTML
   Content visual at its report box (5 px padding, 16 px / 1.5, border-box, transparent) over the Background
   Filter, versus the adaptation mounted on the same 1280 x 720 canvas with its buttons and arrow hidden; clip
   = the visual's box, DPR 2.
2. Composition diffs: the same page plus the image buttons drawn from their report sourceUrl SVGs (object-fit
   contain) and the arrow polygon, versus the adaptation as shipped (full canvas, DPR 2).
3. Crop comparison with docs/screenshots/temporal-analysis.png (Temporal Analysis, step 3 of 7): geometry of
   card, arrow, buttons, progress bar and text blocks, and a masked pixel diff; the difference map is drawn on
   the adaptation's render (the author's screenshot is never copied into the repository).
4. Behaviour on demo.html and the harness: open/next/back/close, focus moved/trapped/returned, Esc, arrow keys,
   targetsFor marking, 24 px hit areas, reduced motion, forced colours, hostile host CSS, widths
   1440/1024/768/390/320 x motion (no horizontal overflow, sheet inside the viewport), no console errors, no
   non-local requests.
5. Attachment to the City page shell (components/fidelity/city-dashboard, used read-only): its Tutorial button opens
   the overlay over its canvas, the step-2 arrow lands next to its filter icon, Esc returns focus; sheet at 768 px.

Usage:
    python scripts/qa_fidelity_city_tutorial.py --upstream PATH/to/city-sustainability-scorecard [--evidence]
"""
from __future__ import annotations

import argparse
import json
import math
import re
import shutil
import subprocess
import sys
import urllib.parse
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from qa_fidelity_peaches_kpi import compare as _compare, known_names, serve, ROOT  # noqa: E402
from dax_eval import DaxEval  # noqa: E402

PIN = '87020be37c73b8b5e34c91407919987e55e75780'
OUT = ROOT / '.qa-output' / 'vf-04-city-tutorial'
EVIDENCE = ROOT / 'docs' / 'evidence' / 'vf-04-city-tutorial'
DIR = '/components/fidelity/city-tutorial'
LAYOUT = ROOT / 'catalog' / 'visual-fidelity' / 'report-layouts' / 'city.json'
SCREENSHOT = 'docs/screenshots/temporal-analysis.png'
PAGES = {'executive-summary': 'Executive Summary', 'performance': 'Performance', 'ranking': 'Ranking',
         'temporal-analysis': 'Temporal Analysis', 'ten-year-overview': '10 Year Overview'}
BUTTON_TEXT = {'CLOSE': 'close', 'NEXT': 'next', 'Start Tutorial': 'start', 'Close Tutorial and Explore': 'finish'}
BELL_WAIT_MS = 3500  # the bell's 6 s "calmPulse" keeps opacity 1 from 2.7 s to 6 s after it starts; both sides wait into that window
HOSTILE = ('div{padding:3px;line-height:2;display:flex} span{letter-spacing:1px} p{margin:1em 0;font-size:18px} h2{font-size:30px;margin:20px 0} '
           'strong{font-weight:300} ul{padding-left:40px;list-style:disc} li{margin:6px 0;display:list-item} '
           'button{background:pink;border:2px solid red;padding:6px 10px;font:16px serif} svg{width:100%;height:auto} *{box-sizing:content-box}')


def compare(a, b, out):
    """Changed-pixel percentage (max channel difference > 24), with the comparison sheet written to `out`."""
    stats = _compare(a, b, out)
    return round(100 * stats['changed_pixel_ratio'], 2), stats['changed_blocks']


HARNESS = """<!DOCTYPE html><html><head><meta charset='utf-8'>
<link rel='stylesheet' href='{dir}/city-tutorial.css'>
<style>html,body{{margin:0;background:#fff;overflow:hidden}} #t{{display:block;position:relative;width:1280px;height:720px}}</style></head><body>
<main id='t'></main>
<script type='module'>
import {{ mountTutorial }} from '{dir}/city-tutorial.mjs';
const q = new URLSearchParams(location.search);
const add = (text) => {{ const s = document.createElement('style'); s.textContent = text; document.head.append(s); }};
if (q.get('hostile')) add({hostile!r});
if (q.get('only') === 'card') add('.ctu-btn,.ctu-arrow{{visibility:hidden}}');
window.__h = mountTutorial(document.querySelector('#t'), {{ page: q.get('page'), step: Number(q.get('step')), layout: 'canvas', focus: false }});
document.body.dataset.ready = '1';
</script></body></html>"""

SHELL = """<!DOCTYPE html><html><head><meta charset='utf-8'>
<link rel='stylesheet' href='/components/fidelity/city-dashboard/city-dashboard.css'>
<link rel='stylesheet' href='{dir}/city-tutorial.css'>
<style>html,body{{margin:0;background:#fff}} .shell{{position:relative;width:min(100%,1920px)}}
.tut-host{{position:absolute;left:0;top:0;width:100%;aspect-ratio:16/9;pointer-events:none}}</style></head><body>
<div class='shell'><div id='dash'></div><div class='tut-host' id='tut'></div></div>
<script type='module'>
// Attachment as described in docs/handoff/city-tutorial.md: the shell is used read-only.
import {{ mountExecutiveSummary }} from '/components/fidelity/city-dashboard/city-dashboard.mjs';
import {{ BASE }} from '/components/fidelity/city-dashboard/fixtures.mjs';
import {{ mountTutorial }} from '{dir}/city-tutorial.mjs';
const SHELL_TARGETS = {{ 'filter-icon': 'filter', 'kpi-cards': 'livability', 'metric-tiles': 'tiles', 'view-toggle': 'toggle', 'page-navigator': 'nav' }};
const dash = document.querySelector('#dash'), host = document.querySelector('#tut');
let tutorial = null;
mountExecutiveSummary(dash, BASE, {{ onAction(action) {{
  if (action !== 'tutorial' || tutorial?.isOpen) return;
  tutorial = mountTutorial(host, {{ page: 'executive-summary', trigger: dash.querySelector("[data-action='tutorial']"),
    targetsFor: (s) => (s.target ? dash.querySelector(`[data-visual='${{SHELL_TARGETS[s.target.key]}}']`) : null) }});
  window.__t = tutorial;
}} }});
document.body.dataset.ready = '1';
</script></body></html>"""


# ---------------------------------------------------------------- layout (independent of the JS)
def decode_svg(url: str) -> str:
    return urllib.parse.unquote(url.split(',', 1)[1])


def hover_url(visual) -> str:
    return next(e['sourceUrl'] for e in visual['objects']['image'] if e.get('_selector', {}).get('id') == 'hover')


def button_kind(visual) -> tuple[str, str]:
    for entry in visual['objects'].get('image', []):
        if entry.get('_selector', {}).get('id') == 'default':
            svg = decode_svg(entry['sourceUrl'])
            for text, kind in BUTTON_TEXT.items():
                if f'>{text}<' in svg:
                    return kind, entry['sourceUrl']
    raise ValueError(f'unknown button art in {visual["title"]}')


def layout_steps():
    """Per page: the tutorial groups in z order with their measure, boxes and button art, from city.json."""
    lay = json.loads(LAYOUT.read_text(encoding='utf-8'))
    pages = {}
    for key, name in PAGES.items():
        page = next(p for p in lay['pages'] if p['name'] == name)
        vis = page['visuals']
        groups = sorted([v for v in vis if v['type'] == 'group' and (v.get('title') or '').startswith('Tutorial')], key=lambda v: v['z'])
        steps = []
        for g in groups:
            kids = [v for v in vis if v.get('parent') == g['id']]
            s = {'group': g['folder'], 'group_id': g['id'], 'buttons': {}, 'arrow': None}
            for k in kids:
                a = k['abs']
                b = [round(a['x'], 2), round(a['y'], 2), round(a['width'], 2), round(a['height'], 2)]
                if k['type'] == 'shape' and k['title'].startswith('Background Filter'):
                    fill = k['objects']['fill'][0]
                    s['dim'] = {'color': fill['fillColor'], 'transparency': fill['transparency'], 'radius': k['objects']['shape'][0].get('roundEdge', 0)}
                elif k['type'].startswith('htmlContent'):
                    s['measure'] = k['fields'][0].split('.', 1)[1]
                    s['visual'] = b + [k['z']]
                elif k['type'] == 'shape':
                    s['arrow'] = b + [k['objects']['rotation'][0]['angle'], k['z']]
                    s['arrow_style'] = (k['objects']['shape'][0]['tileShape'], k['objects']['fill'][0]['fillColor'], k['objects']['outline'][0]['lineColor'])
                elif k['type'] == 'image':
                    kind, url = button_kind(k)
                    s['buttons'][kind] = {'box': b + [k['z']], 'url': url, 'hover': hover_url(k), 'id': k['id']}
                elif k['type'] == 'group':
                    for c in [v for v in vis if v.get('parent') == k['id']]:
                        kind, url = button_kind(c)
                        ca = c['abs']
                        s['buttons'][kind] = {'box': [round(ca['x'], 2), round(ca['y'], 2), round(ca['width'], 2), round(ca['height'], 2), k['z']], 'url': url, 'hover': hover_url(c), 'id': c['id']}
            steps.append(s)
        pages[key] = {'section': page['folder'], 'section_id': page['id'], 'steps': steps}
    return pages


def measure_path(up: Path, measure_name: str) -> str:
    m = re.match(r'Tutorial Page (\d) - (\d\d) (.+)$', measure_name)
    hits = sorted((up / 'dax' / '02-tutorial-walkthrough').glob(f'Tutorial-Page-{m[1]}---{m[2]}-*.dax'))
    assert len(hits) == 1, (measure_name, hits)
    head = hits[0].read_text(encoding='utf-8').splitlines()[0]
    assert head.strip() == f'-- Measure: {measure_name}', (head, measure_name)
    return hits[0].relative_to(up).as_posix()


def bookmark_chain(up: Path, layout: dict):
    """For every tutorial button: the groups its bookmark shows (read from the clone's bookmarks)."""
    report = up / 'src' / 'Report'
    marks = {}
    for bdir in (report / 'bookmarks').iterdir():
        b = json.loads((bdir / 'bookmark.json').read_text(encoding='utf-8'))
        shown = set()
        for vg in (bdir / 'sections').glob('*/visualContainerGroups.json'):
            for gid, st in json.loads(vg.read_text(encoding='utf-8')).items():
                if not st.get('isHidden'):
                    shown.add(gid)
        marks[b['name']] = {'name': b['displayName'], 'shown': shown, 'section': (b.get('explorationState') or {}).get('activeSection')}
    out = {}
    for key, page in layout.items():
        links = {}
        for vc in (report / 'sections' / page['section'] / 'visualContainers').iterdir():
            cfg = json.loads((vc / 'config.json').read_text(encoding='utf-8'))
            for link in ((cfg.get('singleVisual') or {}).get('vcObjects') or {}).get('visualLink', []):
                bm = ((link.get('properties') or {}).get('bookmark') or {}).get('expr', {}).get('Literal', {}).get('Value')
                if bm:
                    links[cfg['name']] = marks.get(bm.strip("'"))
        out[key] = links
    return out


# ---------------------------------------------------------------- upstream pages
def dim_css(dim):
    color = dim['color'].lstrip('#')
    r, g, b = (int(color[i:i + 2], 16) for i in (0, 2, 4))
    return f"position:absolute;left:0;top:0;width:1280px;height:720px;background:rgba({r},{g},{b},{round(1 - dim['transparency'] / 100, 4)});border-radius:{dim['radius']}px"


def arrow_svg(arrow):
    x, y, w, h, angle, z = arrow
    i = 0.5
    tl, tr, bl, br = (i, i), (w - i, i), (i, h - i), (w - i, h - i)
    pts = {0: (tl, bl, br), 90: (tl, tr, bl), 180: (tl, tr, br), 270: (tr, br, bl)}[int(angle) % 360]
    points = ' '.join(f'{px:g},{py:g}' for px, py in pts)
    return (f"<svg style='position:absolute;left:{x}px;top:{y}px;width:{w}px;height:{h}px;z-index:{z};overflow:visible' viewBox='0 0 {w} {h}' preserveAspectRatio='none'>"
            f"<polygon points='{points}' fill='#4A9B9B' stroke='#357B7B' stroke-width='1'/></svg>")


def upstream_page(html: str, step: dict, composition: bool) -> str:
    x, y, w, h, z = step['visual']
    parts = [f"<div style='{dim_css(step['dim'])}'></div>",
             f"<div class='v' style='position:absolute;left:{x}px;top:{y}px;width:{w}px;height:{h}px;z-index:{z};padding:5px;overflow:hidden;font-size:16px;line-height:1.5'>{html}</div>"]
    if composition:
        for b in step['buttons'].values():
            bx, by, bw, bh, bz = b['box']
            parts.append(f"<img alt='' src=\"{b['url']}\" style='position:absolute;left:{bx}px;top:{by}px;width:{bw}px;height:{bh}px;z-index:{bz};object-fit:contain'>")
        if step['arrow']:
            parts.append(arrow_svg(step['arrow']))
    return ("<!DOCTYPE html><html><head><meta charset='utf-8'><style>html,body{margin:0;background:#fff;overflow:hidden}"
            ".v,.v *,.v *::before,.v *::after{box-sizing:border-box}</style></head><body>"
            f"<div style='position:relative;width:1280px;height:720px;overflow:hidden'>{''.join(parts)}</div></body></html>")


def clip_of(box):
    x, y, w, h = box[:4]
    x0, y0 = math.floor(x), math.floor(y)
    return {'x': x0, 'y': y0, 'width': min(1280, math.ceil(x + w)) - x0, 'height': min(720, math.ceil(y + h)) - y0}


# ---------------------------------------------------------------- crop geometry
def near(p, ref, tol):
    return all(abs(a - b) <= tol for a, b in zip(p, ref))


def first(seq, pred, default=None):
    return next((v for v in seq if pred(v)), default)


def geometry(img, card, arrow, close, nxt):
    """Edges found by colour in a canvas-aligned RGB image (same code for the screenshot and the adaptation)."""
    px = img.load()
    teal, outline = (0x4A, 0x9B, 0x9B), (0x35, 0x7B, 0x7B)
    is_teal = lambda p: near(p, teal, 34)
    is_arrow = lambda p: near(p, teal, 34) or near(p, outline, 34)
    bright = lambda p: sum(p) / 3
    g = {}
    cx0, cx1 = int(card['x']) - 15, int(card['x'] + card['w']) + 15
    mid = int(card['y'] + card['h'] / 2)
    cx = int(card['x'] + card['w'] / 2)
    g['card_left'] = first(range(cx, cx0, -1), lambda x: is_teal(px[x, mid]))
    g['card_right'] = first(range(cx, cx1), lambda x: is_teal(px[x, mid]))
    col_x = int(card['x'] + card['w']) - 6
    g['card_top'] = first(range(mid, int(card['y']) - 15, -1), lambda y: is_teal(px[col_x, y]))
    g['card_bottom'] = first(range(mid, int(card['y'] + card['h']) + 15), lambda y: is_teal(px[col_x, y]))
    ax, ay = int(arrow['x']) + 3, int(arrow['y']) + 3
    g['arrow_top'] = first(range(int(arrow['y']) - 6, int(arrow['y']) + 12), lambda y: is_arrow(px[ax, y]))
    g['arrow_left'] = first(range(int(arrow['x']) - 6, int(arrow['x']) + 12), lambda x: is_arrow(px[x, ay]))
    if g['arrow_left'] is not None:
        g['arrow_top_leg_end'] = first(range(g['arrow_left'], int(arrow['x'] + arrow['w']) + 8), lambda x: not is_arrow(px[x, ay]))
    if g['arrow_top'] is not None:
        g['arrow_left_leg_end'] = first(range(g['arrow_top'], int(arrow['y'] + arrow['h']) + 8), lambda y: not is_arrow(px[ax, y]))

    def bbox(x0, y0, x1, y1, pred):
        pts = [(x, y) for y in range(y0, y1) for x in range(x0, x1) if pred(px[x, y])]
        if not pts:
            return None
        xs, ys = [p[0] for p in pts], [p[1] for p in pts]
        return [min(xs), min(ys), max(xs), max(ys)]

    g['close_bbox'] = bbox(int(close['x']) - 4, int(close['y']) - 4, int(close['x'] + close['w']) + 4, int(close['y'] + close['h']) + 3, lambda p: bright(p) > 70)
    g['next_bbox'] = bbox(int(nxt['x']) - 4, int(nxt['y']) - 3, int(nxt['x'] + nxt['w']) + 4, int(nxt['y'] + nxt['h']) + 4, is_teal)
    cr, cb = int(card['x'] + card['w']), int(card['y'] + card['h'])
    g['progress_fill_bbox'] = bbox(cr - 60, cb - 20, cr - 4, cb - 6, is_teal)
    left, top = int(card['x']) + 12, int(card['y'])
    g['kicker_bbox'] = bbox(left, top + 14, left + 200, top + 34, is_teal)
    g['title_bbox'] = bbox(left, top + 36, left + 200, top + 62, lambda p: bright(p) > 200)
    g['lead_bbox'] = bbox(left, top + 66, cr - 12, cb - 40, lambda p: bright(p) > 120)
    return g


def crop_compare(shot_path: Path, port_path: Path, port_boxes: dict, out_map: Path):
    from PIL import Image, ImageChops, ImageDraw
    shot = Image.open(shot_path).convert('RGB')
    port = Image.open(port_path).convert('RGB')
    # The author's screenshot is the 1280 x 720 page cropped by 1 px at top/left (1277 x 717), as found for VF-05.
    canvas_shot = Image.new('RGB', (1280, 720), (255, 255, 255))
    canvas_shot.paste(shot, (1, 1))
    card, arrow, close, nxt = (port_boxes[k] for k in ('card', 'arrow', 'close', 'next'))
    g_shot = geometry(canvas_shot, card, arrow, close, nxt)
    g_port = geometry(port, card, arrow, close, nxt)
    deltas = {}
    for k in g_port:
        a, b = g_shot.get(k), g_port.get(k)
        if a is None or b is None:
            deltas[k] = None
        elif isinstance(a, list):
            deltas[k] = max(abs(x - y) for x, y in zip(a, b))
        else:
            deltas[k] = abs(a - b)
    # Masked pixel diff over the tutorial's own pixels (card, arrow triangle, buttons); the page under the dim differs by design.
    mask = Image.new('L', (1280, 720), 0)
    d = ImageDraw.Draw(mask)
    d.rounded_rectangle((card['x'], card['y'], card['x'] + card['w'] - 1, card['y'] + card['h'] - 1), radius=6, fill=255)
    pts = {90: [(arrow['x'], arrow['y']), (arrow['x'] + arrow['w'], arrow['y']), (arrow['x'], arrow['y'] + arrow['h'])]}[int(arrow['angle'])]
    d.polygon(pts, fill=255)
    for b in (close, nxt):
        d.rectangle((b['x'], b['y'], b['x'] + b['w'], b['y'] + b['h']), fill=255)
    diff = ImageChops.difference(canvas_shot, port).convert('L').point(lambda v: 255 if v > 40 else 0)
    diff = ImageChops.multiply(diff, mask)
    changed = diff.histogram()[255]
    total = sum(mask.histogram()[255:])
    region = (int(card['x']) - 30, int(arrow['y']) - 20, int(card['x'] + card['w']) + 20, int(card['y'] + card['h']) + 16)
    heat = Image.blend(port, Image.new('RGB', port.size, (255, 255, 255)), 0.35)
    heat.paste((220, 0, 80), mask=diff)
    outside = Image.new('RGB', port.size, (40, 40, 40))
    heat.paste(outside, mask=mask.point(lambda v: 0 if v else 110))
    heat.crop(region).resize(((region[2] - region[0]) * 2, (region[3] - region[1]) * 2), Image.NEAREST).save(out_map)
    return {'masked_diff_pct': round(100 * changed / total, 2), 'threshold': 40, 'offset_px': [1, 1],
            'geometry_screenshot': g_shot, 'geometry_adaptation': g_port, 'max_delta_px': deltas}


# ---------------------------------------------------------------- main
def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--upstream', type=Path, required=True)
    ap.add_argument('--evidence', action='store_true')
    ap.add_argument('--only', help='comma-separated page-step keys (e.g. performance-7): card/composition diffs only, for iteration')
    args = ap.parse_args()
    layout = layout_steps()
    only = set(known_names(ap, '--only', args.only, [f'{k}-{i + 1}' for k, p in layout.items() for i in range(len(p['steps']))])) or None
    up = args.upstream.resolve()
    head = subprocess.run(['git', '-C', str(up), 'rev-parse', 'HEAD'], capture_output=True, text=True, check=True).stdout.strip()
    dirty = subprocess.run(['git', '-C', str(up), 'status', '--porcelain'], capture_output=True, text=True, check=True).stdout.strip()
    if head != PIN:
        sys.exit(f'upstream HEAD {head} != pin {PIN}')
    if dirty:
        sys.exit(f'upstream clone is not clean:\n{dirty}')
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    (OUT / 'harness.html').write_text(HARNESS.format(dir=DIR, hostile=HOSTILE), encoding='utf-8')
    (OUT / 'shell.html').write_text(SHELL.format(dir=DIR), encoding='utf-8')
    harness = '/.qa-output/vf-04-city-tutorial/harness.html'

    chain = bookmark_chain(up, layout)
    report = {'upstream': {'repository': 'gusbavia/city-sustainability-scorecard', 'commit': PIN, 'clean_tree': True,
                           'paths': sorted({measure_path(up, s['measure']) for p in layout.values() for s in p['steps']}),
                           'layout': 'catalog/visual-fidelity/report-layouts/city.json (src/Report/sections/00{1..5}_*)', 'bookmarks': 'src/Report/bookmarks'},
              'source_checks': [], 'cards': [], 'compositions': [], 'crop': {}, 'behaviour': [], 'viewports': [], 'failures': []}
    fail = report['failures']

    def check(name, ok, detail=''):
        report['behaviour'].append({'check': name, 'pass': bool(ok), 'detail': detail})
        print(f'{name}: {"PASS" if ok else "FAIL"} {detail}')
        if not ok:
            fail.append(f'{name} {detail}')

    def source_check(name, ok, detail=''):
        report['source_checks'].append({'check': name, 'pass': bool(ok), 'detail': detail})
        print(f'[source] {name}: {"PASS" if ok else "FAIL"} {detail}')
        if not ok:
            fail.append(f'{name} {detail}')

    source_check('23 distinct measures across the tutorial groups', len(report['upstream']['paths']) == 23, str(len(report['upstream']['paths'])))

    from playwright.sync_api import sync_playwright
    server, base = serve()
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            report['browser'] = f'Chromium {browser.version} (Playwright, headless)'
            pg = browser.new_page()
            pg.goto(f'{base}{harness}?page=temporal-analysis&step=1')
            tutorials = pg.evaluate(f"async () => JSON.parse(JSON.stringify((await import('{DIR}/city-tutorial.mjs')).TUTORIALS))")
            measures = pg.evaluate(f"async () => JSON.parse(JSON.stringify((await import('{DIR}/city-tutorial.mjs')).MEASURES))")
            pg.close()

            # ---- 0. geometry and sequence vs the report
            for key, page in layout.items():
                t = tutorials[key]
                problems = []
                if len(t['steps']) != len(page['steps']):
                    problems.append(f'{len(t["steps"])} steps vs {len(page["steps"])} groups')
                for s, ref in zip(t['steps'], page['steps']):
                    m = measures[s['measure']]
                    if m['measureName'] != ref['measure']:
                        problems.append(f'step {s["n"]}: measure {m["measureName"]} != {ref["measure"]}')
                    if m['source'] != measure_path(up, ref['measure']):
                        problems.append(f'step {s["n"]}: path {m["source"]}')
                    v = s['visual']
                    if [v['x'], v['y'], v['w'], v['h'], v['z']] != ref['visual']:
                        problems.append(f'step {s["n"]}: visual {v} != {ref["visual"]}')
                    a = s['arrow']
                    if (a and [a['x'], a['y'], a['w'], a['h'], a['angle'], a['z']]) != (ref['arrow'] or None):
                        problems.append(f'step {s["n"]}: arrow {a} != {ref["arrow"]}')
                    if ref['arrow'] and ref['arrow_style'] != ('triangleRight', '#4A9B9B', '#357B7B'):
                        problems.append(f'step {s["n"]}: arrow style {ref["arrow_style"]}')
                    got = {b['kind']: [b['x'], b['y'], b['w'], b['h'], b['z']] for b in s['buttons']}
                    want = {k: b['box'] for k, b in ref['buttons'].items()}
                    if got != want:
                        problems.append(f'step {s["n"]}: buttons {got} != {want}')
                    if ref['dim'] != {'color': t['dim']['color'], 'transparency': t['dim']['transparency'], 'radius': t['dim']['radius']}:
                        problems.append(f'step {s["n"]}: dim {ref["dim"]} != {t["dim"]}')
                    if s['group'] != ref['group']:
                        problems.append(f'step {s["n"]}: group {s["group"]} != {ref["group"]}')
                source_check(f'{key}: TUTORIALS geometry equals report-layouts/city.json', not problems, '; '.join(problems[:3]))
                # sequence: Next/Start of group i shows group i+1; Close/Finish shows none
                seq = []
                for i, ref in enumerate(page['steps']):
                    for kind, b in ref['buttons'].items():
                        bm = chain[key].get(b['id'])
                        shown = [j for j, other in enumerate(page['steps']) if bm and other['group_id'] in bm['shown']]
                        expect = [i + 1] if kind in ('next', 'start') else []
                        if shown != expect:
                            seq.append(f'group {i + 1} {kind} -> {bm and bm["name"]} shows {shown}, expected {expect}')
                        if bm and bm['section'] not in (layout[key]['section_id'], layout['temporal-analysis']['section_id']):
                            seq.append(f'group {i + 1} {kind}: bookmark on another page')
                ok = not seq
                detail = '; '.join(seq[:3])
                if key == 'ten-year-overview':
                    # The copies on "10 Year Overview" point at the Temporal page's bookmarks (SOURCE.md N4): recorded, not a failure.
                    report['source_checks'].append({'check': f'{key}: buttons open the Temporal page bookmarks (N4)', 'pass': True, 'detail': detail})
                    print(f'[source] {key}: bookmark chain recorded (N4): {detail[:120]}')
                else:
                    source_check(f'{key}: Next/Start open the next group, Close/Finish hide all (bookmarks)', ok, detail)

            # ---- 1. + 2. card and composition diffs
            for key, page in layout.items():
                for i, ref in enumerate(page['steps']):
                    n = i + 1
                    if only and f'{key}-{n}' not in only:
                        continue
                    path = measure_path(up, ref['measure'])
                    html = DaxEval((up / path).read_text(encoding='utf-8'), {}).render()
                    bell = 'calmPulse' in html
                    wait = BELL_WAIT_MS if bell else 400
                    name = f'{key}-{n}'
                    for kind, composition in (('card', False), ('composition', True)):
                        (OUT / f'upstream-{kind}-{name}.html').write_text(upstream_page(html, ref, composition), encoding='utf-8')
                        clip = clip_of(ref['visual']) if kind == 'card' else {'x': 0, 'y': 0, 'width': 1280, 'height': 720}
                        shots, overflow = {}, {}
                        for side, url in (('upstream', f'{base}/.qa-output/vf-04-city-tutorial/upstream-{kind}-{name}.html'),
                                          ('adaptation', f'{base}{harness}?page={key}&step={n}' + ('&only=card' if kind == 'card' else ''))):
                            pg = browser.new_page(viewport={'width': 1280, 'height': 720}, device_scale_factor=2)
                            pg.goto(url, wait_until='networkidle')
                            if side == 'adaptation':
                                pg.wait_for_selector('body[data-ready="1"]')
                            pg.wait_for_timeout(wait)
                            sel = '.v' if side == 'upstream' else '.ctu-v'
                            overflow[side] = pg.evaluate(f"() => {{ const v = document.querySelector('{sel}'); return v.scrollHeight - v.clientHeight; }}")
                            shots[side] = OUT / f'{side}-{kind}-{name}.png'
                            pg.screenshot(path=str(shots[side]), clip=clip)
                            pg.close()
                        pct, blocks = compare(shots['upstream'], shots['adaptation'], OUT / f'compare-{kind}-{name}.png')
                        row = {'page': key, 'step': n, 'measure': ref['measure'], 'dax': path, 'size': ref['visual'][2:4] if kind == 'card' else [1280, 720],
                               'clip': clip, 'diff_pct': pct}
                        if kind == 'card':
                            row['content_overflow_px'] = overflow
                            report['cards'].append(row)
                        else:
                            report['compositions'].append(row)
                        print(f'{kind:11} {name:22} {ref["measure"][:44]:44} diff {pct:6.2f} %' + (f'  overflow {overflow}' if kind == 'card' and max(overflow.values()) > 0 else ''))
                        if kind == 'card' and pct > 0.0:
                            fail.append(f'card {name}: {pct} % > 0 %')
                        if kind == 'composition' and (pct > 1.0 or blocks):
                            fail.append(f'composition {name}: {pct} % and {blocks} blocks differ')

            if only:
                browser.close()
                raise SystemExit(print(f'--only run: {len(fail)} failure(s)', *fail, sep='\n  - ') or (1 if fail else 0))
            # ---- 3. crop comparison with the author's screenshot (Temporal Analysis, step 3 of 7)
            pg = browser.new_page(viewport={'width': 1280, 'height': 720}, device_scale_factor=1)
            pg.goto(f'{base}{harness}?page=temporal-analysis&step=3', wait_until='networkidle')
            pg.wait_for_selector('body[data-ready="1"]')
            pg.wait_for_timeout(400)
            boxes = pg.evaluate("""() => {
                const r = (el) => { const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; };
                const s = window.__h.element;
                const a = s.querySelector('.ctu-arrow');
                return { card: r(s.querySelector('.ctu-card')), arrow: { ...r(a), angle: 90 },
                         close: r(s.querySelector(".ctu-btn[data-kind='close']")), next: r(s.querySelector(".ctu-btn[data-kind='next']")) };
            }""")
            pg.screenshot(path=str(OUT / 'crop-adaptation.png'))
            pg.close()
            crop = crop_compare(up / SCREENSHOT, OUT / 'crop-adaptation.png', boxes, OUT / 'crop-diff-map.png')
            crop['screenshot'] = SCREENSHOT
            crop['boxes_adaptation'] = boxes
            report['crop'] = crop
            print(f'crop vs {SCREENSHOT}: masked diff {crop["masked_diff_pct"]} %, max geometry deltas {crop["max_delta_px"]}')
            worst = max((v for v in crop['max_delta_px'].values() if v is not None), default=99)
            missing = [k for k, v in crop['max_delta_px'].items() if v is None]
            check('crop geometry within 3 px of the author screenshot', worst <= 3 and not missing, f'max {worst} px; missing {missing}')

            # ---- 4. behaviour
            demo = f'{base}{DIR}/demo.html'
            page = browser.new_page(viewport={'width': 1440, 'height': 900})
            errors, foreign = [], []
            page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('request', lambda r: foreign.append(r.url) if not r.url.startswith(base) and not r.url.startswith('data:') else None)
            page.goto(f'{demo}?page=temporal-analysis', wait_until='networkidle')
            page.wait_for_selector('body[data-ready="1"]')
            state = "() => { const d = document.querySelector('.ctu-dialog'); return d ? { step: Number(document.querySelector('.ctu').dataset.step), layout: document.querySelector('.ctu').dataset.layout, active: document.activeElement === d ? 'dialog' : (document.activeElement.dataset.kind || document.activeElement.id || document.activeElement.tagName), inside: d.contains(document.activeElement), label: document.getElementById(d.getAttribute('aria-labelledby')).textContent, modal: d.getAttribute('aria-modal'), role: d.getAttribute('role') } : null; }"
            page.focus('#open')
            page.keyboard.press('Enter')
            page.wait_for_timeout(150)
            s = page.evaluate(state)
            check('open: dialog semantics, labelled by the step title, focus moved into it',
                  s and s['role'] == 'dialog' and s['modal'] == 'true' and s['label'] == 'Temporal Analysis' and s['active'] == 'dialog' and s['layout'] == 'canvas', str(s))
            seen = set()
            for _ in range(5):
                page.keyboard.press('Tab')
                s = page.evaluate(state)
                seen.add(s['active'])
                if not s['inside']:
                    break
            check('Tab is trapped inside the step (step 1: Close, Start)', s['inside'] and seen == {'close', 'start'}, str(sorted(seen)))
            page.keyboard.press('Shift+Tab')
            check('Shift+Tab stays inside', page.evaluate(state)['inside'])
            page.click(".ctu-btn[data-kind='start']")
            s = page.evaluate(state)
            check('Start Tutorial opens step 2 (Next keeps focus on Next)', s['step'] == 2 and s['active'] == 'next', str(s))
            page.keyboard.press('Enter')
            s = page.evaluate(state)
            check('Enter on Next opens step 3, focus stays on Next', s['step'] == 3 and s['active'] == 'next', str(s))
            status = page.inner_text('.ctu-sr[role="status"]')
            check('step change announced in the status region', 'Step 3 of 7' in status and 'Trend Line Chart' in status, status)
            page.keyboard.press('ArrowRight')
            check('ArrowRight moves to step 4', page.evaluate(state)['step'] == 4)
            page.keyboard.press('ArrowLeft')
            check('ArrowLeft moves back to step 3', page.evaluate(state)['step'] == 3)
            page.focus(".ctu-btn[data-kind='close']")
            page.keyboard.press('Shift+Tab')
            back = page.evaluate("() => { const b = document.activeElement; return { kind: b.dataset.kind, opacity: getComputedStyle(b).opacity }; }")
            check('Back is reachable by keyboard and visible when focused', back == {'kind': 'back', 'opacity': '1'}, str(back))
            page.keyboard.press('Enter')
            s = page.evaluate(state)
            check('Back opens step 2', s['step'] == 2 and s['active'] == 'back', str(s))
            page.mouse.move(5, 5)
            hidden = page.evaluate("() => { document.activeElement.blur(); return getComputedStyle(document.querySelector(\".ctu-btn[data-kind='back']\")).opacity; }")
            check('Back is invisible in the canvas without keyboard focus', hidden == '0', hidden)
            page.hover(".ctu-btn[data-kind='next']")
            imgs = page.evaluate("""() => [...document.querySelectorAll(".ctu-btn[data-kind='next'] img")].map((i) => [getComputedStyle(i).display, i.getAttribute('src')])""")
            want = layout['temporal-analysis']['steps'][1]['buttons']['next']
            check('hover swaps to the report hover art (sourceUrl selector "hover")', [d for d, _ in imgs] == ['none', 'block'] and imgs[0][1] == want['url'] and imgs[1][1] == want['hover'],
                  str([d for d, _ in imgs]))
            page.mouse.move(5, 5)
            marked = page.evaluate("() => [...document.querySelectorAll('[data-tutorial-target]')].map((e) => e.dataset.key + ':' + e.dataset.tutorialTarget)")
            check('targetsFor marks the step target', marked == ['filter-icon:filter-icon'], str(marked))
            # hit areas: 24 px targets without changing the drawing
            hit = page.evaluate("""() => {
                const at = (b, dx, dy) => { const r = b.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2 + dx, r.y + dy); };
                const close = document.querySelector(".ctu-btn[data-kind='close']"), next = document.querySelector(".ctu-btn[data-kind='next']");
                const cr = close.getBoundingClientRect(), nr = next.getBoundingClientRect();
                const k = Number(getComputedStyle(document.querySelector('.ctu')).getPropertyValue('--ctu-k'));
                return { k, closeAbove: at(close, 0, -6) === close, nextBelow: at(next, 0, nr.height + 6) === next,
                         closeHit: Math.round(Math.max(cr.height, 24) * 100) / 100, separate: at(next, 0, 1) === next && at(close, 0, cr.height - 1) === close };
            }""")
            check('pointer targets extend to 24 px (Close upward, Next downward) and stay separate', hit['closeAbove'] and hit['nextBelow'] and hit['separate'], str(hit))
            page.keyboard.press('Escape')
            page.wait_for_timeout(100)
            gone = page.evaluate("() => ({ open: !!document.querySelector('.ctu'), focus: document.activeElement.id, marked: document.querySelectorAll('[data-tutorial-target]').length })")
            check('Esc closes and returns focus to the trigger', gone == {'open': False, 'focus': 'open', 'marked': 0}, str(gone))
            # in-canvas trigger, run to the end
            page.click('.ctud-trigger')
            for _ in range(6):
                page.keyboard.press('ArrowRight')
            s = page.evaluate(state)
            check('step 7 is the last step (ArrowRight stops)', s['step'] == 7, str(s))
            page.keyboard.press('ArrowRight')
            check('ArrowRight on the last step does nothing', page.evaluate(state)['step'] == 7)
            page.click(".ctu-btn[data-kind='finish']")
            done = page.evaluate("() => ({ open: !!document.querySelector('.ctu'), focus: document.activeElement.className })")
            check('Close Tutorial and Explore closes and returns focus to the page trigger', done == {'open': False, 'focus': 'ctud-trigger'}, str(done))
            page.click('#open')
            page.click(".ctu-btn[data-kind='close']")
            check('Close closes', page.evaluate("() => !document.querySelector('.ctu')"))
            # onClose reasons through the API
            reasons = page.evaluate(f"""async () => {{
                const {{ mountTutorial }} = await import('{DIR}/city-tutorial.mjs');
                const host = document.querySelector('#overlay'); const out = [];
                for (const how of ['escape', 'finish', 'api']) {{
                  const h = mountTutorial(host, {{ page: 'ranking', step: how === 'finish' ? 7 : 2, onClose: (e) => out.push(e.reason + '@' + e.step) }});
                  if (how === 'escape') document.activeElement.dispatchEvent(new KeyboardEvent('keydown', {{ key: 'Escape', bubbles: true }}));
                  else if (how === 'finish') document.querySelector(".ctu-btn[data-kind='finish']").click();
                  else h.close();
                }}
                return out;
            }}""")
            check('onClose reports the reason and step', reasons == ['escape@2', 'finish@7', 'api@2'], str(reasons))
            check('no console errors', not errors, '; '.join(errors[:3]))
            check('no non-local requests', not foreign, '; '.join(foreign[:3]))
            page.close()

            # reduced motion: the bell pulse stops
            for motion, expect in (('no-preference', True), ('reduce', False)):
                page = browser.new_page(viewport={'width': 1440, 'height': 900}, reduced_motion=motion)
                page.goto(f'{demo}?page=performance&step=7&open=1', wait_until='networkidle')
                page.wait_for_selector('.ctu')
                n = page.evaluate('() => document.getAnimations().length')
                check(f'bell pulse {"runs" if expect else "stops"} with prefers-reduced-motion: {motion}', (n > 0) == expect, f'{n} animation(s)')
                page.close()

            # forced colours
            page = browser.new_page(viewport={'width': 1280, 'height': 720}, forced_colors='active')
            page.goto(f'{base}{harness}?page=temporal-analysis&step=3', wait_until='networkidle')
            page.wait_for_selector('body[data-ready="1"]')
            fc = page.evaluate("() => ({ label: getComputedStyle(document.querySelector(\".ctu-btn[data-kind='next'] .ctu-btn__label\")).display, art: getComputedStyle(document.querySelector('.ctu-btn__img')).display, border: getComputedStyle(document.querySelector('.ctu-btn')).borderTopStyle })")
            page.screenshot(path=str(OUT / 'forced-colors.png'))
            check('forced colours: buttons show system-coloured text labels', fc == {'label': 'block', 'art': 'none', 'border': 'solid'}, str(fc))
            page.close()

            # hostile host CSS
            shots = {}
            for side, q in (('plain', ''), ('hostile', '&hostile=1')):
                for key, n in (('temporal-analysis', 3), ('executive-summary', 5), ('performance', 7)):
                    page = browser.new_page(viewport={'width': 1280, 'height': 720}, reduced_motion='reduce')
                    page.goto(f'{base}{harness}?page={key}&step={n}{q}', wait_until='networkidle')
                    page.wait_for_selector('body[data-ready="1"]')
                    page.wait_for_timeout(200)
                    shots[(side, key)] = OUT / f'hostile-{side}-{key}.png'
                    page.screenshot(path=str(shots[(side, key)]))
                    page.close()
            for key in ('temporal-analysis', 'executive-summary', 'performance'):
                pct, _ = compare(shots[('plain', key)], shots[('hostile', key)], OUT / f'compare-hostile-{key}.png')
                check(f'hostile host CSS leaves {key} unchanged', pct == 0.0, f'{pct} %')

            # widths x motion on the demo
            for width in (1440, 1024, 768, 390, 320):
                for motion in ('no-preference', 'reduce'):
                    page = browser.new_page(viewport={'width': width, 'height': 860}, reduced_motion=motion)
                    errs = []
                    page.on('pageerror', lambda e: errs.append(str(e)))
                    page.on('console', lambda msg: errs.append(msg.text) if msg.type == 'error' else None)
                    page.goto(f'{demo}?page=temporal-analysis&step=3&open=1', wait_until='networkidle')
                    page.wait_for_selector('.ctu')
                    page.wait_for_timeout(500)
                    res = page.evaluate("""() => {
                        const root = document.querySelector('.ctu'), d = root.querySelector('.ctu-dialog');
                        const frame = document.querySelector('#frame').getBoundingClientRect();
                        const card = root.querySelector('.ctu-card').getBoundingClientRect();
                        const sheet = d.getBoundingClientRect();
                        const btns = [...root.querySelectorAll('.ctu-btn')].filter((b) => getComputedStyle(b).opacity !== '0').map((b) => b.getBoundingClientRect());
                        return { layout: root.dataset.layout, frame: Math.round(frame.width), over: document.scrollingElement.scrollWidth - innerWidth,
                                 inside: root.dataset.layout === 'sheet'
                                   ? sheet.left >= -0.5 && sheet.right <= innerWidth + 0.5 && sheet.bottom <= innerHeight + 0.5 && sheet.top >= 0
                                   : card.left >= frame.left - 0.5 && card.right <= frame.right + 0.5,
                                 minTarget: Math.round(Math.min(...btns.map((b) => Math.min(b.width, b.height))) * 10) / 10,
                                 anims: document.getAnimations().length };
                    }""")
                    want = 'canvas' if res['frame'] >= 1000 else 'sheet'
                    ok = res['over'] <= 0 and res['inside'] and res['layout'] == want and not errs and (motion == 'no-preference' or res['anims'] == 0) \
                        and (res['layout'] == 'canvas' or res['minTarget'] >= 44)
                    report['viewports'].append({'width': width, 'motion': motion, **res, 'errors': errs, 'pass': ok})
                    print(f'demo {width}px {motion}: {"PASS" if ok else "FAIL"} {res}')
                    if not ok:
                        fail.append(f'demo {width} {motion}: {res} {errs}')
                    if motion == 'no-preference':
                        page.screenshot(path=str(OUT / f'demo-{width}.png'))
                    if width == 390 and motion == 'no-preference':
                        # sheet keyboard loop: Back, Close, Next
                        page.keyboard.press('Tab')
                        order = []
                        for _ in range(4):
                            order.append(page.evaluate('() => document.activeElement.dataset.kind || document.activeElement.className'))
                            page.keyboard.press('Tab')
                        check('sheet: Tab cycles Back, Close, Next', order == ['back', 'close', 'next', 'back'], str(order))
                    page.close()

            # ---- 5. attached to the City page shell (Executive Summary, components/fidelity/city-dashboard, read-only)
            for width in (1280, 768):
                page = browser.new_page(viewport={'width': width, 'height': 860}, reduced_motion='reduce')
                errs = []
                page.on('pageerror', lambda e: errs.append(str(e)))
                page.on('console', lambda msg: errs.append(msg.text) if msg.type == 'error' else None)
                page.goto(f'{base}/.qa-output/vf-04-city-tutorial/shell.html', wait_until='networkidle')
                page.wait_for_selector('body[data-ready="1"]')
                page.click("[data-action='tutorial']")
                page.wait_for_selector('.ctu')
                layout_ = page.evaluate("() => document.querySelector('.ctu').dataset.layout")
                if width == 1280:
                    page.keyboard.press('ArrowRight')
                    fit = page.evaluate("""() => {
                        const t = document.querySelector("[data-tutorial-target]"), a = document.querySelector('.ctu-arrow');
                        const r = t.getBoundingClientRect(), ar = a.getBoundingClientRect();
                        return { target: t.dataset.visual + ':' + t.dataset.tutorialTarget, dx: Math.round(r.left - ar.right), dy: Math.round(ar.top - r.bottom) };
                    }""")
                    page.screenshot(path=str(OUT / 'shell-1280-step2.png'))
                    # the arrow (pointing up-right) sits just below-left of the filter icon it explains
                    check('shell 1280: Tutorial button opens the canvas overlay; step 2 arrow points at the shell filter icon',
                          layout_ == 'canvas' and fit['target'] == 'filter:filter-icon' and -10 <= fit['dx'] <= 20 and -10 <= fit['dy'] <= 40, str(fit))
                else:
                    page.screenshot(path=str(OUT / 'shell-768-step1.png'))
                    over = page.evaluate('() => document.scrollingElement.scrollWidth - innerWidth')
                    check('shell 768: the stacked shell gets the bottom sheet', layout_ == 'sheet' and over <= 0, f'{layout_}, overflow {over}')
                page.keyboard.press('Escape')
                back = page.evaluate("() => ({ open: !!document.querySelector('.ctu'), focus: document.activeElement.dataset.action || document.activeElement.tagName })")
                check(f'shell {width}: Esc closes and returns focus to the shell Tutorial button', back == {'open': False, 'focus': 'tutorial'} and not errs, f'{back} {errs[:2]}')
                page.close()
            browser.close()
    finally:
        server.shutdown()

    (OUT / 'report.json').write_text(json.dumps(report, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    if args.evidence:
        from PIL import Image
        if EVIDENCE.exists():
            shutil.rmtree(EVIDENCE)
        EVIDENCE.mkdir(parents=True)
        keep = ['compare-card-executive-summary-2.png', 'compare-card-executive-summary-3.png', 'compare-card-executive-summary-5.png',
                'compare-card-executive-summary-6.png', 'compare-card-performance-7.png', 'compare-card-temporal-analysis-3.png',
                'compare-composition-temporal-analysis-3.png', 'crop-adaptation.png', 'crop-diff-map.png', 'forced-colors.png',
                'demo-1440.png', 'demo-768.png', 'demo-390.png', 'demo-320.png', 'shell-1280-step2.png', 'shell-768-step1.png']
        for name in keep:
            img = Image.open(OUT / name).convert('RGB')
            if name.startswith('compare-composition') or name == 'crop-adaptation.png' or name == 'forced-colors.png':
                img = img.resize((img.width // 2, img.height // 2)) if img.width > 1500 else img
            img.quantize(colors=128).save(EVIDENCE / name, optimize=True)
        shutil.copy(OUT / 'report.json', EVIDENCE / 'report.json')
    print(f'{len(fail)} failure(s)')
    for f in fail:
        print('  -', f)
    sys.exit(1 if fail else 0)


if __name__ == '__main__':
    main()
