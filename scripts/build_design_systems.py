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

    def find_regex(self, regex: str, flags=re.I, max_locations=4):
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
    out['locations'] = out['locations'][:4]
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
    tokens.append(token('font', 'font', "'Segoe UI', system-ui, sans-serif", 'derived', f'All HTML measures (Segoe UI first in {seg["count"]} declarations, system-ui first in {sysui["count"]})',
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
        groups = {t['name']: t['group'] for t in tokens}
        if fg.endswith('focus') or groups.get(fg) == 'border' or fg in ('gridline', 'chart-6', 'nav-divider', 'chart-inactive'):
            continue  # decorative lines / inactive series: reported, not "fixed"
        bgs = sorted({r['bg_value'] for r in failing} | {vals[r['bg']] for r in rows if r['fg'] == fg})
        target = max(r['threshold'] for r in failing)
        dark_bg = all(rel_luminance(b) < 0.2 for b in bgs)
        new = adjust_for_contrast(vals[fg], bgs, target, darker=not dark_bg)
        if new:
            out.append({'name': fg, 'css': f'--{prefix}-{fg}', 'author_value': vals[fg], 'accessible_value': new.upper(),
                        'target': target, 'against': bgs, 'ratio_after': ratio(new, min(bgs, key=lambda b: contrast(new, b)))})
    return out


# ================================================================= Peaches
PEACH_THEME_GLOB = 'src/StaticResources/RegisteredResources/Peach.Theme*.json'
# group, name, hex, author DAX variable names (VAR _X = "#hex"), role, extra theme JSON pointers
PEACH_COLOURS = [
    ('surface', 'canvas', '#F5F5F4', ['_BgCanvas'], 'Page canvas', ['/visualStyles/page/*/background/0/color/solid/color']),
    ('surface', 'surface', '#FFFFFF', ['_BgCard'], 'Cards', []),
    ('surface', 'surface-warm', '#FAF6F0', ['_BgWarm', '_ColorLight'], 'Warm card / panel background', []),
    ('surface', 'surface-warm-strong', '#F5EFE6', ['_Warm'], 'Explanation overlay ("HOW TO READ") background', []),
    ('text', 'text-primary', '#3D2F28', ['_Ink', '_TextHeading', '_ColorInk', '_ColorDark'], 'Headings, values (ink)', ['/visualStyles/*/*/title/0/fontColor/solid/color']),
    ('text', 'text-secondary', '#6B5D52', ['_Sub', '_Sub2', '_TextSub', '_ColorSub', '_TextLabel'], 'Labels, secondary copy', []),
    ('text', 'text-muted', '#98989D', ['_TextMuted', '_SubMuted', '_ColorMuted', '_TextSub'], 'Muted captions', []),
    ('text', 'text-faint', '#B8ADA2', ['_Muted'], 'Faint captions, axis notes', []),
    ('border', 'border', '#EDEBE8', ['_Border', '_DotEmpty'], 'Card borders; empty waffle dots', []),
    ('border', 'border-strong', '#D5CEC7', ['_Border', '_ColorDesc', '_ColorMuted'], 'Stronger border / description grey', []),
    ('border', 'divider', '#F0EBE4', ['_Div', '_Divider'], 'Dividers inside cards', []),
    ('accent', 'accent', '#C96A3A', ['_Accent', '_Acc', '_ColorPrimary', '_ColorBase', '_AccentExport', '_ClrC1'], 'Peach accent: highlights, export metric, brand',
     ['/maximum', '/dataColors/0']),
    ('accent', 'accent-light', '#E8906A', ['_ColorPeach'], 'Light peach (second series)', ['/dataColors/1']),
    ('accent', 'accent-soft', '#F2BFA0', ['_ColorLight'], 'Soft peach tint', []),
    ('accent', 'accent-import', '#D4A86A', ['_AccentImport', '_Import', '_ImpAcc'], 'Import metric accent (gold)', []),
    ('status', 'positive', '#4A7A3B', ['_Green', '_Grn', '_ColorBest'], 'Growth, best value', []),
    ('status', 'negative', '#C62828', ['_Red'], 'Decline', []),
    ('status', 'negative-soft', '#A8524B', ['_ColorWorst'], 'Worst value (muted red)', []),
    ('status', 'warning', '#D4892A', ['_ColorAmber', '_ClrC2'], 'Amber', ['/dataColors/2']),
]
PEACH_THEME_STRUCT = ['background', 'foreground', 'secondaryBackground', 'tableAccent', 'firstLevelElements', 'secondLevelElements',
                      'thirdLevelElements', 'good', 'bad', 'neutral', 'maximum', 'minimum']
PEACH_RADII = [('radius-pill', '999px'), ('radius-lg', '16px'), ('radius-md', '12px'), ('radius-sm', '8px'), ('radius-xs', '3px'), ('radius-hairline', '2px')]
PEACH_TYPE = [('2xs', '8'), ('xs', '9'), ('sm', '10'), ('base', '11'), ('md', '12'), ('lg', '14'), ('xl', '22'), ('2xl', '36'), ('display', '52')]


def kebab(key):
    return re.sub(r'(?<!^)(?=[A-Z])', '-', key).lower()


def build_peaches(root: Path):
    theme_files = sorted(root.glob(PEACH_THEME_GLOB))
    if len(theme_files) != 1:
        sys.exit(f'expected one Peach.Theme*.json, found {len(theme_files)}')
    theme_rel = theme_files[0].relative_to(root).as_posix()
    theme = json.loads(theme_files[0].read_text(encoding='utf-8'))
    dax = Area('peaches', root, ['dax/*.dax'])
    tokens = []
    for group, name, hx, varnames, role, pointers in PEACH_COLOURS:
        alts = [hx[1:]] + ([hx[1] + hx[3] + hx[5]] if hx[1] == hx[2] and hx[3] == hx[4] and hx[5] == hx[6] else [])
        var_rx = r'VAR\s+(?:' + '|'.join(re.escape(v) for v in varnames) + r')\s*=\s*"#(?:' + '|'.join(alts) + r')"'
        var_use = dax.find_regex(var_rx)
        all_use = dax.find_hex(hx)
        srcs = [{'repo': 'peaches', **l, 'kind': 'author DAX variable'} for l in var_use['locations']]
        for ptr in pointers:
            val = json_value(theme, ptr)
            if norm_hex(val) != hx:
                sys.exit(f'peaches {name}: {theme_rel}#{ptr} = {val}, expected {hx}')
            srcs.append({'repo': 'peaches', 'path': theme_rel, 'pointer': ptr, 'kind': 'author theme'})
        if var_use['count'] < 1:
            sys.exit(f'peaches {name}: no author variable found')
        usage = {'count': all_use['count'], 'files': all_use['files'], 'author_variables': var_use['count']}
        tokens.append(token(group, name, hx, 'source', role, srcs, usage, css=f'--peach-{name}'))
    # chart palette = first eight theme dataColors (the 480-entry list is Power BI's auto-extension)
    for i in range(8):
        v = norm_hex(theme['dataColors'][i])
        tokens.append(token('chart', f'chart-{i + 1}', v, 'source', f'Theme dataColors[{i}]', [{'repo': 'peaches', 'path': theme_rel, 'pointer': f'/dataColors/{i}', 'kind': 'author theme'}],
                            {'count': dax.find_hex(v)['count']}, css=f'--peach-chart-{i + 1}'))
    for key in PEACH_THEME_STRUCT:
        v = norm_hex(theme[key])
        tokens.append(token('theme', f'theme-{kebab(key)}', v, 'source', f'Power BI theme "{key}" (report chrome)',
                            [{'repo': 'peaches', 'path': theme_rel, 'pointer': f'/{key}', 'kind': 'author theme'}], css=f'--peach-theme-{kebab(key)}'))
    jost = require(dax.find_regex(r"font-family\s*:\s*'?Jost"), 'Jost')
    corm = require(dax.find_regex(r"font-family\s*:\s*'?Cormorant Garamond"), 'Cormorant')
    face_ptrs = json_pointers(theme.get('textClasses', {}), 'Segoe UI', '/textClasses', limit=20)
    tokens.append(token('font', 'font-body', "'Jost', system-ui, sans-serif", 'source', 'HTML visuals body text', [{'repo': 'peaches', **l} for l in jost['locations'][:3]], jost,
                        css='--peach-font-body', note='Vendored OFL woff2 (components/fidelity/fonts/fonts.css), weights 300-600 as in the upstream Google Fonts request'))
    tokens.append(token('font', 'font-display', "'Cormorant Garamond', Georgia, serif", 'source', 'Display numerals and titles', [{'repo': 'peaches', **l} for l in corm['locations'][:3]], corm,
                        css='--peach-font-display', note='Vendored OFL woff2, weight 700 only (as upstream)'))
    tokens.append(token('font', 'font-theme', "'Segoe UI', system-ui, sans-serif", 'source', 'Power BI theme textClasses (native visuals)',
                        [{'repo': 'peaches', 'path': theme_rel, 'pointer': p, 'kind': 'author theme'} for p in face_ptrs[:3]], {'count': len(face_ptrs)}, css='--peach-font-theme',
                        note='Segoe UI is a system font, not vendored; fallback system-ui, sans-serif'))
    for name, value in PEACH_RADII:
        u = require(dax.find_regex(rf'border-radius\s*:\s*{value}'), f'peaches {name}')
        tokens.append(token('radius', name, value, 'source', f'border-radius {value}', [{'repo': 'peaches', **l} for l in u['locations'][:3]], u, css=f'--peach-{name}'))
    for name, value, rx in [('shadow-card', '0 2px 12px rgba(61, 47, 40, 0.08)', r'0 2px 12px rgba\(61,\s*47,\s*40,\s*0\.08\)'),
                            ('shadow-panel', '-8px 0 30px rgba(0, 0, 0, 0.04)', r'-8px 0 30px rgba\(0,\s*0,\s*0,\s*0\.04\)'),
                            ('ring-accent', '0 0 0 1px rgba(201, 106, 58, 0.15)', r'0 0 0 1px rgba\(201,\s*106,\s*58,\s*0\.15\)')]:
        u = require(dax.find_regex(rx), f'peaches {name}')
        tokens.append(token('shadow', name, value, 'source', name.replace('-', ' '), [{'repo': 'peaches', **l} for l in u['locations'][:3]], u, css=f'--peach-{name}'))
    for step, size in PEACH_TYPE:
        u = require(dax.find_regex(rf'font-size\s*:\s*{size}px'), f'peaches font-size {size}')
        tokens.append(token('type', f'text-{step}', f'{size}px', 'source', f'font-size {size}px', [{'repo': 'peaches', **l} for l in u['locations'][:3]], u, css=f'--peach-text-{step}'))
    tokens.append(token('focus', 'focus', '#C96A3A', 'choice', 'Focus ring', [s for s in tokens if s['name'] == 'accent'][0]['sources'][:1], css='--peach-focus',
                        note='No focus style in the source; accent reused (contrast checked)'))
    return tokens, {'theme_path': theme_rel, 'theme_name': theme.get('name'), 'dataColors_total': len(theme['dataColors']),
                    'theme_shape_presets': list(theme['visualStyles'].get('shape', {})), 'theme_button_presets': list(theme['visualStyles'].get('actionButton', {}))}


PEACH_PAIRS = [
    ('text-primary', 'canvas', 'text'), ('text-primary', 'surface', 'text'), ('text-secondary', 'surface', 'text'), ('text-secondary', 'canvas', 'text'),
    ('text-secondary', 'surface-warm', 'text'), ('text-muted', 'surface', 'text'), ('text-muted', 'canvas', 'text'), ('text-faint', 'surface', 'text'),
    ('accent', 'surface', 'text'), ('accent', 'surface-warm-strong', 'text'), ('accent', 'canvas', 'text'), ('accent-import', 'surface', 'text'),
    ('positive', 'surface', 'text'), ('negative', 'surface', 'text'), ('negative-soft', 'surface', 'text'), ('warning', 'surface', 'text'),
    ('border', 'surface', 'graphic'), ('border-strong', 'surface', 'graphic'), ('divider', 'surface', 'graphic'),
    ('chart-1', 'surface', 'graphic'), ('chart-2', 'surface', 'graphic'), ('chart-3', 'surface', 'graphic'), ('chart-4', 'surface', 'graphic'),
    ('chart-5', 'surface', 'graphic'), ('chart-6', 'surface', 'graphic'), ('chart-7', 'surface', 'graphic'), ('chart-8', 'surface', 'graphic'),
    ('focus', 'canvas', 'graphic'), ('focus', 'surface', 'graphic'),
    ('theme-foreground', 'theme-background', 'text'), ('theme-second-level-elements', 'theme-background', 'text'), ('theme-third-level-elements', 'theme-background', 'text'),
]


# ================================================================= pbi-theme
PBI_INPUT_LINES = ('Primary (main brand color): e.g. #20252e', 'Secondary (accent/highlight): e.g. #f5b833', 'Tertiary (support/complementary): e.g. #3b82f6')
HSL_ROW = re.compile(r'^\| ([^|]+?) \| `(\w+)` \| (.+?) \|')
HSL_FN = re.compile(r'HSL\(H_(primary|secondary), ([^,]+), ([^)]+)\)(?: — (light|dark) mode)?')


def line_of(text: str, needle: str, start_line: int = 1) -> int:
    lines = text.split('\n')
    for i in range(start_line - 1, len(lines)):
        if needle in lines[i]:
            return i + 1
    raise SystemExit(f'pbi-theme: text not found: {needle!r}')


def parse_pbi_spec(root: Path):
    """Parse the colour-engine tables of references/color-engine.md into rows {id, mode, hue, s, l, line}."""
    rel = 'references/color-engine.md'
    text = (root / rel).read_text(encoding='utf-8')
    rows, mode, section = [], 'both', None
    for n, line in enumerate(text.split('\n'), 1):
        if line.startswith('### '):
            section, mode = line[4:].strip(), 'both'
        if line.startswith('**LIGHT MODE'):
            mode = 'light'
        elif line.startswith('**DARK MODE'):
            mode = 'dark'
        m = HSL_ROW.match(line)
        if not m:
            continue
        role, ident, formula = m.group(1), m.group(2), m.group(3)
        base = {'id': ident, 'role': role.strip(), 'section': section, 'path': rel, 'line': n, 'text': formula.strip()}
        fns = HSL_FN.findall(formula)
        if fns:
            for hue, s, l_, fmode in fns:
                rows.append({**base, 'mode': fmode or mode, 'hue': hue, 's': s.strip(), 'l': l_.strip()})
        else:
            rows.append({**base, 'mode': mode, 'special': formula.strip()})
    lines = text.split('\n')
    examples = []
    for r in rows:
        ex = re.findall(r'`(#[0-9a-f]{6})`\s*\|\s*$', lines[r['line'] - 1])
        if ex and 'hue' in r:
            examples.append({'id': r['id'], 'mode': r['mode'], 'example': ex[0], 'path': rel, 'line': r['line']})
    data_rules = {k: {'path': rel, 'line': line_of(text, f'dataColor[{k}] =')} for k in range(8)}
    extra = {k: {'path': rel, 'line': line_of(text, needle)} for k, needle in (
        ('lightness_band', 'Maintain consistent lightness band'), ('distinct', 'perceptually distinct'), ('clash_shift', 'shift its hue by +30 degrees'),
        ('filter_bg', '| Filter bg |'), ('filter_text', '| Filter text |'), ('filter_checkbox', '| Filter checkbox area |'), ('outspace_text', '| Outspace pane text |'))}
    return rows, examples, data_rules, extra


def eval_expr(expr: str, base: float) -> float:
    expr = expr.strip()
    if expr.endswith('%'):
        return float(expr[:-1])
    m = re.fullmatch(r'[SL]\*([\d.]+)', expr)
    if m:
        return base * float(m.group(1))
    raise SystemExit(f'pbi-theme: cannot evaluate {expr!r}')


def hue_dist(a, b):
    d = abs(a - b) % 360
    return min(d, 360 - d)


WARM = 'secondary hue in [0, 70) or [330, 360) degrees and saturation >= 20 %'


def is_warm(h, s):
    return s >= 20 and (h < 70 or h >= 330)


def pbi_engine(rows, primary, secondary, tertiary, mode='light', accessibility='none'):
    """Python twin of components/fidelity/design-systems/pbi-theme-engine.mjs (the Node tests compare both)."""
    if accessibility in ('protanopia', 'deuteranopia', 'tritanopia'):
        raise ValueError(f'{accessibility}: qualitative rules only in the source; not implemented')
    primary, secondary, tertiary = (norm_hex(c).lower() for c in (primary, secondary, tertiary))
    hp, sp, lp = hex_to_hsl(primary)
    hs, ss, ls = hex_to_hsl(secondary)
    ht, st, lt = hex_to_hsl(tertiary)
    light = mode == 'light'
    out = {}
    for r in rows:
        if r['mode'] not in (mode, 'both') or 'hue' not in r:
            continue
        h, s0, l0 = (hp, sp, lp) if r['hue'] == 'primary' else (hs, ss, ls)
        out[r['id']] = hsl_to_hex(h, min(100.0, eval_expr(r['s'], s0)), eval_expr(r['l'], l0))
    if light:
        out['white'] = '#ffffff'
    out['accent_500'] = secondary
    out['good'], out['bad'] = '#22c55e', '#ef4444'
    out['warn'] = secondary if is_warm(hs, ss) else '#f59e0b'
    band = (45.0, 65.0) if light else (55.0, 75.0)
    finals = [(hs, ss, ls), (ht, st, lt)]
    colours = [secondary, tertiary]
    if band[0] <= lp <= band[1]:
        colours.append(primary)
        finals.append((hp, sp, lp))
    else:
        target = 50.0 if light else 55.0
        colours.append(hsl_to_hex(hp, sp, target))
        finals.append((hp, sp, target))
    dh = ((ht - hs + 540) % 360) - 180
    derived = [(hs + 40, ss, ls), (ht - 40, st, lt), (hs + dh / 2, (ss + st) / 2, (ls + lt) / 2), (hs + 120, ss - 15, ls), (ht + 120, st - 15, lt)]
    shifts = []
    for i, (h, s, l_) in enumerate(derived, 3):
        h, s, l_ = h % 360, max(0.0, s), min(band[1], max(band[0], l_))
        tries = 0
        while tries < 12 and any(hue_dist(h, f[0]) < 25 and abs(l_ - f[2]) < 10 for f in finals):
            h = (h + 30) % 360
            tries += 1
        if tries:
            shifts.append({'index': i, 'shifts': tries})
        finals.append((h, s, l_))
        colours.append(hsl_to_hex(h, s, l_))
    for i, c in enumerate(colours):
        out[f'data_{i + 1}'] = c
    row = {r['id']: r for r in rows if r['mode'] in (mode, 'both') and 'hue' in r}
    out['filter_bg'] = hsl_to_hex(hp, eval_expr(row['bg2']['s'], sp), eval_expr(row['bg2']['l'], lp) + 1)
    out['filter_text'] = hsl_to_hex(hp, eval_expr(row['text_dark']['s'], sp), eval_expr(row['text_dark']['l'], lp) - 4)
    out['filter_checkbox'] = out['bg2']
    out['outspace_text'] = hsl_to_hex(hp, eval_expr(row['text_secondary']['s'], sp), eval_expr(row['text_secondary']['l'], lp) - 8)
    adjustments = pbi_accessibility(out, accessibility, light) if accessibility != 'none' else []
    for c in (['accent_700', 'text_primary'] if light else ['accent_400', 'text_primary']):
        if min(contrast(out[c], out['bg2']), contrast(out[c], out['white'])) >= 3:
            out['focus'] = out[c]
            break
    out['on_accent'] = '#ffffff' if contrast('#ffffff', out['accent_500']) >= contrast(out['text_primary'], out['accent_500']) else out['text_primary']
    return out, {'data_hue_shifts': shifts, 'accessibility_adjustments': adjustments, 'warm_secondary': is_warm(hs, ss)}


def pbi_accessibility(out, mode, light):
    data = [f'data_{i}' for i in range(1, 9)]
    if mode == 'achromatopsia':
        changes = []
        for i, k in enumerate(data):
            h, s, _ = hex_to_hsl(out[k])
            new = hsl_to_hex(h, s, 25 + i * 50 / 7)
            if new != out[k]:
                changes.append({'token': k, 'before': out[k], 'after': new})
            out[k] = new
        return changes
    if mode in ('wcag-aa', 'wcag-aaa'):
        t = 4.5 if mode == 'wcag-aa' else 7.0
        targets = [(k, ['bg1'], t) for k in ('text_primary', 'text_secondary')]
        targets += [(k, ['bg1'], 3.0 if mode == 'wcag-aa' else 4.5) for k in data] + [(k, ['white'], 3.0) for k in data]
        targets += [('border_primary', ['bg1'], 3.0)]
    elif mode == 'low-vision':
        targets = [(k, ['bg1'], 7.0) for k in ('text_black', 'text_primary', 'text_dark', 'text_secondary', 'text_muted')]
        targets += [(k, ['bg1', 'white'], 4.5) for k in data]
    else:
        raise ValueError(f'unknown accessibility mode {mode}')
    changes = []
    for k, bgs, t in targets:
        before = out[k]
        new = adjust_for_contrast(before, [out[b] for b in bgs], t, darker=light)
        if new and new != before:
            out[k] = new
            changes.append({'token': k, 'before': before, 'after': new, 'target': t})
    return changes


PBI_RAW_ORDER = ['bg1', 'bg2', 'bg3', 'white', 'text_black', 'text_primary', 'text_dark', 'text_secondary', 'text_muted',
                 'border_primary', 'border_subtle', 'border_light', 'border_chrome', 'border_disabled', 'shadow_color',
                 'accent_50', 'accent_200', 'accent_400', 'accent_500', 'accent_700', 'disabled_text', 'ref_line',
                 'good', 'bad', 'warn'] + [f'data_{i}' for i in range(1, 9)] + ['filter_bg', 'filter_text', 'filter_checkbox', 'outspace_text']
PBI_SEMANTIC = [  # semantic alias -> engine id
    ('canvas', 'bg2'), ('background', 'bg1'), ('surface', 'white'), ('surface-muted', 'bg3'),
    ('text-heading', 'text_black'), ('text-primary', 'text_primary'), ('text-dark', 'text_dark'), ('text-secondary', 'text_secondary'), ('text-muted', 'text_muted'),
    ('border', 'border_primary'), ('border-subtle', 'border_subtle'), ('border-light', 'border_light'), ('accent', 'accent_500'), ('accent-strong', 'accent_700'),
    ('accent-soft', 'accent_50'), ('positive', 'good'), ('negative', 'bad'), ('warning', 'warn'), ('focus', 'focus'), ('on-accent', 'on_accent'),
] + [(f'chart-{i}', f'data_{i}') for i in range(1, 9)]


def parse_table(text, header_needle, rel):
    """Rows of the markdown table whose header line contains header_needle."""
    lines = text.split('\n')
    start = line_of(text, header_needle)
    head = [c.strip() for c in lines[start - 1].strip().strip('|').split('|')]
    out = []
    for n in range(start + 1, len(lines) + 1):
        line = lines[n - 1]
        if not line.startswith('|'):
            break
        if set(line.replace('|', '').strip()) <= set('-: '):
            continue
        cells = [c.strip() for c in line.strip().strip('|').split('|')]
        out.append({'cells': dict(zip(head, cells)), 'path': rel, 'line': n})
    return out


def parse_value(v):
    v = v.strip().strip('"').replace('`', '')
    if v in ('true', 'false'):
        return v == 'true'
    try:
        return float(v) if '.' in v else int(v)
    except ValueError:
        return v


def parse_pbi_layout(root: Path):
    rel = 'references/layout-templates.md'
    text = (root / rel).read_text(encoding='utf-8')
    moods = {}
    for row in parse_table(text, '| Property | professional | bold | minimal |', rel):
        prop = row['cells']['Property'].replace('`', '').split(' ')[0]
        moods[prop] = {m: parse_value(row['cells'][m]) for m in ('professional', 'bold', 'minimal')}
        moods[prop]['line'] = row['line']
    borders = {}
    for row in parse_table(text, '| Option | border.show | border.radius | border color |', rel):
        opt = row['cells']['Option'].replace('`', '')
        if opt == 'Custom':
            continue
        col = re.findall(r'\{(\w+)\}', row['cells']['border color'])
        borders[opt] = {'show': parse_value(row['cells']['border.show']), 'radius': int(row['cells']['border.radius'].rstrip('px')),
                        'color': col[0] if col else None, 'path': rel, 'line': row['line']}
    fonts = {}
    for row in parse_table(text, '| Mood | Primary Font | Font for emphasis |', rel):
        fonts[row['cells']['Mood']] = {'primary': row['cells']['Primary Font'], 'emphasis': row['cells']['Font for emphasis'], 'path': rel, 'line': row['line']}
    button_lines = {k: line_of(text, f'The "{k}"') for k in ('Brand', 'Brand Soft')}
    layouts = {}
    for m in re.finditer(r'^### Layout ([A-E]) — (.+)$', text, re.M):
        start = m.end()
        nxt = re.search(r'^#{2,3} ', text[start:], re.M)
        chunk = text[start:start + (nxt.start() if nxt else len(text))]
        entry = {'title': m.group(2).strip(), 'path': rel, 'line': text.count('\n', 0, m.start()) + 1}
        for mode, svg in re.findall(r'(LIGHT|DARK):\s*```svg\n(.*?)```', chunk, re.S):
            entry[mode.lower()] = svg.strip()
        if 'light' not in entry or 'dark' not in entry:
            sys.exit(f'pbi-theme: layout {m.group(1)} templates not found')
        layouts[m.group(1)] = entry
    if sorted(layouts) != list('ABCDE'):
        sys.exit('pbi-theme: expected layouts A-E')
    return moods, borders, fonts, button_lines, layouts


def parse_pbi_types(root: Path):
    rel = 'references/visual-types.md'
    text = (root / rel).read_text(encoding='utf-8')
    classes = {}
    for row in parse_table(text, '| Text Class | 1280x720 | 1920x1080 | 1440x1080 |', rel):
        name = row['cells']['Text Class'].split(' (')[0]
        classes[name] = {res: (None if row['cells'][res] == 'inherit' else float(row['cells'][res].rstrip('pt'))) for res in ('1280x720', '1920x1080', '1440x1080')}
        classes[name]['line'] = row['line']
    shapes = [s.strip() for s in re.search(r'shape \(([^)]*)\)', text, re.S).group(1).replace('\n', ' ').split(',')]
    buttons = [s.strip() for s in re.search(r'actionButton \(([^)]*)\)', text).group(1).split(',')]
    named = {}
    for n, line in enumerate(text.split('\n'), 1):
        mm = re.match(r'- \*\*([^*]+)\*\*(?: \((actionButton)\))?: (.*)', line)
        if mm:
            named[mm.group(1)] = {'text': mm.group(3), 'line': n, 'path': rel}
    block = text[text.index('```json'):text.index('```', text.index('```json') + 7)]
    struct = dict(re.findall(r'"(\w+)": "\{(\w+)\}"', block))
    scale = {'path': rel, 'line': line_of(text, 'Scale formula:')}
    return classes, shapes, buttons, line_of(text, 'shape (*, Nav Bar BG'), line_of(text, 'actionButton (*, Icon'), named, struct, rel, scale


def slug(name):
    return re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-')


# Preset specifications: 'doc' = documented in visual-types.md / layout-templates.md (line recorded);
# 'choice' = the docs are silent or partial; choice informed by the Peaches theme (same author) - pointer recorded.
PBI_SHAPES = {
    '*': ('choice', {'background': 'transparent', 'border-radius': 'var(--pbi-radius)'}, '/visualStyles/shape/*'),
    'Nav Bar BG': ('doc', {'background': 'var(--pbi-bg3)', '--title-bg': 'var(--pbi-bg1)'}, '/visualStyles/shape/Nav Bar BG'),
    'Brand Color': ('doc', {'background': 'var(--pbi-accent-500)'}, '/visualStyles/shape/Brand Color'),
    'Hero Section': ('choice', {'--title-size': 'var(--pbi-text-hero-section-title)', '--title-weight': '700', '--title-color': 'var(--pbi-text-black)',
                                '--subtitle-size': 'var(--pbi-text-hero-section-subtitle)', '--subtitle-color': 'var(--pbi-text-secondary)'}, '/visualStyles/shape/Hero Section'),
    'Report Header': ('choice', {'--title-size': 'var(--pbi-text-report-header-title)', '--title-weight': '700', '--title-color': 'var(--pbi-text-primary)',
                                 '--subtitle-size': 'var(--pbi-text-report-header-subtitle)', '--subtitle-color': 'var(--pbi-text-secondary)'}, '/visualStyles/shape/Report Header'),
    'Section Header': ('choice', {'--title-size': 'var(--pbi-text-section-header)', '--title-weight': '600', '--title-color': 'var(--pbi-text-primary)',
                                  '--subtitle-size': '12pt', '--subtitle-color': 'var(--pbi-text-secondary)'}, '/visualStyles/shape/Section Header'),
    'Feature Section': ('doc', {'--title-color': 'var(--pbi-accent-500)', '--title-size': '13pt', '--subtitle-color': 'var(--pbi-text-primary)', '--subtitle-size': '24pt',
                                '--subtitle-weight': '700'}, '/visualStyles/shape/Feature Section'),
    'Divider - Vertical': ('doc', {'--line-color': 'var(--pbi-border-primary)', '--line-width': '1px'}, '/visualStyles/shape/Divider - Vertical'),
    'Background Tertiary': ('doc', {'background': 'var(--pbi-bg3)'}, None),
    'Background Secondary': ('doc', {'background': 'var(--pbi-bg2)'}, None),
    'Divider - Horizontal': ('doc', {'--line-color': 'var(--pbi-border-primary)', '--line-width': '1px'}, '/visualStyles/shape/Divider - Horizontal'),
    'Section Header Large': ('choice', {'--title-size': 'var(--pbi-text-section-header-large)', '--title-weight': '700', '--title-color': 'var(--pbi-text-primary)',
                                        '--subtitle-size': '12pt', '--subtitle-color': 'var(--pbi-text-secondary)'}, '/visualStyles/shape/Section Header Large'),
    'Report Header Inversed': ('choice', {'--title-size': '10.5pt', '--title-weight': '600', '--title-color': 'var(--pbi-text-secondary)',
                                          '--subtitle-size': 'var(--pbi-text-report-header-title)', '--subtitle-weight': '600', '--subtitle-color': 'var(--pbi-text-primary)'},
                               '/visualStyles/shape/Report Header Inversed'),
    'Badge': ('doc', {'background': 'var(--pbi-accent-50)', 'border': '1px solid var(--pbi-accent-400)', 'color': 'var(--pbi-accent-700)',
                      'box-shadow': 'inset 0 -1px 1px var(--pbi-accent-400)'}, '/visualStyles/shape/Badge'),
    'Accent Bar Top': ('doc', {'background': 'var(--pbi-accent-500)', 'border': '0', 'padding': '0', 'block-size': '4px'}, None),
    'Accent Bar Left': ('doc', {'background': 'var(--pbi-accent-500)', 'border': '0', 'padding': '0', 'inline-size': '4px'}, None),
    'Info Card': ('doc', {'background': 'var(--pbi-accent-50)', 'border': '1px solid var(--pbi-accent-400)', '--title-color': 'var(--pbi-accent-700)',
                          '--subtitle-color': 'var(--pbi-text-secondary)'}, None),
    'Dark Card': ('doc', {'background': 'var(--pbi-text-primary)', '--title-color': 'var(--pbi-white)', '--subtitle-color': 'var(--pbi-text-muted)'}, None),
    'Metric Highlight': ('doc', {'background': 'var(--pbi-white)', 'border': '1px solid var(--pbi-border-light)', 'border-inline-start': '3px solid var(--pbi-accent-500)'}, None),
    'Separator Accent': ('doc', {'--line-color': 'var(--pbi-accent-500)', '--line-width': '2px'}, None),
    'Separator Light': ('doc', {'--line-color': 'var(--pbi-border-light)', '--line-width': '0.5px'}, None),
}
PBI_BUTTONS = {
    '*': ('choice', {'background': 'transparent', 'color': 'var(--pbi-text-primary)', 'border': '1px solid var(--pbi-border-primary)',
                     '--hover-bg': 'var(--pbi-bg2)', '--hover-color': 'var(--pbi-text-secondary)'}, '/visualStyles/actionButton/*'),
    'Icon': ('choice', {'background': 'var(--pbi-bg1)', 'color': 'var(--pbi-text-secondary)', 'border': '1px solid transparent', '--hover-bg': 'var(--pbi-bg2)',
                        '--hover-color': 'var(--pbi-text-primary)'}, '/visualStyles/actionButton/Icon'),
    'Brand': ('doc', {'background': 'var(--pbi-accent-500)', 'color': 'var(--pbi-on-accent)', 'border': '1px solid var(--pbi-accent-700)',
                      '--hover-bg': 'var(--pbi-accent-700)', '--hover-color': 'var(--pbi-white)'}, '/visualStyles/actionButton/Brand'),
    'Brand Soft': ('doc', {'background': 'var(--pbi-accent-50)', 'color': 'var(--pbi-accent-700)', 'border': '1px solid transparent',
                           '--hover-bg': 'var(--pbi-accent-200)', '--hover-color': 'var(--pbi-accent-700)'}, '/visualStyles/actionButton/Brand Soft'),
    'Placeholder': ('choice', {'background': 'repeating-linear-gradient(135deg, var(--pbi-bg1) 0 6px, var(--pbi-border-subtle) 6px 7px)', 'color': 'var(--pbi-text-muted)',
                               'border': '1px dashed var(--pbi-border-disabled)', '--hover-bg': 'var(--pbi-bg2)', '--hover-color': 'var(--pbi-text-secondary)'},
                    '/visualStyles/actionButton/Placeholder'),
    'Subtle Shadow': ('choice', {'background': 'var(--pbi-white)', 'color': 'var(--pbi-text-primary)', 'border': '1px solid var(--pbi-border-primary)',
                                 'box-shadow': '0 2px 4px var(--pbi-shadow-color)', '--hover-bg': 'var(--pbi-bg2)', '--hover-color': 'var(--pbi-text-primary)'},
                      '/visualStyles/actionButton/Subtle Shadow'),
    'Surface': ('choice', {'background': 'var(--pbi-accent-50)', 'color': 'var(--pbi-accent-700)', 'border': '1px solid var(--pbi-accent-400)',
                           '--hover-bg': 'var(--pbi-accent-50)', '--hover-color': 'var(--pbi-accent-700)', '--hover-border': 'var(--pbi-accent-500)'},
                '/visualStyles/actionButton/Surface'),
    'Accent Outline': ('doc', {'background': 'var(--pbi-white)', 'color': 'var(--pbi-accent-500)', 'border': '1px solid var(--pbi-accent-500)',
                               '--hover-bg': 'var(--pbi-accent-50)', '--hover-color': 'var(--pbi-accent-500)'}, None),
    'Dark': ('doc', {'background': 'var(--pbi-text-primary)', 'color': 'var(--pbi-white)', 'border': '1px solid var(--pbi-text-primary)',
                     '--hover-bg': 'var(--pbi-text-dark)', '--hover-color': 'var(--pbi-white)'}, None),
}
PBI_EXAMPLE_VECTORS = [  # engine inputs used to compare the Python and JS implementations
    ('#20252e', '#f5b833', '#3b82f6'),   # documented questionnaire example (SKILL.md)
    ('#3d2f28', '#c96a3a', '#d4892a'),   # Peaches ink / accent / amber
    ('#0a1628', '#0066cc', '#4a9b9b'),   # City navy / blue / teal
    ('#777777', '#22aa44', '#cc2244'),   # grey primary, cool secondary (warn falls back), red tertiary
    ('#ffeeaa', '#ff0000', '#ff3300'),   # very light primary, clashing hues
]


def build_pbi(root: Path):
    skill = (root / 'SKILL.md').read_text(encoding='utf-8')
    inputs = [{'role': role, 'value': needle.split('e.g. ')[1], 'path': 'SKILL.md', 'line': line_of(skill, needle)}
              for role, needle in zip(('primary', 'secondary', 'tertiary'), PBI_INPUT_LINES)]
    primary, secondary, tertiary = (i['value'] for i in inputs)
    rows, examples, data_rules, extra = parse_pbi_spec(root)
    moods, borders, fonts, button_lines, layouts = parse_pbi_layout(root)
    classes, shapes, buttons, shape_line, button_line, named, struct, vt_rel, scale = parse_pbi_types(root)
    if len(shapes) != 21 or len(buttons) != 9:
        sys.exit(f'pbi-theme: expected 21 shapes and 9 buttons, parsed {len(shapes)} and {len(buttons)}')
    if set(shapes) != set(PBI_SHAPES) or set(buttons) != set(PBI_BUTTONS):
        sys.exit('pbi-theme: preset names in visual-types.md differ from the implemented presets')
    ids = list(dict.fromkeys(r['id'] for r in rows))
    slots = ids + [f'data_{i}' for i in range(1, 9)] + ['filter_bg', 'filter_text', 'filter_checkbox', 'outspace_text']
    modes = {}
    for mode in ('light', 'dark'):
        pal, meta = pbi_engine(rows, primary, secondary, tertiary, mode)
        toks = []
        for k in PBI_RAW_ORDER:
            r = next((x for x in rows if x['id'] == k and x['mode'] in (mode, 'both')), None)
            if r:
                src = [{'repo': 'pbi-theme', 'path': r['path'], 'line': r['line'], 'formula': r['text']}]
            elif k.startswith('data_'):
                src = [{'repo': 'pbi-theme', **data_rules[int(k[5:]) - 1]}]
            else:
                src = [{'repo': 'pbi-theme', **extra[k]}]
            toks.append(token('engine', k, pal[k], 'engine', r['role'] if r else k, src, css=f'--pbi-{k.replace("_", "-")}'))
        for alias, k in PBI_SEMANTIC:
            toks.append(token('semantic', alias, pal[k], 'choice' if k in ('focus', 'on_accent') else 'engine', f'alias of {k}', [], css=f'--pbi-{alias}',
                              note={'focus': 'choice: accent_700 (light) / accent_400 (dark) if >= 3:1 on bg2 and surface, else text_primary',
                                    'on_accent': 'layout-templates.md: white, or text_primary if the accent is light (choice: whichever has the higher contrast)'}.get(k)))
        modes[mode] = {'tokens': toks, 'meta': meta, 'palette': pal}
    vectors = []
    for p, s, t in PBI_EXAMPLE_VECTORS:
        for mode in ('light', 'dark'):
            for acc in ('none', 'wcag-aa', 'wcag-aaa', 'low-vision', 'achromatopsia'):
                pal, meta = pbi_engine(rows, p, s, t, mode, acc)
                vectors.append({'inputs': [p, s, t], 'mode': mode, 'accessibility': acc, 'palette': pal, 'shifts': meta['data_hue_shifts'],
                                'adjusted': [a['token'] for a in meta['accessibility_adjustments']]})
    hue_primary = hex_to_hsl(primary)[0]
    ex_checks = []
    for ex in examples:
        r = next(x for x in rows if x['id'] == ex['id'] and x['mode'] == ex['mode'] and 'hue' in x)
        best = min(((max(abs(a - b) for a, b in zip(hex_to_rgb(hsl_to_hex(h, eval_expr(r['s'], 0), eval_expr(r['l'], 0))), hex_to_rgb(ex['example']))), h)
                    for h in range(360)))
        at210 = hsl_to_hex(210, eval_expr(r['s'], 0), eval_expr(r['l'], 0))
        ex_checks.append({**ex, 'engine_at_hue_210': at210, 'max_channel_delta_at_210': max(abs(a - b) for a, b in zip(hex_to_rgb(at210), hex_to_rgb(ex['example']))),
                          'best_integer_hue': best[1], 'best_delta': best[0],
                          'engine_for_example_primary': hsl_to_hex(hue_primary, eval_expr(r['s'], 0), eval_expr(r['l'], 0))})
    pairs = [('text_primary', 'bg1', 'text'), ('text_secondary', 'bg1', 'text'), ('text_muted', 'bg1', 'text'), ('text_primary', 'bg2', 'text'),
             ('text_secondary', 'white', 'text'), ('accent_500', 'white', 'graphic'), ('accent_500', 'white', 'text'), ('accent_700', 'accent_50', 'text'),
             ('on_accent', 'accent_500', 'text'), ('white', 'text_primary', 'text'), ('text_muted', 'text_primary', 'text'), ('border_primary', 'bg1', 'graphic'),
             ('good', 'white', 'graphic'), ('bad', 'white', 'graphic'), ('warn', 'white', 'graphic'), ('focus', 'bg2', 'graphic'), ('focus', 'white', 'graphic')] + \
            [(f'data_{i}', 'bg1', 'graphic') for i in range(1, 9)]
    contrast_rows = []
    for mode in ('light', 'dark'):
        vals = modes[mode]['palette']
        for fg, bg, kind in pairs:
            r = ratio(vals[fg], vals[bg])
            contrast_rows.append({'mode': mode, 'fg': fg, 'bg': bg, 'fg_value': vals[fg], 'bg_value': vals[bg], 'kind': kind, 'ratio': r,
                                  'threshold': THRESHOLDS[kind], 'pass': r >= THRESHOLDS[kind]})
    presets = {'shapes': [], 'buttons': []}
    for kind, names, spec, line in (('shapes', shapes, PBI_SHAPES, shape_line), ('buttons', buttons, PBI_BUTTONS, button_line)):
        for name in names:
            basis, decl, ptr = spec[name]
            doc = named.get(name)
            if kind == 'buttons' and name in button_lines:
                doc = {'path': 'references/layout-templates.md', 'line': button_lines[name], 'text': f'"{name}" variant uses ...'}
            prefix = 'pbi-shape' if kind == 'shapes' else 'pbi-btn'
            entry = {'name': name, 'class': prefix if name == '*' else f'{prefix}--{slug(name)}', 'basis': basis, 'css': decl,
                     'listed_at': {'path': vt_rel, 'line': line}}
            if doc:
                entry['doc'] = {'path': doc.get('path', vt_rel), 'line': doc['line'], 'text': doc.get('text')}
            elif basis == 'doc':
                entry['doc'] = {'path': vt_rel, 'line': line_of((root / vt_rel).read_text(encoding='utf-8'), f'**{name.split(" - ")[0].split(" ")[0]}'),
                                'text': 'documented in a group bullet'}
            if ptr:
                entry['peaches_reference'] = {'repo': 'peaches', 'pointer': ptr, 'note': 'same author; preset as rendered in the Peaches report theme (informs choices only)'}
            presets[kind].append(entry)
    return {
        'title': 'PBI Theme Gen (pbi-theme skill)',
        'repository': REPOS['pbi-theme'][0], 'url': f'https://github.com/{REPOS["pbi-theme"][0]}', 'commit': REPOS['pbi-theme'][1], 'license': 'MIT',
        'kind': 'engine', 'css_file': 'components/fidelity/design-systems/pbi-theme.css', 'css_prefix': '--pbi-', 'modes': ['light', 'dark'],
        'derivation': 'The skill is a generator spec, not a palette. The engine tables in references/color-engine.md are parsed by this script and evaluated for the '
                      'example brand inputs printed in the SKILL.md questionnaire; mood, border-style, font and text-class tables come from references/layout-templates.md '
                      'and references/visual-types.md. The skill was read as text only; it was not installed or run.',
        'inputs': inputs, 'engine_rows': rows,
        'slot_count': {'engine_table_ids': len(ids), 'data_colors': 8, 'filter_pane': 4, 'total': len(slots), 'ids': slots},
        'modes_tokens': modes, 'moods': moods, 'border_styles': borders, 'fonts': fonts, 'layouts': layouts, 'text_classes': classes, 'text_scale_formula': scale,
        'structural_map': struct, 'presets': presets, 'documented_examples': ex_checks, 'contrast': contrast_rows, 'engine_vectors': vectors,
        'choices': {'warm_secondary': WARM, 'similar_lightness': '|dL| < 10 points', 'lightness_band_applies_to': 'derived dataColors[3..7]; brand inputs kept exactly',
                    'dataColor2_when_out_of_band': 'L = 50 (light) / 55 (dark), hue and saturation of primary kept',
                    'desaturate_15': 'S - 15 points (absolute, as Sass desaturate)', 'midpoint_hue': 'shortest-arc circular mean',
                    'filter_bg': 'bg2 formula with L + 1', 'filter_text': 'text_dark formula with L - 4', 'outspace_text': 'text_secondary formula with L - 8',
                    'rounding': 'CSS Color 4 hsl() to sRGB, each channel rounded half up', 'good_bad_adjustment': 'not applied (the source gives no rule); defaults kept'},
    }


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


def simple_css(system, prefix, title, key):
    decls = [(t['css'], t['value'], t['status'] if t['status'] not in ('derived', 'source') else None) for t in system['tokens']]
    body = css_block(':root', decls)
    acc = system['accessible_variant']
    acc_css = ''
    if acc:
        acc_css = (f'\n\n/* OPT-IN accessible variant - NOT author colours. Add class="{prefix}-contrast-aa" (or data-{prefix}-contrast="aa")\n'
                   ' * to a container: only foregrounds that fail WCAG AA in the contrast table are darkened/lightened, hue kept. */\n')
        acc_css += css_block(f'.{prefix}-contrast-aa, [data-{prefix}-contrast="aa"]',
                             [(a['css'], a['accessible_value'], f"author {a['author_value']}") for a in acc])
    return HEADER.format(title=title, repo=REPOS[key][0], commit=REPOS[key][1]) + body + acc_css + '\n'


def city_css(system):
    return simple_css(system, 'city', 'City Sustainability Scorecard - derived tokens (light content + dark navigation)', 'city')


FONT_STACK = {
    'Segoe UI': ("'Segoe UI', system-ui, sans-serif", 400),
    'Segoe UI Semibold': ("'Segoe UI Semibold', 'Segoe UI', system-ui, sans-serif", 600),
    'Segoe UI Light': ("'Segoe UI Light', 'Segoe UI', system-ui, sans-serif", 300),
    'DIN': ("DIN, 'D-DIN', Bahnschrift, 'Segoe UI', system-ui, sans-serif", 400),
}
SHADOW_PRESET = {'Bottom': '0 2px 4px var(--pbi-shadow-color)', 'BottomRight': '2px 2px 4px var(--pbi-shadow-color)'}


def mood_decls(moods, fonts, mood):
    m = {k: v[mood] for k, v in moods.items()}
    font, fw = FONT_STACK[fonts[mood]['primary']]
    efont, efw = FONT_STACK[fonts[mood]['emphasis']]
    return [
        ('--pbi-padding', f"{m['padding']}px", 'padding'), ('--pbi-radius', f"{m['border.radius']}px", 'border.radius'),
        ('--pbi-border-width', '1px' if m['border.show'] else '0px', 'border.show'), ('--pbi-border-color', 'var(--pbi-border-primary)', None),
        ('--pbi-shadow', SHADOW_PRESET[m['dropShadow.preset']] if m['dropShadow.show'] else 'none', f"dropShadow {m['dropShadow.show']} {m['dropShadow.preset']}"),
        ('--pbi-stroke-width', f"{m['lineStyles.strokeWidth']}px", 'lineStyles.strokeWidth'),
        ('--pbi-gridline-opacity', '1' if m['valueAxis.gridlineShow'] else '0', 'valueAxis.gridlineShow'),
        ('--pbi-gridline-style', m['valueAxis.gridlineStyle'], None), ('--pbi-gridline-width', f"{m['valueAxis.gridlineThickness']}px", None),
        ('--pbi-legend-order', '-1' if m['legend.position'] == 'Top' else '1', f"legend.position {m['legend.position']}"),
        ('--pbi-row-padding', f"{m['grid.rowPadding']}px", 'grid.rowPadding'),
        ('--pbi-font', font, fonts[mood]['primary']), ('--pbi-font-weight', str(fw), None),
        ('--pbi-font-emphasis', efont, fonts[mood]['emphasis']), ('--pbi-font-emphasis-weight', str(efw), None),
    ]


PBI_STATIC_SHAPES = """
/* ---- shape presets (visualStyles.shape) ---- */
.pbi-shape {
  box-sizing: border-box;
  padding: var(--pbi-padding);
  border-radius: var(--pbi-radius);
  font-family: var(--pbi-font);
  font-weight: var(--pbi-font-weight);
  color: var(--pbi-text-primary);
}
.pbi-shape__title { margin: 0; color: var(--title-color, inherit); background: var(--title-bg, transparent); font-size: var(--title-size, 12pt); font-weight: var(--title-weight, 600); line-height: 1.2; }
.pbi-shape__subtitle { margin: 0; color: var(--subtitle-color, var(--pbi-text-secondary)); font-size: var(--subtitle-size, 10pt); font-weight: var(--subtitle-weight, 400); line-height: 1.35; }
.pbi-shape--divider-vertical { inline-size: 0; min-block-size: 2rem; padding: 0; border-inline-start: var(--line-width) solid var(--line-color); border-radius: 0; }
.pbi-shape--divider-horizontal, .pbi-shape--separator-accent, .pbi-shape--separator-light { block-size: 0; padding: 0; border: 0; border-block-start: var(--line-width) solid var(--line-color); border-radius: 0; }
.pbi-shape--accent-bar-top, .pbi-shape--accent-bar-left, .pbi-shape--brand-color { border-radius: 0; }
"""

PBI_STATIC_BUTTONS = """
/* ---- action button presets (visualStyles.actionButton) ---- */
.pbi-btn {
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.4em;
  min-block-size: 2.25rem;
  padding: 0.45em 1em;
  border-radius: var(--pbi-radius);
  font: var(--pbi-font-emphasis-weight) 10.5pt/1.2 var(--pbi-font-emphasis);
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease, border-color 120ms ease;
}
.pbi-btn:hover:not(:disabled) { background: var(--hover-bg); color: var(--hover-color); }
.pbi-btn--surface:hover:not(:disabled) { border-color: var(--hover-border); }
.pbi-btn:disabled { background: var(--pbi-border-chrome); color: var(--pbi-disabled-text); border: 1px solid var(--pbi-border-disabled); cursor: not-allowed; }
.pbi-theme :focus-visible, .pbi-btn:focus-visible { outline: 2px solid var(--pbi-focus); outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) { .pbi-btn { transition: none; } }
@media (forced-colors: active) {
  .pbi-btn { border: 1px solid ButtonText; }
  .pbi-btn:focus-visible, .pbi-theme :focus-visible { outline-color: Highlight; }
  .pbi-shape--divider-vertical, .pbi-shape--divider-horizontal, .pbi-shape--separator-accent, .pbi-shape--separator-light { border-color: CanvasText; }
}
"""


def pbi_css(system):
    out = [HEADER.format(title='PBI Theme Gen - colour engine output for the documented example inputs '
                               + ', '.join(i['value'] for i in system['inputs']) + ' (light + dark), moods, border styles, 21 shape and 9 button presets',
                         repo=REPOS['pbi-theme'][0], commit=REPOS['pbi-theme'][1])]
    out.append('/* Usage: class="pbi-theme" on a container; optional data-mode="dark", data-mood="bold|minimal",\n'
               ' * data-border="default|rounded|sharp|none", data-resolution="1920x1080|1440x1080". Outside .pbi-theme the\n'
               ' * :root values apply (light, professional). Other brands: pbi-theme-engine.mjs (same algorithm). */')
    blocks = {}
    for mode in ('light', 'dark'):
        toks = system['modes_tokens'][mode]['tokens']
        vals = {t['name']: t['value'] for t in toks}
        blocks[mode] = [(t['css'], t['value'], None) for t in toks if t['group'] == 'engine'] + \
            [('--pbi-focus', vals['focus'], 'choice'), ('--pbi-on-accent', vals['on-accent'], 'choice')]
    sem = [(f'--pbi-{alias}', f'var(--pbi-{k.replace("_", "-")})', None) for alias, k in PBI_SEMANTIC
           if k not in ('focus', 'on_accent') and alias != k.replace('_', '-')]  # same-name aliases would be var() cycles
    text = [(f'--pbi-text-{slug(name)}', f"{v['1280x720']:g}pt", None) for name, v in system['text_classes'].items() if v['1280x720'] is not None]
    out.append(css_block(':root,\n.pbi-theme', blocks['light'] + sem + mood_decls(system['moods'], system['fonts'], 'professional') + text +
                         [('color-scheme', 'light', None)]))
    out.append(css_block('.pbi-theme[data-mode="dark"]', blocks['dark'] + [('color-scheme', 'dark', None)]))
    for mood in ('bold', 'minimal'):
        out.append(css_block(f'.pbi-theme[data-mood="{mood}"]', mood_decls(system['moods'], system['fonts'], mood)))
    for opt, b in system['border_styles'].items():
        out.append(css_block(f'.pbi-theme[data-border="{opt}"]', [('--pbi-radius', f"{b['radius']}px", f"{b['path']}:{b['line']}"),
                                                                  ('--pbi-border-width', '1px' if b['show'] else '0px', None)] +
                             ([('--pbi-border-color', f"var(--pbi-{b['color'].replace('_', '-')})", None)] if b['color'] else [])))
    for res in ('1920x1080', '1440x1080'):
        out.append(css_block(f'.pbi-theme[data-resolution="{res}"]',
                             [(f'--pbi-text-{slug(n)}', f"{v[res]:g}pt", None) for n, v in system['text_classes'].items() if v[res] is not None]))
    out.append(PBI_STATIC_SHAPES)
    for p in system['presets']['shapes']:
        sel = '.pbi-shape:where(:not([class*="pbi-shape--"]))' if p['name'] == '*' else '.' + p['class']
        out.append(f"/* {p['name']} - {p['basis']} */\n" + css_block(sel, [(k, v, None) for k, v in p['css'].items()]))
    out.append(PBI_STATIC_BUTTONS)
    for p in system['presets']['buttons']:
        sel = '.pbi-btn:where(:not([class*="pbi-btn--"]))' if p['name'] == '*' else '.' + p['class']
        out.append(f"/* {p['name']} - {p['basis']} */\n" + css_block(sel, [(k, v, None) for k, v in p['css'].items()]))
    return '\n'.join(out) + '\n'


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
    ptoks, pmeta = build_peaches(args.peaches)
    prow = contrast_table(ptoks, PEACH_PAIRS)
    systems['peaches'] = {
        'title': 'The World of Peaches',
        'repository': REPOS['peaches'][0], 'url': f'https://github.com/{REPOS["peaches"][0]}', 'commit': REPOS['peaches'][1], 'license': 'MIT',
        'kind': 'source', 'css_file': 'components/fidelity/design-systems/peaches.css', 'css_prefix': '--peach-', 'modes': ['light'],
        'derivation': 'Author colour variables (VAR _Name = "#hex") in dax/*.dax give the semantic roles; the author report theme '
                      f'{pmeta["theme_path"]} gives the chart palette (first eight dataColors) and the Power BI chrome colours.',
        'theme': pmeta, 'tokens': ptoks, 'contrast': prow, 'accessible_variant': accessible_overrides(ptoks, prow, 'peach'),
    }
    systems['pbi-theme'] = build_pbi(args.pbi_theme)
    files = {
        'components/fidelity/design-systems/city.css': city_css(systems['city']),
        'components/fidelity/design-systems/peaches.css': simple_css(systems['peaches'], 'peach', 'The World of Peaches - author tokens (light)', 'peaches'),
        'components/fidelity/design-systems/pbi-theme.css': pbi_css(systems['pbi-theme']),
    }
    data = {'schema_version': 1, 'generator': 'scripts/build_design_systems.py', 'checked_on': CHECKED_ON,
            'policy': 'Author values are kept exactly. Contrast failures are reported, never silently fixed; opt-in accessible variants are labelled.',
            'thresholds': THRESHOLDS, 'systems': systems}
    return data, files


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--pbi-theme', type=Path, required=True)
    ap.add_argument('--peaches', type=Path, required=True)
    ap.add_argument('--city', type=Path, required=True)
    ap.add_argument('--check', action='store_true', help='fail if committed outputs differ from a fresh build')
    args = ap.parse_args()
    for key in ('pbi_theme', 'peaches', 'city'):
        p = getattr(args, key).resolve()
        setattr(args, key, p)
        verify_clone(p, key.replace('_', '-'))
    data, files = build(args)
    files['catalog/visual-fidelity/design-systems.json'] = json.dumps(data, indent=1, ensure_ascii=False) + '\n'
    files['components/fidelity/design-systems/tokens.mjs'] = (
        '// GENERATED by scripts/build_design_systems.py - do not edit. Same data as catalog/visual-fidelity/design-systems.json.\n'
        'export const DESIGN_SYSTEMS = ' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';\nexport default DESIGN_SYSTEMS;\n')
    stale = []
    for rel, text in files.items():
        path = ROOT / rel
        if args.check:
            if not path.is_file() or path.read_text(encoding='utf-8').replace('\r\n', '\n') != text:
                stale.append(rel)
        else:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(text, encoding='utf-8', newline='\n')
            print(f'wrote {rel}')
    if stale:
        sys.exit('out of date: ' + ', '.join(stale))
    if args.check:
        print(f'all {len(files)} outputs up to date')


if __name__ == '__main__':
    main()
