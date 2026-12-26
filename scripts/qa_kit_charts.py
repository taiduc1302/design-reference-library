#!/usr/bin/env python3
"""Browser QA for the chart kit (components/kit/charts).

1. EQUIVALENCE — for every pair in components/kit/charts/examples/equivalence.mjs the fidelity port's chart
   (source page's data and options, port stylesheet only) and the kit chart (same data in the uniform shape,
   port stylesheet + kit-charts.css) are rendered at the port's size in the same Chromium and pixel-diffed.
   Required: 0 changed pixels and a maximum channel difference of 0.
   Pairs marked `approx` (the Assisted Report style) lay their plot out from measured label widths: there the
   mounted chart and the string render that is given a real measurer (options.measure) must be at 0, and the plain
   string render, which estimates the widths, is reported with its difference and held under APPROX_LIMIT.
2. GENERALITY — components/kit/charts/examples/gallery.html (every chart, every style, the fictional
   "Harbourline Ferry Network" data incl. stress cases) at 1440/1024/768/390/320 px with and without reduced
   motion: no horizontal overflow of the page or of any chart, every chart has an accessible name, no console
   errors, no request leaves 127.0.0.1.
3. Keyboard path of the tooltips (focus, arrow keys, Home/End, Escape), a hostile host stylesheet (charts must
   not change), forced colours (charts stay visible, system colours).
4. TYPES — the chart types that the kit draws with its own code (stacked bars, donut, waterfall, calendar, bullet,
   scatter): at 1440/390/320 px no two labels overlap, none is cut off or larger than its part; the pointer finds the
   ring part from the ring and from its legend row; the arrow keys of the calendar move by a day and by a week; in
   forced colours every part has a sign of its own; textures appear only with options.patterns or in forced colours.

Nothing from an upstream checkout is needed or executed; the ports' own QA scripts cover port-versus-source.

Usage
    python scripts/qa_kit_charts.py [--only equivalence,gallery,keyboard,hostile,forced,types] [--case line.city,...] [--evidence]
"""
from __future__ import annotations

import argparse
import json
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from qa_fidelity_peaches_kpi import compare, known_names, serve, ROOT  # noqa: E402

OUT = ROOT / '.qa-output' / 'kit-charts'
EVIDENCE = ROOT / 'docs' / 'evidence' / 'kit-charts'
GALLERY = '/components/kit/charts/examples/gallery.html'
WIDTHS = (1440, 1024, 768, 390, 320)
# Largest share of changed pixels allowed for a string render with estimated label widths (pairs marked `approx`).
# Measured on 2026-12-25: see the `estimate` entries of the report.
APPROX_LIMIT = 0.03

HOSTILE_CSS = ("body{font-family:Georgia,serif;line-height:2;letter-spacing:2px;text-transform:uppercase;color:#f0f;font-size:21px}"
               " div div,div span,div p{padding:3px;margin:4px;line-height:2.2;font-size:20px;font-weight:900;background:yellow}"
               " p{margin:1em 0;line-height:1.8;font-size:18px} h3,h4{font-size:24px;font-weight:800;margin:1em 0}"
               " article,section{padding:20px;background:pink;border:3px solid red} strong{font-weight:300;color:red}"
               " svg{width:100%;height:auto;display:block} img{display:block;width:100%;max-width:100%;height:auto}"
               " ul,ol{padding-left:40px;list-style:decimal} li{margin:6px 0} button{padding:12px;font-size:20px}"
               " table{border:4px solid red;font-size:22px} td,th{padding:14px;border:2px solid blue} figure{margin:40px}"
               " *{box-sizing:content-box}")

HARNESS = """<!DOCTYPE html><html lang='en'><head><meta charset='utf-8'><title>kit chart equivalence</title>
<style>html,body{margin:0;background:#FFFFFF} #t{position:absolute;left:0;top:0;overflow:hidden}</style></head><body><div id='t'></div>
<script type='module'>
const q = new URLSearchParams(location.search);
const { EQUIVALENCE } = await import('/components/kit/charts/examples/equivalence.mjs');
async function run(e, side) {
  const sheets = [...e.css, ...(side === 'port' ? [] : ['/components/kit/charts/kit-charts.css'])];
  await Promise.all(sheets.map((href) => new Promise((done) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; l.onload = l.onerror = done; document.head.append(l); })));
  await document.fonts.ready;
  const t = document.querySelector('#t');
  t.style.width = e.size.width + 'px'; t.style.height = e.size.height + 'px'; t.style.background = e.background;
  const frame = side === 'port' ? e.portFrame : e.kitFrame;
  let slot = t;
  if (frame) { t.innerHTML = frame; slot = t.querySelector('[data-slot]'); }
  await (side === 'port' ? e.port(slot) : side === 'mounted' ? e.kitMount(slot) : side === 'exact' ? e.kitExact(slot) : e.kit(slot));
  await document.fonts.ready;
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
}
const e = EQUIVALENCE[q.get('case')];
if (e) await run(e, q.get('side'));
document.body.dataset.ready = '1';
</script></body></html>"""


def shrink(src: Path, dst: Path, max_width: int = 1100):
    """Evidence image at most max_width wide, in full colour: a reduced palette turned the reds brown."""
    from PIL import Image
    im = Image.open(src).convert('RGB')
    if im.width > max_width:
        im = im.resize((max_width, round(im.height * max_width / im.width)), Image.LANCZOS)
    im.save(dst, optimize=True)


class Watch:
    """Console errors, page errors and non-local requests of a page."""

    def __init__(self, page, base, report, where):
        self.report, self.where, self.base = report, where, base
        page.on('console', lambda m: m.type == 'error' and self.fail(f'console error: {m.text[:200]}'))
        page.on('pageerror', lambda e: self.fail(f'page error: {str(e)[:200]}'))
        page.on('request', self.request)

    def request(self, req):
        if not (req.url.startswith(self.base) or req.url.startswith('data:') or req.url.startswith('blob:')):
            self.fail(f'non-local request: {req.url[:120]}')

    def fail(self, text):
        self.report['failures'].append(f'{self.where}: {text}')


def run_equivalence(browser, base, report, only_cases):
    ctx = browser.new_context(viewport={'width': 1300, 'height': 800}, device_scale_factor=2, reduced_motion='reduce')
    page = ctx.new_page()
    Watch(page, base, report, 'equivalence')
    page.goto(f'{base}/.qa-output/kit-charts/harness.html?case=__list__')
    cases = page.evaluate("import('/components/kit/charts/examples/equivalence.mjs').then((m) => Object.entries(m.EQUIVALENCE).map(([k, e]) => ({ key: k, title: e.title, size: e.size, mounted: typeof e.kitMount === 'function', exact: typeof e.kitExact === 'function', approx: !!e.approx })))")
    out = OUT / 'equivalence'
    out.mkdir(parents=True, exist_ok=True)
    for name in sorted(set(only_cases or []) - {c['key'] for c in cases}):
        report['failures'].append(f"equivalence: unknown case {name}; use {', '.join(c['key'] for c in cases)}")
    for case in cases:
        key = case['key']
        if only_cases and key not in only_cases:
            continue
        shots = {}
        sides = ('port', 'kit') + (('mounted',) if case['mounted'] else ()) + (('exact',) if case['exact'] else ())
        for side in sides:
            page.goto(f'{base}/.qa-output/kit-charts/harness.html?case={key}&side={side}')
            page.wait_for_selector('body[data-ready="1"]', state='attached', timeout=20000)
            shots[side] = out / f'{key}--{side}.png'
            page.screenshot(path=str(shots[side]), clip={'x': 0, 'y': 0, 'width': case['size']['width'], 'height': case['size']['height']})
        result = compare(shots['port'], shots['kit'], out / f'{key}--compare.png')
        ink = page.evaluate("(() => { const t = document.querySelector('#t'); return t.querySelectorAll('svg *, img, table, li, span').length; })()")
        note = ''
        if case['approx']:
            # the plain string render estimates label widths: report it, hold it under the limit, require 0 of the exact render
            if not (case['exact'] and case['mounted']):
                report['failures'].append(f'equivalence {key}: an approx pair needs kitExact and kitMount')
                continue
            exact = compare(shots['port'], shots['exact'], out / f'{key}--compare-exact.png')
            entry = {'case': key, 'title': case['title'], 'size': case['size'], 'dpr': 2, **exact, 'kit_elements': ink, 'compared': 'string render with options.measure', 'estimate': result}
            if result['changed_pixel_ratio'] > APPROX_LIMIT:
                report['failures'].append(f"equivalence {key} (estimated label widths): changed {result['changed_pixel_ratio'] * 100:.3f} %, over the limit of {APPROX_LIMIT * 100:.1f} %")
            note = f", estimated widths {result['changed_pixel_ratio'] * 100:.2f} % ({result['changed_blocks']} blocks)"
            result = exact
        else:
            entry = {'case': key, 'title': case['title'], 'size': case['size'], 'dpr': 2, **result, 'kit_elements': ink}
        report['equivalence'].append(entry)
        if result['changed_pixel_ratio'] != 0 or result['max_diff'] != 0:
            report['failures'].append(f"equivalence {key}: changed {result['changed_pixel_ratio'] * 100:.3f} %, max channel diff {result['max_diff']}")
        if not ink:
            report['failures'].append(f'equivalence {key}: the kit side rendered nothing')
        if case['mounted']:
            mounted = compare(shots['port'], shots['mounted'], out / f'{key}--compare-mounted.png')
            entry['mounted'] = mounted
            if mounted['changed_pixel_ratio'] != 0 or mounted['max_diff'] != 0:
                report['failures'].append(f"equivalence {key} (mounted): changed {mounted['changed_pixel_ratio'] * 100:.3f} %, max channel diff {mounted['max_diff']}")
        print(f"  equivalence {key}: {result['changed_pixel_ratio'] * 100:.2f} % (max diff {result['max_diff']})" + (f", mounted {entry['mounted']['changed_pixel_ratio'] * 100:.2f} % (max diff {entry['mounted']['max_diff']})" if case['mounted'] else '') + note)
    ctx.close()


CHART_AUDIT = """(() => {
  const doc = document.documentElement;
  const out = { pageOverflow: doc.scrollWidth - window.innerWidth, charts: [] };
  for (const root of document.querySelectorAll('[data-kc]')) {
    const id = root.closest('[data-case]')?.dataset.case ?? root.dataset.kc;
    const box = root.getBoundingClientRect();
    const named = [...root.querySelectorAll('[role="img"], img, table, [role="group"], ol[aria-label], [role="list"]')].filter((el) => {
      const label = el.getAttribute('aria-label') || el.getAttribute('alt') || (el.getAttribute('aria-labelledby') && document.getElementById(el.getAttribute('aria-labelledby'))?.textContent) || el.querySelector(':scope > title, :scope > caption')?.textContent || '';
      return label.trim().length > 3;
    }).length;
    let spill = 0;
    for (const el of root.querySelectorAll('.kc__canvas *')) {
      if (el.closest('.kc-sr') || el.closest('[data-kc-scroll]')) continue;
      const b = el.getBoundingClientRect();
      if (b.width && b.height) spill = Math.max(spill, b.right - box.right, box.left - b.left);
    }
    out.charts.push({ id, style: root.dataset.kcStyle, chart: root.dataset.kc, width: Math.round(box.width), height: Math.round(box.height), right: Math.round(box.right), named, spill: Math.round(spill * 10) / 10, scrollOverflow: root.scrollWidth - root.clientWidth });
  }
  return out;
})()"""


def open_gallery(browser, base, report, where, width, reduced, query='', **ctx_args):
    ctx = browser.new_context(viewport={'width': width, 'height': 900}, device_scale_factor=1, reduced_motion='reduce' if reduced else 'no-preference', **ctx_args)
    page = ctx.new_page()
    Watch(page, base, report, where)
    page.goto(f'{base}{GALLERY}?qa=1{query}')
    page.wait_for_selector('body[data-ready="1"]', state='attached', timeout=30000)
    if not reduced:
        page.wait_for_timeout(2600)  # entrance motion (2.2 s) settles
    return ctx, page


def run_gallery(browser, base, report, evidence_shots):
    out = OUT / 'gallery'
    out.mkdir(parents=True, exist_ok=True)
    for width in WIDTHS:
        for reduced in (False, True):
            where = f"gallery {width}px{' reduced-motion' if reduced else ''}"
            ctx, page = open_gallery(browser, base, report, where, width, reduced)
            audit = page.evaluate(CHART_AUDIT)
            entry = {'width': width, 'reduced_motion': reduced, 'charts': len(audit['charts']), 'page_overflow_px': audit['pageOverflow'],
                     'max_chart_spill_px': max([c['spill'] for c in audit['charts']] or [0])}
            report['gallery'].append(entry)
            if audit['pageOverflow'] > 0:
                report['failures'].append(f"{where}: page overflows horizontally by {audit['pageOverflow']} px")
            if not audit['charts']:
                report['failures'].append(f'{where}: no charts rendered')
            for c in audit['charts']:
                if c['right'] > width + 0.5 or c['spill'] > 1 or c['scrollOverflow'] > 1:
                    report['failures'].append(f"{where}: {c['id']} ({c['style']}) overflows (right {c['right']}, spill {c['spill']}, scroll {c['scrollOverflow']})")
                if not c['named']:
                    report['failures'].append(f"{where}: {c['id']} ({c['style']}) has no accessible name")
                if c['height'] < 8:
                    report['failures'].append(f"{where}: {c['id']} ({c['style']}) collapsed to {c['height']} px")
            if reduced:
                moving = page.evaluate("document.querySelectorAll('.kc animate, .kc animateTransform').length + [...document.querySelectorAll('.kc *')].filter((el) => { const s = getComputedStyle(el); return s.animationName !== 'none' && s.animationPlayState === 'running' && parseFloat(s.animationDuration) > 0; }).length")
                entry['moving_elements'] = moving
                if moving:
                    report['failures'].append(f'{where}: {moving} element(s) still animate under reduced motion')
            shot = out / f"gallery-{width}{'-reduced' if reduced else ''}.png"
            page.screenshot(path=str(shot), full_page=True)
            if reduced and width in (1440, 390, 320):
                evidence_shots.append((shot, f'gallery-{width}.png'))
            if width == 1440 and reduced:
                report['gallery_cases'] = [{k: c[k] for k in ('id', 'chart', 'style', 'width', 'height')} for c in audit['charts']]
            print(f"  {where}: {len(audit['charts'])} charts, page overflow {audit['pageOverflow']} px, max spill {entry['max_chart_spill_px']} px")
            ctx.close()


def run_keyboard(browser, base, report):
    ctx, page = open_gallery(browser, base, report, 'keyboard', 1024, True)
    plots = page.evaluate("[...document.querySelectorAll('.kc__plot[tabindex]')].map((p) => p.closest('[data-case]')?.dataset.case ?? p.closest('[data-kc]').dataset.kc)")
    seen = 0
    for case in plots:
        sel = f'[data-case="{case}"] .kc__plot[tabindex]'
        page.focus(sel)
        focus_ring = page.evaluate(f"getComputedStyle(document.querySelector('{sel}')).outlineStyle")
        steps = []
        for key in ('ArrowRight', 'ArrowRight', 'End', 'Home', 'ArrowLeft'):
            page.keyboard.press(key)
            steps.append(page.evaluate(f"(() => {{ const r = document.querySelector('[data-case=\"{case}\"]'); const t = r.querySelector('.kc-tip'); const b = t.getBoundingClientRect(); const p = r.querySelector('.kc__plot').getBoundingClientRect(); return {{ on: t.dataset.on === 'true' && getComputedStyle(t).visibility === 'visible', text: t.textContent, live: r.querySelector('.kc-live').textContent, inside: b.left >= p.left - 1 && b.right <= p.right + 1, cursor: !r.querySelector('.kc-cursor').hidden }}; }})()"))
        page.keyboard.press('Escape')
        closed = page.evaluate(f"document.querySelector('[data-case=\"{case}\"] .kc-tip').dataset.on !== 'true'")
        texts = [s['text'] for s in steps]
        count = int(page.evaluate(f"document.querySelector('{sel}').dataset.kcPoints"))
        entry = {'case': case, 'points': count, 'tooltip_on_every_step': all(s['on'] for s in steps), 'inside_plot': all(s['inside'] for s in steps), 'live_region': all(bool(s['live'].strip()) for s in steps),
                 'cursor': all(s['cursor'] for s in steps), 'escape_closes': closed, 'focus_visible': focus_ring != 'none', 'distinct_tooltips': len(set(texts)), 'first': texts[0][:80]}
        report['keyboard'].append(entry)
        ok = all(entry[k] for k in ('tooltip_on_every_step', 'inside_plot', 'live_region', 'cursor', 'escape_closes', 'focus_visible')) and len(set(texts)) >= min(2, count)
        if not ok:
            report['failures'].append(f'keyboard {case}: {json.dumps(entry)[:300]}')
        seen += 1
    if not seen:
        report['failures'].append('keyboard: no focusable chart in the gallery')
    # tab order reaches the charts
    page.evaluate('document.activeElement.blur()')
    page.keyboard.press('Tab')
    report['keyboard_first_tab_stop'] = page.evaluate("document.activeElement?.className ?? ''")
    print(f'  keyboard: {seen} interactive charts walked')
    ctx.close()


def run_hostile(browser, base, report, evidence_shots):
    out = OUT / 'hostile'
    out.mkdir(parents=True, exist_ok=True)
    shots = {}
    for mode in ('plain', 'hostile'):
        ctx, page = open_gallery(browser, base, report, f'hostile ({mode})', 1024, True, query='&bare=1' + ('&hostile=1' if mode == 'hostile' else ''))
        if mode == 'hostile':
            page.add_style_tag(content=HOSTILE_CSS)
            page.evaluate("window.dispatchEvent(new Event('resize'))")
            page.wait_for_timeout(300)
        cases = page.evaluate("[...document.querySelectorAll('[data-case]')].map((el) => el.dataset.case)")
        for case in cases:
            el = page.query_selector(f'[data-case="{case}"] [data-kc]')
            if el is None:
                report['failures'].append(f'hostile {case} ({mode}): no chart drawn')
                continue
            path = out / f'{case}--{mode}.png'
            el.scroll_into_view_if_needed()
            el.screenshot(path=str(path))
            shots.setdefault(case, {})[mode] = path
        ctx.close()
    for case, pair in shots.items():
        if len(pair) < 2:
            report['failures'].append(f'hostile {case}: drawn only {" and ".join(pair)}')
            continue
        from PIL import Image
        a, b = Image.open(pair['plain']), Image.open(pair['hostile'])
        if a.size != b.size:
            report['hostile'].append({'case': case, 'size_plain': a.size, 'size_hostile': b.size})
            report['failures'].append(f'hostile {case}: size changed {a.size} -> {b.size}')
            continue
        result = compare(pair['plain'], pair['hostile'], out / f'{case}--compare.png')
        report['hostile'].append({'case': case, **result})
        if result['changed_pixel_ratio'] > 0 or result['max_diff'] > 0:
            report['failures'].append(f"hostile {case}: {result['changed_pixel_ratio'] * 100:.3f} % of pixels changed under the hostile host stylesheet (max channel difference {result['max_diff']})")
    print(f"  hostile: {len(shots)} charts compared")


def run_forced(browser, base, report, evidence_shots):
    out = OUT / 'forced'
    out.mkdir(parents=True, exist_ok=True)
    ctx, page = open_gallery(browser, base, report, 'forced-colors', 1024, True, forced_colors='active')
    active = page.evaluate("matchMedia('(forced-colors: active)').matches")
    audit = page.evaluate(CHART_AUDIT)
    # every chart must still show marks: count painted, non-transparent SVG shapes / bars
    marks = page.evaluate("""[...document.querySelectorAll('[data-kc]')].map((root) => {
      const id = root.closest('[data-case]')?.dataset.case ?? root.dataset.kc;
      const els = [...root.querySelectorAll('.kc__canvas path, .kc__canvas circle, .kc__canvas rect, .kc__canvas polygon, .kc__canvas polyline, .kc__canvas line, .kc__canvas [class*="bar"], .kc__canvas img, .kc__canvas td, .kc__canvas text, .kc__canvas .kcp-pill')];
      const visible = els.filter((el) => { const s = getComputedStyle(el); const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0 && s.visibility !== 'hidden' && s.opacity !== '0'; }).length;
      return { id, visible, empty: root.dataset.empty === 'true' };
    })""")
    for m in marks:
        if not m['visible'] and not m['empty']:
            report['failures'].append(f"forced-colors {m['id']}: no visible marks")
    if not active:
        report['failures'].append('forced-colors: emulation not active')
    if audit['pageOverflow'] > 0:
        report['failures'].append(f"forced-colors: page overflows by {audit['pageOverflow']} px")
    shot = out / 'gallery-forced-colors.png'
    page.screenshot(path=str(shot), full_page=True)
    evidence_shots.append((shot, 'gallery-forced-colors.png'))
    report['forced_colors'] = {'emulated': active, 'charts': len(marks), 'charts_without_marks': [m['id'] for m in marks if not m['visible'] and not m['empty']]}
    print(f"  forced colours: {len(marks)} charts checked")
    ctx.close()


TEXT_AUDIT = """[...document.querySelectorAll('svg.kcx')].map((svg) => {
  const id = svg.closest('[data-case]').dataset.case;
  const frame = svg.getBoundingClientRect();
  const texts = [...svg.querySelectorAll('text')].map((t) => { const b = t.getBoundingClientRect(); return { t: t.firstChild?.data ?? '', x0: b.left, x1: b.right, y0: b.top + 2, y1: b.bottom - 2, on: t.classList.contains('kcx__on') && t.parentNode.querySelector('.kcm').getBoundingClientRect().toJSON() }; });
  const faults = [];
  texts.forEach((a, i) => {
    if (a.x0 < frame.left - 1 || a.x1 > frame.right + 1 || a.y0 < frame.top - 1 || a.y1 > frame.bottom + 1) faults.push(`"${a.t}" is cut off at the edge`);
    if (a.on && (a.x0 < a.on.left - 0.5 || a.x1 > a.on.right + 0.5 || a.y0 < a.on.top - 0.5 || a.y1 > a.on.bottom + 0.5)) faults.push(`"${a.t}" is larger than its part`);
    for (const b of texts.slice(i + 1)) if (Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.5 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 0.5) faults.push(`"${a.t}" and "${b.t}" overlap`);
  });
  return { id, texts: texts.length, faults };
})"""
# what a reader sees of each part in forced colours: its fill or its dashes, and whether its texture (or its growing square) is shown
SIGN_AUDIT = """[...document.querySelectorAll('svg.kcx')].map((svg) => {
  const signs = new Map();
  for (const g of svg.querySelectorAll('.kcx__legend [data-kc-t], g[data-kc-t]')) {
    const m = g.querySelector('.kcp-line') ?? g.querySelector('.kcm'); if (!m) continue; // a line is told by its dashes
    const t = g.querySelector('.kcm-t'); const s = getComputedStyle(m);
    const shape = m.classList.contains('kcp-line') ? s.strokeDasharray : m.classList.contains('kcm-dot') ? (m.getAttribute('d') ?? m.tagName).replace(/[-\\d.\\s]/g, '') : '';
    signs.set(g.getAttribute('style').split(',')[0], `${s.fill} ${s.stroke} ${t && getComputedStyle(t).display !== 'none' ? t.getAttribute('fill').replace(/.*-/, '') : 'plain'} ${shape}`);
  }
  const cells = [...svg.querySelectorAll('.kcm-size')];
  return { id: svg.closest('[data-case]').dataset.case, parts: signs.size, signs: new Set(signs.values()).size, cells: cells.length, hidden: cells.filter((c) => getComputedStyle(c).display === 'none').length };
})"""


def run_types(browser, base, report):
    """The chart types of the kit's own: labels at three widths, pointer and arrow keys, signs without colour."""
    entry = report['types'] = {'texts': {}, 'pointer': 0, 'signs': []}
    for width in (1440, 390, 320):
        ctx, page = open_gallery(browser, base, report, f'types {width}px', width, True)
        audit = page.evaluate(TEXT_AUDIT)
        entry['texts'][width] = sum(c['texts'] for c in audit)
        if len(audit) < 6 or not entry['texts'][width]:
            report['failures'].append(f'types {width}px: only {len(audit)} charts found')
        for c in audit:
            report['failures'].extend(f"types {width}px {c['id']}: {f}" for f in c['faults'][:6])
        if width == 1440:
            tip = lambda case: page.evaluate(f"(() => {{ const t = document.querySelector('[data-case=\"{case}\"] .kc-tip'); return t.dataset.on === 'true' ? t.textContent : ''; }})()")
            # donut: the label of a part and its legend row lead to the same part, the hole and the far corner to none
            for name in ('Harbour Loop', 'North Quay', 'Airport Link'):
                k = page.evaluate(f"[...document.querySelectorAll('[data-case=\"donut\"] .kcx__cat')].findIndex((t) => t.textContent === '{name}')")
                for where, sel in (('ring', f"[...document.querySelectorAll('[data-case=\"donut\"] .kcx__on')][{k}]"), ('legend', f"[...document.querySelectorAll('[data-case=\"donut\"] .kcx__cat')][{k}]")):
                    page.evaluate(f"{sel}.scrollIntoView({{ block: 'center' }})")
                    x, y = page.evaluate(f"(() => {{ const b = {sel}.getBoundingClientRect(); return [(b.left + b.right) / 2, (b.top + b.bottom) / 2]; }})()")
                    page.mouse.move(x, y)
                    entry['pointer'] += 1
                    if not tip('donut').startswith(name):
                        report['failures'].append(f"types donut: the pointer on the {where} of {name} shows '{tip('donut')[:60]}'")
            x, y = page.evaluate("(() => { const b = document.querySelector('[data-case=\"donut\"] .kcx__big').getBoundingClientRect(); return [(b.left + b.right) / 2, (b.top + b.bottom) / 2]; })()")
            page.mouse.move(x, y)
            entry['pointer'] += 1
            if tip('donut'):
                report['failures'].append(f"types donut: the pointer in the hole shows '{tip('donut')[:60]}'")
            page.mouse.move(2, 2)
            # calendar: Down is the next day, Right the next week, and an arrow that leaves the chart stays where it is
            page.focus('[data-case="calendar"] .kc__plot[tabindex]')
            steps = []
            for key in ('Home', 'ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowLeft', 'End', 'ArrowRight'):
                page.keyboard.press(key)
                steps.append(tip('calendar'))
            expected = ['Wed, Jan 1', 'Thu, Jan 2', 'Thu, Jan 9', 'Wed, Jan 8', 'Wed, Jan 1', 'Wed, Jan 1', 'Wed, Dec 31', 'Wed, Dec 31']
            entry['calendar_keys'] = [s[:12] for s in steps]
            if any(not s.startswith(e + ',') for s, e in zip(steps, expected)):
                report['failures'].append(f'types calendar: arrow keys lead to {steps}, expected {expected}')
        ctx.close()
    ctx, page = open_gallery(browser, base, report, 'types forced-colors', 1024, True, forced_colors='active')
    for c in page.evaluate(SIGN_AUDIT):
        entry['signs'].append(c)
        if c['parts'] != c['signs']:
            report['failures'].append(f"types forced-colors {c['id']}: {c['parts']} parts but only {c['signs']} different signs")
        if c['hidden']:
            report['failures'].append(f"types forced-colors {c['id']}: {c['hidden']} of {c['cells']} day squares are hidden")
    ctx.close()
    ctx, page = open_gallery(browser, base, report, 'types', 1024, True)
    shown = page.evaluate("[...document.querySelectorAll('svg.kcx')].map((s) => [s.closest('[data-case]').dataset.case, !!s.closest('[data-kc-patterns]'), [...s.querySelectorAll('.kcm-t, .kcm-size')].some((t) => getComputedStyle(t).display !== 'none')])")
    for case, wanted, seen in shown:
        if wanted != seen:
            report['failures'].append(f"types {case}: textures are {'shown' if seen else 'hidden'}, options.patterns is {wanted}")
    ctx.close()
    print(f"  types: {len(entry['signs'])} charts, {entry['texts'][1440]} labels at 1440 px, {entry['texts'][390]} at 390 px, {entry['pointer']} pointer positions, most signs in forced colours {max(c['signs'] for c in entry['signs'])}")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--only', help='comma-separated parts: equivalence,gallery,keyboard,hostile,forced,types')
    parser.add_argument('--case', help='comma-separated equivalence cases')
    parser.add_argument('--evidence', action='store_true', help='copy small evidence images and the report to docs/evidence/kit-charts')
    args = parser.parse_args()
    all_parts = ['equivalence', 'gallery', 'keyboard', 'hostile', 'forced', 'types']
    parts = known_names(parser, '--only', args.only, all_parts) or all_parts
    if args.case and 'equivalence' not in parts:
        parser.error('--case needs the part equivalence')
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / 'harness.html').write_text(HARNESS, encoding='utf-8')

    from playwright.sync_api import sync_playwright
    server, base = serve()
    report = {'method': 'Equivalence: port chart (source page data, port CSS) vs kit chart (same data, uniform shape, port CSS + kit-charts.css) at the port size, DPR 2, same Chromium; changed = share of pixels whose max channel difference > 24, max_diff = largest channel difference. Gallery: fictional Harbourline Ferry Network data.',
              'equivalence': [], 'gallery': [], 'keyboard': [], 'hostile': [], 'failures': []}
    evidence_shots = []
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            report['browser'] = f'Chromium {browser.version} (Playwright, headless)'
            if 'equivalence' in parts:
                run_equivalence(browser, base, report, args.case.split(',') if args.case else None)
            if 'gallery' in parts:
                run_gallery(browser, base, report, evidence_shots)
            if 'keyboard' in parts:
                run_keyboard(browser, base, report)
            if 'hostile' in parts:
                run_hostile(browser, base, report, evidence_shots)
            if 'forced' in parts:
                run_forced(browser, base, report, evidence_shots)
            if 'types' in parts:
                run_types(browser, base, report)
            browser.close()
    finally:
        server.shutdown()
    name = 'report.json' if not args.only and not args.case else 'report-partial.json'
    (OUT / name).write_text(json.dumps(report, indent=2, default=str), encoding='utf-8')
    if args.evidence and name == 'report.json':
        if EVIDENCE.exists():
            for old in EVIDENCE.glob('*.png'):
                old.unlink()
        EVIDENCE.mkdir(parents=True, exist_ok=True)
        for entry in report['equivalence']:
            # an approx pair shows the comparison that is required to be 0: the string render with a real measurer
            shrink(OUT / 'equivalence' / f"{entry['case']}--compare{'-exact' if 'estimate' in entry else ''}.png", EVIDENCE / f"equivalence--{entry['case']}.png", 700)
        for src, dst in evidence_shots:
            shrink(src, EVIDENCE / dst)
        (EVIDENCE / 'report.json').write_text(json.dumps(report, indent=2, default=str), encoding='utf-8')
        print(f'evidence copied to {EVIDENCE.relative_to(ROOT)}')
    for failure in report['failures']:
        print('FAIL', failure)
    print(f"{len(report['failures'])} failure(s)")
    return 1 if report['failures'] else 0


if __name__ == '__main__':
    sys.exit(main())
