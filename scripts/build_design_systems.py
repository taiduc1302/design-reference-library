#!/usr/bin/env python3
"""VF-07: build source-derived design systems from pinned upstream clones.

Reads (never executes) three pinned upstream checkouts and writes:

* catalog/visual-fidelity/design-systems.json - every token with its value, status
  (source / derived / engine / choice), and source locations (path + line, or a
  JSON pointer for single-line JSON files) with usage counts;
* components/fidelity/design-systems/{city,peaches,pbi-theme}.css - CSS custom
  properties with semantic names (prefixes --city-, --peach-, --pbi-);
* components/fidelity/design-systems/tokens.mjs - the same data as an ES module
  for the specimen page and the Node tests.

Usage
    python -I scripts/build_design_systems.py \
        --pbi-theme PATH/pbi-theme --peaches PATH/the-world-of-peaches \
        --city PATH/city-sustainability-scorecard [--check]

Each clone must be at the pin in catalog/upstreams.json with a clean tree.
--check rebuilds in memory and fails if a committed output differs.
Standard library only.
"""
from __future__ import annotations

import argparse
import json
import math
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_JSON = ROOT / 'catalog' / 'visual-fidelity' / 'design-systems.json'
OUT_DIR = ROOT / 'components' / 'fidelity' / 'design-systems'
CHECKED_ON = '2026-12-09'

REPOS = {
    'pbi-theme': ('gusbavia/pbi-theme', '3f3d2ac7fc4761defffbc7f09a9c0c6c096d074e'),
    'peaches': ('gusbavia/the-world-of-peaches', '0692068e53acf75550c0290824f0fc0aa6090a8a'),
    'city': ('gusbavia/city-sustainability-scorecard', '87020be37c73b8b5e34c91407919987e55e75780'),
}


# ----------------------------------------------------------------- clone checks
def verify_clone(path: Path, key: str) -> None:
    repo, pin = REPOS[key]
    upstreams = json.loads((ROOT / 'catalog' / 'upstreams.json').read_text(encoding='utf-8'))
    pinned = {f['upstream']: f['upstream_sha'] for f in upstreams['forks']}
    if pinned.get(repo) != pin:
        sys.exit(f'{repo}: pin in catalog/upstreams.json ({pinned.get(repo)}) != script pin {pin}')
    head = subprocess.run(['git', '-C', str(path), 'rev-parse', 'HEAD'], capture_output=True, text=True, check=True).stdout.strip()
    if head != pin:
        sys.exit(f'{repo}: HEAD {head} != pin {pin}')
    dirty = subprocess.run(['git', '-C', str(path), 'status', '--porcelain'], capture_output=True, text=True, check=True).stdout.strip()
    if dirty:
        sys.exit(f'{repo}: working tree is not clean')


# ----------------------------------------------------------------- colour maths
def norm_hex(value: str) -> str:
    v = value.strip().lstrip('#')
    if len(v) == 3:
        v = ''.join(c * 2 for c in v)
    if not re.fullmatch(r'[0-9A-Fa-f]{6}', v):
        raise ValueError(f'not a hex colour: {value}')
    return '#' + v.upper()


def hex_to_rgb(h: str):
    h = norm_hex(h)
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def round_half_up(x: float) -> int:
    return int(math.floor(x + 0.5))


def rgb_to_hex(rgb, lower=False) -> str:
    s = '#' + ''.join(f'{max(0, min(255, round_half_up(c))):02X}' for c in rgb)
    return s.lower() if lower else s


def hex_to_hsl(h: str):
    """CSS Color 4 HSL. Returns (H 0-360, S 0-100, L 0-100) as floats; H = 0 for greys."""
    r, g, b = (c / 255 for c in hex_to_rgb(h))
    mx, mn = max(r, g, b), min(r, g, b)
    light = (mx + mn) / 2
    d = mx - mn
    if d == 0:
        return 0.0, 0.0, light * 100
    sat = d / (1 - abs(2 * light - 1))
    if mx == r:
        hue = ((g - b) / d) % 6
    elif mx == g:
        hue = (b - r) / d + 2
    else:
        hue = (r - g) / d + 4
    return (hue * 60) % 360, sat * 100, light * 100


def hsl_to_hex(hue: float, sat: float, light: float) -> str:
    """CSS Color 4 hsl() -> #rrggbb (lower case, as in the pbi-theme docs). S and L are clamped to 0-100."""
    hue = hue % 360
    s = min(100.0, max(0.0, sat)) / 100
    l_ = min(100.0, max(0.0, light)) / 100
    a = s * min(l_, 1 - l_)

    def f(n):
        k = (n + hue / 30) % 12
        return l_ - a * max(-1, min(k - 3, 9 - k, 1))
    return rgb_to_hex((f(0) * 255, f(8) * 255, f(4) * 255), lower=True)


def rel_luminance(h: str) -> float:
    def lin(c):
        c /= 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = (lin(c) for c in hex_to_rgb(h))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(a: str, b: str) -> float:
    la, lb = rel_luminance(a), rel_luminance(b)
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


def ratio(a: str, b: str) -> float:
    return math.floor(contrast(a, b) * 100) / 100  # truncate: never round a failure up to a pass


def adjust_for_contrast(color: str, backgrounds, target: float, darker: bool):
    """pbi-theme references/accessibility.md L245: change lightness only (hue kept) until the ratio passes."""
    hue, sat, light = hex_to_hsl(color)
    c = color
    step = -0.5 if darker else 0.5
    while min(contrast(c, bg) for bg in backgrounds) < target:
        light += step
        if light < 0 or light > 100:
            return None
        c = hsl_to_hex(hue, sat, light)
    return c


# ----------------------------------------------------------------- source scanning
class Area:
    """A set of upstream files; finds literal colours/patterns with line numbers."""

    def __init__(self, repo_key: str, root: Path, patterns):
        self.repo_key = repo_key
        self.root = root
        self.files = []
        for pat in patterns:
            for p in sorted(root.glob(pat)):
                if p.is_file():
                    self.files.append((p.relative_to(root).as_posix(), p.read_text(encoding='utf-8', errors='replace')))

    def find_regex(self, regex: str, flags=re.I, max_locations=6):
        rx = re.compile(regex, flags)
        count, files, locs = 0, set(), []
        for rel, text in self.files:
            for m in rx.finditer(text):
                count += 1
                files.add(rel)
                if len(locs) < max_locations:
                    locs.append({'path': rel, 'line': text.count('\n', 0, m.start()) + 1})
        return {'count': count, 'files': len(files), 'locations': locs}

    def find_hex(self, hex_value: str, shorthand=True, keyword=None):
        h = norm_hex(hex_value)[1:]
        alts = [h]
        if shorthand and h[0] == h[1] and h[2] == h[3] and h[4] == h[5]:
            alts.append(h[0] + h[2] + h[4])
        rx = '#(?:' + '|'.join(alts) + r')(?![0-9A-Fa-f])'
        if keyword:
            rx = rf'(?:{rx}|(?<![\w-]){keyword}(?![\w-]))'
        return self.find_regex(rx)


def merge_usage(*usages):
    out = {'count': 0, 'files': 0, 'locations': []}
    for u in usages:
        out['count'] += u['count']
        out['files'] += u['files']
        out['locations'] += u['locations']
    out['locations'] = out['locations'][:8]
    return out


def json_pointers(obj, target: str, pointer='', limit=6, out=None):
    """JSON pointers of string values equal (case-insensitive) to target."""
    out = [] if out is None else out
    if len(out) >= limit:
        return out
    if isinstance(obj, dict):
        for k, v in obj.items():
            json_pointers(v, target, f"{pointer}/{str(k).replace('~', '~0').replace('/', '~1')}", limit, out)
    elif isinstance(obj, list):
        for i, v in enumerate(obj):
            json_pointers(v, target, f'{pointer}/{i}', limit, out)
    elif isinstance(obj, str) and obj.lower() == target.lower():
        out.append(pointer)
    return out


def json_value(obj, pointer: str):
    for part in pointer.split('/')[1:]:
        part = part.replace('~1', '/').replace('~0', '~')
        obj = obj[int(part)] if isinstance(obj, list) else obj[part]
    return obj


def token(group, name, value, status, role, sources, usage=None, css=None, note=None):
    t = {'group': group, 'name': name, 'value': value, 'status': status, 'role': role, 'sources': sources}
    if usage is not None:
        t['usage'] = usage
    if css:
        t['css'] = css
    if note:
        t['note'] = note
    return t


def require(usage, what):
    if usage['count'] < 1:
        sys.exit(f'source check failed: {what} not found')
    return usage


# ================================================================= City
CITY_COLOURS = [
    # group, name, hex, role, areas to count in, note
    ('surface', 'canvas', '#F7F7F9', 'Page canvas behind the cards (content area of every page background)', ('svg',), 'Fill of the content-area <path> in each Page_*.svg; equals the pixel colour sampled from docs/screenshots/executive-summary.png'),
    ('surface', 'frame', '#EFEDED', 'Outer frame of the 1280x720 page (rounded corners, radius 32)', ('svg',), None),
    ('surface', 'surface', '#FFFFFF', 'Cards, header pill, tooltip background', ('svg', 'dax', 'config'), 'Counted as #FFF/#FFFFFF and the keyword white'),
    ('surface', 'surface-tint', '#F7F7F9', 'Table/column formatting background inside visuals', ('config',), 'Same value as canvas, used as columnFormatting.backColor'),
    ('border', 'border-card', '#F5F5F5', 'Card outline (2 px) on the page backgrounds', ('svg', 'dax'), None),
    ('border', 'divider', '#F0F0F0', 'Rule between the KPI value and the benchmark rows inside cards', ('dax',), None),
    ('border', 'border', '#E4E4E7', 'Visual border colour in the report (vcObjects.border)', ('config',), 'Report border colour; most visuals keep border.show = false'),
    ('border', 'separator', '#CBD5E1', 'Bullet separators in page headers', ('dax',), None),
    ('text', 'heading', '#0A1628', 'Page title in the HTML header (22 px / 600)', ('dax',), 'Same navy as the dark panels (nav-bg)'),
    ('text', 'text-primary', '#1A1A1A', 'KPI values (25 px / 700)', ('dax',), None),
    ('text', 'text-strong', '#333333', 'Benchmark values inside cards (13 px / 600)', ('dax',), None),
    ('text', 'text-secondary', '#666666', 'Card labels; neutral trend colour', ('dax',), None),
    ('text', 'text-context', '#64748B', 'Header context line (City / Metric / Year labels)', ('dax',), None),
    ('text', 'text-muted', '#999999', 'Uppercase captions, icon strokes', ('dax',), None),
    ('accent', 'accent', '#0066CC', 'Brand blue: icons, selected bar, positive gap, tooltip overlay', ('dax',), None),
    ('accent', 'accent-strong', '#1565C0', 'Text on the top-3 positive pill', ('dax',), None),
    ('accent', 'accent-soft', '#E3F2FD', 'Top-3 positive pill background', ('dax',), None),
    ('status', 'positive', '#4A9B9B', 'Trend "improving" (Page-2 colour measures); tutorial accent', ('dax', 'config'), None),
    ('status', 'positive-strong', '#357B7B', 'Outline of the teal step markers', ('config',), None),
    ('status', 'negative', '#C75B5B', 'Trend "declining"; negative gap', ('dax',), None),
    ('status', 'negative-strong', '#C62828', 'Text on the top-3 negative pill; below-benchmark headers', ('dax',), None),
    ('status', 'negative-soft', '#FFEBEE', 'Top-3 negative pill background', ('dax',), None),
    ('status', 'warning', '#E67E22', 'Warning text in tutorial summaries (light surface)', ('dax',), 'Rare: 3 uses'),
    ('chart', 'chart-inactive', '#E0E0E0', 'Bars of non-selected cities (Bar-Chart-Color measures)', ('dax',), None),
    ('chart', 'chart-line', '#1874CA', 'Selected-city line in the trend chart', ('config',), None),
    ('chart', 'chart-benchmark', '#B0BEC5', 'Benchmark series in the trend chart', ('config',), None),
    ('chart', 'gridline', '#C8C6C4', 'Value-axis gridlines', ('config',), None),
    ('chart', 'axis-label', '#B3B3B3', 'Value-axis labels', ('config',), None),
    ('nav', 'nav-bg', '#0A1628', 'Dark panels: tutorial, filter and notification panels (gradient start)', ('dax',), 'The real sidebar is a black rect plus a photo at 77 % opacity (Page_*.svg); the photo is not vendored, so the panel navy stands in'),
    ('nav', 'nav-bg-raised', '#1A2942', 'Dark panel gradient end / raised surface', ('dax',), None),
    ('nav', 'nav-bg-deep', '#0F1C2E', 'Notification panel gradient start', ('dax',), None),
    ('nav', 'nav-backdrop', '#002F49', 'Full-page "Background Filter" shape behind open panels (53 % transparency)', ('config',), None),
    ('nav', 'nav-text', '#FFFFFF', 'Text on dark panels', ('dax',), None),
    ('nav', 'nav-text-secondary', '#B8C5D6', 'Body text on dark panels', ('dax',), None),
    ('nav', 'nav-text-muted', '#8A9AB0', 'Captions on dark panels', ('dax',), None),
    ('nav', 'nav-text-label', '#7D92A8', 'Small uppercase labels on dark peak cards', ('dax',), None),
    ('nav', 'nav-divider', '#3B4A61', 'Divider under "Choose a Page" in the page navigator', ('config',), None),
    ('nav', 'nav-accent', '#66B2FF', 'Positive/accent figures on dark panels', ('dax',), None),
    ('nav', 'nav-negative', '#FF6B6B', 'Negative figures on dark panels', ('dax',), None),
    ('nav', 'nav-warning', '#FFB74D', 'Warning figures on dark panels', ('dax',), None),
]

CITY_RADII = [
    ('radius-card', '15px', r'<rect[^>]*\brx="15"', 'svg', 'Card rectangles in the page backgrounds'),
    ('radius-page', '32px', r'\brx="32"', 'svg', 'Page frame and content area corners'),
    ('radius-pill', '32.5px', r'\brx="32\.5"', 'svg', 'Page header pill'),
    ('radius-inner', '10px', r'border-radius\s*:\s*10px', 'dax', 'HTML card container (Page-1 cards)'),
    ('radius-md', '8px', r'border-radius\s*:\s*8px', 'dax', None),
    ('radius-sm', '6px', r'border-radius\s*:\s*6px', 'dax', None),
    ('radius-xs', '4px', r'border-radius\s*:\s*4px', 'dax', None),
    ('radius-hairline', '2px', r'border-radius\s*:\s*2px', 'dax', 'Most frequent radius (bars, pills inside dark panels)'),
]
CITY_TYPE = ['8', '9', '10', '11', '12', '13', '17', '22', '25', '42']
CITY_TYPE_NAMES = ['2xs', 'xs', 'sm', 'base', 'md', 'lg', 'xl', '2xl', '3xl', 'display']


def build_city(root: Path):
    areas = {
        'dax': Area('city', root, ['dax/**/*.dax']),
        'config': Area('city', root, ['src/Report/sections/*/visualContainers/*/config.json']),
        'svg': Area('city', root, ['src/StaticResources/RegisteredResources/Page_*.svg']),
    }
    tokens = []
    for group, name, hx, role, where, note in CITY_COLOURS:
        usages = []
        for a in where:
            kw = 'white' if hx == '#FFFFFF' else None
            u = areas[a].find_hex(hx, keyword=kw)
            usages.append(u)
        usage = require(merge_usage(*usages), f'city {name} {hx}')
        usage['by_area'] = {a: {'count': u['count'], 'files': u['files']} for a, u in zip(where, usages)}
        tokens.append(token(group, name, hx, 'derived', role, [{'repo': 'city', **loc} for loc in usage['locations']], usage,
                            css=f'--city-{name}', note=note))
    for name, value, rx, area, note in CITY_RADII:
        u = require(areas[area].find_regex(rx), f'city {name}')
        tokens.append(token('radius', name, value, 'derived', note or f'border-radius {value} in {area}', [{'repo': 'city', **loc} for loc in u['locations']], u, css=f'--city-{name}'))
    shadow = require(areas['dax'].find_regex(r'box-shadow\s*:\s*0 6px 24px rgba\(0,\s*0,\s*0,\s*0\.3\)'), 'city shadow')
    tokens.append(token('shadow', 'shadow-panel', '0 6px 24px rgba(0, 0, 0, 0.3)', 'derived', 'Dark slide-in panels', [{'repo': 'city', **l} for l in shadow['locations']], shadow, css='--city-shadow-panel'))
    shadow2 = require(areas['dax'].find_regex(r'box-shadow\s*:\s*0 2px 4px rgba\(0,\s*102,\s*204,\s*0\.3\)'), 'city shadow accent')
    tokens.append(token('shadow', 'shadow-accent', '0 2px 4px rgba(0, 102, 204, 0.3)', 'derived', 'Selected accent chips', [{'repo': 'city', **l} for l in shadow2['locations']], shadow2, css='--city-shadow-accent'))
    seg = require(areas['dax'].find_regex(r"font-family\s*:\s*'?Segoe UI'?\s*,"), 'Segoe UI')
    sysui = require(areas['dax'].find_regex(r'font-family\s*:\s*system-ui'), 'system-ui')
    tokens.append(token('font', 'font', "'Segoe UI', system-ui, sans-serif", 'derived', 'All HTML measures (Segoe UI first in 35 declarations, system-ui first in 23)',
                        [{'repo': 'city', **l} for l in seg['locations'][:3] + sysui['locations'][:2]], merge_usage(seg, sysui), css='--city-font',
                        note='Segoe UI is a Windows system font (not vendored); other platforms fall back to system-ui'))
    for size, step in zip(CITY_TYPE, CITY_TYPE_NAMES):
        u = require(areas['dax'].find_regex(rf'font-size\s*:\s*{size}px'), f'city font-size {size}')
        tokens.append(token('type', f'text-{step}', f'{size}px', 'derived', f'font-size {size}px', [{'repo': 'city', **l} for l in u['locations'][:3]], u, css=f'--city-text-{step}'))
    # chart palette: the report has no categorical palette; series use highlight-vs-grey
    chart = [('chart-1', 'accent'), ('chart-2', 'positive'), ('chart-3', 'negative'), ('chart-4', 'warning'), ('chart-5', 'chart-benchmark'), ('chart-6', 'chart-inactive')]
    by_name = {t['name']: t for t in tokens}
    for cname, ref in chart:
        tokens.append(token('chart', cname, by_name[ref]['value'], 'choice', f'Chart series {cname[-1]} = {ref}', by_name[ref]['sources'][:2],
                            css=f'--city-{cname}', note=f'Alias of --city-{ref}: the report colours series by highlight (selected vs others), not by a categorical palette'))
    # focus: no focus style exists in the source (Power BI handles focus)
    tokens.append(token('focus', 'focus', '#0066CC', 'choice', 'Focus ring on light content', by_name['accent']['sources'][:1], css='--city-focus',
                        note='No focus style in the source; accent reused (contrast checked below)'))
    tokens.append(token('focus', 'nav-focus', '#66B2FF', 'choice', 'Focus ring on dark navigation', by_name['nav-accent']['sources'][:1], css='--city-nav-focus',
                        note='No focus style in the source; nav-accent reused'))
    return tokens


CITY_PAIRS = [
    # fg, bg, kind (text|large|graphic), context
    ('heading', 'canvas', 'large'), ('heading', 'surface', 'large'),
    ('text-primary', 'surface', 'text'), ('text-strong', 'surface', 'text'),
    ('text-secondary', 'surface', 'text'), ('text-secondary', 'canvas', 'text'),
    ('text-context', 'surface', 'text'), ('text-muted', 'surface', 'text'), ('text-muted', 'canvas', 'text'),
    ('accent', 'surface', 'text'), ('accent-strong', 'accent-soft', 'text'),
    ('positive', 'surface', 'text'), ('negative', 'surface', 'text'), ('negative-strong', 'negative-soft', 'text'),
    ('warning', 'surface', 'text'), ('border-card', 'surface', 'graphic'), ('border-card', 'canvas', 'graphic'), ('divider', 'surface', 'graphic'),
    ('chart-1', 'surface', 'graphic'), ('chart-2', 'surface', 'graphic'), ('chart-3', 'surface', 'graphic'), ('chart-4', 'surface', 'graphic'),
    ('chart-5', 'surface', 'graphic'), ('chart-6', 'surface', 'graphic'), ('chart-line', 'surface', 'graphic'), ('gridline', 'surface', 'graphic'),
    ('focus', 'canvas', 'graphic'), ('focus', 'surface', 'graphic'),
    ('nav-text', 'nav-bg', 'text'), ('nav-text-secondary', 'nav-bg', 'text'), ('nav-text-muted', 'nav-bg', 'text'), ('nav-text-label', 'nav-bg', 'text'),
    ('nav-text-secondary', 'nav-bg-raised', 'text'), ('nav-accent', 'nav-bg', 'text'), ('nav-negative', 'nav-bg', 'text'), ('nav-warning', 'nav-bg', 'text'),
    ('nav-divider', 'nav-bg', 'graphic'), ('nav-focus', 'nav-bg', 'graphic'),
]

THRESHOLDS = {'text': 4.5, 'large': 3.0, 'graphic': 3.0}


def contrast_table(tokens, pairs, mode=None):
    vals = {t['name']: t['value'] for t in tokens if isinstance(t['value'], str) and t['value'].startswith('#')}
    rows = []
    for fg, bg, kind in pairs:
        r = ratio(vals[fg], vals[bg])
        row = {'fg': fg, 'bg': bg, 'fg_value': vals[fg], 'bg_value': vals[bg], 'kind': kind, 'ratio': r,
               'threshold': THRESHOLDS[kind], 'pass': r >= THRESHOLDS[kind]}
        if mode:
            row['mode'] = mode
        rows.append(row)
    return rows


def accessible_overrides(tokens, rows, prefix):
    """Opt-in AA variant: for each failing text/graphic foreground, darken (or lighten on dark bg) keeping hue."""
    vals = {t['name']: t['value'] for t in tokens if isinstance(t['value'], str) and t['value'].startswith('#')}
    need = {}
    for r in rows:
        if not r['pass']:
            need.setdefault(r['fg'], []).append(r)
    out = []
    for fg, failing in need.items():
        if fg.endswith('focus') or fg in ('border-card', 'divider', 'gridline', 'chart-6', 'nav-divider', 'border', 'chart-inactive'):
            continue  # decorative lines / inactive series: reported, not "fixed"
        bgs = sorted({r['bg_value'] for r in failing} | {vals[r['bg']] for r in rows if r['fg'] == fg})
        target = max(r['threshold'] for r in failing)
        dark_bg = all(rel_luminance(b) < 0.2 for b in bgs)
        new = adjust_for_contrast(vals[fg], bgs, target, darker=not dark_bg)
        if new:
            out.append({'name': fg, 'css': f'--{prefix}-{fg}', 'author_value': vals[fg], 'accessible_value': new.upper(),
                        'target': target, 'against': bgs, 'ratio_after': ratio(new, min(bgs, key=lambda b: contrast(new, b)))})
    return out


# ================================================================= CSS output
HEADER = """/*
 * {title}
 * GENERATED by scripts/build_design_systems.py from {repo}@{commit} - do not edit by hand.
 * Upstream licence: MIT, Copyright (c) 2026 Gus Bavia. Provenance per token:
 * catalog/visual-fidelity/design-systems.json; notes: components/fidelity/design-systems/SOURCE.md
 */
"""


def css_block(selector, decls, indent='  '):
    lines = [f'{selector} {{']
    for name, value, comment in decls:
        lines.append(f'{indent}{name}: {value};' + (f' /* {comment} */' if comment else ''))
    lines.append('}')
    return '\n'.join(lines)


def city_css(system):
    decls = [(t['css'], t['value'], t['status'] if t['status'] != 'derived' else None) for t in system['tokens']]
    body = css_block(':root', decls)
    acc = system['accessible_variant']
    acc_css = ''
    if acc:
        acc_css = ('\n\n/* OPT-IN accessible variant - NOT author colours. Apply class="city-contrast-aa" (or the attribute\n'
                   ' * data-city-contrast="aa") on a container to darken/lighten only the foregrounds that fail WCAG AA. */\n')
        acc_css += css_block('.city-contrast-aa, [data-city-contrast="aa"]',
                             [(a['css'], a['accessible_value'], f"author {a['author_value']}") for a in acc])
    return HEADER.format(title='City Sustainability Scorecard - derived tokens (light content + dark navigation)',
                         repo=REPOS['city'][0], commit=REPOS['city'][1]) + body + acc_css + '\n'


# ================================================================= main
def build(args):
    systems = {}
    city_tokens = build_city(args.city)
    rows = contrast_table(city_tokens, CITY_PAIRS)
    systems['city'] = {
        'title': 'City Sustainability Scorecard',
        'repository': REPOS['city'][0], 'url': f'https://github.com/{REPOS["city"][0]}', 'commit': REPOS['city'][1], 'license': 'MIT',
        'kind': 'derived', 'css_file': 'components/fidelity/design-systems/city.css', 'css_prefix': '--city-', 'modes': ['light-content', 'dark-navigation'],
        'derivation': 'No author theme file (SharedResources/BaseThemes/CY25SU11.json is Microsoft\'s base theme and is not used). Values are literal colours from '
                      'dax/** HTML measures, src/Report/sections/*/visualContainers/*/config.json formatting and the author page backgrounds '
                      'src/StaticResources/RegisteredResources/Page_*.svg. Role names are an editorial assignment from where each value is used; '
                      'usage counts are computed by this script.',
        'tokens': city_tokens, 'contrast': rows, 'accessible_variant': accessible_overrides(city_tokens, rows, 'city'),
    }
    files = {'components/fidelity/design-systems/city.css': city_css(systems['city'])}
    data = {'schema_version': 1, 'generator': 'scripts/build_design_systems.py', 'checked_on': CHECKED_ON,
            'policy': 'Author values are kept exactly. Contrast failures are reported, never silently fixed; opt-in accessible variants are labelled.',
            'systems': systems}
    return data, files


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--pbi-theme', type=Path)
    ap.add_argument('--peaches', type=Path)
    ap.add_argument('--city', type=Path, required=True)
    ap.add_argument('--check', action='store_true')
    args = ap.parse_args()
    for key in ('pbi_theme', 'peaches', 'city'):
        p = getattr(args, key)
        if p is not None:
            p = p.resolve()
            setattr(args, key, p)
            verify_clone(p, key.replace('_', '-'))
    data, files = build(args)
    files['catalog/visual-fidelity/design-systems.json'] = json.dumps(data, indent=2, ensure_ascii=False) + '\n'
    files['components/fidelity/design-systems/tokens.mjs'] = (
        '// GENERATED by scripts/build_design_systems.py - do not edit. Same data as catalog/visual-fidelity/design-systems.json.\n'
        'export const DESIGN_SYSTEMS = ' + json.dumps(data, indent=1, ensure_ascii=False) + ';\nexport default DESIGN_SYSTEMS;\n')
    stale = []
    for rel, text in files.items():
        path = ROOT / rel
        if args.check:
            if not path.is_file() or path.read_text(encoding='utf-8') != text:
                stale.append(rel)
        else:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(text, encoding='utf-8', newline='\n')
            print(f'wrote {rel}')
    if stale:
        sys.exit('out of date: ' + ', '.join(stale))
    if args.check:
        print('all outputs up to date')


if __name__ == '__main__':
    main()
