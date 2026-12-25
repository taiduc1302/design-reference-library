#!/usr/bin/env python3
"""VF-04 browser QA for the Peaches KPI Trade Tower adaptation.

Same method as scripts/qa_fidelity_peaches_kpi.py: the pinned DAX RETURN string
(dax/Page-3---005---KPI-Trade-Tower.dax) is evaluated with the display values
the adaptation computes, rendered next to the adaptation at the reference size
(198 x 551 CSS px) and diffed. The upstream measure loads no web font, so
neither side loads Jost (the published report shows the system UI font).

Usage:
    python scripts/qa_fidelity_peaches_tower.py --upstream PATH/to/the-world-of-peaches [--evidence]
"""
from __future__ import annotations

import argparse
import json
import shutil
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from qa_fidelity_peaches_kpi import DaxStrings, compare, serve, PIN, ROOT  # noqa: E402

OUT = ROOT / '.qa-output' / 'vf-04-tower'
EVIDENCE = ROOT / 'docs' / 'evidence' / 'vf-04-tower'
DAX_PATH = 'dax/Page-3---005---KPI-Trade-Tower.dax'
REF_W, REF_H = 198, 551
SCREENSHOT = 'docs/screenshots/trade.png'
SCREENSHOT_BOX = (4211, 555, 5000, 2756)  # measured 2026-12-09 in the 5112 x 2868 image
MODULE = '/components/fidelity/peaches-trade-tower/peaches-trade-tower.mjs'
FIXTURES = '/components/fidelity/peaches-trade-tower/fixtures.mjs'

HARNESS = """<!DOCTYPE html><html><head><meta charset='utf-8'>
<link rel='stylesheet' href='/components/fidelity/peaches-trade-tower/peaches-trade-tower.css'>
<style>html,body{{margin:0;background:#F5F5F4;overflow:hidden}}</style></head><body><div id='t'></div>
<script type='module'>
import {{ mountTradeTower }} from '{module}';
import {{ BASE_TOWER, TOWER_STATES }} from '{fixtures}';
const all = {{ base: BASE_TOWER, ...TOWER_STATES }};
const q = new URLSearchParams(location.search);
if (q.get('hostile')) {{
  const css = document.createElement('style');
  css.textContent = 'img{{display:block;width:100%;max-width:100%;height:auto}} p{{margin:1em 0;line-height:1.8;font-size:18px}} h3{{font-size:24px;font-weight:800;margin:1em 0}} article{{padding:20px;background:pink}} ol{{padding-left:40px;list-style:decimal}} li{{margin:6px 0}} svg{{width:100%;height:auto;display:block}} section{{padding:30px}} *{{box-sizing:content-box}}';
  document.head.append(css);
}}
mountTradeTower(document.querySelector('#t'), all[q.get('state')], {{ idPrefix: 'qa' }});
document.body.dataset.ready = '1';
</script></body></html>"""



def dax_values(m: dict):
    is_imp = m['flow'] == 'import'
    values = {
        '_HasImport && NOT _HasExport': is_imp, '_K1Value': m['k1Value'], '_K1Delta': m['k1Delta'], '_K1Tip': m['k1Tip'],
        '_TopLabel': m['topLabel'], '_TopValue': m['topValue'], '_TopFlag': '', '_TopDelta': m['topDelta'], '_TopTip': m['topTip'],
        '_RankTitle': m['rankTitle'],
    }
    for i, row in enumerate(m['rankRows'], 1):
        values[f'_RankRow{i}Pos'] = row['pos']
        values[f'_RankRow{i}Name'] = row['name']
        values[f'_RankRow{i}Val'] = row['val']
        values[f'_Pct{i}'] = row['pct']
    return values


def reconstruct(dax_text: str, m: dict):
    ev = DaxStrings(dax_text, dax_values(m))
    gap_template = ev.eval('_GapRow')
    accent = ev.eval('_Accent')
    for i, g in enumerate(m['gap'], 1):
        ev.values[f'_GRow{i}'] = (gap_template.replace('$N', g['name']).replace('$S', g['share']).replace('$P', g['rate'])
                                  .replace('$C', '#C62828' if g['low'] else accent))
    html = ev.render()
    assert 'https://' not in html.replace('http://www.w3.org', '')
    return html.replace('</style>', 'html,body{background:#F5F5F4!important}</style>', 1)


STATES = [('base', None), ('importFlow', None), ('singleCountry', None), ('longLabels', None),
          ('base', 'row1'), ('base', 'row2'), ('base', 'row3'), ('base', 'hostile')]


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--upstream', type=Path, required=True)
    parser.add_argument('--evidence', action='store_true')
    args = parser.parse_args()
    up = args.upstream.resolve()
    head = subprocess.run(['git', '-C', str(up), 'rev-parse', 'HEAD'], capture_output=True, text=True, check=True).stdout.strip()
    if head != PIN:
        sys.exit(f'upstream HEAD {head} != pin {PIN}')
    dax_text = (up / DAX_PATH).read_text(encoding='utf-8')
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    (OUT / 'harness.html').write_text(HARNESS.format(module=MODULE, fixtures=FIXTURES), encoding='utf-8')

    from playwright.sync_api import sync_playwright
    server, base = serve()
    report = {'upstream': {'repository': 'gusbavia/the-world-of-peaches', 'commit': PIN, 'path': DAX_PATH},
              'reference_size': [REF_W, REF_H], 'pairs': [], 'viewports': [], 'failures': []}
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            report['browser'] = f'Chromium {browser.version} (Playwright, headless)'
            pg = browser.new_page()
            pg.goto(f'{base}/.qa-output/vf-04-tower/harness.html?state=base')
            models = pg.evaluate(f"""async () => {{
                const m = await import('{MODULE}'); const f = await import('{FIXTURES}');
                const all = {{ base: f.BASE_TOWER, ...f.TOWER_STATES }};
                return Object.fromEntries(Object.entries(all).map(([k, v]) => [k, m.computeTowerModel(v)]));
            }}""")
            pg.close()
            for state, mode in STATES:
                name = state + (f'-{mode}' if mode else '')
                src = OUT / f'upstream-{name}.html'
                src.write_text(reconstruct(dax_text, models[state]), encoding='utf-8')
                shots = {}
                for side, url in (('upstream', f'{base}/.qa-output/vf-04-tower/{src.name}'),
                                  ('adaptation', f'{base}/.qa-output/vf-04-tower/harness.html?state={state}' + ('&hostile=1' if mode == 'hostile' else ''))):
                    page = browser.new_page(viewport={'width': REF_W, 'height': REF_H}, device_scale_factor=2)
                    page.goto(url, wait_until='networkidle')
                    page.wait_for_timeout(1000)  # entry fade-in (0.5 s + 0.35 s delay)
                    if mode and mode.startswith('row'):
                        n = int(mode[-1])
                        page.hover(f'.wtt-row:nth-child({n})' if side == 'adaptation' else f'.row:nth-child({n})')
                        page.wait_for_timeout(400)
                    shots[side] = OUT / f'{side}-{name}.png'
                    page.screenshot(path=str(shots[side]))
                    page.close()
                stats = compare(shots['upstream'], shots['adaptation'], OUT / f'compare-{name}.png')
                report['pairs'].append({'state': state, 'mode': mode, **stats})
                limit = 0.2 if state == 'longLabels' else 0.01  # long labels: intended deviation D5
                if stats['changed_pixel_ratio'] > limit:
                    report['failures'].append(f'{name}: {stats["changed_pixel_ratio"]:.2%} of pixels differ')
                elif state != 'longLabels' and stats['changed_blocks']:
                    report['failures'].append(f'{name}: {stats["changed_blocks"]} blocks differ')
                print(f'{name:28s} changed={stats["changed_pixel_ratio"]:.4f} mean={stats["mean_abs_diff"]}')

            shot = up / SCREENSHOT
            if shot.is_file():
                from PIL import Image
                crop = Image.open(shot).convert('RGB').crop(SCREENSHOT_BOX).resize((REF_W * 2, REF_H * 2), Image.LANCZOS)
                ours = Image.open(OUT / 'adaptation-base.png').convert('RGB')
                sheet = Image.new('RGB', (REF_W * 4 + 16, REF_H * 2), '#ffffff')
                sheet.paste(crop, (0, 0))
                sheet.paste(ours, (REF_W * 2 + 16, 0))
                sheet.save(OUT / 'LOCAL-ONLY-published-vs-adaptation.png')

            for width, height in [(1440, 900), (1024, 768), (768, 1024), (390, 844), (320, 740)]:
                for scheme in ('no-preference', 'reduce'):
                    page = browser.new_page(viewport={'width': width, 'height': height}, reduced_motion=scheme)
                    requests, errors = [], []
                    page.on('request', lambda r: requests.append(r.url))
                    page.on('pageerror', lambda e: errors.append(str(e)))
                    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
                    page.goto(f'{base}/components/fidelity/peaches-trade-tower/demo.html', wait_until='networkidle')
                    page.wait_for_selector('body[data-ready="1"]')
                    page.wait_for_timeout(1000)
                    result = {'width': width, 'reduced_motion': scheme,
                              'page_overflow_x': page.evaluate('document.documentElement.scrollWidth - innerWidth'),
                              'external_requests': [u for u in requests if not u.startswith(base) and not u.startswith('data:')],
                              'errors': errors}
                    result['tile_overflow'] = page.evaluate("""() => {
                        const out = [];
                        for (const tower of document.querySelectorAll('.wtt-tower')) {
                          const box = tower.getBoundingClientRect();
                          for (const el of tower.querySelectorAll('.wtt-lbl, .wtt-val, .wtt-dlt, .wtt-gap, .wtt-rank, .wtt-flag')) {
                            const r = el.getBoundingClientRect();
                            if (r.right > box.right + 0.5 || r.bottom > box.bottom + 0.5) out.push(tower.closest('[id], div').querySelector('.wtt-lbl').textContent + ' / ' + el.className);
                          }
                        }
                        return [...new Set(out)];
                    }""")
                    page.focus('.wtt-row')
                    page.wait_for_timeout(400)
                    result['focus_reveals_tip'] = page.evaluate("getComputedStyle(document.activeElement.querySelector('.wtt-tip')).opacity") == '1'
                    result['animation'] = page.evaluate("getComputedStyle(document.querySelector('.wtt-row')).animationName")
                    report['viewports'].append(result)
                    problems = []
                    if result['page_overflow_x'] > 0:
                        problems.append('horizontal overflow')
                    if result['external_requests'] or errors:
                        problems.append(f'requests/errors {result["external_requests"][:2]} {errors[:2]}')
                    if not result['focus_reveals_tip']:
                        problems.append('focus does not reveal tip')
                    if scheme == 'reduce' and result['animation'] != 'none':
                        problems.append('animation not removed under reduced motion')
                    # Long labels are expected to overflow only where the source overflows (top value); report, do not fail.
                    for problem in problems:
                        report['failures'].append(f'{width}px/{scheme}: {problem}')
                    if scheme == 'no-preference':
                        page.evaluate('document.activeElement.blur()')
                        page.wait_for_timeout(400)
                        page.screenshot(path=str(OUT / f'demo-{width}.png'), full_page=True)
                    print(f'demo {width}px {scheme}: ' + ('PASS' if not problems else 'FAIL ' + '; '.join(problems)) + (f' (overflow noted: {result["tile_overflow"]})' if result['tile_overflow'] else ''))
                    page.close()

            # ---- touch: the first tap opens the explanation, the second closes it although :hover and the focus stay on the tile
            touch = browser.new_context(viewport={'width': 1280, 'height': 900}, has_touch=True).new_page()
            touch.goto(f'{base}/components/fidelity/peaches-trade-tower/demo.html', wait_until='networkidle')
            touch.wait_for_timeout(1200)
            shown = "getComputedStyle(document.querySelector('.wtt-row .wtt-tip')).opacity === '1'"
            seen = []
            for _ in range(3):
                touch.tap('.wtt-row')
                touch.wait_for_timeout(700)
                seen.append(touch.evaluate(shown))
            report['touch'] = {'tile': '.wtt-row', 'explanation_shown_after_tap_1_2_3': seen}
            if seen != [True, False, True]:
                report['failures'].append(f'touch: explanation after tap 1, 2, 3 is {seen}, expected [True, False, True]')
            print('touch taps: ' + ('PASS' if seen == [True, False, True] else f'FAIL {seen}'))
            touch.context.close()
            browser.close()
    finally:
        server.shutdown()
    (OUT / 'report.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
    if args.evidence:
        from PIL import Image
        EVIDENCE.mkdir(parents=True, exist_ok=True)
        for old in EVIDENCE.glob('*.png'):
            old.unlink()
        for name in ['upstream-base.png', 'adaptation-base.png']:
            shutil.copy2(OUT / name, EVIDENCE / name)
        for name in ['compare-base.png', 'compare-importFlow.png', 'compare-singleCountry.png', 'compare-longLabels.png',
                     'compare-base-row1.png', 'compare-base-row3.png', 'compare-base-hostile.png', 'demo-1440.png', 'demo-390.png', 'demo-320.png']:
            Image.open(OUT / name).convert('RGB').quantize(256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(EVIDENCE / name, optimize=True)
        (EVIDENCE / 'report.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
        print(f'evidence copied to {EVIDENCE.relative_to(ROOT)}')
    print(f"{len(report['failures'])} failure(s)")
    return 1 if report['failures'] else 0


if __name__ == '__main__':
    sys.exit(main())
