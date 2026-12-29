#!/usr/bin/env python3
"""VF-06 browser QA for the Assisted Report port (components/fidelity/assisted-report).

What it does
1. Serves the pinned upstream checkout (gusbavia/assisted-report @ 93d90e3) and
   this repository on two local ports. The upstream page loads its CDN
   dependencies (Lenis, ECharts 5.5.1, GSAP 3.12.5, Google Fonts, Paper Shaders
   from esm.sh) at QA time only; if they cannot load, the comparison is NOT_RUN.
   Nothing from the upstream checkout is copied; its narration mp3 files are only
   played inside the upstream page for the behaviour parity check.
2. Section-by-section comparison at 1440 x 900 and 390 x 844: both pages are
   scrolled through once (reveals and charts fire as for a reader), then jumped
   to the same layout-derived scroll position per section, left to settle
   (scrub 1.4 s, chart entrance 2.2 s; in the structure pass until two pictures
   in a row are equal), their hero shaders frozen at the same time value (same ShaderLab code on both sides) and captured with CSS
   animations disabled. Two passes:
     structure - Paper Shaders blocked upstream and the port's warp off, so the
                 paper half is plain on both sides (fidelity of everything else);
     full      - both backgrounds on (Paper Shaders vs the in-house warp, a
                 documented deviation; upstream keeps animating, so informative only).
3. Behaviour parity: starts the full briefing on both pages and records the
   chapter labels and the scroll position at which each of the first chapters
   holds.
4. Port-only checks on the demo page at 1440, 1024, 768, 390 and 320 px with and
   without prefers-reduced-motion: no horizontal overflow, no console errors,
   no request outside the local server, font loaded; reduced motion (no reveal
   transitions, no scrub transforms, static shader, instant glide); forced
   colours; keyboard path orb -> menu -> chapter -> pause -> Esc with visible
   focus; captions + CC; pointer attention pause; wheel pause; hostile host CSS.

Usage
    python scripts/qa_fidelity_assisted_report.py --upstream PATH/to/assisted-report [--evidence]

--evidence writes small quantized PNGs and report.json to docs/evidence/vf-06/.
Requires Python Playwright with its bundled Chromium, Pillow and numpy.
"""
from __future__ import annotations

import argparse
import json
import shutil
import subprocess
import sys
import time
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread

sys.path.insert(0, str(Path(__file__).resolve().parent))
from qa_fidelity_peaches_kpi import QuietHandler, ROOT, compare, serve  # noqa: E402

OUT = ROOT / '.qa-output' / 'vf-06'
EVIDENCE = ROOT / 'docs' / 'evidence' / 'vf-06'
PIN = '93d90e32f713d51234150fd0a1725f9531967625'
DEMO = '/components/fidelity/assisted-report/demo.html'
SHADER_T = 2.0
STRUCTURE_LIMIT = 0.03  # a section fails the structure pass above 3 % differing pixels
REST_LIMIT_S = 30  # how long a section may keep moving before the structure pass gives up on it

# (name, upstream selector, port selector, mode)
SECTIONS = [
    ('hero', '#top', '#ar-top', 'zero'),
    ('growth', '#growth', '#ar-growth', 'top'),
    ('revenue', '#chart-revenue', '#ar-chart-revenue', 'frame'),
    ('margin', '#chart-margin', '#ar-chart-margin', 'frame'),
    ('segments', '#segments', '#ar-segments', 'top'),
    ('segbars', '#chart-segbars', '#ar-chart-segbars', 'frame'),
    ('regions', '#chart-regions', '#ar-chart-regions', 'frame'),
    ('waterfall', '#chart-waterfall', '#ar-chart-waterfall', 'frame'),
    ('summary', '#chart-table', '#ar-chart-table', 'frame'),
    ('aging', '#chart-aging', '#ar-chart-aging', 'frame'),
    ('closing', '#closing', '#ar-closing', 'top'),
    ('footer', 'footer', '.ar-footer', 'footer'),
]

POSITION_JS = """([sel, mode]) => {
  const el = document.querySelector(sel); if (!el) return null;
  let y = 0; for (let n = el; n; n = n.offsetParent) y += n.offsetTop;
  const h = el.offsetHeight, vh = innerHeight;
  if (mode === 'zero') return 0;
  if (mode === 'top') return Math.max(0, y - 80);
  if (mode === 'footer') return Math.max(0, y + h - vh);
  return Math.max(0, h >= vh - 120 ? y + h - vh + 36 : y - Math.max(96, (vh - h) * 0.45));
}"""

# Records ShaderLab instances created by the upstream inline script so they can be frozen.
UPSTREAM_INIT = """(() => {
  let C;
  Object.defineProperty(window, 'ShaderLab', { configurable: true, get() { return C; },
    set(v) { C = class extends v { constructor(...a) { super(...a); (window.__qaShaders ||= []).push(this); } }; } });
})();"""
FREEZE_UPSTREAM = f"""() => {{ for (const s of (window.__qaShaders || [])) if (s.gl) {{ s.stop(); s.gl.uniform1f(s.u.time, {SHADER_T}); s.gl.drawArrays(s.gl.TRIANGLES, 0, 3); }} }}"""
FREEZE_PORT = f"() => window.__arDemo.view.freezeShaders({SHADER_T})"
# Both pages apply the divider-word parallax per scroll event from the already-transformed rect
# (motion.js applyParallax); 40 extra scroll events at rest converge both to the same fixed point.
SETTLE_PARALLAX = "() => { for (let i = 0; i < 40; i++) window.dispatchEvent(new Event('scroll')); }"
# ScrollTrigger caches trigger positions at window load; web fonts that arrive later shift the layout
# on narrow screens. Refresh once after fonts are ready (what any resize would do).
REFRESH_UPSTREAM = "async () => { await document.fonts.ready; if (window.ScrollTrigger) ScrollTrigger.refresh(); }"

HOSTILE_CSS = ('img{display:block;width:100%;max-width:100%;height:auto} p{margin:1em 0;line-height:1.8;font-size:18px} '
               'h1,h2,h3{font-size:24px;font-weight:800;margin:1em 0;letter-spacing:2px} svg{width:100%;height:auto;display:block} '
               'section{padding:30px;text-align:center} button{padding:20px;border-radius:12px;background:#eee;font-size:20px} '
               'a{color:red;text-decoration:underline} td,th{padding:4px;border:1px solid #ccc} table{border:2px solid red} '
               'footer{background:pink;padding:40px} nav{background:pink} div{line-height:2} span{letter-spacing:3px} *{box-sizing:content-box}')

HARNESS = """<!DOCTYPE html><html lang='en'><head><meta charset='utf-8'><meta name='viewport' content='width=device-width, initial-scale=1.0'>
<title>VF-06 harness</title>
<link rel='stylesheet' href='/components/fidelity/fonts/fonts.css'>
<link rel='stylesheet' href='/components/fidelity/assisted-report/assisted-report.css'>
<style>html,body{margin:0;background:#030303}</style></head><body><main id='report'></main>
<script type='module'>
import { mountAssistedReport } from '/components/fidelity/assisted-report/assisted-report.mjs';
import { REPORT } from '/components/fidelity/assisted-report/fixtures.mjs';
const q = new URLSearchParams(location.search);
if (q.get('hostile')) { const s = document.createElement('style'); s.textContent = HOSTILE; document.head.prepend(s); }
const view = mountAssistedReport(document.querySelector('#report'), REPORT, { idPrefix: 'ar', paperWarp: q.get('warp') !== '0' });
window.__arDemo = { view, REPORT };
await document.fonts.ready; document.body.dataset.ready = '1';
</script></body></html>"""


def serve_dir(directory: Path):
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(QuietHandler, directory=str(directory)))
    Thread(target=server.serve_forever, daemon=True).start()
    return server, f'http://127.0.0.1:{server.server_port}'


def collect(page, base):
    data = {'requests': [], 'errors': []}
    page.on('request', lambda r: data['requests'].append(r.url))
    page.on('pageerror', lambda e: data['errors'].append(str(e)))
    page.on('console', lambda m: data['errors'].append(m.text) if m.type == 'error' else None)
    data['external'] = lambda: [u for u in data['requests'] if not u.startswith(base) and not u.startswith('data:') and not u.startswith('blob:')]
    return data


def read_through(page):
    """Scroll down the page like a reader so every reveal and chart fires once.

    Each place is held for 140 ms and until the page has drawn it: at three frames a second (software drawing on a busy
    computer) a fixed wait passes places that were never on the screen, and what stands there is rightly not revealed.
    """
    height = page.evaluate('document.documentElement.scrollHeight')
    vh = page.evaluate('innerHeight')
    y = 0
    while y < height:
        page.evaluate("""(y) => new Promise((done) => { window.scrollTo(0, y);
            setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done))), 140); })""", y)
        y += int(vh * 0.6)
    page.wait_for_timeout(2600)
    try:  # the last reveals may still be fading in; what has not begun by now stays hidden and is counted by the caller
        page.wait_for_function("[...document.querySelectorAll('[data-reveal]')].every((e) => getComputedStyle(e).opacity === '1')", timeout=15000)
    except Exception:
        pass


def picture_at_rest(page, path, freeze_js):
    """Take the picture until two in a row are equal; False when the page still moves after REST_LIMIT_S.

    A fixed wait is too short on a busy computer: GSAP counts a frame of over half a second as 33 ms, and the hero of
    the original came to rest after 4.9 s there, 0.7 s after its picture had been taken (3.7 and 4.2 % for 0.4 %).
    """
    last, begun = None, time.monotonic()
    while time.monotonic() - begun < REST_LIMIT_S:
        page.evaluate(SETTLE_PARALLAX)
        page.wait_for_timeout(200)
        page.evaluate(freeze_js)
        page.wait_for_timeout(120)
        now = page.screenshot(path=str(path), animations='disabled')
        if now == last:
            return True
        last = now
    return False


def capture_sections(page, side, width, pass_name, freeze_js, moving):
    shots, positions = {}, {}
    for name, up_sel, port_sel, mode in SECTIONS:
        sel = up_sel if side == 'upstream' else port_sel
        y = page.evaluate(POSITION_JS, [sel, mode])
        positions[name] = y
        page.evaluate(f'window.scrollTo(0, {y})')
        page.wait_for_timeout(4200 if mode == 'zero' else 2700)
        path = OUT / f'{pass_name}-{width}-{name}-{side}.png'
        if pass_name == 'structure':
            if not picture_at_rest(page, path, freeze_js):
                moving.append(f'structure {width}px {name}: the {side} page still moves after {REST_LIMIT_S} s, nothing to compare')
        else:  # the upstream background keeps animating here
            page.evaluate(SETTLE_PARALLAX)
            page.wait_for_timeout(200)
            page.evaluate(freeze_js)
            page.wait_for_timeout(120)
            page.screenshot(path=str(path), animations='disabled')
        shots[name] = path
    return shots, positions


def run_comparison(browser, up_base, port_base, report):
    results = []
    for width, height in [(1440, 900), (390, 844)]:
        for pass_name in ('structure', 'full'):
            sides = {}
            for side in ('upstream', 'adaptation'):
                ctx = browser.new_context(viewport={'width': width, 'height': height}, device_scale_factor=1)
                page = ctx.new_page()
                data = collect(page, up_base if side == 'upstream' else port_base)
                if side == 'upstream':
                    page.add_init_script(UPSTREAM_INIT)
                    if pass_name == 'structure':
                        page.route('https://esm.sh/**', lambda r: r.abort())
                    page.goto(f'{up_base}/index.html', wait_until='networkidle')
                    ok = page.evaluate("typeof echarts !== 'undefined' && typeof gsap !== 'undefined' && typeof Lenis !== 'undefined'")
                    if not ok:
                        ctx.close()
                        report['comparison_status'] = 'NOT_RUN: upstream CDN dependencies did not load (network blocked?)'
                        return results
                    page.evaluate(REFRESH_UPSTREAM)
                    freeze = FREEZE_UPSTREAM
                else:
                    page.goto(f'{port_base}/.qa-output/vf-06/harness.html' + ('?warp=0' if pass_name == 'structure' else ''), wait_until='networkidle')
                    page.wait_for_selector('body[data-ready="1"]')
                    freeze = FREEZE_PORT
                page.evaluate('document.fonts.ready')
                # park the pointer at the viewport centre: the hero mouse parallax is exactly 0 there, and
                # Chromium's synthetic pointer events during scrolling can no longer move it differently per page
                page.mouse.move(width / 2, height / 2)
                page.wait_for_timeout(800)
                read_through(page)
                shots, positions = capture_sections(page, side, width, pass_name, freeze, report['failures'])
                sides[side] = {'shots': shots, 'positions': positions, 'height': page.evaluate('document.documentElement.scrollHeight'),
                               'errors': list(data['errors']), 'external': data['external']()}
                ctx.close()
            for name, *_ in SECTIONS:
                stats = compare(sides['upstream']['shots'][name], sides['adaptation']['shots'][name], OUT / f'compare-{pass_name}-{width}-{name}.png')
                row = {'pass': pass_name, 'width': width, 'section': name, **stats,
                       'scroll_upstream': sides['upstream']['positions'][name], 'scroll_adaptation': sides['adaptation']['positions'][name]}
                results.append(row)
                print(f'{pass_name:9s} {width:5d} {name:10s} changed={stats["changed_pixel_ratio"]:.4f} mean={stats["mean_abs_diff"]:.2f} '
                      f'y={row["scroll_upstream"]}/{row["scroll_adaptation"]}')
                if pass_name == 'structure' and stats['changed_pixel_ratio'] > STRUCTURE_LIMIT:
                    report['failures'].append(f'structure {width}px {name}: {stats["changed_pixel_ratio"]:.2%} of pixels differ')
            report.setdefault('page_heights', []).append({'pass': pass_name, 'width': width, 'upstream': sides['upstream']['height'],
                                                          'adaptation': sides['adaptation']['height']})
            if sides['adaptation']['external']:
                report['failures'].append(f'port made external requests: {sides["adaptation"]["external"][:3]}')
            if sides['adaptation']['errors']:
                report['failures'].append(f'port console errors ({pass_name} {width}): {sides["adaptation"]["errors"][:3]}')
            report.setdefault('upstream_console_errors', []).extend(sides['upstream']['errors'][:5])
    report['comparison_status'] = 'RUN'
    return results


TOUR_PROBE = """() => ({ label: (document.querySelector('.vo-label, .ar-vo-label') || {}).textContent,
  cap: (document.querySelector('.vo-cap.is-on, .ar-vo-cap.ar-is-on') || {}).textContent || null, y: Math.round(scrollY) })"""


def tour_parity(browser, up_base, port_base, report):
    """Start the full briefing on both pages; compare where the page stands in each chapter.

    The tour runs in real time. On a busy computer the source's scroll tween is slower than its chapters, and the last chapter
    of the recording is cut off on the way. So only a chapter in which the page came to rest on both sides is compared; the
    recording is repeated (three times at most) until four chapters did, and fewer than three are a failure.
    """
    rested = {'upstream': {}, 'adaptation': {}}
    for attempt in range(1, 4):
        out = tour_recording(browser, up_base, port_base, report)
        if out is None:
            return None
        for side in out:
            rested[side].update(out[side]['hold_y'])
        both = [k for k in rested['upstream'] if k in rested['adaptation']]
        if len(both) >= 4:
            break
    for side in out:
        out[side]['hold_y'] = rested[side]
    judge_tour(out, attempt, report)


def at_rest(readings, frames=6):
    """Whether the last frames of a chapter all show one place. Counted in frames, not in time: without a graphics card the
    page draws two to ten a second, and a page that gets no frames stands still too."""
    y, last = readings[-1]
    same = last
    for place, frame in reversed(readings):
        if abs(place - y) > 1:
            break
        same = frame
    return last - same >= frames


def tour_recording(browser, up_base, port_base, report):
    out = {}
    for side in ('upstream', 'adaptation'):
        ctx = browser.new_context(viewport={'width': 1440, 'height': 900})
        page = ctx.new_page()
        if side == 'upstream':
            page.goto(f'{up_base}/index.html', wait_until='networkidle')
            if not page.evaluate("typeof gsap !== 'undefined'"):
                ctx.close(); report['tour_parity_status'] = 'NOT_RUN: upstream CDN dependencies did not load'; return None
            orb, full = '.vo-orb', '.vo-menu-full'
        else:
            page.goto(f'{port_base}/.qa-output/vf-06/harness.html', wait_until='networkidle')
            page.wait_for_selector('body[data-ready="1"]')
            orb, full = '.ar-vo-orb', '.ar-vo-menu-full'
        page.wait_for_timeout(1200)
        page.click(orb)
        page.wait_for_timeout(1600)
        menu_caption = page.evaluate(TOUR_PROBE)['cap']
        page.click(full)
        page.mouse.move(5, 450)  # park the pointer away from data panels; no further moves
        page.evaluate('() => { window.__frames = 0; const count = () => { window.__frames += 1; requestAnimationFrame(count); }; count(); }')
        samples, t = [], 0
        while t < 31000:
            page.wait_for_timeout(250); t += 250
            samples.append({'t': t, 'frames': page.evaluate('window.__frames'), **page.evaluate(TOUR_PROBE)})
        holds = {}
        for s in samples:
            if s['label'] and s['label'].startswith('Briefing'):
                holds.setdefault(s['label'], []).append((s['y'], s['frames']))
        out[side] = {'menu_caption': menu_caption, 'labels': list(holds),
                     'hold_y': {k: v[-1][0] for k, v in holds.items() if at_rest(v)},
                     'captions': sorted({s['cap'] for s in samples if s['cap']})[:12]}
        ctx.close()
    return out


def judge_tour(out, attempts, report):
    rows = []
    for label, y in out['upstream']['hold_y'].items():
        if label in out['adaptation']['hold_y']:
            rows.append({'chapter': label, 'upstream_y': y, 'adaptation_y': out['adaptation']['hold_y'][label],
                         'delta_px': out['adaptation']['hold_y'][label] - y})
    report['tour_parity'] = {'recordings': attempts, 'chapters': rows, 'upstream_labels': out['upstream']['labels'], 'adaptation_labels': out['adaptation']['labels'],
                             'menu_caption': {k: v['menu_caption'] for k, v in out.items()},
                             'shared_captions': sorted(set(out['upstream']['captions']) & set(out['adaptation']['captions']))}
    report['tour_parity_status'] = 'RUN'
    if len(rows) < 3:  # the 31 s of one recording reach four or five chapters
        report['failures'].append(f"tour: the page came to rest in only {len(rows)} chapters on both sides, {attempts} recordings (upstream {len(out['upstream']['labels'])}, adaptation {len(out['adaptation']['labels'])})")
    for r in rows:
        print(f'tour {r["chapter"]}: hold y upstream={r["upstream_y"]} adaptation={r["adaptation_y"]} delta={r["delta_px"]}')
        if abs(r['delta_px']) > 40:
            report['failures'].append(f'tour hold for {r["chapter"]} differs by {r["delta_px"]} px')
    return out


def port_checks(browser, port_base, report):
    results = []
    for width, height in [(1440, 900), (1024, 768), (768, 1024), (390, 844), (320, 740)]:
        for scheme in ('no-preference', 'reduce'):
            ctx = browser.new_context(viewport={'width': width, 'height': height}, reduced_motion=scheme)
            page = ctx.new_page()
            data = collect(page, port_base)
            page.goto(f'{port_base}{DEMO}', wait_until='networkidle')
            page.evaluate('document.fonts.ready')
            page.wait_for_timeout(900)
            r = {'width': width, 'reduced_motion': scheme}
            r['fonts'] = page.evaluate("[...document.fonts].filter(f => f.status === 'loaded').map(f => f.family)")
            if scheme == 'no-preference':
                page.screenshot(path=str(OUT / f'demo-{width}-top.png'))
            read_through(page)
            r['page_overflow_x'] = page.evaluate('document.documentElement.scrollWidth - innerWidth')
            r['unrevealed'] = page.evaluate("[...document.querySelectorAll('[data-reveal]')].filter(e => getComputedStyle(e).opacity !== '1').length")
            r['charts_rendered'] = page.evaluate("document.querySelectorAll('[data-chart] svg.ar-svg').length")
            if scheme == 'reduce':
                r['scrub_transforms'] = page.evaluate("[...document.querySelectorAll('[data-enter], .ar-hero-sheet, .ar-orbit')].filter(e => e.style.transform).length")
                r['reveal_transition'] = page.evaluate("getComputedStyle(document.querySelector('[data-reveal]')).transitionDuration")
                page.evaluate('window.scrollTo(0, 0)'); page.wait_for_timeout(300)
                # headless SwiftShader shows compositing noise where the static WebGL frame meets the fixed
                # grain layer (same on the upstream page, SOURCE.md N6); hide the grain to test the shader
                page.evaluate("document.querySelector('.ar-grain').style.display = 'none'"); page.wait_for_timeout(200)
                a = OUT / f'rm-{width}-a.png'; b = OUT / f'rm-{width}-b.png'
                page.screenshot(path=str(a)); page.wait_for_timeout(700); page.screenshot(path=str(b))
                r['static_hero_diff'] = compare(a, b, OUT / f'rm-{width}-ab.png')['changed_pixel_ratio']
                # instant glide: start a full briefing and check the first frame already sits on the target
                page.click('.ar-vo-orb'); page.wait_for_timeout(200)
                page.click('.ar-vo-menu-full'); page.wait_for_timeout(150)
                page.evaluate("window.__arDemo.view.engine.stop()")
                page.evaluate("window.__arDemo.view.engine.start()"); page.wait_for_timeout(100)
                page.evaluate("window.__arDemo.view.engine.pick('2')"); page.wait_for_timeout(120)
                r['instant_glide'] = page.evaluate("""() => { const el = document.querySelector('#ar-chart-margin').getBoundingClientRect();
                    return Math.abs(el.top - Math.max(96, (innerHeight - el.height) * 0.45)) < 3 || el.height >= innerHeight - 120; }""")
                page.evaluate("window.__arDemo.view.engine.stop()")
            r['errors'] = list(data['errors'])
            r['external_requests'] = data['external']()
            problems = []
            if r['page_overflow_x'] > 0: problems.append(f'horizontal overflow {r["page_overflow_x"]}px')
            if r['unrevealed']: problems.append(f'{r["unrevealed"]} elements not revealed after reading through')
            if r['charts_rendered'] != 10: problems.append(f'{r["charts_rendered"]}/10 charts rendered')
            if 'Instrument Sans' not in r['fonts']: problems.append('Instrument Sans not loaded')
            if r['errors']: problems.append(f'console errors {r["errors"][:2]}')
            if r['external_requests']: problems.append(f'external requests {r["external_requests"][:2]}')
            if scheme == 'reduce':
                if r['scrub_transforms']: problems.append('scrub transforms applied under reduced motion')
                if r['reveal_transition'] not in ('0s',): problems.append(f'reveal transition {r["reveal_transition"]}')
                if r['static_hero_diff'] > 0.001: problems.append(f'hero not static ({r["static_hero_diff"]:.4f})')
                if not r['instant_glide']: problems.append('glide not instant')
            for p in problems: report['failures'].append(f'demo {width}px/{scheme}: {p}')
            print(f'demo {width}px {scheme}: ' + ('PASS' if not problems else 'FAIL ' + '; '.join(problems)))
            results.append(r)
            ctx.close()
    report['viewports'] = results


def interaction_checks(browser, port_base, report):
    from playwright.sync_api import TimeoutError as PlaywrightTimeout
    res = {}
    ctx = browser.new_context(viewport={'width': 1440, 'height': 900})
    page = ctx.new_page()
    data = collect(page, port_base)
    page.goto(f'{port_base}{DEMO}', wait_until='networkidle')
    page.wait_for_timeout(1000)
    st = lambda: page.evaluate('window.__arDemo.view.engine.state')
    cues = page.evaluate("""async () => { const { LINES, CHAPTERS } = await import('/components/fidelity/assisted-report/fixtures.mjs');
        const texts = (list) => list.map((c) => c.text); return { greeting: texts(LINES.greeting.cues), detail: texts(CHAPTERS[0].detailCues) }; }""")
    # ---- keyboard path: orb -> menu -> chapter -> pause -> Esc
    page.focus('body')
    tabs = 0
    while tabs < 40:
        page.keyboard.press('Tab'); tabs += 1
        if page.evaluate("document.activeElement.classList.contains('ar-vo-orb')"): break
    res['tabs_to_orb'] = tabs
    res['orb_focus_outline'] = page.evaluate("getComputedStyle(document.activeElement).outlineStyle + ' ' + getComputedStyle(document.activeElement).outlineWidth")
    page.keyboard.press('Enter'); page.wait_for_timeout(600)
    res['menu_open'] = page.evaluate("document.querySelector('.ar-vo-menu').classList.contains('ar-is-open')")
    res['menu_focus'] = page.evaluate('document.activeElement.textContent.trim()')
    page.wait_for_timeout(1200)
    res['greeting_caption'] = page.evaluate("document.querySelector('.ar-vo-cap').textContent")
    page.keyboard.press('Tab')
    res['chip_focus'] = page.evaluate('document.activeElement.textContent.trim()')
    res['chip_outline'] = page.evaluate("getComputedStyle(document.activeElement).outlineStyle")
    # focus trap: Shift+Tab from first goes to last
    page.keyboard.press('Shift+Tab'); page.keyboard.press('Shift+Tab')
    res['trap_wraps_to'] = page.evaluate('document.activeElement.textContent.trim()')
    page.keyboard.press('Tab'); page.keyboard.press('Tab')
    page.keyboard.press('Enter'); page.wait_for_timeout(700)
    res['after_chapter'] = {'state': st(), 'mode': page.evaluate('window.__arDemo.view.engine.mode'),
                            'label': page.evaluate("document.querySelector('.ar-vo-label').textContent"),
                            'focus': page.evaluate("document.activeElement.className")}
    page.wait_for_timeout(1800)
    res['detail_caption'] = page.evaluate("document.querySelector('.ar-vo-cap.ar-is-on') && document.querySelector('.ar-vo-cap').textContent")
    page.keyboard.press('Shift+Tab')
    res['pause_focus'] = page.evaluate("document.activeElement.className")
    page.keyboard.press('Enter'); page.wait_for_timeout(300)
    res['after_pause'] = {'state': st(), 'reason': page.evaluate('window.__arDemo.view.engine.pauseReason'),
                          'label': page.evaluate("document.querySelector('.ar-vo-label').textContent")}
    page.wait_for_timeout(2500)
    res['still_paused_after_2_5s'] = st() == 'paused'
    page.keyboard.press('Enter'); page.wait_for_timeout(300)
    res['resumed'] = st()
    page.keyboard.press('Escape'); page.wait_for_timeout(300)
    res['after_escape'] = st()
    res['status_text'] = page.evaluate("document.querySelector('.ar-root [role=status]').textContent")
    # ---- CC toggle hides captions
    page.evaluate("window.__arDemo.view.engine.start()"); page.wait_for_timeout(200)
    page.evaluate("window.__arDemo.view.engine.pick('full')"); page.wait_for_timeout(1200)
    res['caption_on'] = page.evaluate("document.querySelector('.ar-vo-cap').classList.contains('ar-is-on')")
    page.click('.ar-vo-cc'); page.wait_for_timeout(400)
    res['caption_after_cc_off'] = page.evaluate("document.querySelector('.ar-vo-cap').classList.contains('ar-is-on')")
    res['cc_pressed'] = page.get_attribute('.ar-vo-cc', 'aria-pressed')
    page.click('.ar-vo-cc')
    # ---- pointer attention and wheel. What counts is the page's own clock: on a busy computer one call of this script
    # takes longer than the waits of the page (1.1 s after the pointer has left, 1.8 s after the last wheel).
    page.evaluate("""() => { const { engine } = window.__arDemo.view; engine.stop(); engine.start(); engine.pick('0'); // the chapter with time to spare: 26 s
        const seen = window.__seen = []; const note = (what) => seen.push([performance.now(), what]); let state = engine.state;
        new MutationObserver(() => { if (engine.state !== state) { state = engine.state; note(state); } }).observe(document.querySelector('.ar-vo'), { attributes: true, attributeFilter: ['class'] });
        const tile = (e) => e && e.closest && e.closest('.ar-kpi');
        addEventListener('mouseover', (e) => { if (tile(e.target) && !tile(e.relatedTarget)) note('on a tile'); }, true);
        addEventListener('mouseout', (e) => { if (tile(e.target) && !tile(e.relatedTarget)) note('off the tiles'); }, true);
        addEventListener('wheel', () => note('wheel')); }""")

    def turns(want):
        """`want` once the page has noted that state, or the state after ten seconds without it."""
        try:
            page.wait_for_function('(want) => window.__seen.some(([, what]) => what === want)', arg=want, timeout=10000)
            return want
        except PlaywrightTimeout:
            return st()

    def passed(start, end):
        """Milliseconds on the clock of the page from the first `start` to the first `end` after it, then forget all."""
        seen = page.evaluate('window.__seen.splice(0)')
        since = next((t for t, what in seen if what == start), None)
        until = next((t for t, what in seen if since is not None and t >= since and what == end), None)
        return None if until is None else round(until - since)

    # Aim at a tile only when the glide (>= 2.2 s, longer on a busy computer) has come to rest.
    page.evaluate("""() => new Promise((done) => { const start = performance.now(); let y = scrollY, since = start;
        const look = () => { const now = performance.now(); if (scrollY !== y) { y = scrollY; since = now; }
            if (now - since > 700 || now - start > 10000) done(); else setTimeout(look, 30); }; look(); })""")
    page.screenshot(path=str(OUT / 'live-1440.png'))
    box = page.evaluate("(() => { const r = document.querySelector('.ar-kpi').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, r.y]; })()")
    page.mouse.move(box[0], box[2] - 40)
    page.wait_for_timeout(600)  # a rest beside the tile, then one movement into it: the pause must not wait for a second one
    page.evaluate('window.__seen.length = 0')
    page.mouse.move(box[0], box[1])
    res['hover_pauses'] = turns('paused')
    res['hover_pauses_after_ms'] = passed('on a tile', 'paused')
    page.screenshot(path=str(OUT / 'paused-1440.png'))
    page.mouse.move(700, 60)
    res['hover_resumed'] = turns('live')
    res['hover_resumes_after_ms'] = passed('off the tiles', 'live')
    page.mouse.wheel(0, 120)
    res['wheel_pauses'] = turns('paused')
    res['wheel_resumed'] = turns('live')
    res['wheel_resumes_after_ms'] = passed('wheel', 'live')
    page.keyboard.press('Escape')
    res['errors'] = list(data['errors'])
    ctx.close()
    expect = [
        ('menu_open', True), ('menu_focus', 'Full briefing'), ('chip_focus', 'Overview'), ('trap_wraps_to', 'Read aloud with the browser voice'),
        ('still_paused_after_2_5s', True), ('resumed', 'live'), ('after_escape', 'idle'), ('status_text', 'Briefing stopped.'), ('caption_on', True), ('caption_after_cc_off', False), ('cc_pressed', 'false'),
        ('hover_pauses', 'paused'), ('hover_resumed', 'live'), ('wheel_pauses', 'paused'), ('wheel_resumed', 'live'),
    ]
    for key, want in expect:
        if res.get(key) != want:
            report['failures'].append(f'interaction {key}: got {res.get(key)!r}, want {want!r}')
    # a late timer of a busy computer is no fault; an early one is, and so is one that is seconds late
    for key, low, high in (('hover_pauses_after_ms', 0, 100), ('hover_resumes_after_ms', 1090, 3100), ('wheel_resumes_after_ms', 1790, 3800)):
        if res[key] is None or not low <= res[key] <= high:
            report['failures'].append(f'interaction {key}: got {res[key]}, want {low} to {high}')
    if res['after_chapter']['state'] != 'live' or res['after_chapter']['mode'] != 'detail': report['failures'].append(f'interaction chapter pick: {res["after_chapter"]}')
    if 'ar-vo-pause' not in res['pause_focus']: report['failures'].append(f'interaction Shift+Tab from orb did not reach pause: {res["pause_focus"]}')
    if res['after_pause']['state'] != 'paused' or res['after_pause']['reason'] != 'user': report['failures'].append(f'interaction pause: {res["after_pause"]}')
    if res['orb_focus_outline'].startswith('none') or res['chip_outline'] == 'none': report['failures'].append('interaction: focus not visible')
    if res['greeting_caption'] not in cues['greeting']: report['failures'].append(f'interaction greeting caption: {res["greeting_caption"]!r}')
    if res['detail_caption'] not in cues['detail']: report['failures'].append(f'interaction chapter caption: {res["detail_caption"]!r}')
    if res['errors']: report['failures'].append(f'interaction console errors: {res["errors"][:2]}')
    report['interaction'] = res
    print('interaction: ' + json.dumps({k: res[k] for k in ('tabs_to_orb', 'menu_focus', 'chip_focus', 'after_pause', 'after_escape', 'hover_pauses', 'hover_pauses_after_ms', 'hover_resumes_after_ms', 'wheel_pauses', 'wheel_resumes_after_ms')}))

    # ---- forced colours
    ctx = browser.new_context(viewport={'width': 1440, 'height': 900}, forced_colors='active')
    page = ctx.new_page()
    page.goto(f'{port_base}{DEMO}', wait_until='networkidle'); page.wait_for_timeout(1200)
    fc = page.evaluate("""() => ({ fill: getComputedStyle(document.querySelector('.ar-hero-display')).webkitTextFillColor,
        orbBorder: getComputedStyle(document.querySelector('.ar-vo-orb')).borderTopStyle,
        grain: getComputedStyle(document.querySelector('.ar-grain')).display })""")
    page.screenshot(path=str(OUT / 'forced-colors-1440.png'))
    ctx.close()
    report['forced_colors'] = fc
    if fc['fill'] in ('rgba(0, 0, 0, 0)', 'transparent') or fc['orbBorder'] == 'none':
        report['failures'].append(f'forced colours: {fc}')
    print('forced-colors:', fc)


def hostile_check(browser, port_base, report):
    rows = []
    for width, height in [(1440, 900), (390, 844)]:
        shots = {}
        for mode in ('plain', 'hostile'):
            # reduced motion: a deterministic end state, so any difference is CSS leaking in from the host
            ctx = browser.new_context(viewport={'width': width, 'height': height}, reduced_motion='reduce')
            page = ctx.new_page()
            page.goto(f'{port_base}/.qa-output/vf-06/harness.html?warp=0' + ('&hostile=1' if mode == 'hostile' else ''), wait_until='networkidle')
            page.wait_for_selector('body[data-ready="1"]'); page.wait_for_timeout(1200)
            page.evaluate("document.querySelector('.ar-grain').style.display = 'none'")  # SOURCE.md N6
            page.evaluate(FREEZE_PORT)
            for name, sel in (('hero', None), ('waterfall', '#ar-chart-waterfall'), ('summary', '#ar-chart-table')):
                y = 0 if sel is None else page.evaluate(POSITION_JS, [sel, 'frame'])
                page.evaluate(f'window.scrollTo(0, {y})'); page.wait_for_timeout(400)
                shots[(mode, name)] = OUT / f'hostile-{width}-{name}-{mode}.png'
                page.screenshot(path=str(shots[(mode, name)]), animations='disabled')
            ctx.close()
        for name in ('hero', 'waterfall', 'summary'):
            stats = compare(shots[('plain', name)], shots[('hostile', name)], OUT / f'compare-hostile-{width}-{name}.png')
            rows.append({'width': width, 'section': name, **stats})
            print(f'hostile {width} {name}: changed={stats["changed_pixel_ratio"]:.4f}')
            if stats['changed_pixel_ratio'] > 0.005:
                report['failures'].append(f'hostile CSS changes {width}px {name}: {stats["changed_pixel_ratio"]:.2%}')
    report['hostile_css'] = {'stylesheet': HOSTILE_CSS, 'results': rows}


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--upstream', type=Path, required=True, help='checkout of gusbavia/assisted-report at the pin')
    parser.add_argument('--evidence', action='store_true', help='write the evidence set to docs/evidence/vf-06')
    parser.add_argument('--skip-upstream', action='store_true', help='port-only checks; comparisons recorded as NOT_RUN')
    args = parser.parse_args()
    up = args.upstream.resolve()
    head = subprocess.run(['git', '-C', str(up), 'rev-parse', 'HEAD'], capture_output=True, text=True, check=True).stdout.strip()
    dirty = subprocess.run(['git', '-C', str(up), 'status', '--porcelain'], capture_output=True, text=True, check=True).stdout.strip()
    if head != PIN or dirty:
        sys.exit(f'upstream HEAD {head} (dirty={bool(dirty)}) != clean pin {PIN}')
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    (OUT / 'harness.html').write_text(HARNESS.replace('HOSTILE', json.dumps(HOSTILE_CSS)), encoding='utf-8')

    from playwright.sync_api import sync_playwright
    port_server, port_base = serve()
    up_server, up_base = serve_dir(up)
    report = {'upstream': {'repository': 'gusbavia/assisted-report', 'commit': PIN}, 'failures': [],
              'method': 'Viewport screenshots at DPR 1; pixel counted as changed when any channel differs by more than 24 (compare() of qa_fidelity_peaches_kpi.py).'}
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True, args=['--autoplay-policy=no-user-gesture-required'])
            report['browser'] = f'Chromium {browser.version} (Playwright, headless)'
            if args.skip_upstream:
                report['comparison_status'] = report['tour_parity_status'] = 'NOT_RUN: --skip-upstream'
            else:
                report['sections'] = run_comparison(browser, up_base, port_base, report)
                tour_parity(browser, up_base, port_base, report)
                for part in ('comparison_status', 'tour_parity_status'):  # asked for and not done is not a pass
                    if report[part] != 'RUN':
                        report['failures'].append(f'{part}: {report[part]}')
            port_checks(browser, port_base, report)
            interaction_checks(browser, port_base, report)
            hostile_check(browser, port_base, report)
            browser.close()
    finally:
        port_server.shutdown(); up_server.shutdown()

    (OUT / 'report.json').write_text(json.dumps(report, indent=2, default=str), encoding='utf-8')
    if args.evidence:
        from PIL import Image
        EVIDENCE.mkdir(parents=True, exist_ok=True)
        for old in EVIDENCE.glob('*.png'):
            old.unlink()
        keep = sorted(OUT.glob('compare-structure-*.png')) + sorted(OUT.glob('compare-full-1440-*.png')) + \
            [OUT / n for n in ('structure-1440-hero-upstream.png', 'structure-1440-hero-adaptation.png', 'compare-hostile-1440-hero.png', 'compare-hostile-390-summary.png', 'live-1440.png', 'paused-1440.png', 'forced-colors-1440.png')] + \
            sorted(OUT.glob('demo-*-top.png'))
        for src in keep:
            if not src.exists():
                continue
            img = Image.open(src).convert('RGB')
            if img.width > 1000:
                img = img.resize((img.width // 2, img.height // 2), Image.LANCZOS)
            img.quantize(128, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(EVIDENCE / src.name, optimize=True)
        (EVIDENCE / 'report.json').write_text(json.dumps(report, indent=2, default=str), encoding='utf-8')
        print(f'evidence written to {EVIDENCE.relative_to(ROOT)}')
    print(f"{len(report['failures'])} failure(s)")
    for f in report['failures']:
        print('  -', f)
    return 1 if report['failures'] else 0


if __name__ == '__main__':
    sys.exit(main())
