#!/usr/bin/env python3
"""Browser QA for the with / without comparison toggle (ORIGINAL_CONCEPT).

components/concepts/with-without-toggle/ is an original design: there is no
upstream to compare against, and nothing from the website where the pattern
idea was observed is loaded, captured or committed here. Every image this
script writes shows this repository's own component only.

Checks (headless Chromium through Python Playwright, local HTTP server):
 1. demo page at 1440, 1024, 768, 390 and 320 px, with and without
    prefers-reduced-motion: no console/page errors, no request outside the
    local server, no horizontal overflow and nothing outside the component
    (baseline and long-label fixtures), both states;
 2. pointer and keyboard: click on each option, Tab into the group, arrows,
    Space, Enter (flip), Home, End; focus ring; aria-hidden on the hidden
    variant; one short polite announcement per settled change;
 3. transition timing: CSS transition durations, value tween, frames;
 4. reduced motion: instant swap, no running transitions;
 5. forced colours (emulated): state still visible without colour;
 6. hostile host CSS: pixel comparison with and without a hostile stylesheet;
 7. no JavaScript: the static snapshot shows the "with" state and its panel
    matches the mounted component.

Usage
    python scripts/qa_concept_with_without_toggle.py [--evidence]

--evidence writes small quantized PNGs and report.json to
docs/evidence/concepts/with-without-toggle/. Requires Python Playwright with
its bundled Chromium, Pillow and numpy.
"""
from __future__ import annotations

import argparse
import json
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from qa_fidelity_peaches_kpi import ROOT, compare, serve  # noqa: E402

OUT = ROOT / '.qa-output' / 'concept-with-without-toggle'
EVIDENCE = ROOT / 'docs' / 'evidence' / 'concepts' / 'with-without-toggle'
COMPONENT = '/components/concepts/with-without-toggle'
DEMO = f'{COMPONENT}/demo.html'
WIDTHS = [(1440, 900), (1024, 768), (768, 1024), (390, 844), (320, 740)]

HOSTILE_CSS = (
    '*{box-sizing:content-box} html{font-size:10px} '
    'body{font:italic 20px/2 Georgia,serif;letter-spacing:1px;text-transform:uppercase;text-align:center;color:#c00;word-spacing:4px} '
    'div{line-height:2;padding:3px} p{margin:1em 0;line-height:1.8;font-size:18px} span{letter-spacing:3px;font-weight:900} '
    'h2,h3{font-size:30px;font-weight:900;margin:1em 0} section{padding:30px;text-align:center;background:#ffe} '
    'button,input,label{display:block;width:100%;margin:10px;padding:6px} fieldset{border:3px groove red;padding:20px;margin:20px} '
    'legend{display:block;font-size:24px} svg{width:100%;height:auto;display:block} rect{fill:red} line{stroke:red} '
    'figure{margin:40px;padding:8px} ul,li{list-style:disc;margin-left:20px;padding:4px} dl,dd{margin:20px} dt{font-weight:900} '
    '.host p{color:red;font-size:22px} .host span{text-decoration:underline} .host *{outline:1px dashed red;border-radius:0}'
)

HARNESS = """<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="{component}/with-without-toggle.css">
<style>html,body{{margin:0;background:#fbfaf8}} main.host{{display:block;padding:16px}}</style><style id="hostile"></style>
</head><body><main class="host"><article id="t"></article></main>
<script type="module">
import {{ mountWithWithoutToggle }} from '{component}/with-without-toggle.mjs';
import {{ BASE_INPUT }} from '{component}/fixtures.mjs';
const q = new URLSearchParams(location.search);
if (q.get('hostile')) document.getElementById('hostile').textContent = {hostile};
window.__view = mountWithWithoutToggle(document.getElementById('t'), BASE_INPUT, {{ idPrefix: 'qa', initialState: q.get('state') || 'with', reducedMotion: true }});
document.body.dataset.ready = '1';
</script></body></html>"""

STATE = "document.querySelector('.wwt').dataset.state"
CHECKED = "document.querySelector('.wwt-radio:checked')?.value"
FOCUSED = "document.activeElement?.classList.contains('wwt-radio') ? document.activeElement.value : (document.activeElement?.tagName || null)"
LIVE = "document.querySelector('[data-live]').textContent"
NUM0 = "document.querySelector('[data-num=\"metric-0\"]').textContent"

GEOMETRY = """() => {
  const root = document.querySelector('.wwt');
  const box = root.getBoundingClientRect();
  const out = [];
  for (const el of root.querySelectorAll('*')) {
    if (el.closest('.wwt-sr')) continue;
    const r = el.getBoundingClientRect();
    if (!r.width && !r.height) continue;
    if (r.right > box.right + 0.5 || r.left < box.left - 0.5) out.push((el.className.baseVal ?? el.className) + ' ' + Math.round(r.left) + '-' + Math.round(r.right));
  }
  return { pageOverflowX: document.documentElement.scrollWidth - innerWidth, outside: [...new Set(out)].slice(0, 6), rootWidth: Math.round(box.width) };
}"""

HIDDEN_VARIANTS = """() => [...document.querySelectorAll('.wwt-variant')].every(v =>
  (v.dataset.for === document.querySelector('.wwt').dataset.state) === !v.hasAttribute('aria-hidden')
  && (v.dataset.for === document.querySelector('.wwt').dataset.state) === (getComputedStyle(v).visibility === 'visible'))"""

PANEL_SIGNATURE = """() => { const panel = document.querySelector('.wwt-panel'); const r = panel.getBoundingClientRect();
  return { text: panel.innerText.replace(/\\s+/g, ' ').trim(), width: Math.round(r.width * 2) / 2, height: Math.round(r.height * 2) / 2,
    open: [...panel.querySelectorAll('.wwt-dots .wwt-dot')].map(d => d.dataset.open).join(''),
    bar: [...panel.querySelectorAll('.wwt-seg')].map(x => x.getAttribute('width')).join(','),
    visible: [...panel.querySelectorAll('.wwt-variant')].map(v => getComputedStyle(v).visibility[0]).join('') }; }"""

TRANSITIONS = """() => document.getAnimations().filter(a => a.effect?.target?.closest?.('.wwt')).map(a => ({
  target: String(a.effect.target.className.baseVal ?? a.effect.target.className).split(' ')[0] + (a.effect.target.dataset?.for ? ':' + a.effect.target.dataset.for : ''),
  property: a.transitionProperty || a.animationName || '', duration: a.effect.getTiming().duration, delay: a.effect.getTiming().delay,
  easing: getComputedStyle(a.effect.target).transitionTimingFunction.split(', ')[0] }))"""


def new_page(browser, base, width, height, motion='no-preference', **kw):
    page = browser.new_page(viewport={'width': width, 'height': height}, reduced_motion=motion, **kw)
    page.requests, page.errors = [], []
    page.on('request', lambda r: page.requests.append(r.url))
    page.on('pageerror', lambda e: page.errors.append(str(e)))
    page.on('console', lambda m: page.errors.append(m.text) if m.type == 'error' else None)
    return page


def external(page, base):
    return [u for u in page.requests if not u.startswith(base) and not u.startswith('data:')]


def settle(page, ms=1200):
    page.wait_for_timeout(ms)


def demo_checks(browser, base, report):
    for width, height in WIDTHS:
        for motion in ('no-preference', 'reduce'):
            page = new_page(browser, base, width, height, motion)
            page.goto(f'{base}{DEMO}', wait_until='networkidle')
            page.wait_for_selector('.wwt[data-ready]')
            row = {'width': width, 'reduced_motion': motion, 'mode': page.evaluate("document.querySelector('.wwt').dataset.mode"),
                   'initial_state': page.evaluate(STATE)}
            row['with'] = page.evaluate(GEOMETRY)
            if motion == 'no-preference':
                page.screenshot(path=str(OUT / f'demo-{width}-with.png'), full_page=True)
            page.click('.wwt-opt[data-side="without"]')
            settle(page)
            row['state_after_click'] = page.evaluate(STATE)
            row['without'] = page.evaluate(GEOMETRY)
            row['variants_ok'] = page.evaluate(HIDDEN_VARIANTS)
            if motion == 'no-preference':
                page.screenshot(path=str(OUT / f'demo-{width}-without.png'), full_page=True)
            page.check('#fixture input[value="Long labels"]')
            settle(page, 300)
            row['long_labels_without'] = page.evaluate(GEOMETRY)
            page.click('.wwt-opt[data-side="with"]')
            settle(page)
            row['long_labels_with'] = page.evaluate(GEOMETRY)
            if motion == 'no-preference' and width in (1440, 320):
                page.screenshot(path=str(OUT / f'demo-{width}-long-labels.png'), full_page=True)
            row['external_requests'] = external(page, base)
            row['errors'] = page.errors
            problems = []
            for key in ('with', 'without', 'long_labels_without', 'long_labels_with'):
                if row[key]['pageOverflowX'] > 0:
                    problems.append(f'{key}: horizontal page overflow {row[key]["pageOverflowX"]} px')
                if row[key]['outside']:
                    problems.append(f'{key}: content outside the component {row[key]["outside"][:3]}')
            if row['mode'] != 'interactive' or row['initial_state'] != 'with' or row['state_after_click'] != 'without':
                problems.append(f'unexpected mode/state {row["mode"]}/{row["initial_state"]}/{row["state_after_click"]}')
            if not row['variants_ok']:
                problems.append('hidden variant still exposed or visible')
            if row['external_requests']:
                problems.append(f'external requests {row["external_requests"][:2]}')
            if row['errors']:
                problems.append(f'errors {row["errors"][:2]}')
            row['problems'] = problems
            report['viewports'].append(row)
            report['failures'] += [f'{width}px/{motion}: {p}' for p in problems]
            print(f'demo {width}px {motion}: ' + ('PASS' if not problems else 'FAIL ' + '; '.join(problems)))
            page.close()


def interaction_checks(browser, base, report):
    page = new_page(browser, base, 1440, 900)
    page.goto(f'{base}{DEMO}', wait_until='networkidle')
    page.wait_for_selector('.wwt[data-ready]')
    # Log every change of the live region itself (one entry per announcement).
    page.evaluate("""() => { window.__liveLog = []; const live = document.querySelector('[data-live]');
        new MutationObserver(() => window.__liveLog.push(live.textContent)).observe(live, { subtree: true, childList: true, characterData: true }); }""")
    r = {'steps': []}

    def step(name, expect_state, expect_focus=None):
        got = {'step': name, 'state': page.evaluate(STATE), 'checked': page.evaluate(CHECKED), 'focus': page.evaluate(FOCUSED)}
        ok = got['state'] == expect_state and got['checked'] == expect_state and (expect_focus is None or got['focus'] == expect_focus)
        got['ok'] = ok
        r['steps'].append(got)
        if not ok:
            report['failures'].append(f'interaction {name}: {got}')
        return got

    # Tab order: three demo fixture radios are one stop (radio group), then the component group
    page.focus('body')
    tabs = 0
    while page.evaluate(FOCUSED) not in ('with', 'without') and tabs < 10:
        page.keyboard.press('Tab')
        tabs += 1
    r['tabs_to_switch'] = tabs
    step('Tab lands on the checked option', 'with', 'with')
    r['focus_ring'] = page.evaluate("""() => { const ring = document.activeElement.parentElement.querySelector('.wwt-ring'); const s = getComputedStyle(ring);
        return { style: s.outlineStyle, width: s.outlineWidth, color: s.outlineColor, offset: s.outlineOffset }; }""")
    if r['focus_ring']['style'] != 'solid' or r['focus_ring']['width'] != '2px':
        report['failures'].append(f'focus ring not visible: {r["focus_ring"]}')
    page.screenshot(path=str(OUT / 'focus-1440.png'), clip={'x': 100, 'y': 260, 'width': 600, 'height': 90})
    page.keyboard.press('ArrowLeft'); settle(page, 900)
    step('ArrowLeft selects "without"', 'without', 'without')
    r['live_after_arrow'] = page.evaluate(LIVE)
    page.keyboard.press('Space'); settle(page, 400)
    step('Space on the checked option changes nothing', 'without', 'without')
    page.keyboard.press('ArrowRight'); settle(page, 900)
    step('ArrowRight selects "with"', 'with', 'with')
    page.keyboard.press('Enter'); settle(page, 900)
    step('Enter flips to "without" and keeps focus on the checked option', 'without', 'without')
    page.keyboard.press('Enter'); settle(page, 900)
    step('Enter flips back to "with"', 'with', 'with')
    page.keyboard.press('Home'); settle(page, 900)
    step('Home selects "without"', 'without', 'without')
    page.keyboard.press('End'); settle(page, 900)
    step('End selects "with"', 'with', 'with')
    page.click('.wwt-opt[data-side="without"] .wwt-opt-text'); settle(page, 900)
    step('click on the "without" label', 'without')
    page.click('.wwt-opt[data-side="without"] .wwt-opt-text'); settle(page, 600)
    step('click on the already chosen option changes nothing', 'without')
    page.evaluate("window.__liveLog.length = 0")
    for side in ('with', 'without', 'with', 'without', 'with'):
        page.click(f'.wwt-opt[data-side="{side}"]', delay=0)
    settle(page, 1200)
    step('five fast clicks settle on the last choice', 'with')
    r['live_log_after_fast_clicks'] = page.evaluate('window.__liveLog.filter(Boolean)')
    r['numbers_after_fast_clicks'] = page.evaluate(NUM0)
    if r['live_log_after_fast_clicks'] != ['With an operator: 4.5 admin hours per person, 3 loose ends.']:
        report['failures'].append(f'announcement after fast clicks: {r["live_log_after_fast_clicks"]}')
    if r['numbers_after_fast_clicks'] != '91':
        report['failures'].append(f'value not settled after fast clicks: {r["numbers_after_fast_clicks"]}')
    if r['live_after_arrow'] != 'Without an operator: 12.5 admin hours per person, 14 loose ends.':
        report['failures'].append(f'announcement after arrow: {r["live_after_arrow"]!r}')
    # programmatic API
    r['api'] = page.evaluate("""() => { const v = window.__wwtDemo.view; const out = [v.getState()]; v.setState('without', { animate: false });
        out.push(v.getState(), document.querySelector('.wwt-radio:checked').value, document.querySelector('[data-num="metric-0"]').textContent);
        v.toggle({ animate: false }); out.push(v.getState()); return out; }""")
    if r['api'] != ['with', 'without', 'without', '38', 'with']:
        report['failures'].append(f'API: {r["api"]}')
    r['errors'] = page.errors
    report['failures'] += [f'interaction errors: {e}' for e in page.errors]
    report['interaction'] = r
    print('interaction: ' + ', '.join(('ok' if s['ok'] else 'FAIL') + ' ' + s['step'] for s in r['steps']))
    page.close()


def timing_checks(browser, base, report):
    from PIL import Image
    t = {}
    page = new_page(browser, base, 1440, 900)
    page.goto(f'{base}{DEMO}', wait_until='networkidle')
    page.wait_for_selector('.wwt[data-ready]')
    clip = page.evaluate("(() => { const r = document.querySelector('.wwt').getBoundingClientRect(); return { x: r.x, y: r.y + scrollY, width: r.width, height: r.height }; })()")
    # The number is read in every frame: on a loaded machine a picture takes longer than the count.
    page.evaluate("(read) => { window.__seen = []; const el = () => new Function('return ' + read)(); const go = () => { window.__seen.push(el()); if (window.__seen.length < 600) requestAnimationFrame(go); }; go(); }", NUM0)
    page.click('.wwt-opt[data-side="without"]')
    frames, samples = [], []
    start = page.evaluate('performance.now()')
    for target in (0, 120, 240, 400, 800, 1300):
        now = page.evaluate('performance.now()') - start
        if target > now:
            page.wait_for_timeout(target - now)
        elapsed = round(page.evaluate('performance.now()') - start)
        path = OUT / f'frame-{target}.png'
        page.screenshot(path=str(path), clip=clip)
        frames.append(path)
        samples.append({'t_ms': elapsed, 'metric_0': page.evaluate(NUM0), 'dots': page.evaluate("document.querySelector('[data-num=\"dots\"]').textContent"),
                        'wash_without': page.evaluate("getComputedStyle(document.querySelector('.wwt-wash[data-for=\"without\"]')).clipPath"),
                        'transitions': page.evaluate(TRANSITIONS) if target in (0, 120) else None})
    t['to_without'] = samples
    t['values_seen'] = list(dict.fromkeys(page.evaluate('window.__seen')))
    page.click('.wwt-opt[data-side="with"]')
    page.wait_for_timeout(30)
    t['to_with_transitions'] = page.evaluate(TRANSITIONS)
    settle(page, 1300)
    t['running_after_1300ms'] = page.evaluate(TRANSITIONS)
    # After the reveal the surface switches to a full-cover radius, so a later resize leaves no uncovered corner.
    t['settled'] = page.evaluate("document.querySelector('.wwt').hasAttribute('data-settled')")
    page.set_viewport_size({'width': 390, 'height': 844})
    page.wait_for_timeout(300)
    t['after_resize'] = page.evaluate("""() => { const panel = document.querySelector('.wwt-panel').getBoundingClientRect();
        const clip = getComputedStyle(document.querySelector('.wwt-wash[data-for="with"]')).clipPath;
        return { clip, radius: parseFloat(clip.slice(7)), diagonal: Math.round(Math.hypot(panel.width, panel.height)) }; }""")
    page.close()
    # contact sheet of the frames (this component only)
    ims = [Image.open(p).convert('RGB') for p in frames]
    w, h = ims[0].size
    sheet = Image.new('RGB', (w * 2 + 12, (h + 12) * 3), '#ffffff')
    for i, im in enumerate(ims):
        sheet.paste(im, ((i % 2) * (w + 12), (i // 2) * (h + 12)))
    sheet.save(OUT / 'transition-1440.png')
    # assertions
    first = {f"{x['target']}/{x['property']}": x for x in (samples[0]['transitions'] or []) + (samples[1]['transitions'] or [])}
    durations = {k: v['duration'] for k, v in first.items()}
    t['durations_to_without'] = durations
    to_with = {f"{x['target']}/{x['property']}": x['duration'] for x in t['to_with_transitions']}
    t['durations_to_with'] = to_with
    problems = []
    if durations.get('wwt-wash:without/clip-path') != 520:
        problems.append(f'"without" surface duration {durations.get("wwt-wash:without/clip-path")} != 520')
    if to_with.get('wwt-wash:with/clip-path') != 720:
        problems.append(f'"with" surface duration {to_with.get("wwt-wash:with/clip-path")} != 720')
    if durations.get('wwt-thumb/transform') != 380:
        problems.append(f'thumb duration {durations.get("wwt-thumb/transform")} != 380')
    seen = t['values_seen']
    if not all(v.isdigit() for v in seen) or [int(v) for v in seen] != sorted((int(v) for v in seen), reverse=True) or not any(38 < int(v) < 91 for v in seen):
        problems.append(f'the value does not count down from one state to the other: {seen}')
    if samples[-1]['metric_0'] != '38' or samples[-1]['dots'] != '14':
        problems.append(f'values not final after 1.3 s: {samples[-1]["metric_0"]}, {samples[-1]["dots"]}')
    if t['running_after_1300ms']:
        problems.append(f'transitions still running after 1.3 s: {t["running_after_1300ms"][:2]}')
    longest = max((x['duration'] + x['delay'] for x in t['to_with_transitions']), default=0)
    t['longest_css_transition_ms'] = longest
    if longest > 1000:
        problems.append(f'a transition lasts {longest} ms (> 1 s)')
    if not t['settled'] or t['after_resize']['radius'] < 2 * t['after_resize']['diagonal']:
        problems.append(f'surface not settled to a full cover after the reveal: {t["settled"]}, {t["after_resize"]}')
    t['problems'] = problems
    report['timing'] = t
    report['failures'] += [f'timing: {p}' for p in problems]
    print('timing: ' + ('PASS' if not problems else 'FAIL ' + '; '.join(problems)) + f' (durations {durations}; value samples {[s["metric_0"] for s in samples]})')


def reduced_motion_checks(browser, base, report):
    page = new_page(browser, base, 1440, 900, 'reduce')
    page.goto(f'{base}{DEMO}', wait_until='networkidle')
    page.wait_for_selector('.wwt[data-ready]')
    page.click('.wwt-opt[data-side="without"]')
    page.wait_for_timeout(40)
    r = {'metric_0_after_40ms': page.evaluate(NUM0), 'running': page.evaluate(TRANSITIONS),
         'wash_without': page.evaluate("getComputedStyle(document.querySelector('.wwt-wash[data-for=\"without\"]')).clipPath"),
         'variant_transition': page.evaluate("getComputedStyle(document.querySelector('.wwt-variant')).transitionDuration")}
    problems = []
    if r['metric_0_after_40ms'] != '38':
        problems.append(f'value not instant: {r["metric_0_after_40ms"]}')
    if r['running']:
        problems.append(f'transitions running: {r["running"][:3]}')
    if not r['wash_without'].startswith('circle(') or r['wash_without'].startswith('circle(0px'):
        problems.append(f'surface not swapped: {r["wash_without"]}')
    r['problems'] = problems
    report['reduced_motion'] = r
    report['failures'] += [f'reduced motion: {p}' for p in problems]
    print('reduced motion: ' + ('PASS' if not problems else 'FAIL ' + '; '.join(problems)))
    page.close()


def forced_colors_checks(browser, base, report):
    page = new_page(browser, base, 1440, 900, forced_colors='active')
    page.goto(f'{base}{DEMO}', wait_until='networkidle')
    page.wait_for_selector('.wwt[data-ready]')
    rows = []
    for state in ('with', 'without'):
        if state == 'without':
            page.click('.wwt-opt[data-side="without"]')
            settle(page)
        page.screenshot(path=str(OUT / f'forced-colors-1440-{state}.png'), full_page=True)
        rows.append(page.evaluate("""(state) => { const cs = (sel, p) => getComputedStyle(document.querySelector(sel))[p];
          const thumb = document.querySelector('.wwt-thumb').getBoundingClientRect(); const opt = document.querySelector(`.wwt-opt[data-side="${state}"]`).getBoundingClientRect();
          return { state, thumbBackground: cs('.wwt-thumb', 'backgroundColor'), thumbOverChosen: Math.abs((thumb.left + thumb.width / 2) - (opt.left + opt.width / 2)) < 2,
            chosenDecoration: cs(`.wwt-opt[data-side="${state}"]`, 'textDecorationLine'), panelBorder: cs('.wwt-panel', 'borderTopWidth'),
            washDisplay: cs('.wwt-wash', 'display'), seg1: cs('.wwt-seg[data-slot="1"]', 'fill'), seg2: cs('.wwt-seg[data-slot="2"]', 'fill'),
            closedDot: cs('.wwt-key .wwt-dot[data-open="false"]', 'boxShadow') }; }""", state))
    problems = []
    for row in rows:
        if not row['thumbOverChosen'] or row['chosenDecoration'] != 'underline' or row['panelBorder'] != '1px' or row['washDisplay'] != 'none' or row['seg1'] == row['seg2']:
            problems.append(f'{row["state"]}: {row}')
    report['forced_colors'] = {'emulated': True, 'states': rows, 'problems': problems}
    report['failures'] += [f'forced colours: {p}' for p in problems]
    print('forced colours: ' + ('PASS' if not problems else 'FAIL ' + '; '.join(problems)))
    page.close()


def hostile_checks(browser, base, report):
    (OUT / 'harness.html').write_text(HARNESS.format(component=COMPONENT, hostile=json.dumps(HOSTILE_CSS)), encoding='utf-8')
    rows = []
    for width, height in ((1440, 900), (390, 844)):
        for state in ('with', 'without'):
            shots = {}
            for mode in ('plain', 'hostile'):
                page = new_page(browser, base, width, height, 'reduce')
                page.goto(f'{base}/.qa-output/concept-with-without-toggle/harness.html?state={state}' + ('&hostile=1' if mode == 'hostile' else ''), wait_until='networkidle')
                page.wait_for_selector('body[data-ready="1"]')
                page.wait_for_timeout(200)
                shots[mode] = OUT / f'hostile-{width}-{state}-{mode}.png'
                page.locator('.wwt').screenshot(path=str(shots[mode]))
                page.close()
            stats = compare(shots['plain'], shots['hostile'], OUT / f'compare-hostile-{width}-{state}.png')
            rows.append({'width': width, 'state': state, **stats})
            print(f'hostile CSS {width}px {state}: changed={stats["changed_pixel_ratio"]:.4f}')
            if stats['changed_pixel_ratio'] > 0.002:
                report['failures'].append(f'hostile CSS changes {width}px {state}: {stats["changed_pixel_ratio"]:.2%}')
    report['hostile_css'] = {'stylesheet': HOSTILE_CSS, 'results': rows}


def no_js_checks(browser, base, report):
    rows = []
    for width, height in ((1440, 900), (390, 844)):
        page = new_page(browser, base, width, height, java_script_enabled=False)
        page.goto(f'{base}{DEMO}', wait_until='networkidle')
        # page.evaluate still works with page JavaScript disabled (it runs in the automation world)
        row = {'width': width, 'mode': page.evaluate("document.querySelector('.wwt').dataset.mode")}
        row['state'] = page.evaluate(STATE)
        row['inputs'] = page.evaluate("document.querySelectorAll('.wwt input').length")
        row['note_visible'] = page.is_visible('.wwt-static-note')
        row['geometry'] = page.evaluate(GEOMETRY)
        page.screenshot(path=str(OUT / f'nojs-{width}.png'), full_page=True)
        static_panel = page.evaluate(PANEL_SIGNATURE)
        page.close()
        page = new_page(browser, base, width, height)
        page.goto(f'{base}{DEMO}', wait_until='networkidle')
        page.wait_for_selector('.wwt[data-ready]')
        mounted_panel = page.evaluate(PANEL_SIGNATURE)
        page.close()
        # Pixel comparison is not used here: the static note above the panel has a fractional
        # height, so the panel sits at a sub-pixel offset and text anti-aliasing differs.
        row['panel_matches_mounted'] = static_panel == mounted_panel
        row['panel_signature'] = {'static': static_panel, 'mounted': mounted_panel} if static_panel != mounted_panel else static_panel
        problems = []
        if row['mode'] != 'static' or row['state'] != 'with' or row['inputs'] or not row['note_visible']:
            problems.append(f'static snapshot: {row}')
        if row['geometry']['pageOverflowX'] > 0 or row['geometry']['outside']:
            problems.append(f'overflow {row["geometry"]}')
        if not row['panel_matches_mounted']:
            problems.append('static panel differs from the mounted "with" panel (text, figure geometry or size)')
        row['problems'] = problems
        rows.append(row)
        report['failures'] += [f'no JavaScript {width}px: {p}' for p in problems]
        print(f'no JavaScript {width}px: ' + ('PASS' if not problems else 'FAIL ' + '; '.join(problems)))
    report['no_javascript'] = rows


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--evidence', action='store_true', help=f'write the evidence set to {EVIDENCE.relative_to(ROOT)}')
    args = parser.parse_args()
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    from playwright.sync_api import sync_playwright
    server, base = serve()
    report = {'component': 'components/concepts/with-without-toggle', 'fidelity_status': 'ORIGINAL_CONCEPT',
              'note': 'No third-party site was loaded; all images show this repository\'s own component.',
              'viewports': [], 'failures': []}
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            report['browser'] = f'Chromium {browser.version} (Playwright, headless)'
            demo_checks(browser, base, report)
            interaction_checks(browser, base, report)
            timing_checks(browser, base, report)
            reduced_motion_checks(browser, base, report)
            forced_colors_checks(browser, base, report)
            hostile_checks(browser, base, report)
            no_js_checks(browser, base, report)
            browser.close()
    finally:
        server.shutdown()
    (OUT / 'report.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
    if args.evidence:
        from PIL import Image
        EVIDENCE.mkdir(parents=True, exist_ok=True)
        for old in EVIDENCE.glob('*.png'):
            old.unlink()
        keep = ['demo-1440-with.png', 'demo-1440-without.png', 'demo-1024-with.png', 'demo-768-with.png', 'demo-390-with.png', 'demo-390-without.png',
                'demo-320-with.png', 'demo-320-long-labels.png', 'transition-1440.png', 'focus-1440.png', 'forced-colors-1440-with.png',
                'forced-colors-1440-without.png', 'compare-hostile-1440-with.png', 'compare-hostile-390-without.png', 'nojs-390.png']
        for name in keep:
            im = Image.open(OUT / name).convert('RGB')
            if im.width > 1000:  # wide sheets at half size
                im = im.resize((im.width // 2, im.height // 2), Image.LANCZOS)
            im.quantize(128, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(EVIDENCE / name, optimize=True)
        (EVIDENCE / 'report.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
        print(f'evidence written to {EVIDENCE.relative_to(ROOT)}')
    print(f"{len(report['failures'])} failure(s)")
    return 1 if report['failures'] else 0


if __name__ == '__main__':
    sys.exit(main())
