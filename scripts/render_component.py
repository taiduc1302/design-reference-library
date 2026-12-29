#!/usr/bin/env python3
"""Render a catalogued component to PNG, self-contained HTML or SVG from JSON data.

The fidelity ports in components/fidelity/ are ES modules + CSS for a browser
page. This tool is the path from *data* to a *figure* for projects that are not
JavaScript front ends (article figures, reports, slides, static sites): it
resolves a catalogue id (catalog/visual-fidelity/patterns.json) to its module,
stylesheets, fixtures and mount function, renders it in headless Chromium and
writes a PNG, a single static HTML file or a standalone SVG.

Quick start (from any directory; <lib> is this checkout)
    python <lib>/scripts/render_component.py --list
    python <lib>/scripts/render_component.py --id peaches-kpi-row --out kpi.png
    python <lib>/scripts/render_component.py --id peaches-kpi-row --input my.json --merge --out kpi.html
    python <lib>/scripts/render_component.py --id city-radar --input scores.json --out radar.svg
    python <lib>/scripts/render_component.py --batch figures.json

From Python (other repositories; the library stays read-only)
    import sys; sys.path.insert(0, r'<lib>/scripts')
    from render_component import render, RenderSession
    render('peaches-kpi-row', 'out/kpi.png', input={'productionYear': 2025}, merge=True)

Requires Python 3.9+ with the Python Playwright package and its Chromium (the
same setup as the scripts/qa_fidelity_*.py scripts). Nothing is installed and
no network request is made: pages are served from this checkout through request
interception, every other request is blocked and reported.
Documentation: docs/RENDERING_FIGURES.md.
"""
from __future__ import annotations

import argparse
import base64
import difflib
import json
import re
import struct
import subprocess
import sys
import zlib
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parent.parent
CATALOG = 'catalog/visual-fidelity/patterns.json'
KIT_INDEX = 'catalog/library-index.json'                         # the kits (components/kit) are listed there
KIT_SIZES = {'kit-site': [1440, 900], 'kit-deck': [1280, 720], 'kit-print': [794, 1123], 'kit-icons': [64, 64], 'kit-tour': [420, 260]}
LIBRARY_URL = 'https://github.com/taiduc1302/design-reference-library'
ORIGIN = 'http://drl.localhost'          # never contacted: every request is fulfilled from disk or aborted
VIRTUAL = '/__drl__/'
FONT_DIRS = ('components/fidelity/fonts', 'components/kit/type')
FORMATS = ('.png', '.html', '.svg')
MAX_PIXELS = 16384                       # Chromium texture limit per side
DEFAULT_SETTLE_MS = 2500                 # animated mode: entrance animations of the ports last <= 2 s

MIME = {
    '.mjs': 'text/javascript', '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html; charset=utf-8',
    '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
    '.webp': 'image/webp', '.gif': 'image/gif', '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain; charset=utf-8',
}
IMAGE_MIME = {k: v for k, v in MIME.items() if v.startswith('image/')}

# ---------------------------------------------------------------------------------------------------------------------
# Overrides. Everything else is resolved from catalog/visual-fidelity/patterns.json:
#   module    adaptation.entrypoint
#   css       adaptation.fonts, adaptation.requires_styles, adaptation.style (in that order)
#   fixtures  adaptation.fixtures; states by convention: the export named BASE / BASE_* / *_BASE is state "base",
#             every key of the exports named STATES / *_STATES / *_INPUTS is a further state
#   mount     the single export named mount*; called as mount(host, input, {idPrefix})
#   size      upstream_reconstruction.size_css_px
# Keys used below:
#   states         [[name, export], ...] instead of the convention; name '*' spreads the keys of an object export
#   default_state  state used when neither --state nor --input is given (default: the first one)
#   variants       {name: {mount, states, lead?}} for entries with several mount functions (--variant);
#                  lead: literal arguments between the host and the input
#   options        mount options (default {'idPrefix': 'fig'}); None = call mount(host, input)
#   call           {'fn', 'args'?, 'prop'?}: legacy create* functions that return an element instead of mounting
#   inline_states  states for entries without a fixtures module (fictional data)
#   css_before / css_after  stylesheets the catalogue record does not list
#   background     page colour the component was designed on (default #FFFFFF)
#   host_style     extra declarations for the host box; {w} and {h} are the requested size
#   freeze         {'method', 'args'}: handle method that draws one deterministic frame before capture
#   settle_ms      wait for entrance animations when motion is not reduced
#   size           reference size when the catalogue has none
#   auto_height    the default height is the content height (flow layout), not the reference height
#   svg            True when the component's whole output is one SVG (shown by --list)
#   no_figure      why the entry has nothing to render (a module without markup of its own)
#   demo_page      {'selector'}: no data contract; adaptation.demo is opened and captured (PNG only)
# ---------------------------------------------------------------------------------------------------------------------
PEACH_CANVAS = '#F5F5F4'
OVERRIDES = {
    'peaches-kpi-row': {'background': PEACH_CANVAS},
    'peaches-trade-tower': {'background': PEACH_CANVAS},
    'peaches-report-pages': {'background': PEACH_CANVAS},
    'city-executive-summary': {'states': [['base', 'BASE'], ['replica', 'REPLICA'], ['*', 'STATES']], 'options': None},
    # city-report.css imports the component sheets but not the Executive Summary sheet it builds on.
    'city-report-pages': {'css_before': ['components/fidelity/city-dashboard/city-dashboard.css'], 'options': None},
    'city-yoy-pill': {'default_state': 'good', 'states': [['*', 'PILL_STATES']], 'options': None, 'svg': True,
                      'host_style': '--cyp-width:{w}px;--cyp-height:{h}px'},
    'city-trend-sparkline': {'states': [['*', 'SPARK_STATES'], ['rows', 'SPARK_ROWS']], 'options': {}, 'svg': True,
                             'host_style': '--cts-width:{w}px;--cts-height:{h}px'},
    'city-radar': {'svg': True},
    'city-performance-insight': {'options': None},
    'city-notifications-panel': {'variants': {
        'insights': {'mount': 'mountInsightsPanel', 'states': [['*', 'INSIGHTS_STATES']]},
        'complete': {'mount': 'mountNotificationsComplete', 'states': [['*', 'COMPLETE_STATES']]},
        'page2': {'mount': 'mountPage2Notifications', 'states': [['*', 'PAGE2_STATES']]},
    }},
    'city-metric-image': {'no_figure': 'logic only: it returns an image URL and draws nothing; import selectMetricImage from components/fidelity/city-shared/metric-image.mjs'},
    'city-ranking-cells': {'options': {}, 'svg': True, 'default_state': 'base[0]', 'variants': {
        kind: {'mount': 'mountRankingCell', 'lead': [kind], 'states': [['base', 'RANKING_ROWS'], ['*', 'RANKING_STATES']]} for kind in ('gap', 'yoy', 'sparkline')}},
    # The input is the step itself: {"page": "...", "step": n}. The page behind the overlay is the caller's.
    'city-tutorial': {'default_state': 'steps[0]', 'states': [['steps', 'ALL_STEPS']], 'options': None},
    'peaches-tutorial': {'background': PEACH_CANVAS, 'options': {'idPrefix': 'fig', 'open': True},
                         'inline_states': {key: key for key in ('overview', 'production', 'trade', 'tabular')}},
    'with-without-toggle': {'mount': 'mountWithWithoutToggle', 'size': [960, 560], 'auto_height': True},
    'assisted-report': {'states': [['base', 'REPORT']], 'background': '#030303', 'options': {'idPrefix': 'ar'},
                        'freeze': {'method': 'freezeShaders', 'args': [0]}, 'settle_ms': 4000},
    'design-system-pbi-theme': {'demo_page': {'selector': '#pbi'}, 'size': [1440, 900]},
    'design-system-peaches': {'demo_page': {'selector': '#peaches'}, 'size': [1440, 900]},
    'design-system-city': {'demo_page': {'selector': '#city'}, 'size': [1440, 900]},
    # LEGACY_GENERIC components (components/src/components.mjs): create* functions, no fixtures module.
    'status-badge': {'call': {'fn': 'createStatusBadge', 'args': ['status', 'label']}, 'size': [160, 44], 'host_style': 'display:grid;place-items:center',
                     'css_before': ['tokens/design-tokens.css', 'components/components.css'],
                     'inline_states': {'base': {'status': 'verified'}, 'review': {'status': 'review'}, 'blocked': {'status': 'blocked', 'label': 'Blocked: source missing'}}},
    'sparkline': {'call': {'fn': 'createSparkline', 'args': ['values', 'label']}, 'size': [150, 48], 'svg': True,
                  'css_before': ['tokens/design-tokens.css', 'components/components.css'],
                  'inline_states': {'base': {'values': [14, 13, 16, 18, 17, 20, 24], 'label': 'Weekly loans rose from 14 to 24 thousand'}}},
    'kpi-card': {'call': {'fn': 'createKpiCard'}, 'size': [320, 190], 'auto_height': True, 'css_before': ['tokens/design-tokens.css', 'components/components.css'],
                 'inline_states': {'base': {'label': 'Loans this week', 'value': '24.1k', 'context': 'Fictional library network · 7-day view', 'deltaText': '+4% vs previous week',
                                            'deltaMeaning': 'positive', 'benchmark': 'Target: 22k', 'trend': [14, 13, 16, 18, 17, 20, 24], 'trendLabel': 'Loans rose from 14 to 24 thousand'}}},
    'decision-callout': {'call': {'fn': 'createDecisionCallout'}, 'size': [560, 190], 'auto_height': True, 'css_before': ['tokens/design-tokens.css', 'components/components.css'],
                         'inline_states': {'base': {'eyebrow': 'Review before approval', 'title': 'Two branches still lack checked opening hours',
                                                    'description': 'The fictional dataset has unresolved source conflicts. Pause until a reviewer confirms them.', 'tone': 'warning'}}},
    'data-table': {'call': {'fn': 'createDataTable', 'prop': 'element'}, 'size': [760, 330], 'auto_height': True, 'css_before': ['tokens/design-tokens.css', 'components/components.css'],
                   'inline_states': {'base': {'caption': 'Fictional branches and evidence statuses', 'columns': [
                       {'key': 'id', 'label': 'Reference', 'sortable': True}, {'key': 'branch', 'label': 'Branch', 'sortable': True},
                       {'key': 'visits', 'label': 'Visits', 'type': 'number', 'align': 'right', 'sortable': True}, {'key': 'status', 'label': 'Evidence', 'type': 'status', 'sortable': True}],
                       'rows': [{'id': 'DEMO-001', 'branch': 'Harbour Road', 'visits': 1840, 'status': 'verified'}, {'id': 'DEMO-002', 'branch': 'Mill Lane', 'visits': 960, 'status': 'review'},
                                {'id': 'DEMO-003', 'branch': 'Northgate', 'visits': 1320, 'status': 'pending'}]}}},
    'pattern-dashboard': {'demo_page': {}, 'size': [1440, 900]},
    'pattern-website': {'demo_page': {}, 'size': [1440, 900]},
    'pattern-presentations': {'demo_page': {}, 'size': [1440, 900]},
}


# ---------------------------------------------------------------------------------------------------------------------
# Errors
# ---------------------------------------------------------------------------------------------------------------------
class RenderError(Exception):
    """A problem the caller can fix; str() is the message shown on the command line."""
    exit_code = 2


class UnknownIdError(RenderError):
    pass


class InputError(RenderError):
    pass


class ComponentError(RenderError):
    """The component itself rejected the input or failed to render."""
    exit_code = 1


class OutputError(RenderError):
    pass


def _closest(word: str, options, n: int = 4):
    options = list(options)
    lowered = {o.lower(): o for o in options}
    hits = [lowered[m] for m in difflib.get_close_matches(str(word).lower(), list(lowered), n=n, cutoff=0.4)]
    for o in options:                                           # substring matches are helpful for short ids
        if str(word).lower() in o.lower() and o not in hits:
            hits.append(o)
    return hits[:n]


# ---------------------------------------------------------------------------------------------------------------------
# Catalogue resolution (pure functions: unit-tested without a browser)
# ---------------------------------------------------------------------------------------------------------------------
def load_catalog(root: Path = ROOT) -> dict:
    path = Path(root) / CATALOG
    try:
        return json.loads(path.read_text(encoding='utf-8'))
    except FileNotFoundError:
        raise RenderError(f'catalogue not found: {path} (is --root / the script location a design-reference-library checkout?)') from None


def _unique(items):
    seen, out = set(), []
    for item in items:
        if item and item not in seen:
            seen.add(item)
            out.append(item)
    return out


def resolve_entry(entry: dict, overrides: dict | None = None) -> dict:
    """Turn one catalogue entry (+ its override) into a render specification."""
    ov = dict((OVERRIDES if overrides is None else overrides).get(entry['id'], {}))
    a = entry.get('adaptation') or {}
    recon = entry.get('upstream_reconstruction') or {}
    size = recon.get('size_css_px') or ov.get('size')
    if isinstance(size, dict):  # one size per page or key: the first one is the default
        size = next(iter(size.values()))
    if size and isinstance(size[0], (list, tuple)):
        size = size[0]
    src = entry.get('source') or {}
    spec = {
        'id': entry['id'], 'name': entry.get('name', entry['id']),
        'kind': 'demo-page' if 'demo_page' in ov else (entry.get('kind') or 'component'),
        'fidelity_status': entry.get('fidelity_status'), 'qa_status': entry.get('qa_status'),
        'module': a.get('entrypoint'), 'fixtures': a.get('fixtures'), 'demo': a.get('demo'),
        'css': _unique([*ov.get('css_before', []), a.get('fonts'), *a.get('requires_styles', []), a.get('style'), *ov.get('css_after', [])]),
        'size': [int(size[0]), int(size[1])] if size else None,
        'background': ov.get('background', '#FFFFFF'),
        'options': ov['options'] if 'options' in ov else {'idPrefix': 'fig'},
        'call': ov.get('call'), 'states': ov.get('states'), 'inline_states': ov.get('inline_states'),
        'default_state': ov.get('default_state'), 'host_style': ov.get('host_style', ''),
        'auto_height': bool(ov.get('auto_height')), 'freeze': ov.get('freeze'), 'settle_ms': ov.get('settle_ms', DEFAULT_SETTLE_MS), 'svg': bool(ov.get('svg')),
        'demo_page': ov.get('demo_page'), 'variants': None, 'mount': None, 'renderable': True, 'reason': None,
        'usage': None, 'schema': None, 'provenance': a.get('provenance'),
        'source': {k: src.get(k) for k in ('repository', 'commit', 'license', 'copyright', 'license_copy', 'paths') if src.get(k)},
    }
    if spec['module']:
        folder = Path(spec['module']).parent
        spec['usage'] = (folder / 'USAGE.md').as_posix()
        spec['schema'] = (folder / 'input.schema.json').as_posix()
    mounts = [e for e in a.get('exports', []) if e.startswith('mount')]
    if ov.get('no_figure'):
        spec.update(renderable=False, reason=ov['no_figure'])
    elif spec['demo_page'] is not None:
        if not spec['demo']:
            spec.update(renderable=False, reason='override asks for the demo page but the catalogue has no adaptation.demo')
    elif ov.get('variants'):
        spec['variants'] = ov['variants']
    elif spec['call']:
        pass
    elif ov.get('mount') or len(mounts) == 1:
        spec['mount'] = ov.get('mount') or mounts[0]
    elif not spec['module']:
        spec.update(renderable=False, reason='no adaptation.entrypoint in the catalogue')
    else:
        spec.update(renderable=False, reason=(f'{len(mounts)} mount* exports ({", ".join(mounts)}); add a "mount" or "variants" override' if mounts
                                             else 'no mount* export in adaptation.exports; add a "mount" or "call" override'))
    if spec['renderable'] and not spec['size']:
        spec.update(renderable=False, reason='no reference size (upstream_reconstruction.size_css_px or a "size" override)')
    return spec


def resolve_kit(item: dict) -> dict:
    """A kit from the library index. Its examples are the states; which function draws an example the workbench's model knows."""
    return {
        **resolve_entry({'id': item['id'], 'name': item['title'], 'kind': 'kit', 'fidelity_status': 'original kit', 'qa_status': 'see scripts/qa_kit_*.py',
                         'adaptation': {'entrypoint': item['entrypoint'], 'fixtures': item['primary']['fixture_module'], 'demo': item['demo'], 'exports': ['mount']}},
                        {item['id']: {'size': KIT_SIZES.get(item['id'], [960, 600]), 'options': None, 'css_after': item['css'], 'default_state': 'default'}}),
        'kit': {k: item[k] for k in ('primary', 'exports')}, 'usage': item['source_doc'], 'schema': item['input_schema'],
        'licences': [n['file'] for n in item['notices'] if not n['spdx'].startswith('OFL') and n['file'] != 'LICENSE'],
    }


def resolve_all(root: Path = ROOT) -> dict:
    kits = json.loads((Path(root) / KIT_INDEX).read_text(encoding='utf-8'))['items'] if (Path(root) / KIT_INDEX).is_file() else []
    return {**{e['id']: resolve_entry(e) for e in load_catalog(root)['entries']}, **{i['id']: resolve_kit(i) for i in kits if i['kind'] == 'kit' and i['primary']}}


def get_spec(item_id: str, specs: dict) -> dict:
    if item_id not in specs:
        near = _closest(item_id, specs)
        hint = f' Did you mean: {", ".join(near)}?' if near else ''
        raise UnknownIdError(f'unknown id "{item_id}".{hint} Run --list to see every id.')
    spec = specs[item_id]
    if not spec['renderable']:
        raise UnknownIdError(f'"{item_id}" is catalogued but cannot be rendered: {spec["reason"]}.')
    return spec


def plan_size(ref, width=None, height=None, scale=2.0, pixel_width=None, padding=0):
    """(width, height|'auto', scale) in CSS px. One given side keeps the reference aspect ratio.
    pixel_width is the width of the finished PNG, padding included."""
    rw, rh = ref
    for name, value in (('width', width), ('height', None if height == 'auto' else height), ('pixel width', pixel_width)):
        if value is not None and (isinstance(value, bool) or not isinstance(value, (int, float)) or value <= 0):
            raise InputError(f'{name} must be a positive number, got {value!r}')
    if width is None:
        w = rw if height in (None, 'auto') else max(1, round(height * rw / rh))
    else:
        w = int(round(width))
    if height is None:
        h = rh if width is None else max(1, round(w * rh / rw))
    else:
        h = 'auto' if height == 'auto' else int(round(height))
    if pixel_width is not None:
        scale = pixel_width / (w + 2 * padding)
    if not isinstance(scale, (int, float)) or isinstance(scale, bool) or not 0.1 <= scale <= 8:
        raise InputError(f'scale must be between 0.1 and 8, got {scale!r}')
    if w * scale > MAX_PIXELS or (h != 'auto' and h * scale > MAX_PIXELS):
        raise InputError(f'{w}x{h} CSS px at scale {scale:g} exceeds {MAX_PIXELS} device px per side; lower --scale or the size')
    return w, h, float(scale)


def check_css_value(name: str, value: str) -> str:
    if not isinstance(value, str) or not value.strip() or re.search(r'[;{}<>\\]', value):
        raise InputError(f'{name} must be a plain CSS value such as "#F5F5F4" or "transparent", got {value!r}')
    return value.strip()


# ---------------------------------------------------------------------------------------------------------------------
# Input JSON
# ---------------------------------------------------------------------------------------------------------------------
def parse_json_text(text: str, label: str):
    try:
        return json.loads(text)
    except json.JSONDecodeError as exc:
        lines = text.splitlines() or ['']
        line = lines[min(exc.lineno, len(lines)) - 1]
        shown = line if len(line) <= 160 else line[max(0, exc.colno - 80):exc.colno + 80]
        caret = ' ' * ((exc.colno - 1) if len(line) <= 160 else min(exc.colno - 1, 80)) + '^'
        raise InputError(f'{label}:{exc.lineno}:{exc.colno}: invalid JSON: {exc.msg}\n  {shown}\n  {caret}') from None


def expand_data_uris(value, base_dir: Path, where: str = '$'):
    """Replace {"$dataUri": "relative/or/absolute/image.png"} by a data: URI (images only)."""
    if isinstance(value, dict):
        if set(value) == {'$dataUri'}:
            ref = value['$dataUri']
            if not isinstance(ref, str) or not ref:
                raise InputError(f'{where}: "$dataUri" must be a file path')
            path = Path(ref) if Path(ref).is_absolute() else Path(base_dir) / ref
            mime = IMAGE_MIME.get(path.suffix.lower())
            if not mime:
                raise InputError(f'{where}: "$dataUri" accepts {", ".join(sorted(IMAGE_MIME))} files, got {path.name}')
            if not path.is_file():
                raise InputError(f'{where}: "$dataUri" file not found: {path}')
            return f'data:{mime};base64,' + base64.b64encode(path.read_bytes()).decode('ascii')
        return {k: expand_data_uris(v, base_dir, f'{where}.{k}') for k, v in value.items()}
    if isinstance(value, list):
        return [expand_data_uris(v, base_dir, f'{where}[{i}]') for i, v in enumerate(value)]
    return value


def read_input(source, base_dir: Path | None = None):
    """`source`: a path, '-' (stdin) or an already parsed object. Returns the input object."""
    if isinstance(source, (dict, list)):
        return expand_data_uris(source, base_dir or Path.cwd())
    if source == '-':
        return expand_data_uris(parse_json_text(sys.stdin.read(), '<stdin>'), base_dir or Path.cwd())
    path = Path(source)
    if not path.is_file():
        raise InputError(f'input file not found: {path}')
    data = parse_json_text(path.read_text(encoding='utf-8-sig'), str(path))
    if not isinstance(data, (dict, list)):
        raise InputError(f'{path}: the input must be a JSON object (or an array of objects for a set), got {type(data).__name__}')
    return expand_data_uris(data, path.parent)


# ---------------------------------------------------------------------------------------------------------------------
# Provenance
# ---------------------------------------------------------------------------------------------------------------------
_COMMIT_CACHE: dict = {}


def library_commit(root: Path = ROOT) -> str:
    key = str(root)
    if key not in _COMMIT_CACHE:
        try:
            head = subprocess.run(['git', '-C', key, 'rev-parse', 'HEAD'], capture_output=True, text=True, check=True, timeout=20).stdout.strip()
            dirty = subprocess.run(['git', '-C', key, 'status', '--porcelain', '--untracked-files=no'], capture_output=True, text=True, check=True, timeout=20).stdout.strip()
            _COMMIT_CACHE[key] = head + (' (modified working tree)' if dirty else '')
        except (OSError, subprocess.SubprocessError):
            _COMMIT_CACHE[key] = 'unknown (not a git checkout)'
    return _COMMIT_CACHE[key]


def provenance_lines(spec: dict, job: dict, root: Path = ROOT) -> list:
    src = spec['source']
    size = f'{job["width"]} x {job["height"]} CSS px' + (f', crop {job["selector"]}' if job.get('selector') else '')
    lines = [
        f'Generated by design-reference-library scripts/render_component.py ({LIBRARY_URL})',
        f'Library commit: {library_commit(root)}',
        f'Item: {spec["id"]} ({spec["kind"]}); fidelity status {spec["fidelity_status"]}, QA status {spec["qa_status"]}',
        f'Data: {job["data_label"]}; size {size}; ' + ('reduced motion (static end state)' if job['reduced_motion'] else 'animated end state'),
    ]
    if src.get('repository'):
        lines.append(f'Adapted from {src["repository"]} @ {src.get("commit", "?")} ({src.get("license", "?")}, {src.get("copyright", "")})'.replace(', )', ')'))
        if src.get('paths'):
            shown = src['paths'][:6]
            lines.append('Upstream paths: ' + ', '.join(shown) + (f' and {len(src["paths"]) - len(shown)} more' if len(src['paths']) > len(shown) else ''))
    else:
        lines.append('Original design-reference-library component (MIT); not a port of an upstream design.')
    return lines


def license_block(spec: dict, root: Path = ROOT) -> str:
    """Copyright notices and the MIT permission notice that must travel with copied markup/CSS."""
    own = (Path(root) / 'LICENSE').read_text(encoding='utf-8').strip().splitlines()
    notices = [line for line in own if line.startswith('Copyright')]
    body = '\n'.join(line for line in own if not line.startswith('Copyright') and line.strip() != 'MIT License').strip()
    if spec.get('licences'):                                    # a kit can hold parts of several authors: every text whole, each once
        texts = _unique((Path(root) / f).read_text(encoding='utf-8').strip() for f in spec['licences'])
        return 'Library licence:\n' + '\n'.join(own) + ''.join(f'\n\nLicence of parts of this kit:\n{t}' for t in texts)
    copy = spec['source'].get('license_copy')
    if copy and (Path(root) / copy).is_file():
        up = (Path(root) / copy).read_text(encoding='utf-8').strip().splitlines()
        up_notices = [line for line in up if line.startswith('Copyright')]
        up_body = '\n'.join(line for line in up if not line.startswith('Copyright') and line.strip() != 'MIT License').strip()
        if up_body.split() == body.split():
            notices = up_notices + notices
        else:                                                   # a different licence text: keep it whole
            return 'Upstream licence:\n' + '\n'.join(up) + '\n\nLibrary licence:\n' + '\n'.join(own)
    return 'MIT License\n\n' + '\n'.join(notices) + '\n\n' + body


def html_comment(text: str) -> str:
    text = text.replace('-->', '-- >').replace('<!--', '< !--').replace('--!>', '-- !>')
    return '<!--\n' + text.strip('\n') + '\n-->'


def xml_comment(text: str) -> str:
    return '<!--\n' + re.sub(r'-{2,}', lambda m: '- ' * (len(m.group()) - 1) + '-', text).strip('\n').rstrip('-') + '\n-->'


def font_license_for(font_file: Path):
    """OFL-<Family>.txt next to a vendored font file, matched on the normalised family name."""
    norm = re.sub(r'[^a-z0-9]', '', font_file.stem.lower())
    for candidate in sorted(font_file.parent.glob('OFL-*.txt')):
        family = re.sub(r'[^a-z0-9]', '', candidate.stem[4:].lower())
        if family and norm.startswith(family):
            return candidate
    return None


def embed_urls(css: str, root: Path, warnings: list, fonts: dict) -> str:
    """Replace url(http://drl.localhost/...) by data: URIs. Fonts only from the folders with vendored OFL fonts."""
    def repl(match):
        url = match.group(2)
        if not url.startswith(ORIGIN + '/'):
            return match.group(0)
        rel = unquote(urlsplit(url).path).lstrip('/')
        path = (Path(root) / rel).resolve()
        if Path(root).resolve() not in path.parents or not path.is_file():
            warnings.append(f'stylesheet resource not found, left out: {rel}')
            return 'url("data:,")'
        mime = MIME.get(path.suffix.lower(), 'application/octet-stream')
        if mime.startswith('font/'):
            licence = font_license_for(path) if Path(rel).parent.as_posix() in FONT_DIRS else None
            if licence is None:
                warnings.append(f'font not embedded (only vendored OFL fonts with a licence file are): {rel}')
                return 'url("data:,")'
            fonts[rel] = licence
        return f'url("data:{mime};base64,{base64.b64encode(path.read_bytes()).decode("ascii")}")'
    return re.sub(r'url\((["\']?)(.*?)\1\)', repl, css)


def font_notice(fonts: dict) -> str:
    """Licence text of every embedded font (OFL 1.1 asks for the notice to travel with each copy)."""
    if not fonts:
        return ''
    by_licence: dict = {}
    for rel, licence in sorted(fonts.items()):
        by_licence.setdefault(licence, []).append(rel)
    parts = ['Embedded fonts (SIL Open Font License 1.1; vendored in components/fidelity/fonts/ of the library):']
    texts = {}
    for licence, files in by_licence.items():
        text = licence.read_text(encoding='utf-8').strip()
        head, _, body = text.partition('SIL OPEN FONT LICENSE')
        parts.append('  ' + ', '.join(Path(f).name for f in files) + ' - ' + head.strip().splitlines()[0])
        texts.setdefault(re.sub(r'\s+', ' ', body), 'SIL OPEN FONT LICENSE' + body)
        texts[('head', licence)] = head
    bodies = [v for k, v in texts.items() if not isinstance(k, tuple)]
    if len(bodies) == 1:                                        # same licence text for every font: print it once
        parts.append('\nThese Font Software are licensed under the SIL Open Font License, Version 1.1, copied below.\n')
        parts.append(re.sub(r'-{5,}', lambda m: '=' * len(m.group()), bodies[0]))
    else:
        for licence in by_licence:
            parts.append('\n' + re.sub(r'-{5,}', lambda m: '=' * len(m.group()), licence.read_text(encoding='utf-8').strip()))
    return '\n'.join(parts)


# ---------------------------------------------------------------------------------------------------------------------
# Interactive HTML: the component's ES modules inlined through an import map (no bundler)
# ---------------------------------------------------------------------------------------------------------------------
IMPORT_RE = re.compile(r"""(?m)^(\s*(?:import|export)\b[^;'"`]*?\bfrom\s*|\s*import\s*)(['"])([^'"]+)\2""")
MODULE_PREFIX = 'drl/'


def module_graph(entry: str, root: Path = ROOT) -> dict:
    """{repo-relative path: source with every relative import rewritten to the bare name 'drl/<path>'}.

    The fidelity modules only use static relative imports, so the whole graph can be embedded as data: URLs
    behind an import map and loads from file:// without a server. Anything else is refused."""
    import posixpath
    root = Path(root).resolve()
    todo, modules = [posixpath.normpath(entry)], {}
    while todo:
        rel = todo.pop()
        if rel in modules:
            continue
        path = (root / rel).resolve()
        if root not in path.parents or not path.is_file():
            raise OutputError(f'--interactive: module not found inside the library: {rel}')
        text = path.read_text(encoding='utf-8')
        if re.search(r'\bimport\s*\(', re.sub(r'//[^\n]*|/\*[\s\S]*?\*/', '', text)) or 'import.meta' in text:
            raise OutputError(f'--interactive: {rel} uses dynamic import() or import.meta, which cannot be inlined without a bundler')

        def rewrite(match, rel=rel):
            spec = match.group(3)
            if not spec.startswith(('./', '../')):
                raise OutputError(f'--interactive: {rel} imports "{spec}"; only relative imports can be inlined')
            dep = posixpath.normpath(posixpath.join(posixpath.dirname(rel), spec))
            todo.append(dep)
            return f'{match.group(1)}{match.group(2)}{MODULE_PREFIX}{dep}{match.group(2)}'

        modules[rel] = IMPORT_RE.sub(rewrite, text)
    return modules


def import_map(modules: dict) -> str:
    imports = {MODULE_PREFIX + rel: 'data:text/javascript;charset=utf-8;base64,' + base64.b64encode(src.encode('utf-8')).decode('ascii')
               for rel, src in sorted(modules.items())}
    return json.dumps({'imports': imports}, separators=(',', ':'))


BOOTSTRAP_JS = r"""
// Mounts the live component over the static markup. If anything fails the static markup stays.
import * as mod from '__ENTRY__';
const root = document.documentElement;
try {
  const cfg = JSON.parse(document.getElementById('drl-data').textContent);
  const hosts = [...document.querySelectorAll('#drl-stage > .drl-item')];
  cfg.items.forEach((input, i) => {
    const host = hosts[i];
    if (!host || cfg.empty.includes(i)) return;
    if (cfg.call) {
      let node = mod[cfg.call.fn](...(cfg.call.args ? cfg.call.args.map((k) => input[k]) : [input]), cfg.options);
      if (cfg.call.prop) node = node[cfg.call.prop];
      if (typeof node === 'string') host.innerHTML = node; else host.replaceChildren(node);
    } else if (cfg.options) {
      const options = { ...cfg.options };
      if ('idPrefix' in options && cfg.items.length > 1) options.idPrefix = `${options.idPrefix}${i + 1}`;
      mod[cfg.mount](host, ...cfg.lead, input, options);
    } else mod[cfg.mount](host, ...cfg.lead, input);
  });
  root.dataset.drlInteractive = 'ready';
} catch (error) {
  root.dataset.drlInteractive = 'failed';
  console.error('design-reference-library: interactive mount failed, showing the static render', error);
}
"""


# ---------------------------------------------------------------------------------------------------------------------
# PNG helpers (no Pillow needed)
# ---------------------------------------------------------------------------------------------------------------------
PNG_SIG = b'\x89PNG\r\n\x1a\n'


def png_size(data: bytes):
    if data[:8] != PNG_SIG or data[12:16] != b'IHDR':
        raise OutputError('screenshot is not a PNG')
    return struct.unpack('>II', data[16:24])


def png_with_text(data: bytes, fields: dict) -> bytes:
    """Insert tEXt chunks (Latin-1) after IHDR so a figure can be traced back to its source."""
    end_ihdr = 8 + 8 + 13 + 4
    chunks = b''
    for key, value in fields.items():
        payload = key.encode('latin-1') + b'\x00' + value.encode('latin-1', 'replace')
        chunks += struct.pack('>I', len(payload)) + b'tEXt' + payload + struct.pack('>I', zlib.crc32(b'tEXt' + payload) & 0xFFFFFFFF)
    return data[:end_ihdr] + chunks + data[end_ihdr:]


def png_rows(data: bytes):
    """Decode an 8-bit RGB/RGBA non-interlaced PNG (what Chromium screenshots are): (width, height, bytes per pixel, rows)."""
    w, h = png_size(data)
    depth, colour_type, _, _, interlace = data[24:29]
    if depth != 8 or colour_type not in (2, 6) or interlace:
        return None
    bpp = 3 if colour_type == 2 else 4
    idat, pos = [], 8
    while pos + 8 <= len(data):
        length, kind = struct.unpack('>I4s', data[pos:pos + 8])
        if kind == b'IDAT':
            idat.append(data[pos + 8:pos + 8 + length])
        pos += 12 + length
    raw = zlib.decompress(b''.join(idat))
    stride = w * bpp
    rows, prev = [], bytearray(stride)
    for y in range(h):
        base = y * (stride + 1)
        kind, line = raw[base], bytearray(raw[base + 1:base + 1 + stride])
        if kind == 1:
            for i in range(bpp, stride):
                line[i] = (line[i] + line[i - bpp]) & 255
        elif kind == 2:
            for i in range(stride):
                line[i] = (line[i] + prev[i]) & 255
        elif kind == 3:
            for i in range(stride):
                line[i] = (line[i] + (((line[i - bpp] if i >= bpp else 0) + prev[i]) >> 1)) & 255
        elif kind == 4:
            for i in range(stride):
                a = line[i - bpp] if i >= bpp else 0
                b = prev[i]
                c = prev[i - bpp] if i >= bpp else 0
                pa, pb, pc = abs(b - c), abs(a - c), abs(a + b - 2 * c)
                line[i] = (line[i] + (a if pa <= pb and pa <= pc else b if pb <= pc else c)) & 255
        rows.append(line)
        prev = line
    return w, h, bpp, rows


def dominant_colour(data: bytes):
    """('#rrggbb' of the most frequent colour, share of pixels close to it); (None, 0.0) if the PNG cannot be read."""
    decoded = png_rows(data)
    if not decoded:
        return None, 0.0
    w, h, bpp, rows = decoded
    counts: dict = {}
    for line in rows:
        first = bytes(line[:bpp])
        if bytes(line) == first * w:                             # a flat row: count it at once
            counts[first[:3]] = counts.get(first[:3], 0) + w
            continue
        for i in range(0, w * bpp, bpp):
            key = bytes(line[i:i + 3])
            counts[key] = counts.get(key, 0) + 1
    key, _ = max(counts.items(), key=lambda kv: kv[1])
    # Share of pixels within a small tolerance of that colour (film-grain overlays add +-2 levels of noise).
    near = sum(n for colour, n in counts.items() if all(abs(colour[i] - key[i]) <= 8 for i in range(3)))
    return '#%02x%02x%02x' % tuple(key), near / (w * h)


def _num(value: float) -> str:
    return f'{value:.2f}'.rstrip('0').rstrip('.')


# ---------------------------------------------------------------------------------------------------------------------
# In-page code
# ---------------------------------------------------------------------------------------------------------------------
RUNNER_JS = r"""
// Mounts one catalogued component (or a set of them) into #drl-stage. Config: #drl-config (JSON).
const cfg = JSON.parse(document.getElementById('drl-config').textContent);
const out = { ok: false, done: false, warnings: [] };
window.__drl = out;
window.__drlHandles = [];
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
function deepMerge(base, patch) {
  if (!isObj(base) || !isObj(patch)) return patch === undefined ? base : patch;
  const r = { ...base };
  for (const [k, v] of Object.entries(patch)) r[k] = isObj(v) && isObj(base[k]) ? deepMerge(base[k], v) : v;
  return r;
}
function mergeTop(base, patch) {
  if (Array.isArray(base) && Array.isArray(patch)) return patch.map((p, i) => (i < base.length ? deepMerge(base[i], p) : p));
  if (Array.isArray(base)) return base.map((b) => deepMerge(b, patch));
  if (Array.isArray(patch)) return patch.map((p) => deepMerge(base, p));
  return deepMerge(base, patch);
}
function statesOf(fx, decl, inline) {
  const states = new Map();
  for (const [k, v] of Object.entries(inline || {})) states.set(k, v);
  const get = (path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), fx);
  if (decl) {
    for (const [name, path] of decl) {
      const v = get(path);
      if (v === undefined) throw new Error(`fixtures export "${path}" not found`);
      if (name === '*') { for (const [k, x] of Object.entries(v)) if (!states.has(k)) states.set(k, x); } else states.set(name, v);
    }
    return states;
  }
  const names = Object.keys(fx);
  const base = names.find((n) => n === 'BASE') ?? names.find((n) => /^BASE_|_BASE$/.test(n));
  if (base && !states.has('base')) states.set('base', fx[base]);
  for (const n of names) {
    if (/(^|_)(STATES|INPUTS)$/.test(n) && isObj(fx[n])) for (const [k, x] of Object.entries(fx[n])) if (!states.has(k)) states.set(k, x);
  }
  return states;
}
// A kit: which example draws the figure, whose data it takes, and the options. The options of an example (its title, a highlighted
// name, its decimals) belong to the data of the example: data of the caller get the caller's options only.
function kitPlan(examples, cfg) {
  const drawn = cfg.variant ?? cfg.state ?? 'default';
  const how = examples.find((e) => e.id === drawn);
  const own = cfg.input !== undefined && !cfg.merge;
  return { drawn, how, data: cfg.state ?? cfg.variant ?? 'default', options: { ...(own ? {} : how?.options), ...cfg.mountOptions } };
}
const frames = (n = 2) => new Promise((r) => { const step = () => (n-- > 0 ? requestAnimationFrame(step) : r()); step(); });
try {
  const mod = cfg.module ? await import(cfg.module) : {};
  const fx = cfg.fixtures ? await import(cfg.fixtures) : {};
  let states, plan;
  if (cfg.kit) {
    const { examplesOf } = await import('/gallery/workbench-model.mjs'); const examples = examplesOf(cfg.kit, fx, mod); states = new Map(examples.map((e) => [e.id, e.input]));
    plan = kitPlan(examples, cfg); const how = plan.how;
    if (cfg.mode !== 'list') {
      if (!how) { out.states = examples.map((e) => ({ name: e.id, items: null })); throw Object.assign(new Error(`unknown state "${plan.drawn}"`), { drl: 'unknown-state' }); }
      Object.assign(cfg, { mount: how.mount, lead: how.before, call: how.mount ? null : { fn: how.render }, options: plan.options }); out.how = { mount: cfg.mount, lead: cfg.lead, call: cfg.call, options: cfg.options };
    }
  } else states = statesOf(fx, cfg.states, cfg.inlineStates);
  out.states = [...states].map(([name, v]) => ({ name, items: Array.isArray(v) ? v.length : null }));
  out.exports = Object.keys(mod);
  if (cfg.mode !== 'list') {
    let input = cfg.input;
    out.state = null;
    if (cfg.input === undefined || cfg.merge) {
      const wanted = plan ? plan.data : cfg.state ?? cfg.defaultState ?? out.states[0]?.name;
      const m = /^(.*)\[(\d+)\]$/.exec(wanted ?? '');
      const name = m && !states.has(wanted) ? m[1] : wanted;
      if (!states.has(name)) throw Object.assign(new Error(`unknown state "${wanted}"`), { drl: 'unknown-state' });
      let base = states.get(name);
      if (m && !states.has(wanted)) {
        if (!Array.isArray(base)) throw Object.assign(new Error(`state "${name}" is one input, not a set; drop [${m[2]}]`), { drl: 'bad-state' });
        if (Number(m[2]) >= base.length) throw Object.assign(new Error(`state "${name}" has ${base.length} items (0-${base.length - 1}); [${m[2]}] is out of range`), { drl: 'bad-state' });
        base = base[Number(m[2])];
      }
      out.state = wanted;
      input = cfg.input === undefined ? base : mergeTop(base, cfg.input);
    }
    // Same object for --state X and for --input <dump of X>: plain JSON data only.
    input = JSON.parse(JSON.stringify(input));
    out.isSet = Array.isArray(input) && !cfg.kit;
    const items = out.isSet ? input : [input];
    out.count = items.length;
    if (cfg.dumpInput) out.input = input;
    if (!items.length) throw Object.assign(new Error('the input is an empty array: nothing to render'), { drl: 'bad-input' });
    const stage = document.getElementById('drl-stage');
    stage.style.setProperty('--drl-cols', String(cfg.columns || items.length));
    out.empty = [];
    for (let i = 0; i < items.length; i++) {
      const host = document.createElement('div');
      host.className = 'drl-item';
      host.dataset.drlItem = String(i + 1);
      stage.append(host);
      let options;
      if (cfg.options) {
        options = { ...cfg.options };
        if ('idPrefix' in options && items.length > 1) options.idPrefix = `${options.idPrefix}${i + 1}`;
        if (cfg.mountOptions) Object.assign(options, cfg.mountOptions);
      } else if (cfg.mountOptions) options = { ...cfg.mountOptions };
      try {
        let handle;
        if (cfg.call) {
          if (typeof mod[cfg.call.fn] !== 'function') throw new Error(`module has no export ${cfg.call.fn}`);
          if (!cfg.kit && !isObj(items[i])) throw new TypeError('input must be an object');
          let node = mod[cfg.call.fn](...(cfg.call.args ? cfg.call.args.map((k) => items[i][k]) : [items[i], ...(cfg.kit ? [options] : [])]));
          handle = node;
          if (cfg.call.prop) node = node[cfg.call.prop];
          if (typeof node === 'string') host.innerHTML = node; else host.append(node);
        } else {
          if (typeof mod[cfg.mount] !== 'function') throw new Error(`module has no export ${cfg.mount}`);
          handle = options === undefined ? mod[cfg.mount](host, ...cfg.lead, items[i]) : mod[cfg.mount](host, ...cfg.lead, items[i], options);
        }
        window.__drlHandles.push(handle ?? null);
      } catch (e) {
        throw Object.assign(new Error(e?.message ?? String(e)), { drl: 'component', item: items.length > 1 ? i : null, type: e?.name ?? 'Error' });
      }
      if (!host.childNodes.length) out.empty.push(i);
    }
    if (document.fonts?.ready) await document.fonts.ready;
    await Promise.all([...document.images].map((img) => (img.complete ? null : img.decode().catch(() => null))));
    await frames(2);
    if (document.fonts?.ready) await document.fonts.ready;
  }
  out.ok = true;
} catch (e) {
  out.error = { kind: e?.drl ?? 'runner', message: e?.message ?? String(e), type: e?.type ?? e?.name ?? 'Error', item: e?.item ?? null };
}
out.done = true;
"""

SETTLE_JS = r"""
async () => {
  // Jump every finite CSS animation/transition and every SMIL timeline to its end state.
  for (const a of document.getAnimations()) {
    try { const t = a.effect && a.effect.getComputedTiming && a.effect.getComputedTiming(); if (t && Number.isFinite(t.endTime)) a.finish(); } catch (_) { /* keep going */ }
  }
  for (const s of document.querySelectorAll('svg')) {
    try { if (s.querySelector('animate, animateTransform, animateMotion, set')) { s.pauseAnimations(); s.setCurrentTime(3600); } } catch (_) { /* keep going */ }
  }
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
}
"""

FREEZE_JS = r"""
(freeze) => {
  if (!freeze) return 0;
  let n = 0;
  for (const h of window.__drlHandles || []) if (h && typeof h[freeze.method] === 'function') { h[freeze.method](...(freeze.args || [])); n++; }
  return n;
}
"""

TARGET_JS = r"""
({ selector, item }) => {
  const stage = document.getElementById('drl-stage') || document.body;
  const scope = item ? stage.querySelector(`.drl-item[data-drl-item="${item}"]`) : stage;
  let el = scope;
  if (selector) {
    try { el = scope.matches(selector) ? scope : scope.querySelector(selector); } catch (e) { return { error: `invalid --selector "${selector}": ${e.message}` }; }
    if (!el) {
      const seen = new Set();
      for (const n of scope.querySelectorAll('[data-visual], [data-chart], [id], svg[class], section[class], article[class]')) {
        const hint = n.dataset.visual ? `[data-visual="${n.dataset.visual}"]` : n.dataset.chart ? `[data-chart="${n.dataset.chart}"]`
          : n.id ? `#${CSS.escape(n.id)}` : `${n.tagName.toLowerCase()}.${CSS.escape((n.getAttribute('class') || '').split(/\s+/)[0])}`;
        seen.add(hint);
        if (seen.size >= 14) break;
      }
      return { error: `--selector "${selector}" matches nothing inside the rendered component`, hints: [...seen] };
    }
  }
  document.querySelectorAll('[data-drl-target]').forEach((n) => n.removeAttribute('data-drl-target'));
  el.setAttribute('data-drl-target', '1');
  const r = el.getBoundingClientRect();
  const s = stage.getBoundingClientRect();
  return { x: r.left - s.left, y: r.top - s.top, width: r.width, height: r.height, stageWidth: s.width, stageHeight: s.height, tag: el.tagName.toLowerCase() };
}
"""

EXPORT_HTML_JS = r"""
async ({ css, freeze, origin, allFonts }) => {
  const stage = document.getElementById('drl-stage');
  const warnings = [];
  if (freeze) for (const h of window.__drlHandles || []) if (h && typeof h[freeze.method] === 'function') h[freeze.method](...(freeze.args || []));
  // ---- canvases: the frozen frame becomes a CSS background (selectors that target <canvas> keep working)
  const canvasShots = [...stage.querySelectorAll('canvas')].map((c) => {
    try {
      const gl = c.getContext('webgl2') || c.getContext('webgl');      // null for 2D canvases
      const opaque = gl && gl.getContextAttributes && gl.getContextAttributes().alpha === false;
      return opaque ? c.toDataURL('image/jpeg', 0.9) : c.toDataURL('image/png');
    } catch (_) { return ''; }
  });
  // ---- current form state -> attributes
  for (const el of stage.querySelectorAll('input, option, textarea')) {
    if (el.tagName === 'OPTION') el.toggleAttribute('selected', el.selected);
    else if (el.tagName === 'TEXTAREA') el.textContent = el.value;
    else if (el.type === 'checkbox' || el.type === 'radio') el.toggleAttribute('checked', el.checked);
    else el.setAttribute('value', el.value);
  }
  const clone = stage.cloneNode(true);
  clone.querySelectorAll('script').forEach((s) => s.remove());
  clone.querySelectorAll('[data-drl-target]').forEach((n) => n.removeAttribute('data-drl-target'));
  [...clone.querySelectorAll('canvas')].forEach((c, i) => {
    if (!canvasShots[i]) { warnings.push('a <canvas> could not be read and is left empty'); return; }
    c.style.backgroundImage = `url("${canvasShots[i]}")`;
    c.style.backgroundSize = '100% 100%';
    c.style.backgroundRepeat = 'no-repeat';
  });
  // ---- images referenced by URL -> data URIs
  const toDataUri = async (url) => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(String(res.status));
    const blob = await res.blob();
    return await new Promise((resolve, reject) => { const fr = new FileReader(); fr.onload = () => resolve(fr.result); fr.onerror = reject; fr.readAsDataURL(blob); });
  };
  for (const img of clone.querySelectorAll('img[src], image[href], source[src]')) {
    const attr = img.hasAttribute('src') ? 'src' : 'href';
    const raw = img.getAttribute(attr);
    if (!raw || /^(data:|#)/i.test(raw)) continue;
    const abs = new URL(raw, location.href).href;
    if (!abs.startsWith(origin + '/')) { warnings.push(`external image left as a link (it was blocked while rendering): ${abs.slice(0, 120)}`); continue; }
    try { img.setAttribute(attr, await toDataUri(abs)); } catch (e) { warnings.push(`image not found, left as a link: ${raw.slice(0, 120)}`); }
  }
  clone.querySelectorAll('[srcset]').forEach((n) => n.removeAttribute('srcset'));
  // ---- stylesheets: only the rules whose selectors match the rendered markup.
  // The rules are cut from the stylesheet *source text* (CSSOM cssText drops shorthands that hold var()).
  const loaded = new Set([...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/^["']|["']$/g, '').toLowerCase()));
  const DYNAMIC = /:(hover|focus-visible|focus-within|focus|active|visited|link|any-link|target|checked|indeterminate|disabled|enabled|placeholder-shown|open|popover-open|fullscreen|modal|user-invalid|user-valid|invalid|valid|required|optional|read-only|read-write|autofill|default|in-range|out-of-range)(?![\w-])/g;
  const PSEUDO_EL = /::[a-zA-Z-]+(\([^()]*\))?|:(before|after|first-line|first-letter)(?![\w-])/g;
  const GROUPING = new Set(['media', 'supports', 'container', 'layer', 'scope', 'starting-style', 'document']);
  const stats = { kept: 0, dropped: 0 };
  const isUsed = (selectorText) => {
    if (css === 'full') return true;
    const s = selectorText.replace(PSEUDO_EL, '').replace(DYNAMIC, '');
    let nodes;
    try { nodes = document.querySelectorAll(s); } catch (_) { return true; }      // unsure: keep
    for (const n of nodes) if (stage.contains(n) || n.contains(stage)) return true;
    return false;
  };
  const fixUrls = (text, base) => text.replace(/url\(\s*(["']?)(.*?)\1\s*\)/g, (all, q, u) => (/^(data:|#)/i.test(u) || !u ? all : `url("${new URL(u, base).href}")`));
  const noComments = (text) => text.replace(/\/\*[\s\S]*?\*\//g, ' ').trim();
  const skipString = (text, i) => { const q = text[i]; i++; while (i < text.length && text[i] !== q) i += text[i] === '\\' ? 2 : 1; return i + 1; };
  // Top-level rules of a stylesheet text: [{ prelude, block }] (block null for statements such as @import).
  const parseRules = (text) => {
    const rules = [];
    const n = text.length;
    let i = 0;
    while (i < n) {
      if (/\s/.test(text[i])) { i++; continue; }
      if (text.startsWith('/*', i)) { const e = text.indexOf('*/', i + 2); i = e < 0 ? n : e + 2; continue; }
      const start = i;
      let depth = 0; let paren = 0; let open = -1; let close = -1;
      while (i < n) {
        const c = text[i];
        if (c === '"' || c === "'") { i = skipString(text, i); continue; }
        if (text.startsWith('/*', i)) { const e = text.indexOf('*/', i + 2); i = e < 0 ? n : e + 2; continue; }
        if (c === '\\') { i += 2; continue; }
        if (c === '(') paren++;
        else if (c === ')') paren = Math.max(0, paren - 1);
        else if (paren === 0) {
          if (c === '{') { if (depth === 0) open = i; depth++; }
          else if (c === '}') { depth--; if (depth <= 0) { close = i; i++; break; } }
          else if (c === ';' && depth === 0) { i++; break; }
        }
        i++;
      }
      if (open < 0) rules.push({ prelude: text.slice(start, i).trim().replace(/;$/, ''), block: null });
      else rules.push({ prelude: text.slice(start, open).trim(), block: text.slice(open + 1, close < 0 ? n : close) });
    }
    return rules;
  };
  const keyframes = [];
  const process = async (text, base, sink) => {
    for (const rule of parseRules(text)) {
      const pre = noComments(rule.prelude);
      if (!pre) continue;
      if (rule.block === null) {
        const imp = /^@import\s+(?:url\(\s*(["']?)(.*?)\1\s*\)|(["'])(.*?)\3)\s*(.*)$/i.exec(pre);
        if (imp) {
          const href = new URL(imp[2] ?? imp[4], base).href;
          const cond = imp[5].trim();
          const res = await fetch(href);
          if (!res.ok) { warnings.push(`imported stylesheet not found: ${href.replace(origin + '/', '')}`); continue; }
          const inner = [];
          await process(await res.text(), href, inner);
          if (!inner.length) continue;
          if (cond && /^(layer|supports)\b/i.test(cond)) warnings.push(`@import condition "${cond}" dropped for ${href.replace(origin + '/', '')}`);
          sink.push(cond && !/^(layer|supports)\b/i.test(cond) ? `@media ${cond} {\n${inner.join('\n')}\n}` : inner.join('\n'));
        } else if (!/^@charset/i.test(pre)) sink.push(pre + ';');
        continue;
      }
      if (pre[0] !== '@') {
        if (isUsed(pre)) { sink.push(`${pre} {${fixUrls(rule.block, base)}}`); stats.kept++; } else stats.dropped++;
        continue;
      }
      const name = (/^@([\w-]+)/.exec(pre) || [])[1]?.toLowerCase() ?? '';
      if (name === 'font-face') {
        const fam = (/font-family\s*:\s*(["']?)([^;"']+)\1/i.exec(rule.block) || [])[2];
        if (fam && (allFonts || loaded.has(fam.trim().toLowerCase()))) sink.push(`${pre} {${fixUrls(rule.block, base)}}`);
      } else if (name.endsWith('keyframes')) keyframes.push([pre.split(/\s+/)[1] || '', `${pre} {${rule.block}}`]);
      else if (GROUPING.has(name)) {
        const inner = [];
        await process(rule.block, base, inner);
        if (inner.length) sink.push(`${pre} {\n${inner.join('\n')}\n}`);
      } else sink.push(`${pre} {${fixUrls(rule.block, base)}}`);
    }
  };
  const sheets = [];
  for (const node of document.querySelectorAll('link[rel~="stylesheet"], style')) {
    if (node.dataset.drl === 'stage') continue;
    const label = node.dataset.drl === 'theme' ? 'theme stylesheet' : node.tagName === 'LINK' ? node.href.replace(origin + '/', '') : 'inline style';
    let text;
    let base = location.href;
    if (node.tagName === 'LINK') {
      const res = await fetch(node.href);
      if (!res.ok) { warnings.push(`stylesheet not found: ${label}`); continue; }
      text = await res.text();
      base = node.href;
    } else text = node.textContent;
    const sink = [];
    await process(text, base, sink);
    if (sink.length) sheets.push({ label, text: sink.join('\n') });
  }
  const all = sheets.map((s) => s.text).join('\n') + clone.outerHTML;
  const kf = keyframes.filter(([name]) => css === 'full' || new RegExp(`(^|[^\\w-])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^\\w-]|$)`).test(all)).map(([, text]) => text);
  if (kf.length) sheets.push({ label: 'keyframes', text: kf.join('\n') });
  const s = stage.getBoundingClientRect();
  return { html: clone.outerHTML, sheets, warnings, stats, stageWidth: s.width, stageHeight: s.height, fonts: [...loaded] };
}
"""

EXPORT_SVG_JS = r"""
async ({ origin }) => {
  const target = document.querySelector('[data-drl-target]');
  const isSvgImg = (el) => el.tagName === 'IMG' && /^data:image\/svg\+xml/i.test(el.getAttribute('src') || '');
  const shown = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const outer = (el) => !(el.parentElement && el.parentElement.closest('svg'));
  let candidates;
  if (target instanceof SVGSVGElement || isSvgImg(target)) candidates = [target];
  else candidates = [...target.querySelectorAll('svg, img, canvas, video, iframe')].filter((el) => shown(el) && (el.tagName !== 'svg' || outer(el)));
  const hint = (el) => {
    const v = el.closest('[data-visual]');
    const cls = (el.getAttribute('class') || '').split(/\s+/).filter(Boolean)[0];
    const own = el.id ? `#${CSS.escape(el.id)}` : cls ? `${el.tagName.toLowerCase()}.${CSS.escape(cls)}` : el.tagName.toLowerCase();
    return v && v !== el ? `[data-visual="${v.dataset.visual}"] ${own}` : own;
  };
  const svgs = candidates.filter((el) => el instanceof SVGSVGElement || isSvgImg(el));
  const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT);
  const texts = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.nodeValue.trim() || svgs.some((s) => s.contains(n))) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    if (range.getClientRects().length && getComputedStyle(n.parentElement).visibility !== 'hidden') texts.push(n.nodeValue.trim().slice(0, 40));
  }
  if (candidates.length !== 1 || svgs.length !== 1 || texts.length) {
    return { refused: true, svgCount: svgs.length, otherMedia: candidates.length - svgs.length, textCount: texts.length, sampleText: texts.slice(0, 3),
      hints: [...new Set(svgs.slice(0, 40).map(hint))].slice(0, 8), tag: target.tagName.toLowerCase() };
  }
  const el = svgs[0];
  const box = el.getBoundingClientRect();
  document.querySelectorAll('[data-drl-svg]').forEach((n) => n.removeAttribute('data-drl-svg'));
  el.setAttribute('data-drl-svg', '1');
  const fmt = (v) => String(Math.round(v * 100) / 100);
  const num = (v) => (v != null && /^\s*[\d.]+(px)?\s*$/.test(v) ? parseFloat(v) : null);
  const warnings = [];
  let root;
  let fontFamilies = [];
  if (isSvgImg(el)) {
    const src = el.getAttribute('src');
    const comma = src.indexOf(',');
    const data = src.slice(comma + 1);
    const text = /;base64/i.test(src.slice(0, comma)) ? new TextDecoder().decode(Uint8Array.from(atob(data), (c) => c.charCodeAt(0))) : decodeURIComponent(data);
    const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
    if (doc.querySelector('parsererror')) return { refused: true, reason: 'the image is not well-formed SVG' };
    root = doc.documentElement;
    // How the browser sizes an SVG image: with width+height attributes it has an intrinsic size that the <img> box
    // stretches (object-fit: fill); with only a viewBox it is laid out in the box and fitted by preserveAspectRatio.
    const iw = num(root.getAttribute('width'));
    const ih = num(root.getAttribute('height'));
    const fit = getComputedStyle(el).objectFit;
    const hadViewBox = root.hasAttribute('viewBox');
    if (iw && ih) {
      const stretched = Math.abs(iw / ih - box.width / box.height) > 0.005 * (iw / ih);
      if (stretched && fit !== 'fill') warnings.push(`object-fit: ${fit} of the image is approximated by a stretch`);
      if (stretched && hadViewBox) {
        const outerSvg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
        outerSvg.setAttribute('viewBox', `0 0 ${fmt(iw)} ${fmt(ih)}`);
        outerSvg.setAttribute('preserveAspectRatio', 'none');
        outerSvg.append(root);
        root = outerSvg;
      } else {
        if (!hadViewBox) root.setAttribute('viewBox', `0 0 ${fmt(iw)} ${fmt(ih)}`);
        if (stretched) root.setAttribute('preserveAspectRatio', 'none');
      }
    }
    root.setAttribute('width', fmt(box.width));
    root.setAttribute('height', fmt(box.height));
  } else {
    // Inline <svg>: copy it into a blank document and write back, as inline styles, every presentation
    // property whose computed value differs there (values that came from the page's stylesheets).
    const PROPS = ['color', 'fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray', 'stroke-dashoffset', 'stroke-linecap',
      'stroke-linejoin', 'stroke-miterlimit', 'opacity', 'visibility', 'display', 'font-family', 'font-size', 'font-weight', 'font-style', 'font-stretch', 'font-variant-numeric',
      'font-feature-settings', 'letter-spacing', 'word-spacing', 'text-anchor', 'dominant-baseline', 'alignment-baseline', 'baseline-shift', 'text-decoration-line', 'text-transform',
      'text-rendering', 'shape-rendering', 'paint-order', 'vector-effect', 'stop-color', 'stop-opacity', 'flood-color', 'flood-opacity', 'lighting-color', 'clip-path', 'clip-rule',
      'mask', 'filter', 'mix-blend-mode', 'isolation', 'transform', 'transform-origin', 'transform-box', 'marker-start', 'marker-mid', 'marker-end', 'overflow', 'white-space',
      'direction', 'writing-mode'];
    const SKIP = new Set(['title', 'desc', 'metadata', 'style', 'script', 'animate', 'animateTransform', 'animateMotion', 'set', 'mpath']);
    const FONT_PROPS = new Set(['font-family', 'font-size', 'font-weight', 'font-style', 'font-stretch', 'font-variant-numeric', 'font-feature-settings', 'letter-spacing',
      'word-spacing', 'text-anchor', 'dominant-baseline', 'alignment-baseline', 'baseline-shift', 'text-decoration-line', 'text-transform', 'text-rendering', 'white-space',
      'direction', 'writing-mode']);
    const hasText = !!el.querySelector('text');
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = `position:fixed;left:-100000px;top:0;width:${Math.ceil(box.width)}px;height:${Math.ceil(box.height)}px;border:0`;
    document.body.append(frame);
    const fdoc = frame.contentDocument;
    fdoc.open(); fdoc.write('<!DOCTYPE html><html><body style="margin:0"></body></html>'); fdoc.close();
    root = fdoc.importNode(el, true);
    root.removeAttribute('data-drl-svg');
    root.querySelectorAll('script').forEach((s) => s.remove());
    fdoc.body.append(root);
    const a = [el, ...el.querySelectorAll('*')].filter((n) => n.tagName !== 'script');
    const b = [root, ...root.querySelectorAll('*')];
    const fwin = frame.contentWindow;
    for (let i = 0; i < a.length; i++) {
      if (SKIP.has(a[i].tagName)) continue;
      const ca = getComputedStyle(a[i]);
      const cb = fwin.getComputedStyle(b[i]);
      const moved = ca.getPropertyValue('transform') !== 'none';
      for (const p of PROPS) {
        if (i === 0 && p === 'display') continue;
        if (!moved && (p === 'transform-origin' || p === 'transform-box')) continue;
        if (!hasText && FONT_PROPS.has(p)) continue;
        const va = ca.getPropertyValue(p);
        if (va !== cb.getPropertyValue(p)) b[i].style.setProperty(p, va);
      }
      if (a[i].tagName === 'text' || a[i].tagName === 'tspan') {
        const first = ca.getPropertyValue('font-family').split(',')[0].trim().replace(/^["']|["']$/g, '');
        if (first && !fontFamilies.includes(first)) fontFamilies.push(first);
      }
    }
    if (!root.hasAttribute('viewBox')) {
      const iw = num(el.getAttribute('width')) ?? box.width;
      const ih = num(el.getAttribute('height')) ?? box.height;
      root.setAttribute('viewBox', `0 0 ${fmt(iw)} ${fmt(ih)}`);
    }
    root.setAttribute('width', fmt(box.width));
    root.setAttribute('height', fmt(box.height));
    for (const p of ['width', 'height', 'max-width', 'max-height', 'min-width', 'min-height']) root.style.removeProperty(p);
    if (!root.getAttribute('style')) root.removeAttribute('style');
    const svgText = new XMLSerializer().serializeToString(root);
    frame.remove();
    // @font-face rules of the vendored fonts the text actually uses
    const loaded = new Map([...document.fonts].filter((f) => f.status === 'loaded').map((f) => [f.family.replace(/^["']|["']$/g, '').toLowerCase(), f]));
    const faces = [];
    const collect = (rules) => {
      for (const r of rules) {
        if (r.constructor.name === 'CSSImportRule' && r.styleSheet) collect(r.styleSheet.cssRules);
        else if (r.constructor.name === 'CSSFontFaceRule') {
          const fam = r.style.getPropertyValue('font-family').replace(/^["']|["']$/g, '');
          if (loaded.has(fam.toLowerCase()) && fontFamilies.some((f) => f.toLowerCase() === fam.toLowerCase())) {
            const base = r.parentStyleSheet && r.parentStyleSheet.href ? r.parentStyleSheet.href : location.href;
            faces.push(r.cssText.replace(/url\((["']?)(.*?)\1\)/g, (all, q, u) => (/^(data:|#)/i.test(u) ? all : `url("${new URL(u, base).href}")`)));
          }
        }
      }
    };
    for (const sheet of document.styleSheets) { try { collect(sheet.cssRules); } catch (_) { /* unreadable sheet */ } }
    return { svg: svgText, width: box.width, height: box.height, kind: 'inline', fontFaces: faces, fontFamilies, warnings };
  }
  return { svg: new XMLSerializer().serializeToString(root), width: box.width, height: box.height, kind: 'image', fontFaces: [], fontFamilies, warnings };
}
"""


# ---------------------------------------------------------------------------------------------------------------------
# Page assembly
# ---------------------------------------------------------------------------------------------------------------------
def stage_css(job: dict, spec: dict, fluid: bool = False) -> str:
    bg = 'transparent' if job['transparent'] else job['background']
    h = 'auto' if job['height'] == 'auto' else f'{job["height"]}px'
    host = spec.get('host_style', '').replace('{w}', str(job['width'])).replace('{h}', str(job['height'] if job['height'] != 'auto' else spec['size'][1]))
    css = (f'html,body{{margin:0;padding:0;background:{bg}}}'
           f'#drl-stage{{box-sizing:content-box;display:grid;grid-template-columns:repeat(var(--drl-cols,1),{job["width"]}px);'
           f'gap:{job["gap"]}px;padding:{job["padding"]}px;width:max-content;background:{bg};overflow:hidden}}'
           f'.drl-item{{box-sizing:border-box;position:relative;width:{job["width"]}px;height:{h};overflow:hidden;{host}}}')
    if fluid:       # exported HTML only: the host follows the window instead of the rendered width
        css += '#drl-stage{display:block;width:auto}.drl-item{width:auto;max-width:100%}'
    return css


def json_for_script(value) -> str:
    return json.dumps(value, ensure_ascii=False).replace('<', '\\u003c').replace('\u2028', '\\u2028').replace('\u2029', '\\u2029')


def build_harness(spec: dict, job: dict, config: dict) -> str:
    links = ''.join(f'<link rel="stylesheet" href="/{path}">' for path in spec['css'])
    themes = ''.join(f'<link rel="stylesheet" data-drl="theme" href="{VIRTUAL}theme-{i}.css">' for i in range(len(job['theme_css'])))
    return ('<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>' + spec['id'] + '</title>' + links + themes
            + f'<style data-drl="stage">{stage_css(job, spec)}</style></head><body><div id="drl-stage"></div>'
            + f'<script type="application/json" id="drl-config">{json_for_script(config)}</script>'
            + f'<script type="module" src="{VIRTUAL}runner.mjs"></script></body></html>')


def runner_config(spec: dict, job: dict, mode: str = 'render') -> dict:
    variant = None
    if spec['variants']:
        name = job.get('variant') or next(iter(spec['variants']))
        if name not in spec['variants']:
            near = _closest(name, spec['variants'])
            raise InputError(f'{spec["id"]} has no variant "{name}". Variants: {", ".join(spec["variants"])}.' + (f' Did you mean {near[0]}?' if near else ''))
        variant = spec['variants'][name]
    elif job.get('variant') and not spec.get('kit'):
        raise InputError(f'{spec["id"]} has no variants; drop --variant')
    cfg = {
        'mode': mode, 'module': '/' + spec['module'] if spec['module'] else None, 'fixtures': '/' + spec['fixtures'] if spec['fixtures'] else None,
        'mount': (variant or {}).get('mount') or spec['mount'], 'lead': (variant or {}).get('lead', []), 'call': spec['call'], 'options': spec['options'],
        'states': (variant or {}).get('states') or spec['states'], 'inlineStates': spec['inline_states'],
        'defaultState': spec['default_state'], 'state': job.get('state'), 'merge': bool(job.get('merge')),
        'columns': job.get('columns'), 'dumpInput': bool(job.get('dump_input')), 'kit': spec.get('kit'), 'variant': job.get('variant'), 'mountOptions': job.get('options'),
    }
    if 'input' in job and job['input'] is not None:
        cfg['input'] = job['input']
    return cfg


# ---------------------------------------------------------------------------------------------------------------------
# Browser session
# ---------------------------------------------------------------------------------------------------------------------
class RenderSession:
    """One Chromium for many renders. Use as a context manager, or call close()."""

    def __init__(self, root: Path | str = ROOT, headless: bool = True):
        self.root = Path(root).resolve()
        self.specs = resolve_all(self.root)
        self._headless = headless
        self._pw = None
        self._browser = None
        self.browser_version = None

    # -- lifecycle
    def __enter__(self):
        return self  # Chromium starts with the first render, so a wrong call is refused without it

    def __exit__(self, *exc):
        self.close()

    def start(self):
        if self._browser:
            return self
        try:
            from playwright.sync_api import sync_playwright
        except ImportError:
            raise RenderError('Python Playwright is not installed in this interpreter. This tool does not install anything: '
                              'run it with the Python that has Playwright + Chromium (the one used for scripts/qa_fidelity_*.py).') from None
        self._pw = sync_playwright().start()
        try:
            self._browser = self._pw.chromium.launch(headless=self._headless)
        except Exception as exc:  # noqa: BLE001 - Playwright raises its own Error type
            self._pw.stop()
            self._pw = None
            raise RenderError(f'Chromium could not be started by Playwright: {str(exc).splitlines()[0]}') from None
        self.browser_version = self._browser.version
        return self

    def close(self):
        if self._browser:
            self._browser.close()
            self._browser = None
        if self._pw:
            self._pw.stop()
            self._pw = None

    # -- pages
    def _open(self, viewport, scale, reduced_motion, virtual):
        page = self._browser.new_page(viewport={'width': int(viewport[0]), 'height': int(viewport[1])}, device_scale_factor=scale,
                                      reduced_motion='reduce' if reduced_motion else 'no-preference')
        log = {'blocked': [], 'errors': [], 'missing': []}
        root = self.root

        def handle(route):
            url = route.request.url
            if not url.startswith(ORIGIN + '/'):
                log['blocked'].append(url)
                return route.abort()
            path = unquote(urlsplit(url).path)
            if path in virtual:
                ctype, body = virtual[path]
                return route.fulfill(status=200, headers={'content-type': ctype, 'cache-control': 'no-store'}, body=body)
            target = (root / path.lstrip('/')).resolve()
            if root not in target.parents or not target.is_file():
                log['missing'].append(path)
                return route.fulfill(status=404, headers={'content-type': 'text/plain'}, body='not found')
            return route.fulfill(status=200, headers={'content-type': MIME.get(target.suffix.lower(), 'application/octet-stream')}, body=target.read_bytes())

        page.route('**/*', handle)
        page.on('pageerror', lambda e: log['errors'].append(str(e)))
        page.on('console', lambda m: log['errors'].append(m.text) if m.type == 'error' else None)
        return page, log

    # -- listing
    def states(self, item_id: str) -> dict:
        """{variant or '': [{'name', 'items'}]} for one id (needs the browser: fixtures are ES modules)."""
        spec = get_spec(item_id, self.specs)
        if spec['kind'] == 'demo-page':
            return {}
        self.start()
        result = {}
        for variant in (spec['variants'] or {'': None}):
            job = {'variant': variant or None, 'width': 10, 'height': 10, 'gap': 0, 'padding': 0, 'transparent': True, 'background': '#fff', 'theme_css': []}
            config = runner_config(spec, job, mode='list')
            virtual = {VIRTUAL + 'harness.html': (MIME['.html'], build_harness(spec, job, config)), VIRTUAL + 'runner.mjs': (MIME['.mjs'], RUNNER_JS)}
            page, _ = self._open((100, 100), 1, True, virtual)
            try:
                page.goto(ORIGIN + VIRTUAL + 'harness.html')
                page.wait_for_function('window.__drl && window.__drl.done')
                res = page.evaluate('window.__drl')
            finally:
                page.context.close()
            if not res['ok']:
                raise ComponentError(f'{item_id}: fixtures could not be read: {res["error"]["message"]}')
            result[variant] = res['states']
        return result

    def listing(self, with_states: bool = True) -> list:
        rows = []
        for spec in self.specs.values():
            row = {k: spec[k] for k in ('id', 'name', 'kind', 'fidelity_status', 'size', 'renderable', 'reason', 'background')}
            row['formats'] = (['png'] if spec['kind'] == 'demo-page' else ['png', 'html'] + (['svg'] if spec['svg'] else [])) if spec['renderable'] else []
            row['svg_via_selector'] = spec['renderable'] and spec['kind'] != 'demo-page' and not spec['svg']
            row['variants'] = list(spec['variants']) if spec['variants'] else []
            row['default_state'] = spec['default_state']
            row['fixtures'] = spec['fixtures']
            for key in ('usage', 'schema'):
                row[key] = spec[key] if spec[key] and (self.root / spec[key]).is_file() else None
            row['states'] = None
            if with_states and spec['renderable']:
                try:
                    row['states'] = self.states(spec['id'])
                except RenderError as exc:
                    row['states_error'] = str(exc)
            rows.append(row)
        return rows

    # -- rendering
    def render(self, item_id: str, out=None, *, state=None, input=None, merge=False, variant=None, width=None, height=None,  # noqa: A002
               scale=2.0, pixel_width=None, background=None, transparent=False, padding=0, theme_css=(), reduced_motion=True,
               wait_ms=0, selector=None, split=False, gap=16, columns=None, css='used', interactive=False, fluid=False,
               dump_input=None, input_base_dir=None, options=None):
        """Render one figure. Returns a result dict (a list of them with split=True). See render() below."""
        spec = get_spec(item_id, self.specs)
        if out is None and dump_input is None:
            raise OutputError('nothing to do: give an output file (--out) and/or --dump-input')
        out_path = Path(out) if out is not None else None
        fmt = None
        if out_path is not None:
            fmt = out_path.suffix.lower()
            if fmt not in FORMATS:
                raise OutputError(f'unsupported output type "{out_path.suffix or out_path.name}": use .png, .html or .svg')
        if css not in ('used', 'full'):
            raise InputError(f'css must be "used" or "full", got {css!r}')
        if (interactive or fluid) and fmt != '.html':
            raise OutputError('--interactive and --fluid apply to .html output only')
        if (interactive or fluid) and (selector or split):
            raise InputError('--interactive / --fluid export the whole component: drop --selector and --split')
        if interactive and spec['kind'] == 'demo-page':
            raise OutputError(f'{spec["id"]} is a demo page; open {spec["demo"]} from a local server for its interactive version')
        if state is not None and input is not None and not merge:
            raise InputError('give either a fixture state or an input file; to overlay the input on a state add --merge')
        if merge and input is None:
            raise InputError('--merge needs --input (the JSON that is laid over the base state)')
        theme_css = [theme_css] if isinstance(theme_css, (str, Path)) else list(theme_css or [])
        themes = []
        for path in theme_css:
            if not Path(path).is_file():
                raise InputError(f'theme stylesheet not found: {path}')
            themes.append(Path(path).read_text(encoding='utf-8-sig'))
        if options is not None and not isinstance(options, dict):
            options = read_input(options, input_base_dir)
            if not isinstance(options, dict):
                raise InputError('options must be a JSON object')
        if height is None and (spec.get('kit') or width is None and spec['auto_height']):
            height = 'auto'
        for name, value in (('padding', padding), ('gap', gap)):
            if isinstance(value, bool) or not isinstance(value, (int, float)) or value < 0:
                raise InputError(f'{name} must be a number >= 0, got {value!r}')
        w, h, scale = plan_size(spec['size'], width, height, scale, pixel_width, padding)
        if columns is not None and (isinstance(columns, bool) or not isinstance(columns, int) or columns < 1):
            raise InputError(f'columns must be a whole number >= 1, got {columns!r}')
        job = {
            'state': state, 'merge': merge, 'variant': variant, 'width': w, 'height': h, 'scale': scale, 'padding': padding, 'gap': gap, 'columns': columns,
            'background': check_css_value('background', background) if background is not None else spec['background'], 'transparent': bool(transparent),
            'theme_css': themes, 'reduced_motion': bool(reduced_motion), 'selector': selector, 'dump_input': dump_input is not None or bool(interactive),
            'interactive': bool(interactive), 'fluid': bool(fluid), 'options': options,
            'data_label': 'custom input' + (f' merged over fixture state "{state or "default"}"' if merge else '') if input is not None else f'fixture state "{state or "default"}"',
        }
        if input is not None:
            job['input'] = read_input(input, input_base_dir)
        self.start()
        if spec['kind'] == 'demo-page':
            return self._render_demo_page(spec, job, out_path, fmt)
        return self._render_component(spec, job, out_path, fmt, split=split, css=css, wait_ms=wait_ms, dump_input=dump_input)

    def _component_error(self, spec, job, err, states):
        kind, msg = err['kind'], err['message']
        if kind == 'unknown-state':
            names = [s['name'] for s in states or []]
            asked = (job.get('variant') if spec.get('kit') else None) or job.get('state')
            near = _closest(asked or '', names)
            variant = f' (variant {job["variant"]})' if job.get('variant') and not spec.get('kit') else ''
            return InputError(f'{spec["id"]}{variant} has no fixture state "{asked}".' + (f' Did you mean: {", ".join(near)}?' if near else '')
                              + f' States: {", ".join(names) or "none"}.')
        if kind in ('bad-state', 'bad-input'):
            return InputError(f'{spec["id"]}: {msg}')
        if kind == 'component':
            where = f' (item {err["item"] + 1} of the set)' if err.get('item') is not None else ''
            kit = bool(spec.get('kit'))
            chosen = (job.get('variant') or job.get('state')) if kit else None
            which = f' --state {chosen}' if chosen else f' --variant {job["variant"]}' if job.get('variant') else ''
            hint = f'\n  Start from a working input: --id {spec["id"]}{which} --dump-input base.json' + (f' (fixtures: {spec["fixtures"]})' if spec['fixtures'] else '')
            if kit and not chosen and job.get('input') is not None:
                hint += '\n  Without --variant the first example of the kit draws your input. --variant NAME takes the function of another one; --list names them'
            return ComponentError(f'{spec["id"]} rejected the input{where}: {msg} [{err.get("type", "Error")}]{hint}')
        return ComponentError(f'{spec["id"]} could not be rendered: {msg}')

    def _render_component(self, spec, job, out_path, fmt, *, split, css, wait_ms, dump_input):
        config = runner_config(spec, job)
        virtual = {VIRTUAL + 'harness.html': (MIME['.html'], build_harness(spec, job, config)), VIRTUAL + 'runner.mjs': (MIME['.mjs'], RUNNER_JS)}
        for i, text in enumerate(job['theme_css']):
            virtual[f'{VIRTUAL}theme-{i}.css'] = (MIME['.css'], text)
        view_h = spec['size'][1] if job['height'] == 'auto' else job['height']
        page, log = self._open((job['width'] + 2 * job['padding'], view_h + 2 * job['padding']), job['scale'], job['reduced_motion'], virtual)
        try:
            page.goto(ORIGIN + VIRTUAL + 'harness.html')
            page.wait_for_function('window.__drl && window.__drl.done', timeout=60000)
            res = page.evaluate('(() => { const { input, ...rest } = window.__drl; return rest; })()')
            if not res['ok']:
                raise self._component_error(spec, job, res['error'], res.get('states'))
            warnings = list(res.get('warnings', []))
            if dump_input is not None:
                dump = Path(dump_input)
                dump.parent.mkdir(parents=True, exist_ok=True)
                dump.write_text(json.dumps(page.evaluate('window.__drl.input'), indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
            if out_path is None:
                return {'id': spec['id'], 'state': res['state'], 'dumped_input': str(dump_input), 'items': res['count'], 'warnings': warnings}
            if len(res['empty']) == res['count']:
                raise ComponentError(f'{spec["id"]} rendered nothing for this input (the component returns no markup for it, as the source measure returns BLANK)')
            if res['empty']:
                warnings.append(f'{len(res["empty"])} of {res["count"]} set items rendered nothing: item(s) {", ".join(str(i + 1) for i in res["empty"])}')
            if not job['reduced_motion']:
                page.wait_for_timeout(spec['settle_ms'])
            if wait_ms:
                page.wait_for_timeout(wait_ms)
            page.evaluate(SETTLE_JS)
            if split and not res['isSet']:
                raise InputError('--split needs a set (a fixture state or input that is an array of inputs)')
            targets = [(i + 1, _split_name(out_path, i + 1)) for i in range(res['count']) if i not in res['empty']] if split else [(None, out_path)]
            results = []
            for item, path in targets:
                box = page.evaluate(TARGET_JS, {'selector': job['selector'], 'item': item})
                if box.get('error'):
                    raise InputError(box['error'] + (f'. Try: {", ".join(box["hints"])}' if box.get('hints') else ''))
                if box['width'] < 0.5 or box['height'] < 0.5:
                    raise ComponentError(f'{spec["id"]}: the selected element has no size ({box["width"]:.1f} x {box["height"]:.1f} px)')
                path.parent.mkdir(parents=True, exist_ok=True)
                result = {'id': spec['id'], 'out': str(path), 'format': fmt[1:], 'state': res['state'], 'items': 1 if item else res['count'], '_empty': res['empty'],
                          'css_size': [round(box['width'], 2), round(box['height'], 2)], 'offset': [round(box['x'], 3), round(box['y'], 3)], 'scale': job['scale'],
                          'warnings': list(warnings)}
                if fmt == '.png':
                    self._write_png(page, spec, job, path, result)
                elif fmt == '.html':
                    self._write_html(page, spec, job, path, result, box, css)
                else:
                    self._write_svg(page, spec, job, path, result)
                result.pop('_empty', None)
                result['bytes'] = path.stat().st_size
                results.append(result)
            notes = _log_warnings(log)
            for result in results:
                result['warnings'].extend(notes)
                result['blocked_requests'] = list(log['blocked'])
            return results if split else results[0]
        finally:
            page.context.close()

    def _write_png(self, page, spec, job, path, result):
        page.evaluate(FREEZE_JS, spec['freeze'])
        data = page.locator('[data-drl-target]').screenshot(omit_background=job['transparent'], animations='disabled', type='png')
        src = spec['source']
        credit = f'Adapted from {src["repository"]} @ {src.get("commit", "")[:12]} ({src.get("license", "")}, {src.get("copyright", "")})' if src.get('repository') else 'Original design-reference-library component (MIT)'
        data = png_with_text(data, {'Software': 'design-reference-library scripts/render_component.py',
                                    'Source': f'{LIBRARY_URL} @ {library_commit(self.root)}; item {spec["id"]}', 'Comment': credit})
        path.write_bytes(data)
        result['pixel_size'] = list(png_size(data))

    def _write_html(self, page, spec, job, path, result, box, css_mode):
        interactive = job['interactive']
        if interactive:
            css_mode = 'full'                                   # live markup changes: every rule may be needed
        data = page.evaluate(EXPORT_HTML_JS, {'css': css_mode, 'freeze': spec['freeze'], 'origin': ORIGIN, 'allFonts': interactive})
        result['warnings'].extend(data['warnings'])
        fonts: dict = {}
        blocks = []
        for sheet in data['sheets']:
            blocks.append(f'/* {sheet["label"]} */\n' + embed_urls(sheet['text'], self.root, result['warnings'], fonts))
        cropped = job['selector'] or box['tag'] != 'div' or abs(box['width'] - box['stageWidth']) > 0.01 or abs(box['height'] - box['stageHeight']) > 0.01
        body = data['html']
        extra = ''
        if cropped:
            extra = (f'.drl-crop{{position:relative;overflow:hidden;width:{box["width"]:.2f}px;height:{box["height"]:.2f}px}}'
                     f'.drl-crop>#drl-stage{{position:absolute;left:{-box["x"]:.2f}px;top:{-box["y"]:.2f}px}}')
            body = f'<div class="drl-crop">{body}</div>'
        title = f'{spec["name"]} - {job["data_label"]}'
        scripts = ''
        if interactive:
            modules = module_graph(spec['module'], self.root)
            cfg = runner_config(spec, job)
            boot = {'mount': cfg['mount'], 'lead': cfg['lead'], 'call': cfg['call'], 'options': {**(cfg['options'] or {}), **(cfg['mountOptions'] or {})} or None, 'items': None, 'empty': result.pop('_empty', [])}
            boot.update(page.evaluate('window.__drl.how ?? {}'))
            items = page.evaluate('window.__drl.input')
            boot['items'] = items if isinstance(items, list) and not spec.get('kit') else [items]
            scripts = (f'<script type="application/json" id="drl-data">{json_for_script(boot)}</script>\n'
                       f'<script type="module">{BOOTSTRAP_JS.replace("__ENTRY__", MODULE_PREFIX + spec["module"])}</script>\n')
            note = (f'Interactive export: the static render below is replaced at load time by the live component. Its {len(modules)} ES modules are embedded\n'
                    'as data: URLs behind the import map in <head> (no bundler, no network). Needs a browser with import maps\n'
                    '(Chromium 89+, Firefox 108+, Safari 16.4+); without JavaScript the static render stays.')
            result['modules'] = sorted(modules)
        else:
            note = ('Static export: markup and CSS only, no JavaScript. CSS :hover / :focus effects and <details> work;\n'
                    'anything the component does with JavaScript (navigation, slicers, tooltips, count-up, tap to explain) does not.')
        head = [html_comment('\n'.join(provenance_lines(spec, job, self.root)) + '\n\n' + note + '\n\n' + license_block(spec, self.root))]
        if fonts:
            head.append(html_comment(font_notice(fonts)))
        doc = ('<!DOCTYPE html>\n' + '\n'.join(head) + '\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n'
               f'<meta name="generator" content="design-reference-library render_component.py">\n<title>{_escape(title)}</title>\n'
               + (f'<script type="importmap">{import_map(modules)}</script>\n' if interactive else '')
               + '<style>\n' + '\n'.join(blocks) + '\n</style>\n'
               f'<style>\n{stage_css(job, spec, job["fluid"])}{extra}\n</style>\n</head>\n<body>\n{body}\n{scripts}</body>\n</html>\n')
        path.write_text(doc, encoding='utf-8', newline='\n')
        result['css_rules'] = data['stats']
        result['embedded_fonts'] = sorted(Path(f).name for f in fonts)
        result['interactive'] = interactive

    def _write_svg(self, page, spec, job, path, result):
        data = page.evaluate(EXPORT_SVG_JS, {'origin': ORIGIN})
        if data.get('refused'):
            if data.get('reason'):
                raise OutputError(f'{spec["id"]}: SVG export refused: {data["reason"]}')
            what = []
            if data['textCount']:
                what.append(f'{data["textCount"]} HTML text run(s), e.g. "{data["sampleText"][0]}"')
            if data['svgCount'] != 1:
                what.append(f'{data["svgCount"]} <svg> elements')
            if data['otherMedia']:
                what.append(f'{data["otherMedia"]} raster/canvas element(s)')
            hints = f' Inner SVGs you can select: {", ".join(data["hints"])}.' if data.get('hints') else ''
            raise OutputError(f'{spec["id"]}{" " + job["selector"] if job["selector"] else ""} is HTML, not a single SVG ({"; ".join(what)}). '
                              f'Write .png or .html instead, or crop to one inner <svg> with --selector.{hints}')
        result['warnings'].extend(data['warnings'])
        svg = data['svg']
        result['background'] = None
        if not job['transparent']:
            # Same picture as the PNG: paint the colour that is behind the element in the page, if it is one flat colour.
            # A viewport clip, not a full-page screenshot: resizing the viewport makes some pages redraw their charts.
            clip = page.evaluate("""() => {
                const el = document.querySelector('[data-drl-svg]');
                if (!el) return null;
                const before = [scrollX, scrollY];
                el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
                const r = el.getBoundingClientRect();
                el.style.setProperty('visibility', 'hidden', 'important');
                const x0 = Math.max(0, Math.ceil(r.left)), y0 = Math.max(0, Math.ceil(r.top));
                const x1 = Math.min(innerWidth, Math.floor(r.right)), y1 = Math.min(innerHeight, Math.floor(r.bottom));
                return { x: x0, y: y0, width: x1 - x0, height: y1 - y0, before };
            }""")
            colour, share = (None, 0.0)
            if clip and clip['width'] >= 1 and clip['height'] >= 1:
                shot = page.screenshot(clip={k: clip[k] for k in ('x', 'y', 'width', 'height')}, scale='css', animations='disabled', type='png')
                colour, share = dominant_colour(shot)
            page.evaluate("""(before) => {
                const el = document.querySelector('[data-drl-svg]');
                if (el) el.style.removeProperty('visibility');
                if (before) scrollTo({ left: before[0], top: before[1], behavior: 'instant' });
            }""", clip['before'] if clip else None)
            if colour and share >= 0.98:
                w_, h_ = _num(data['width']), _num(data['height'])
                svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w_}" height="{h_}" viewBox="0 0 {w_} {h_}">'
                       f'<rect width="{w_}" height="{h_}" fill="{colour}"/>{svg}</svg>')
                result['background'] = colour
                if share < 0.999:
                    result['warnings'].append(f'the backdrop is {share:.1%} {colour}; the background rect ignores the rest (use --transparent to leave it out)')
            else:
                result['warnings'].append('the backdrop behind the SVG is not one flat colour (artwork or a gradient): the SVG is written without a background')
        fonts: dict = {}
        if data['fontFaces']:
            style = embed_urls('\n'.join(data['fontFaces']), self.root, result['warnings'], fonts)
            notice = font_notice(fonts)
            meta = f'<metadata>{_escape(notice)}</metadata>' if notice else ''
            svg = re.sub(r'(<svg\b[^>]*>)', lambda m: m.group(1) + meta + f'<style>{style}</style>', svg, count=1)
        doc = ('<?xml version="1.0" encoding="UTF-8"?>\n' + xml_comment('\n'.join(provenance_lines(spec, job, self.root))) + '\n' + svg + '\n')
        path.write_text(doc, encoding='utf-8', newline='\n')
        result['css_size'] = [round(data['width'], 2), round(data['height'], 2)]
        result['svg_kind'] = data['kind']
        result['embedded_fonts'] = sorted(Path(f).name for f in fonts)
        system = [f for f in data['fontFamilies'] if f.lower() not in {Path(x).stem.split('-latin')[0].replace('-', ' ') for x in fonts}]
        if system:
            result['warnings'].append(f'SVG text uses system fonts that are not embedded: {", ".join(system)}')

    def _render_demo_page(self, spec, job, out_path, fmt):
        if out_path is None:
            raise InputError(f'{spec["id"]} is a demo page without a data contract: there is no input to dump')
        if fmt != '.png':
            raise OutputError(f'{spec["id"]} is a demo page ({spec["demo"]}), captured as PNG only; the page itself is already a static HTML file')
        if job.get('state') or job.get('input') is not None or job.get('variant'):
            raise InputError(f'{spec["id"]} is a demo page without a data contract: --state, --variant and --input do not apply')
        view_h = spec['size'][1] if job['height'] == 'auto' else job['height']
        page, log = self._open((job['width'], view_h), job['scale'], job['reduced_motion'], {})
        try:
            page.goto(f'{ORIGIN}/{spec["demo"]}', wait_until='networkidle')
            page.evaluate('document.fonts.ready.then(() => true)')
            if job['theme_css']:
                page.add_style_tag(content='\n'.join(job['theme_css']))
            if not job['reduced_motion']:
                page.wait_for_timeout(spec['settle_ms'])
            page.evaluate(SETTLE_JS)
            selector = job['selector'] or spec['demo_page'].get('selector')
            out_path.parent.mkdir(parents=True, exist_ok=True)
            if selector:
                target = page.locator(selector).first
                if target.count() == 0:
                    raise InputError(f'--selector "{selector}" matches nothing on {spec["demo"]}')
                data = target.screenshot(omit_background=job['transparent'], animations='disabled', type='png')
            else:
                data = page.screenshot(full_page=job['height'] == 'auto', omit_background=job['transparent'], animations='disabled', type='png')
            data = png_with_text(data, {'Software': 'design-reference-library scripts/render_component.py', 'Source': f'{LIBRARY_URL} @ {library_commit(self.root)}; item {spec["id"]}'})
            out_path.write_bytes(data)
            pw, ph = png_size(data)
            return {'id': spec['id'], 'out': str(out_path), 'format': 'png', 'state': None, 'items': 1, 'css_size': [round(pw / job['scale'], 2), round(ph / job['scale'], 2)],
                    'scale': job['scale'], 'pixel_size': [pw, ph], 'bytes': len(data), 'warnings': _log_warnings(log), 'blocked_requests': list(log['blocked'])}
        finally:
            page.context.close()


def _escape(text: str) -> str:
    return str(text).replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')


def _split_name(path: Path, n: int) -> Path:
    return path.with_name(f'{path.stem}-{n}{path.suffix}')


def _log_warnings(log: dict) -> list:
    notes = []
    if log['blocked']:
        shown = ', '.join(u[:90] for u in log['blocked'][:3])
        notes.append(f'{len(log["blocked"])} external request(s) blocked (no network at render time): {shown}')
    if log['missing']:
        notes.append(f'{len(log["missing"])} file(s) not found in the library: {", ".join(log["missing"][:3])}')
    if log['errors']:
        notes.append(f'{len(log["errors"])} browser error(s): {" | ".join(e[:140] for e in log["errors"][:2])}')
    return notes


# ---------------------------------------------------------------------------------------------------------------------
# Public functions
# ---------------------------------------------------------------------------------------------------------------------
def render(item_id: str, out=None, *, session: RenderSession | None = None, root: Path | str = ROOT, **options):
    """Render catalogue item `item_id` to `out` (.png, .html or .svg) and return a result dict.

    Keyword options (all optional):
      state="base"            fixture state; "name[2]" picks one item of a set
      input=<path|dict|list>  your data; with merge=True it is laid over `state` (objects merge, arrays and scalars replace)
      variant="complete"      for ids with several mount functions (see --list)
      width, height           CSS px; default the entry's reference size; one side keeps the aspect ratio; height="auto"
      scale=2.0               device pixel ratio; or pixel_width=1200 for an exact PNG width
      background="#fff", transparent=False, padding=0
      theme_css=[paths]       extra stylesheets after the component's own (design tokens, overrides)
      reduced_motion=True     False captures the end state of the entrance animations; wait_ms adds a delay
      selector="svg"          crop to a sub-element of the rendered component
      split=False             one file per item of a set (name-1.png, ...); gap, columns arrange a set
      css="used"|"full"       HTML: only matching rules, or every rule of the entry's stylesheets
      interactive=False       HTML: embed the ES modules too (import map + data: URLs); the file is live from file://
      fluid=False             HTML: the component follows the window width instead of the rendered width
      dump_input=<path>       write the resolved input JSON (start here to write your own)
      options=<path|dict>     options for the component's function, laid over the default ones ({"theme": "dark"})
      session=RenderSession   reuse one browser for many figures
    Result keys: id, out, format, state, items, css_size, scale, pixel_size (PNG), bytes, warnings, blocked_requests.
    Raises RenderError (InputError, UnknownIdError, ComponentError, OutputError) with a readable message.
    """
    if session is not None:
        return session.render(item_id, out, **options)
    with RenderSession(root) as own:
        return own.render(item_id, out, **options)


BATCH_KEYS = {'id', 'out', 'state', 'input', 'merge', 'variant', 'width', 'height', 'scale', 'pixel_width', 'background', 'transparent', 'padding',
              'theme_css', 'reduced_motion', 'wait_ms', 'selector', 'split', 'gap', 'columns', 'css', 'interactive', 'fluid', 'dump_input', 'options'}


def load_batch(spec_path):
    """Read a batch file: a list of figures, or {"defaults": {...}, "figures": [...]}. Paths are relative to the file."""
    path = Path(spec_path)
    if not path.is_file():
        raise InputError(f'batch file not found: {path}')
    data = parse_json_text(path.read_text(encoding='utf-8-sig'), str(path))
    if isinstance(data, dict):
        defaults, figures = data.get('defaults', {}), data.get('figures')
        extra = set(data) - {'defaults', 'figures', '$comment'}
        if extra:
            raise InputError(f'{path}: unknown top-level key(s) {", ".join(sorted(extra))}; use "defaults" and "figures"')
    else:
        defaults, figures = {}, data
    if not isinstance(figures, list) or not figures:
        raise InputError(f'{path}: expected a non-empty list of figures (or {{"defaults": {{}}, "figures": [...]}})')
    if not isinstance(defaults, dict):
        raise InputError(f'{path}: "defaults" must be an object')
    base = path.parent
    jobs = []
    for n, fig in enumerate(figures, 1):
        if not isinstance(fig, dict):
            raise InputError(f'{path}: figure {n} must be an object')
        job = {**defaults, **fig}
        job.pop('$comment', None)
        unknown = set(job) - BATCH_KEYS
        if unknown:
            near = _closest(sorted(unknown)[0], BATCH_KEYS, 1)
            raise InputError(f'{path}: figure {n} has unknown key "{sorted(unknown)[0]}"' + (f' (did you mean "{near[0]}"?)' if near else '') + f'. Keys: {", ".join(sorted(BATCH_KEYS))}')
        if 'id' not in job or ('out' not in job and 'dump_input' not in job):
            raise InputError(f'{path}: figure {n} needs "id" and "out"')
        for key in ('out', 'dump_input'):
            if job.get(key) is not None:
                job[key] = str((base / job[key]).resolve()) if not Path(job[key]).is_absolute() else job[key]
        if isinstance(job.get('input'), str):
            job['input'] = str(base / job['input']) if not Path(job['input']).is_absolute() else job['input']
        elif job.get('input') is not None:
            job['input_base_dir'] = base
        if isinstance(job.get('options'), str) and not Path(job['options']).is_absolute():
            job['options'] = str(base / job['options'])
        if job.get('theme_css') is not None:
            sheets = [job['theme_css']] if isinstance(job['theme_css'], str) else job['theme_css']
            job['theme_css'] = [str(base / s) if not Path(s).is_absolute() else s for s in sheets]
        jobs.append(job)
    return jobs


def render_batch(spec_path, *, session: RenderSession | None = None, root: Path | str = ROOT, on_result=None):
    """Render every figure of a batch file in one browser session.

    Returns a list with one entry per figure: the render result (a list of results for split sets), or
    {'id', 'out', 'error'} when that figure failed; the other figures are still rendered.
    """
    jobs = load_batch(spec_path)
    own = session is None
    session = session or RenderSession(root)
    results = []
    try:
        session.start()
        for job in jobs:
            options = {k: v for k, v in job.items() if k not in ('id', 'out')}
            try:
                result = session.render(job['id'], job.get('out'), **options)
            except RenderError as exc:
                result = {'id': job['id'], 'out': job.get('out'), 'error': str(exc)}
            except Exception as exc:  # noqa: BLE001 - one broken figure must not stop the batch
                result = {'id': job['id'], 'out': job.get('out'), 'error': f'{type(exc).__name__}: {str(exc).splitlines()[0]}'}
            results.append(result)
            if on_result:
                on_result(result)
    finally:
        if own:
            session.close()
    return results


# ---------------------------------------------------------------------------------------------------------------------
# Command line
# ---------------------------------------------------------------------------------------------------------------------
def format_listing(rows: list) -> str:
    lines = []
    for row in rows:
        size = f'{row["size"][0]}x{row["size"][1]}' if row['size'] else '-'
        if not row['renderable']:
            lines.append(f'{row["id"]:26s} {row["kind"]:13s} {size:10s} not renderable: {row["reason"]}')
            continue
        formats = ' '.join(row['formats']) + (' (svg via --selector)' if row['svg_via_selector'] else '')
        lines.append(f'{row["id"]:26s} {row["kind"]:13s} {size:10s} {formats}')
        if row['kind'] == 'demo-page':
            lines.append(f'{"":26s}   demo page without a data contract (no --state / --input)')
        elif row.get('states_error'):
            lines.append(f'{"":26s}   states: {row["states_error"]}')
        elif row['states'] is not None:
            for variant, states in row['states'].items():
                default = row['default_state'] or (states[0]['name'] if states else None)
                names = ', '.join(s['name'] + ('*' if s['name'] == default else '') + (f'[{s["items"]}]' if s['items'] is not None else '') for s in states)
                lines.append(f'{"":26s}   {"variant " + variant + ": " if variant else "states: "}{names}')
        docs = [row[k] for k in ('usage', 'schema') if row.get(k)]
        if docs:
            lines.append(f'{"":26s}   input contract: {", ".join(docs)}')
    lines.append('')
    lines.append('* default state; [n] = a set of n inputs (rendered side by side; --split writes one file each; name[0] picks one).')
    return '\n'.join(lines)


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog='render_component.py', formatter_class=argparse.RawDescriptionHelpFormatter,
                                description='Render a catalogued design-reference component to PNG, self-contained HTML or SVG.',
                                epilog='Examples and recipes: docs/RENDERING_FIGURES.md')
    p.add_argument('--list', action='store_true', help='list ids, kind, reference size, formats and fixture states')
    p.add_argument('--json', action='store_true', help='print the result (or the list) as JSON')
    p.add_argument('--no-states', action='store_true', help='with --list: do not start the browser to read fixture states')
    p.add_argument('--id', help='catalogue id (see --list)')
    p.add_argument('--state', help='fixture state to render (default: the first one); name[2] picks one item of a set')
    p.add_argument('--variant', help='for ids with several mount functions, e.g. city-notifications-panel: insights | complete | page2; for a kit the example whose function draws your --input')
    p.add_argument('--options', metavar='FILE', help='JSON file with options for the function, laid over the default ones, e.g. {"theme": "dark"}')
    p.add_argument('--input', help='JSON file with your data ("-" reads stdin)')
    p.add_argument('--merge', action='store_true', help='lay --input over the base state (--state or the default) instead of replacing it')
    p.add_argument('--dump-input', metavar='FILE', help='write the resolved input JSON to FILE (a starting point for your own data)')
    p.add_argument('--out', help='output file: .png, .html or .svg')
    p.add_argument('--width', type=float, help='CSS px (default: the reference width; with only one side given the aspect ratio is kept)')
    p.add_argument('--height', help='CSS px, or "auto" for the content height')
    p.add_argument('--scale', type=float, default=2.0, help='device pixel ratio of the PNG (default 2)')
    p.add_argument('--pixel-width', type=float, help='exact PNG width in pixels (sets --scale)')
    p.add_argument('--background', help='CSS colour behind the component (default: the colour it was designed on)')
    p.add_argument('--transparent', action='store_true', help='no background (PNG with alpha)')
    p.add_argument('--padding', type=float, default=0, help='space around the component in CSS px (default 0)')
    p.add_argument('--theme-css', action='append', default=[], metavar='FILE', help='extra stylesheet loaded after the component CSS (repeatable)')
    p.add_argument('--reduced-motion', action=argparse.BooleanOptionalAction, default=True,
                   help='render with prefers-reduced-motion (default); --no-reduced-motion plays the entrance animations and captures their end state')
    p.add_argument('--wait-ms', type=int, default=0, help='extra wait before capture')
    p.add_argument('--selector', help='crop to a sub-element of the rendered component (CSS selector)')
    p.add_argument('--split', action='store_true', help='sets: one file per item (name-1.png, name-2.png, ...)')
    p.add_argument('--gap', type=float, default=16, help='sets: gap between items in CSS px (default 16)')
    p.add_argument('--columns', type=int, help='sets: items per row (default: one row)')
    p.add_argument('--css', choices=('used', 'full'), default='used', help='HTML: keep only the rules that match the markup (default) or all rules')
    p.add_argument('--interactive', action='store_true',
                   help='HTML: also embed the component\'s ES modules (import map + data: URLs) so the file is live when opened; no bundler, no network')
    p.add_argument('--fluid', action='store_true', help='HTML: let the component follow the window width instead of the rendered width')
    p.add_argument('--batch', metavar='SPEC', help='render every figure of a batch file in one browser session')
    p.add_argument('--quiet', action='store_true', help='print errors only')
    return p


def _print_result(result, quiet):
    if quiet:
        return
    for r in result if isinstance(result, list) else [result]:
        if r.get('error'):
            print(f'FAILED {r["id"]} -> {r.get("out")}: {r["error"]}', file=sys.stderr)
            continue
        if r.get('out') is None:
            print(f'wrote {r["dumped_input"]} (input of {r["id"]}, state {r["state"]})')
            continue
        size = f'{r["pixel_size"][0]}x{r["pixel_size"][1]} px, ' if r.get('pixel_size') else ''
        print(f'wrote {r["out"]}  {size}{r["css_size"][0]:g}x{r["css_size"][1]:g} CSS px @{r["scale"]:g}x, {r["bytes"] / 1024:.1f} KB')
        for w in r.get('warnings', []):
            print(f'  note: {w}', file=sys.stderr)


def main(argv=None) -> int:
    args = build_parser().parse_args(argv)
    try:
        if args.list:
            session = RenderSession()
            try:
                rows = session.listing(with_states=not args.no_states)
            finally:
                session.close()
            print(json.dumps(rows, indent=2) if args.json else format_listing(rows))
            return 0
        if args.batch:
            results = render_batch(args.batch, on_result=None if args.json else lambda r: _print_result(r, args.quiet))
            if args.json:
                print(json.dumps(results, indent=2))
            failed = [r for r in results if isinstance(r, dict) and r.get('error')]
            if not args.quiet and not args.json:
                print(f'{len(results) - len(failed)} of {len(results)} figures rendered' + (f', {len(failed)} failed' if failed else ''))
            return 1 if failed else 0
        if not args.id:
            raise InputError('give --id (see --list), --batch SPEC or --list')
        height = args.height
        if height is not None and height != 'auto':
            try:
                height = float(height)
            except ValueError:
                raise InputError(f'--height must be a number of CSS px or "auto", got {height!r}') from None
        result = render(args.id, args.out, state=args.state, input=args.input, merge=args.merge, variant=args.variant, width=args.width, height=height,
                        scale=args.scale, pixel_width=args.pixel_width, background=args.background, transparent=args.transparent, padding=args.padding,
                        theme_css=args.theme_css, reduced_motion=args.reduced_motion, wait_ms=args.wait_ms, selector=args.selector, split=args.split,
                        gap=args.gap, columns=args.columns, css=args.css, interactive=args.interactive, fluid=args.fluid, dump_input=args.dump_input, options=args.options)
        if args.json:
            print(json.dumps(result, indent=2))
        else:
            _print_result(result, args.quiet)
        return 0
    except RenderError as exc:
        print(f'error: {exc}', file=sys.stderr)
        return exc.exit_code


if __name__ == '__main__':
    sys.exit(main())
