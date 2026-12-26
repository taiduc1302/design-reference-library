#!/usr/bin/env python3
"""Consumer simulation: do exported items work outside this repository's layout?

What it does (everything stays under .qa-output/consumer-sim/<random>/, no network):
1. Runs scripts/export_component.py as a consuming project would: the chosen items into <sim>/vendor/ (library layout)
   and a subset into <sim>/flat/ with --flatten; runs --verify on both.
2. Writes a small external "project" page four folders deep (<sim>/app/src/pages/report/) that imports two components
   from the exported tree, feeds them its own fictional data (no fixture), themes itself with an exported token file
   and exercises mount -> update -> destroy.
3. Serves <sim> only (the repository is not reachable from the server) and checks in Chromium, for every exported
   item's examples/<id>.html and for the project page: no console or page errors, no failed request, no request
   outside the local server, the item rendered with a non-zero size, every exported @font-face loads, no horizontal
   overflow at 1280 and 390 px.
4. With Node (no DOM), imports every entry module from the exported tree and calls its render function with the
   exported fixture; writes the string into a static page and opens it with JavaScript disabled; opens a second
   page where the client mounts on the host that already holds the server-rendered string (no duplicated content).

5. Known-bad controls: a third export is broken on purpose (a shared module deleted, a font file deleted, a page
   that asks for another origin) and the same checks must report each fault; an undetected fault fails the run.

6. Draws a figure of its own data with scripts/render_component.py: no title, name or option of the example is left in it, and a
   wrong call says what to do.

Prints PASS/FAIL per item and writes <sim>/report.json. Exit code 1 when anything fails.

Usage
    python scripts/qa_consumer_simulation.py [--ids id,id,...] [--no-browser]

Requires Node.js 18+; the browser part needs Python Playwright with its Chromium (reported NOT_RUN when missing
or with --no-browser, never as passed).
"""
from __future__ import annotations

import argparse
import json
import secrets
import shutil
import subprocess
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

ROOT = Path(__file__).resolve().parent.parent
INDEX = ROOT / 'catalog' / 'library-index.json'
EXPORT = ROOT / 'scripts' / 'export_component.py'
OUT = ROOT / '.qa-output' / 'consumer-sim'
LIB = 'design-reference-library'
# The brief's minimum set: a small component, a City component with shared helpers, the City report, a Peaches page,
# the Assisted Report and a token file. Missing ids (older or partial checkouts) fail the run.
REQUIRED = ['city-yoy-pill', 'city-radar', 'city-report-pages', 'peaches-report-pages', 'assisted-report', 'design-system-city']
FLAT_SET = ['city-radar', 'city-report-pages', 'peaches-kpi-row']
PROJECT_PAGE = 'app/src/pages/report'
VIEWPORTS = [(1280, 800), (390, 800)]


class QuietHandler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.mjs': 'text/javascript', '.woff2': 'font/woff2'}

    def log_message(self, *args):  # noqa: D401 - silence request logging
        pass


def serve(directory: Path):
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(QuietHandler, directory=str(directory)))
    Thread(target=server.serve_forever, daemon=True).start()
    return server, f'http://127.0.0.1:{server.server_port}'


def run(cmd: list[str], **kwargs) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8', **kwargs)


# --------------------------------------------------------------------------- the external project
PROJECT_HTML = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Pinebrook quarterly review (fictional consumer project)</title>
<!-- An application page of another project: everything is imported from the vendored export, four folders up. -->
<link rel="stylesheet" href="{up}/vendor/{lib}/components/fidelity/design-systems/city.css">
<link rel="stylesheet" href="{up}/vendor/{lib}/components/fidelity/fonts/fonts.css">
<link rel="stylesheet" href="{up}/vendor/{lib}/components/fidelity/city-radar/city-radar.css">
<link rel="stylesheet" href="{up}/vendor/{lib}/components/fidelity/peaches-kpi-row/peaches-kpi-row.css">
<style>
  body {{ margin: 0; padding: 24px; background: var(--city-canvas); color: var(--city-text-primary); font: 15px/1.5 system-ui, sans-serif; }}
  h1 {{ color: var(--city-heading); font-size: 22px; margin: 0 0 16px; }}
  .panel {{ background: var(--city-surface); border: 1px solid var(--city-border); border-radius: 10px; padding: 12px; margin: 0 0 16px; }}
  #radar {{ width: min(100%, 420px); aspect-ratio: 515 / 508; }}
  #kpi {{ width: min(100%, 982px); }}
</style>
</head>
<body>
<h1>Pinebrook quarterly review</h1>
<section class="panel"><div id="radar"></div></section>
<section class="panel"><div id="kpi"></div></section>
<section class="panel"><div id="scratch"></div></section>
<script type="module" src="./page.mjs"></script>
</body>
</html>
"""

# Own data of the "project": fictional places and numbers, nothing from the library fixtures.
PROJECT_JS = """import {{ mountRadar }} from '{up}/vendor/{lib}/components/fidelity/city-radar/city-radar.mjs';
import {{ mountPeachesKpiRow }} from '{up}/vendor/{lib}/components/fidelity/peaches-kpi-row/peaches-kpi-row.mjs';

const pinebrook = {{ city: 'Pinebrook', scores: {{ livability: 71.5, affordability: 48.2, transit: 55.9, emissions: 33.1, greenSpace: 62.4 }} }};
const marlowQuay = {{ city: 'Marlow Quay', scores: {{ livability: 64.0, affordability: 57.3, transit: 81.2, emissions: 44.6, greenSpace: 29.8 }} }};
const pears = {{
  subject: 'pear', productionYear: 2025, tradeYear: 2025, activeMetric: 'Export Value',
  production: {{ tonnes: 9.42e6, previousTonnes: 9.05e6, producingCountries: 41, leader: {{ name: 'Tessaly', tonnes: 3.1e6 }} }},
  exports: {{ usd: 1.37e9, previousUsd: 1.21e9, leader: {{ name: 'Brindle Coast', usd: 4.4e8 }} }},
  imports: {{ usd: 1.52e9, previousUsd: 1.6e9, leader: {{ name: 'Harrowmere', usd: 2.9e8 }} }},
  tradeVolume: {{ exportTonnes: 0.96e6, importTonnes: 1.02e6 }}, sourceLabel: 'Sample data',
}};

const radar = mountRadar(document.querySelector('#radar'), pinebrook, {{ idPrefix: 'review-radar' }});
const kpi = mountPeachesKpiRow(document.querySelector('#kpi'), pears, {{ idPrefix: 'review-kpi' }});

// The lifecycle a framework wrapper relies on: mount once, update on new props, destroy on unmount.
const scratchHost = document.querySelector('#scratch');
const scratch = mountRadar(scratchHost, pinebrook, {{ idPrefix: 'review-scratch' }});
const afterMount = scratchHost.querySelector('title')?.textContent ?? '';
scratch.update(marlowQuay);
const afterUpdate = scratchHost.querySelector('title')?.textContent ?? '';
scratch.destroy();
window.__project = {{
  radarTitle: document.querySelector('#radar title')?.textContent ?? '',
  kpiText: document.querySelector('#kpi').textContent,
  lifecycle: {{ afterMount, afterUpdate, childrenAfterDestroy: scratchHost.childElementCount }},
  handles: {{ radar: Object.keys(radar), kpi: Object.keys(kpi) }},
}};
document.documentElement.dataset.projectReady = '1';
"""

SSR_SCRIPT = r"""// Runs in plain Node from the simulated project: imports only from the exported tree.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { join, dirname, posix } from 'node:path';

const [simDir, exportName, pagesDir] = process.argv.slice(2);
const root = join(simDir, exportName, 'design-reference-library');
const manifest = JSON.parse(readFileSync(join(root, 'MANIFEST.json'), 'utf8'));
const walk = (ns, path) => path.match(/[A-Za-z_$][\w$]*|\[\d+\]/g).reduce((v, p) => v[p.startsWith('[') ? Number(p.slice(1, -1)) : p], ns);
const results = [];
for (const item of manifest.items) {
  const row = { id: item.id, entrypoint: item.entrypoint, expected_ssr_safe: item.ssr_safe, import: 'NOT_APPLICABLE', render: 'NOT_APPLICABLE', page: null, error: null };
  try {
    if (item.entrypoint) {
      const mod = await import(pathToFileURL(join(root, item.entrypoint)).href);
      row.import = 'PASS';
      if (item.primary?.render && item.primary.fixture) {
        const fixtures = await import(pathToFileURL(join(root, item.fixtures)).href);
        const input = walk(fixtures, item.primary.fixture);
        const html = mod[item.primary.render](...(item.primary.render_args ?? ['input']).map((a) => (a === 'input' ? input : a.value)));
        if (typeof html !== 'string' || !html.trim()) throw new Error(`${item.primary.render} returned no markup`);
        row.render = 'PASS';
        row.bytes = html.length;
        if (pagesDir) {
          // A server-rendered page: the string plus the item's stylesheets, no script at all.
          const page = join(simDir, pagesDir, `${item.id}.html`);
          mkdirSync(dirname(page), { recursive: true });
          const rel = (target) => posix.relative(pagesDir, posix.join(exportName, 'design-reference-library', target));
          const links = item.css.map((c) => `<link rel="stylesheet" href="${rel(c)}">`).join('\n');
          writeFileSync(page, `<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">`
            + `<title>${item.id} - server-rendered string</title>\n${links}\n<style>body{margin:0;padding:16px;background:#f4f4f5}</style></head>\n`
            + `<body><div id="host">${html}</div></body></html>\n`);
          row.page = posix.join(pagesDir, `${item.id}.html`);
          if (item.primary.mount) {
            // The same server-rendered markup, then the client mounts on the host that already holds it.
            const mountDir = posix.join(posix.dirname(pagesDir), 'ssr-mount');
            const relM = (target) => posix.relative(mountDir, posix.join(exportName, 'design-reference-library', target));
            const rootName = item.primary.fixture.match(/^[A-Za-z_$][\w$]*/)[0];
            const args = (item.primary.mount_args ?? ['input']).map((a) => (a === 'input' ? 'input' : JSON.stringify(a.value))).join(', ');
            const mountPage = join(simDir, mountDir, `${item.id}.html`);
            mkdirSync(dirname(mountPage), { recursive: true });
            writeFileSync(mountPage, `<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">`
              + `<title>${item.id} - server-rendered, then mounted</title>\n${item.css.map((c) => `<link rel="stylesheet" href="${relM(c)}">`).join('\n')}\n`
              + `<style>body{margin:0;padding:16px;background:#f4f4f5}</style></head>\n<body><div id="host">${html}</div>\n<script type="module">\n`
              + `import { ${item.primary.mount} } from '${relM(item.entrypoint)}';\nimport { ${rootName} } from '${relM(item.fixtures)}';\n`
              + `const host = document.querySelector('#host');\nconst input = ${item.primary.fixture};\nconst before = host.childElementCount;\n`
              + `const handle = ${item.primary.mount}(host, ${args});\n`
              + `window.__ssrMount = { before, after: host.childElementCount, handle: handle ? Object.keys(handle) : null };\n`
              + `document.documentElement.dataset.drlReady = '1';\n</script></body></html>\n`);
            row.mount_page = posix.join(mountDir, `${item.id}.html`);
          }
        }
      }
    }
  } catch (error) {
    row.error = `${error?.name}: ${error?.message}`;
    if (row.import !== 'PASS') row.import = 'FAIL'; else row.render = 'FAIL';
  }
  results.push(row);
}
process.stdout.write(JSON.stringify({ node: process.version, dom_globals: ['document', 'window'].filter((n) => typeof globalThis[n] !== 'undefined'), results }));
"""

OWN_DATA_SSR = r"""import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
const root = join(process.argv[2], 'vendor', 'design-reference-library');
const { renderRadar } = await import(pathToFileURL(join(root, 'components/fidelity/city-radar/city-radar.mjs')).href);
const html = renderRadar({ city: 'Pinebrook', scores: { livability: 71.5, affordability: 48.2, transit: 55.9, emissions: 33.1, greenSpace: 62.4 } }, { idPrefix: 'ssr' });
process.stdout.write(JSON.stringify({ ok: html.includes('Pinebrook') && html.includes('<svg'), bytes: html.length }));
"""

# In the page: what rendered, do the fonts load, does anything overflow.
PROBE_JS = """async (families) => {
  await document.fonts.ready;
  const host = document.querySelector('#host');
  const box = host ? host.getBoundingClientRect() : { width: 0, height: 0 };
  const inner = host ? [...host.querySelectorAll('*')].map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0).length : 0;
  const faces = [];
  for (const face of document.fonts) {
    const before = face.status;
    let after = before;
    try { await face.load(); after = face.status; } catch (error) { after = `error: ${error.message}`; }
    faces.push({ family: face.family.replace(/["']/g, ''), weight: face.weight, used_by_page: before === 'loaded', status: after });
  }
  return {
    ready: document.documentElement.dataset.drlReady === '1' || document.documentElement.dataset.projectReady === '1',
    host: { width: Math.round(box.width), height: Math.round(box.height), children: host ? host.childElementCount : 0, visible_descendants: inner },
    overflow_x: document.scrollingElement.scrollWidth - window.innerWidth,
    faces,
    families_declared: families,
    handle: window.__drlExample && window.__drlExample.handle ? Object.keys(window.__drlExample.handle) : null,
    tokens: document.querySelectorAll('#tokens tbody tr').length,
    exports: document.querySelectorAll('#exports li').length,
  };
}"""


def watch(page, base: str) -> dict:
    log = {'console_errors': [], 'page_errors': [], 'external_requests': [], 'failed_requests': [], 'bad_responses': [], 'requests': 0}
    page.on('console', lambda m: log['console_errors'].append(m.text[:300]) if m.type == 'error' else None)
    page.on('pageerror', lambda e: log['page_errors'].append(str(e)[:300]))

    local = (base + '/', 'data:', 'blob:', 'about:')

    def on_route(route):
        # Nothing leaves the machine: a request to any other origin is recorded and aborted.
        if route.request.url.startswith(local):
            route.continue_()
        else:
            log['external_requests'].append(route.request.url[:200])
            route.abort()
    page.route('**/*', on_route)
    page.on('request', lambda r: log.__setitem__('requests', log['requests'] + 1) if r.url.startswith(base + '/') else None)
    page.on('requestfailed', lambda r: log['failed_requests'].append(r.url[:200]) if r.url.startswith(base + '/') else None)
    page.on('response', lambda r: log['bad_responses'].append(f'{r.status} {r.url[:200]}') if r.status >= 400 else None)
    return log


def clean(log: dict) -> list[str]:
    problems = []
    for key in ('console_errors', 'page_errors', 'external_requests', 'failed_requests', 'bad_responses'):
        if log[key]:
            problems.append(f'{key}: {log[key][:2]}')
    return problems


def check_example(browser, base: str, url: str, item: dict, shots: Path, label: str, timeout: int = 20000) -> dict:
    result = {'url': url, 'viewports': [], 'problems': []}
    families = item['fonts']
    for width, height in VIEWPORTS:
        page = browser.new_page(viewport={'width': width, 'height': height})
        log = watch(page, base)
        try:
            page.goto(f'{base}/{url}', wait_until='load')
            page.wait_for_function("document.documentElement.dataset.drlReady === '1' || document.documentElement.dataset.projectReady === '1'", timeout=timeout)
            page.wait_for_timeout(600)
            probe = page.evaluate(PROBE_JS, families)
            page.screenshot(path=str(shots / f'{label}-{width}.png'), full_page=False)
        except Exception as error:  # noqa: BLE001 - report every browser failure as a finding
            probe = None
            result['problems'].append(f'{width}px: {type(error).__name__}: {str(error)[:200]}')
        problems = clean(log)
        if probe:
            if not probe['ready']:
                problems.append('example script did not finish')
            has_mount = bool(item.get('primary') and (item['primary'].get('mount') or item['primary'].get('render')))
            if has_mount and not (probe['host']['width'] > 0 and probe['host']['height'] > 0 and probe['host']['visible_descendants'] > 0):
                problems.append(f'not rendered: host {probe["host"]}')
            if not has_mount and item['css'] and probe['tokens'] == 0:
                problems.append('token file exposes no custom property')
            if not has_mount and item.get('entrypoint') and probe['exports'] == 0:
                problems.append('module exposes no export in the browser')
            bad_faces = [f for f in probe['faces'] if f['status'] != 'loaded']
            if bad_faces:
                problems.append(f'fonts not loaded: {bad_faces}')
            loaded = {f['family'] for f in probe['faces'] if f['status'] == 'loaded'}
            missing = [f for f in families if f not in loaded]
            if missing:
                problems.append(f'font families of the item not available: {missing}')
            if probe['overflow_x'] > 0:
                problems.append(f'horizontal overflow {probe["overflow_x"]}px')
        result['viewports'].append({'width': width, 'requests': log['requests'], 'probe': probe, 'problems': problems})
        result['problems'] += [f'{width}px: {p}' for p in problems]
        page.close()
    result['outcome'] = 'FAIL' if result['problems'] else 'PASS'
    return result


def check_static(browser, base: str, url: str, shots: Path, label: str) -> dict:
    """A server-rendered string with its stylesheets, JavaScript disabled."""
    context = browser.new_context(java_script_enabled=False, viewport={'width': 1280, 'height': 800})
    page = context.new_page()
    log = watch(page, base)
    problems = []
    box = None
    try:
        page.goto(f'{base}/{url}', wait_until='load')
        page.wait_for_timeout(300)
        box = page.locator('#host > *').first.bounding_box()
        page.screenshot(path=str(shots / f'{label}-static.png'), full_page=False)
        if not box or box['width'] <= 0 or box['height'] <= 0:
            problems.append(f'static markup has no size: {box}')
    except Exception as error:  # noqa: BLE001
        problems.append(f'{type(error).__name__}: {str(error)[:200]}')
    problems += clean(log)
    context.close()
    return {'url': url, 'box': box and {k: round(v) for k, v in box.items()}, 'problems': problems, 'outcome': 'FAIL' if problems else 'PASS'}


def check_ssr_mount(browser, base: str, url: str, fresh_children: int | None) -> dict:
    """Server-rendered markup in the host, then mount*: the result must equal a fresh mount (no duplicated content)."""
    page = browser.new_page(viewport={'width': 1280, 'height': 800})
    log = watch(page, base)
    problems, state = [], None
    try:
        page.goto(f'{base}/{url}', wait_until='load')
        page.wait_for_function("document.documentElement.dataset.drlReady === '1'", timeout=20000)
        page.wait_for_timeout(300)
        state = page.evaluate('window.__ssrMount')
        if fresh_children is not None and state['after'] != fresh_children:
            problems.append(f'host has {state["after"]} children after mounting on server markup, {fresh_children} after a fresh mount')
    except Exception as error:  # noqa: BLE001
        problems.append(f'{type(error).__name__}: {str(error)[:200]}')
    problems += clean(log)
    page.close()
    return {'url': url, 'state': state, 'problems': problems, 'outcome': 'FAIL' if problems else 'PASS'}


def check_project(browser, base: str, shots: Path) -> dict:
    url = f'{PROJECT_PAGE}/index.html'
    page = browser.new_page(viewport={'width': 1280, 'height': 900})
    log = watch(page, base)
    problems, state = [], None
    try:
        page.goto(f'{base}/{url}', wait_until='load')
        page.wait_for_function("document.documentElement.dataset.projectReady === '1'", timeout=20000)
        page.wait_for_timeout(600)
        state = page.evaluate("""async () => {
          await document.fonts.ready;
          const size = (sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; };
          return { ...window.__project, radar: size('#radar svg'), kpi: size('#kpi > *'),
            background: getComputedStyle(document.body).backgroundColor, heading: getComputedStyle(document.querySelector('h1')).color,
            token: getComputedStyle(document.documentElement).getPropertyValue('--city-canvas').trim(),
            jost: document.fonts.check('16px "Jost"'), overflow_x: document.scrollingElement.scrollWidth - innerWidth };
        }""")
        page.screenshot(path=str(shots / 'project-page-1280.png'), full_page=True)
        expect = [
            ('radar shows the project data', 'Pinebrook' in state['radarTitle'] and '72%' in state['radarTitle']),
            ('KPI row shows the project data', all(word in state['kpiText'] for word in ('Tessaly', 'Brindle Coast', 'Harrowmere'))),
            ('no fixture data on the page', not any(word in state['radarTitle'] + state['kpiText'] for word in ('Larkhaven', 'Calvera', 'Veloria'))),
            ('radar has a size', min(state['radar']) > 0), ('KPI row has a size', min(state['kpi']) > 0),
            ('update() re-renders', 'Pinebrook' in state['lifecycle']['afterMount'] and 'Marlow Quay' in state['lifecycle']['afterUpdate']),
            ('destroy() empties the host', state['lifecycle']['childrenAfterDestroy'] == 0),
            ('handles expose update and destroy', all({'update', 'destroy'} <= set(keys) for keys in state['handles'].values())),
            ('token file themes the page', state['token'].upper() == '#F7F7F9' and state['background'] == 'rgb(247, 247, 249)' and state['heading'] == 'rgb(10, 22, 40)'),
            ('vendored font is available', state['jost'] is True),
            ('no horizontal overflow', state['overflow_x'] <= 0),
        ]
        problems += [name for name, ok in expect if not ok]
    except Exception as error:  # noqa: BLE001
        problems.append(f'{type(error).__name__}: {str(error)[:200]}')
    problems += clean(log)
    page.close()
    return {'url': url, 'state': state, 'requests': log['requests'], 'problems': problems, 'outcome': 'FAIL' if problems else 'PASS'}


CONTROL_SET = ['city-radar', 'peaches-kpi-row']


def check_figure(sim: Path) -> dict:
    """A figure of the project's own data by scripts/render_component.py: nothing of the example may stay in it, and a wrong call says what to do."""
    folder = sim / 'figures'
    folder.mkdir()
    (folder / 'loans.json').write_text(json.dumps({'categories': ['Fiction', 'Travel'], 'series': [{'name': 'Loans', 'values': [1840, 408]}]}), encoding='utf-8')
    (folder / 'look.json').write_text(json.dumps({'title': 'Loans by section'}), encoding='utf-8')
    (folder / 'card.json').write_text(json.dumps({'value': '5,420', 'label': 'Loans'}), encoding='utf-8')
    figure = lambda *args: run([sys.executable, str(ROOT / 'scripts' / 'render_component.py'), *args], cwd=str(folder))
    problems = []
    for variant in ('bar', 'default'):
        done = figure('--id', 'kit-charts', '--variant', variant, '--input', 'loans.json', '--options', 'look.json', '--out', f'{variant}.html')
        text = (folder / f'{variant}.html').read_text(encoding='utf-8') if done.returncode == 0 else ''
        if 'Loans by section' not in text or 'Fiction' not in text:
            problems.append(f'{variant}: no figure of the own data: {done.stderr.strip()[:200]}')
        problems += [f'{variant}: "{word}" of the example is in the figure' for word in ('North Quay', 'Harbour Loop', '2017') if word in text]
    for args, said in ((('--id', 'kit-charts', '--variant', 'bars', '--input', 'loans.json', '--out', 'x.png'), 'Did you mean: bar'),
                       (('--id', 'kit-dashboard', '--variant', 'stat-card', '--input', 'card.json', '--out', 'x.png'), '--id kit-dashboard --state stat-card --dump-input'),
                       (('--id', 'kit-dashboard', '--input', 'card.json', '--out', 'x.png'), '--variant NAME takes the function of another one')):
        done = figure(*args)
        if done.returncode == 0 or said not in done.stderr:
            problems.append(f'{" ".join(args)}: exit {done.returncode} without "{said}": {done.stderr.strip()[:200]}')
    return {'outcome': 'FAIL' if problems else 'PASS', 'problems': problems}


def run_controls(sim: Path, node: str, exportable: dict, browser, base: str | None, shots: Path) -> dict:
    """Break a fresh export on purpose; every fault must be reported by the checks used above."""
    results = {}
    done = run([sys.executable, str(EXPORT), '--id', ','.join(CONTROL_SET), '--out', str(sim / 'control')])
    root = sim / 'control' / LIB
    if done.returncode != 0:
        return {'setup': {'outcome': 'FAIL', 'detail': done.stderr[-300:]}}
    shared = root / 'components/fidelity/city-shared/city-shared.mjs'
    font = root / 'components/fidelity/fonts/jost-latin-300-600.woff2'
    shared.unlink()
    font.unlink()
    radar_example = (root / 'examples/city-radar.html').read_text(encoding='utf-8')
    # An example that asks for another origin (aborted by the route handler, so nothing is fetched).
    (root / 'examples/external-request.html').write_text(
        radar_example.replace('</head>', '<link rel="stylesheet" href="https://fonts.example.invalid/css?family=X"></head>')
        .replace("import { mountRadar } from '../components/fidelity/city-radar/city-radar.mjs';",
                 "import { mountRadar } from '../../../vendor/design-reference-library/components/fidelity/city-radar/city-radar.mjs';"),
        encoding='utf-8', newline='\n')

    verify = run([sys.executable, str(EXPORT), '--verify', str(sim / 'control')])
    results['verify reports the deleted files'] = {'outcome': 'DETECTED' if verify.returncode == 1 and verify.stdout.count('MISSING') == 2 else 'MISSED',
                                                  'detail': verify.stdout.strip().splitlines()[-1:]}
    ssr = run([node, str(sim / 'ssr-check.mjs'), str(sim), 'control', ''], cwd=str(sim))
    rows = {r['id']: r for r in json.loads(ssr.stdout)['results']} if ssr.returncode == 0 else {}
    results['node import fails without the shared module'] = {
        'outcome': 'DETECTED' if rows.get('city-radar', {}).get('import') == 'FAIL' and rows.get('peaches-kpi-row', {}).get('render') == 'PASS' else 'MISSED',
        'detail': rows.get('city-radar', {}).get('error')}
    if browser is None:
        for name in ('browser reports the missing module', 'browser reports the missing font', 'browser reports a request to another origin'):
            results[name] = {'outcome': 'NOT_RUN'}
        return results

    def item(item_id):
        return {**exportable[item_id], 'fonts': exportable[item_id]['fonts']['families']}
    radar = check_example(browser, base, f'control/{LIB}/examples/city-radar.html', item('city-radar'), shots, 'control-missing-module', timeout=4000)
    results['browser reports the missing module'] = {'outcome': 'DETECTED' if radar['outcome'] == 'FAIL' and any('bad_responses' in p or 'not rendered' in p or 'TimeoutError' in p for p in radar['problems']) else 'MISSED',
                                                    'detail': radar['problems'][:2]}
    kpi = check_example(browser, base, f'control/{LIB}/examples/peaches-kpi-row.html', item('peaches-kpi-row'), shots, 'control-missing-font')
    results['browser reports the missing font'] = {'outcome': 'DETECTED' if kpi['outcome'] == 'FAIL' and any('font' in p for p in kpi['problems']) else 'MISSED',
                                                  'detail': [p for p in kpi['problems'] if 'font' in p][:1]}
    ext = check_example(browser, base, f'control/{LIB}/examples/external-request.html', item('city-radar'), shots, 'control-external')
    results['browser reports a request to another origin'] = {'outcome': 'DETECTED' if any('external_requests' in p for p in ext['problems']) else 'MISSED',
                                                             'detail': [p for p in ext['problems'] if 'external_requests' in p][:1]}
    return results


def main() -> int:
    parser = argparse.ArgumentParser(description='Consumer simulation QA for exported items.')
    parser.add_argument('--ids', help='comma-separated item ids (default: every exportable item of the index)')
    parser.add_argument('--no-browser', action='store_true', help='skip the Chromium checks (they are reported NOT_RUN)')
    args = parser.parse_args()

    index = json.loads(INDEX.read_text(encoding='utf-8'))
    exportable = {i['id']: i for i in index['items'] if i.get('exportable', True)}
    ids = [i.strip() for i in args.ids.split(',')] if args.ids else list(exportable)
    for needed in REQUIRED + ['peaches-kpi-row']:  # the project page imports the KPI row
        if needed not in ids:
            ids.append(needed)
    missing = [i for i in ids if i not in exportable]
    if missing:
        print(f'FAIL: ids not in the index: {missing}')
        return 1
    node = shutil.which('node')
    if not node:
        print('FAIL: node not found on PATH')
        return 1

    sim = OUT / secrets.token_hex(4)
    shots = sim / 'screens'
    shots.mkdir(parents=True)
    report = {'sim': sim.relative_to(ROOT).as_posix(), 'ids': ids, 'steps': {}, 'items': {}, 'not_run': []}
    failures: list[str] = []

    # 1. export, as a consumer would run it
    for name, chosen, extra in (('vendor', ids, []), ('flat', [i for i in FLAT_SET if i in exportable], ['--flatten'])):
        done = run([sys.executable, str(EXPORT), '--id', ','.join(chosen), '--out', str(sim / name), *extra])
        verify = run([sys.executable, str(EXPORT), '--verify', str(sim / name)])
        ok = done.returncode == 0 and verify.returncode == 0
        report['steps'][f'export:{name}'] = {'outcome': 'PASS' if ok else 'FAIL', 'items': chosen, 'stdout': done.stdout.splitlines()[:2], 'stderr': done.stderr[-400:],
                                             'verify': verify.stdout.strip().splitlines()[-1:] }
        if not ok:
            failures.append(f'export:{name}')
            print(done.stdout, done.stderr, verify.stdout)
    if failures:
        (sim / 'report.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
        print(f'FAIL: export failed; see {sim / "report.json"}')
        return 1
    manifest = json.loads((sim / 'vendor' / LIB / 'MANIFEST.json').read_text(encoding='utf-8'))
    flat_manifest = json.loads((sim / 'flat' / LIB / 'MANIFEST.json').read_text(encoding='utf-8'))
    report['library'] = manifest['library']

    # 2. the external project, four folders deep
    project = sim / PROJECT_PAGE
    project.mkdir(parents=True)
    up = '/'.join(['..'] * len(PROJECT_PAGE.split('/')))
    (project / 'index.html').write_text(PROJECT_HTML.format(up=up, lib=LIB), encoding='utf-8', newline='\n')
    (project / 'page.mjs').write_text(PROJECT_JS.format(up=up, lib=LIB), encoding='utf-8', newline='\n')

    # 4a. Node: import and render from the exported trees (no DOM)
    (sim / 'ssr-check.mjs').write_text(SSR_SCRIPT, encoding='utf-8', newline='\n')
    (sim / 'ssr-own-data.mjs').write_text(OWN_DATA_SSR, encoding='utf-8', newline='\n')
    ssr = {}
    for name, pages in (('vendor', 'app/ssr'), ('flat', '')):
        done = run([node, str(sim / 'ssr-check.mjs'), str(sim), name, pages], cwd=str(sim))
        if done.returncode != 0:
            failures.append(f'node-ssr:{name}')
            report['steps'][f'node-ssr:{name}'] = {'outcome': 'FAIL', 'stderr': done.stderr[-600:]}
            continue
        data = json.loads(done.stdout)
        ssr[name] = {r['id']: r for r in data['results']}
        bad = [r['id'] for r in data['results'] if 'FAIL' in (r['import'], r['render'])] + (['dom globals present'] if data['dom_globals'] else [])
        report['steps'][f'node-ssr:{name}'] = {'outcome': 'FAIL' if bad else 'PASS', 'node': data['node'], 'failed': bad,
                                               'rendered': [r['id'] for r in data['results'] if r['render'] == 'PASS'],
                                               'imported_only': [r['id'] for r in data['results'] if r['import'] == 'PASS' and r['render'] == 'NOT_APPLICABLE']}
        failures += [f'node-ssr:{name}:{b}' for b in bad]
    own = run([node, str(sim / 'ssr-own-data.mjs'), str(sim)], cwd=str(sim))
    own_ok = own.returncode == 0 and json.loads(own.stdout)['ok']
    report['steps']['node-ssr:own-data'] = {'outcome': 'PASS' if own_ok else 'FAIL', 'stderr': own.stderr[-300:]}
    if not own_ok:
        failures.append('node-ssr:own-data')

    # 3 + 4b. Chromium
    browser_ran = False
    if args.no_browser:
        report['not_run'].append('Chromium checks (--no-browser)')
    else:
        try:
            from playwright.sync_api import sync_playwright
        except ImportError:
            sync_playwright = None
            report['not_run'].append('Chromium checks (Python Playwright is not installed)')
        if sync_playwright:
            server, base = serve(sim)
            try:
                with sync_playwright() as p:
                    browser = p.chromium.launch()
                    report['browser'] = f'Chromium {browser.version}'
                    by_id = {i['id']: i for i in manifest['items']}
                    for item_id in ids:
                        item = {**exportable[item_id], 'fonts': exportable[item_id]['fonts']['families']}
                        entry = {'export': 'PASS', 'example': check_example(browser, base, f'vendor/{LIB}/{by_id[item_id]["example"]}', item, shots, item_id)}
                        node_row = ssr.get('vendor', {}).get(item_id)
                        entry['node'] = node_row and {k: node_row[k] for k in ('import', 'render', 'error')}
                        if node_row and node_row.get('page'):
                            entry['static_page'] = check_static(browser, base, node_row['page'], shots, item_id)
                        if node_row and node_row.get('mount_page'):
                            fresh = (entry['example']['viewports'][0].get('probe') or {}).get('host', {}).get('children')
                            entry['ssr_then_mount'] = check_ssr_mount(browser, base, node_row['mount_page'], fresh)
                        report['items'][item_id] = entry
                    for flat_item in flat_manifest['items']:
                        item = {**exportable[flat_item['id']], 'fonts': exportable[flat_item['id']]['fonts']['families']}
                        report['items'][flat_item['id']]['example_flat'] = check_example(browser, base, f'flat/{LIB}/{flat_item["example"]}', item, shots, f'{flat_item["id"]}-flat')
                    report['project_page'] = check_project(browser, base, shots)
                    report['controls'] = run_controls(sim, node, exportable, browser, base, shots)
                    browser.close()
                if 'kit-charts' in ids:
                    report['steps']['figures:own-data'] = check_figure(sim)
                    if report['steps']['figures:own-data']['problems']:
                        failures.append('figures:own-data')
                        print('figures:own-data', *report['steps']['figures:own-data']['problems'], sep='\n  ')
                browser_ran = True
            except Exception as error:  # noqa: BLE001 - a browser that cannot start is NOT_RUN, not a pass
                report['not_run'].append(f'Chromium checks ({type(error).__name__}: {str(error)[:160]})')
            finally:
                server.shutdown()
    if 'controls' not in report:
        report['controls'] = run_controls(sim, node, exportable, None, None, shots)
    if not browser_ran:
        for item_id in ids:
            node_row = ssr.get('vendor', {}).get(item_id)
            report['items'][item_id] = {'export': 'PASS', 'example': {'outcome': 'NOT_RUN'}, 'node': node_row and {k: node_row[k] for k in ('import', 'render', 'error')}}

    # verdict per item
    print(f'consumer simulation in {sim.relative_to(ROOT).as_posix()}  (library commit {str(manifest["library"].get("commit"))[:7]}'
          f'{", dirty" if manifest["library"].get("dirty") else ""}; {report.get("browser", "browser NOT_RUN")})')
    print(f'{"item":28} {"export":7} {"browser":8} {"flat":8} {"node import":12} {"node render":12} {"static page":11} {"ssr+mount":9} verdict')
    for item_id in ids:
        entry = report['items'][item_id]
        node_row = entry.get('node') or {}
        cells = [entry['export'], entry['example']['outcome'], entry.get('example_flat', {}).get('outcome', '-'),
                 node_row.get('import', '-'), node_row.get('render', '-'), entry.get('static_page', {}).get('outcome', '-'),
                 entry.get('ssr_then_mount', {}).get('outcome', '-')]
        cells = ['n/a' if c == 'NOT_APPLICABLE' else c for c in cells]
        verdict = 'FAIL' if 'FAIL' in cells else ('NOT_RUN' if 'NOT_RUN' in cells else 'PASS')
        entry['verdict'] = verdict
        if verdict == 'FAIL':
            failures.append(item_id)
        print(f'{item_id:28} {cells[0]:7} {cells[1]:8} {cells[2]:8} {cells[3]:12} {cells[4]:12} {cells[5]:11} {cells[6]:9} {verdict}')
        for key in ('example', 'example_flat', 'static_page', 'ssr_then_mount'):
            for problem in entry.get(key, {}).get('problems', []):
                print(f'    {key}: {problem}')
        if node_row.get('error'):
            print(f'    node: {node_row["error"]}')
    project_result = report.get('project_page', {'outcome': 'NOT_RUN', 'problems': []})
    print(f'{"external project page":28} {project_result["outcome"]}  ({PROJECT_PAGE}/index.html, own data, mount/update/destroy, token theming)')
    for problem in project_result.get('problems', []):
        print(f'    project: {problem}')
    if project_result['outcome'] == 'FAIL':
        failures.append('project-page')
    for name, step in report['steps'].items():
        print(f'{name:28} {step["outcome"]}')
    print('known-bad controls (each fault must be DETECTED):')
    for name, control in report['controls'].items():
        print(f'  {control["outcome"]:9} {name}')
        if control['outcome'] in ('MISSED', 'FAIL'):
            failures.append(f'control: {name}')
    for entry in report['not_run']:
        print(f'NOT_RUN: {entry}')
    report['failures'] = failures
    report['outcome'] = 'FAIL' if failures else ('PASS_WITH_NOT_RUN' if report['not_run'] else 'PASS')
    (sim / 'report.json').write_text(json.dumps(report, indent=2, ensure_ascii=False) + '\n', encoding='utf-8', newline='\n')
    print(f'{report["outcome"]}: {len(ids)} items, {len(failures)} failure(s); report {(sim / "report.json").relative_to(ROOT).as_posix()}')
    return 1 if failures else 0


if __name__ == '__main__':
    sys.exit(main())
