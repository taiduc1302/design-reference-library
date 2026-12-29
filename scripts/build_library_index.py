#!/usr/bin/env python3
"""Build catalog/library-index.json: the machine-readable index for projects that consume this library.

One record per reusable item:
  - every non-legacy entry of catalog/visual-fidelity/patterns.json,
  - the design-system token modules those entries name (tokens as data),
  - components/kit/* items and scripts/render_component.py, when those files exist.

Computed here (never hand-written): the local dependency closure (ES imports, CSS @import and url()),
stylesheets to link, font families and files, licence notices to keep, real module exports, SSR safety
(the entry module is imported and its render function called in plain Node), responsive and accessibility
signals found in the code, optional USAGE.md / input.schema.json paths.
Hand-written: catalog/library-index.meta.json (tag vocabulary, "use it for", "not for", default call, limits).

The script also refreshes the generated tables of docs/USING_THIS_LIBRARY.md (between the GENERATED markers).

Usage
    python scripts/build_library_index.py            write the index and the generated doc tables
    python scripts/build_library_index.py --check    exit 1 if the committed files differ from a fresh build
    python scripts/build_library_index.py --stdout   print the index JSON, write nothing

Requires Python 3.9+ and Node.js 18+ on PATH (for scripts/library_index_probe.mjs). No network, no packages.
"""
from __future__ import annotations

import argparse
import json
import posixpath
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PATTERNS = 'catalog/visual-fidelity/patterns.json'
META = 'catalog/library-index.meta.json'
INDEX = 'catalog/library-index.json'
GUIDE = 'docs/USING_THIS_LIBRARY.md'
PROBE = 'scripts/library_index_probe.mjs'
KIT_DIR = 'components/kit'
RENDER_CLI = 'scripts/render_component.py'
GET_FLAGS = 'scripts/get_flags.py'
SKILL_DIR = 'skill/design-reference-library'
AGENTS_SNIPPET = 'docs/AGENTS_SNIPPET.md'
# Tools of the index: id, the file the record names, the command to start with, default title, travels with every export.
TOOLS = [
    ('render-cli', RENDER_CLI, f'python {RENDER_CLI} --help', 'Render CLI', False),
    ('get-flags', GET_FLAGS, f'python {GET_FLAGS} --list', 'Country flags', False),
    ('consumer-skill', f'{SKILL_DIR}/SKILL.md', f'python {SKILL_DIR}/scripts/library_items.py', 'Consumer skill', True),
    ('check-consumer-page', f'{SKILL_DIR}/scripts/check_consumer_page.py', f'python {SKILL_DIR}/scripts/check_consumer_page.py <url-or-file>', 'Consumer page check', True),
    ('check-consumer-report', f'{SKILL_DIR}/scripts/check_consumer_report.py', f'python {SKILL_DIR}/scripts/check_consumer_report.py <report.md>', 'Consumer report check', True),
]
LIBRARY_LICENCE = 'LICENSE'
SCHEMA_VERSION = 1

KIND_ORDER = ['component', 'kit', 'design-system', 'token-data', 'page', 'tool']
# How an example page hosts the item (primary.host): box = reference width and height, clipped; aspect = reference
# width with the reference aspect ratio; width = reference width, own height; fluid = full width, own height;
# inline = inline-block (in-cell graphics); page = the item is the page (owns the window scroll).
HOST_MODES = ['box', 'aspect', 'width', 'fluid', 'inline', 'page']
FIXTURE_PATH = re.compile(r'^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*|\[\d+\])*$')
DEMO_CHROME = re.compile(r'^(demo|specimen)\b.*\.css$')
LICENCE_FILE = re.compile(r'^(LICEN[CS]E|OFL|NOTICE|COPYING)([-._].*)?$', re.IGNORECASE)

# Tag guesses for items that have no entry in the meta file yet (substring of id/title -> tag).
TAG_HINTS = [
    ('kpi-row', 'kpi-row'), ('kpi', 'kpi-card'), ('card', 'kpi-card'), ('dashboard', 'dashboard-page'), ('page', 'dashboard-page'),
    ('shell', 'page-shell'), ('line', 'chart-line'), ('trend', 'chart-line'), ('bar', 'chart-bar'), ('column', 'chart-bar'),
    ('radar', 'radar'), ('spark', 'sparkline'), ('pill', 'delta-pill'), ('delta', 'delta-pill'), ('table', 'table'),
    ('rank', 'ranking'), ('insight', 'insight-panel'), ('notif', 'notifications'), ('filter', 'filter-panel'), ('slicer', 'filter-panel'),
    ('nav', 'navigation'), ('toggle', 'toggle'), ('tutorial', 'tutorial-overlay'), ('scrolly', 'scrollytelling'),
    ('token', 'design-tokens'), ('theme', 'design-tokens'), ('map', 'map'), ('donut', 'chart-other'), ('waffle', 'chart-other'),
    ('chart', 'chart-other'),
]


class BuildError(Exception):
    pass


def read(rel: str) -> str:
    return (ROOT / rel).read_text(encoding='utf-8')


def exists(rel: str | None) -> bool:
    return bool(rel) and (ROOT / rel).is_file()


# --------------------------------------------------------------------------- reference parsing
JS_FROM = re.compile(r'''^[ \t]*(?:import|export)\b[^;'"`=()]*?\bfrom\s*(['"])([^'"\n]+)\1''', re.MULTILINE)
JS_BARE = re.compile(r'''^[ \t]*import\s*(['"])([^'"\n]+)\1''', re.MULTILINE)
JS_DYNAMIC = re.compile(r'''\bimport\s*\(\s*(['"])([^'"\n]+)\1\s*\)''')
JS_DYNAMIC_ANY = re.compile(r'\bimport\s*\(')
JS_BLOCK_COMMENT = re.compile(r'^[ \t]*/\*.*?\*/', re.MULTILINE | re.DOTALL)
CSS_COMMENT = re.compile(r'/\*.*?\*/', re.DOTALL)
# A quoted url("...") may contain the other quote character and nested url(...) text (SVG data URIs).
CSS_URL = re.compile(r'''url\(\s*(?:"([^"]*)"|'([^']*)'|([^'")\s][^)]*?))\s*\)''')
CSS_IMPORT_BARE = re.compile(r'''@import\s+(?:"([^"]*)"|'([^']*)')''')
HTML_COMMENT = re.compile(r'<!--.*?-->', re.DOTALL)
HTML_LINK = re.compile(r'<link\b[^>]*>', re.IGNORECASE)
HTML_ATTR = re.compile(r'''([\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')''')


def js_specifiers(text: str) -> tuple[list[str], int]:
    """Module specifiers of static imports, re-exports and literal dynamic imports; count of non-literal dynamic imports."""
    code = JS_BLOCK_COMMENT.sub('', text)
    found = [m.group(2) for m in JS_FROM.finditer(code)] + [m.group(2) for m in JS_BARE.finditer(code)]
    literal = [m.group(2) for m in JS_DYNAMIC.finditer(code)]
    # "import(" inside the stripped line comments / strings is rare; a non-literal dynamic import cannot be followed.
    opaque = len(JS_DYNAMIC_ANY.findall(code)) - len(literal)
    return found + literal, max(opaque, 0)


def css_url_value(match: re.Match) -> str:
    return next(g for g in match.groups() if g is not None).strip()


def css_references(text: str) -> list[str]:
    code = CSS_COMMENT.sub('', text)
    refs = [css_url_value(m) for m in CSS_URL.finditer(code)]  # includes @import url(...)
    refs += [(m.group(1) if m.group(1) is not None else m.group(2)).strip() for m in CSS_IMPORT_BARE.finditer(code)]
    return [r for r in refs if r]


def html_stylesheets(text: str) -> list[str]:
    out = []
    for tag in HTML_LINK.findall(HTML_COMMENT.sub('', text)):
        attrs = {m.group(1).lower(): (m.group(2) if m.group(2) is not None else m.group(3)) for m in HTML_ATTR.finditer(tag)}
        if 'stylesheet' in attrs.get('rel', '').lower().split() and attrs.get('href'):
            out.append(attrs['href'])
    return out


HTML_SCRIPT = re.compile(r'<script\b([^>]*)>(.*?)</script>', re.IGNORECASE | re.DOTALL)


def html_modules(rel: str, text: str) -> tuple[list[str], list[str]]:
    """Local script files a page loads (src) and local modules its inline module scripts import."""
    sources, imported = [], []
    for attrs_text, body in HTML_SCRIPT.findall(HTML_COMMENT.sub('', text)):
        attrs = {m.group(1).lower(): (m.group(2) if m.group(2) is not None else m.group(3)) for m in HTML_ATTR.finditer(attrs_text)}
        if attrs.get('src'):
            target = resolve(rel, attrs['src'], css=True)
            if target:
                sources.append(target)
        elif attrs.get('type', '').lower() == 'module':
            imported += [t for t in (resolve(rel, spec) for spec in js_specifiers(body)[0]) if t]
    return sources, imported


def classify(spec: str) -> str:
    if spec.startswith(('data:', '#')):
        return 'inline'
    if re.match(r'^[a-zA-Z][a-zA-Z0-9+.-]*:', spec) or spec.startswith('//'):
        return 'external'
    if spec.startswith(('./', '../')):
        return 'relative'
    if spec.startswith('/'):
        return 'root'
    return 'bare'


def resolve(base_rel: str, spec: str, *, css: bool = False) -> str | None:
    """Repository-relative path of a local reference, or None when it is not a local file reference."""
    kind = classify(spec)
    if kind in ('inline', 'external'):
        return None
    clean = spec.split('#', 1)[0].split('?', 1)[0]
    if kind == 'root':
        target = posixpath.normpath(clean.lstrip('/'))
    elif kind == 'relative' or css:  # CSS and HTML resolve bare names relative to the file
        target = posixpath.normpath(posixpath.join(posixpath.dirname(base_rel), clean))
    else:
        return None
    if target.startswith('../') or target == '..':
        raise BuildError(f'{base_rel}: reference leaves the repository: {spec}')
    return target


def closure(starts: list[str]) -> dict:
    """Follow ES imports and CSS @import/url() from the start files. Returns files in discovery order."""
    files: list[str] = []
    external: list[dict] = []
    opaque: list[str] = []
    edges: dict[str, list[str]] = {}
    queue = [s for s in starts if s]
    seen = set()
    while queue:
        rel = queue.pop(0)
        if rel in seen:
            continue
        seen.add(rel)
        if not exists(rel):
            raise BuildError(f'missing file in dependency closure: {rel}')
        files.append(rel)
        suffix = posixpath.splitext(rel)[1].lower()
        targets: list[str] = []
        if suffix in ('.mjs', '.js'):
            specs, n_opaque = js_specifiers(read(rel))
            if n_opaque:
                opaque.append(rel)
            for spec in specs:
                target = resolve(rel, spec)
                if target is None:
                    if classify(spec) != 'inline':
                        external.append({'from': rel, 'specifier': spec})
                else:
                    targets.append(target)
        elif suffix == '.css':
            for spec in css_references(read(rel)):
                target = resolve(rel, spec, css=True)
                if target is None:
                    if classify(spec) == 'external':
                        external.append({'from': rel, 'specifier': spec})
                else:
                    targets.append(target)
        edges[rel] = targets
        for target in targets:
            if not exists(target):
                raise BuildError(f'{rel}: unresolved local reference {target}')
            queue.append(target)
    return {'files': files, 'external': external, 'opaque_dynamic_imports': opaque, 'edges': edges}


# --------------------------------------------------------------------------- fonts and licences
DOC_LINK = re.compile(r'\]\(([^)\s#]+)(?:#[^)]*)?\)')


def page_closure(rel: str) -> list[str]:
    """An HTML page of the library and everything local it loads: stylesheets, scripts, modules, fonts."""
    text = read(rel)
    sheets = [t for t in (resolve(rel, href, css=True) for href in html_stylesheets(text)) if t]
    scripts, imported = html_modules(rel, text)
    return list(dict.fromkeys([rel] + closure(sheets + scripts + imported)['files']))


def linked_files(docs: list[str], other_looks: set[str] = frozenset()) -> tuple[list[str], list[str]]:
    """(pages, files): what the documents of an item link to inside its own folder - live pages, modules, input
    schemas - with everything the pages load. An export carries them, so that a link in a README or USAGE page
    works in the copy too. Links to docs/, catalog/, tests/ and to other items lead back into the library.
    A page that shows a stylesheet of `other_looks` (the specimen of all three design systems) is left out."""
    pages: list[str] = []
    files: list[str] = []
    for doc in docs:
        own = posixpath.dirname(doc) + '/'
        for spec in DOC_LINK.findall(read(doc)) if doc.endswith('.md') else []:
            target = resolve(doc, spec, css=True)
            suffix = posixpath.splitext(target or '')[1]
            if not target or not target.startswith(own) or suffix not in ('.html', '.mjs', '.json') or not (ROOT / target).is_file():
                continue
            found = page_closure(target) if suffix == '.html' else closure([target])['files']
            if other_looks & set(found):
                continue
            if suffix == '.html' and target not in pages:
                pages.append(target)
            files += [f for f in found if f not in files]
    return sorted(pages), sorted(files)


FONT_FACE = re.compile(r'@font-face\s*\{(.*?)\}', re.DOTALL)


def font_catalogue() -> dict[str, dict]:
    """family -> {stylesheet, files} for every @font-face declared under components/."""
    families: dict[str, dict] = {}
    for sheet in sorted((ROOT / 'components').rglob('*.css')):
        rel = sheet.relative_to(ROOT).as_posix()
        text = CSS_COMMENT.sub('', sheet.read_text(encoding='utf-8'))
        for block in FONT_FACE.findall(text):
            family = re.search(r'''font-family\s*:\s*(['"]?)([^'";]+)\1''', block)
            if not family:
                continue
            urls = [resolve(rel, css_url_value(m), css=True) for m in CSS_URL.finditer(block)]
            entry = families.setdefault(family.group(2).strip(), {'stylesheet': rel, 'files': []})
            entry['files'] += [u for u in urls if u and u not in entry['files']]
    return families


def describe_licence(rel: str) -> dict:
    text = read(rel)
    head = text[:1200]
    if 'SIL OPEN FONT LICENSE' in text.upper():
        spdx = 'OFL-1.1'
    elif text.startswith('ISC License'):
        spdx = 'ISC AND MIT' if 'The MIT License' in text else 'ISC'
    elif re.search(r'\bMIT License\b', head) or 'Permission is hereby granted, free of charge' in head:
        spdx = 'MIT'
    else:
        spdx = 'UNKNOWN'
    line = next((ln.strip() for ln in text.splitlines() if re.match(r'\s*Copyright\b', ln)), None)
    return {'file': rel, 'spdx': spdx, 'copyright': line}


def licence_files_near(files: list[str], named: list[str]) -> list[str]:
    """Licence files that sit beside the given files. A folder that holds a licence copy named by the catalog
    entry contributes only the named copies (one folder can hold licences of several upstreams)."""
    found = []
    for folder in sorted({posixpath.dirname(f) for f in files}):
        directory = ROOT / folder
        if not directory.is_dir():
            continue
        here = [c.relative_to(ROOT).as_posix() for c in sorted(directory.iterdir()) if c.is_file() and LICENCE_FILE.match(c.name)]
        chosen = [f for f in here if f in named]
        found += chosen or here
    return found


# --------------------------------------------------------------------------- code signals
def strip_js_comments(text: str) -> str:
    """Good enough for word scans (not for parsing): drops /* */ blocks and whole-line // comments."""
    return re.sub(r'^[ \t]*//.*$', '', re.sub(r'/\*.*?\*/', '', text, flags=re.DOTALL), flags=re.MULTILINE)


def code_signals(modules: list[str], styles: list[str]) -> dict:
    """Facts found in the item's stylesheets and in the modules of its own folder (shared helpers are not scanned)."""
    css = '\n'.join(CSS_COMMENT.sub('', read(f)) for f in styles)
    js = '\n'.join(strip_js_comments(read(f)) for f in modules)
    container = sorted({re.sub(r'\s+', ' ', m.group(1)).strip() for m in re.finditer(r'@container[^({]*\(([^)]*)\)', css)},
                       key=lambda s: [-int(n) for n in re.findall(r'\d+', s)] or [0])
    widths = sorted({re.sub(r'\s+', ' ', m.group(1)).strip() for m in re.finditer(r'@media[^{]*?\(((?:max|min)-width:[^)]*)\)', css)},
                    key=lambda s: [-int(n) for n in re.findall(r'\d+', s)] or [0])
    return {
        'container_queries': container,
        'viewport_queries': widths,
        'reduced_motion': 'prefers-reduced-motion' in css or 'prefers-reduced-motion' in js,
        'forced_colors': 'forced-colors' in css,
        'focus_styles': ':focus-visible' in css or ':focus' in css,
        'aria_markup': bool(re.search(r'aria-[a-z]+\s*=|role\s*=', js)),
        'print_styles': bool(re.search(r'@media[^{]*\bprint\b', css)),
    }


def custom_properties(styles: list[str]) -> dict:
    """Custom properties the stylesheets declare: what a consumer can override (names listed when there are few)."""
    names: list[str] = []
    for sheet in styles:
        for match in re.finditer(r'(?:^|[{;\s])(--[A-Za-z0-9_-]+)\s*:', CSS_COMMENT.sub('', read(sheet))):
            if match.group(1) not in names:
                names.append(match.group(1))
    prefixes = sorted({re.match(r'--[A-Za-z0-9]+-?', n).group(0) for n in names})
    return {'count': len(names), 'prefixes': prefixes, **({'names': sorted(names)} if len(names) <= 40 else {})}


# --------------------------------------------------------------------------- item assembly
def optional_file(folder: str, names: list[str]) -> str | None:
    for name in names:
        rel = posixpath.join(folder, name)
        if exists(rel):
            return rel
    return None


def guess_tags(item_id: str, title: str, kind: str) -> list[str]:
    text = f'{item_id} {title}'.lower()
    tags = []
    for needle, tag in TAG_HINTS:
        if needle in text and tag not in tags:
            tags.append(tag)
    if kind == 'page' and 'dashboard-page' not in tags:
        tags.insert(0, 'dashboard-page')
    if kind == 'design-system' and 'design-tokens' not in tags:
        tags.insert(0, 'design-tokens')
    return tags or ['uncategorised']


def reference_sizes(entry: dict) -> list[dict]:
    """Reference boxes of an entry: [w, h], a list of such pairs, or a mapping name -> [w, h]."""
    size = (entry.get('upstream_reconstruction') or {}).get('size_css_px')

    def pair(value, name=None):
        if isinstance(value, (list, tuple)) and len(value) == 2 and all(isinstance(v, (int, float)) and not isinstance(v, bool) for v in value):
            return {'width': value[0], 'height': value[1], **({'name': name} if name else {})}
        return None
    if isinstance(size, dict):
        pairs = [pair(v, k) for k, v in size.items()]
    elif isinstance(size, list) and size and isinstance(size[0], (list, tuple)):
        pairs = [pair(v) for v in size]
    else:
        pairs = [pair(size)] if size else []
    return [p for p in pairs if p]


def seed_from_pattern(entry: dict) -> dict:
    a = entry.get('adaptation') or {}
    s = entry.get('source') or {}
    own = describe_licence(LIBRARY_LICENCE)
    pinned = bool(s.get('repository') and s.get('commit'))
    reference = {k: s[k] for k in ('reference_url', 'record', 'record_id', 'notes') if s.get(k)} or None
    deviations = entry.get('deviations') or []
    material = [d for d in deviations if d.get('material')]
    evidence = entry.get('evidence') or {}
    kind = entry.get('kind') or 'component'
    return {
        'id': entry['id'], 'kind': kind, 'catalog_title': entry['name'], 'origin': PATTERNS,
        'entrypoint': a.get('entrypoint') or a.get('engine'),
        'style': a.get('style'),
        'declared_styles': list(a.get('requires_styles') or []) + ([a['fonts']] if a.get('fonts') else []),
        'declared_exports': list(a.get('exports') or []),
        'fixtures': a.get('fixtures'), 'demo': a.get('demo'), 'source_doc': a.get('provenance'),
        'tokens_module': a.get('tokens_module'),
        'upstream': {'repository': s['repository'], 'commit': s['commit'],
                     'url': f"https://github.com/{s['repository']}/tree/{s['commit']}"} if pinned else None,
        # No pinned upstream and no licence copy: nothing was copied, the code is this library's own.
        'licence': ({'spdx': s.get('license'), 'copyright': s.get('copyright'), 'file': s.get('license_copy')} if s.get('license_copy')
                    else {'spdx': own['spdx'], 'copyright': own['copyright'], 'file': LIBRARY_LICENCE}),
        'reference': reference,
        'status': {'fidelity': entry['fidelity_status'], 'qa': entry['qa_status'], 'reviewer_verdict': entry.get('reviewer_verdict'),
                   'approved': entry['fidelity_status'] == 'SOURCE_FAITHFUL' and entry.get('reviewer_verdict') == 'ACCEPTED'},
        'deviations': {'total': len(deviations), 'material': len(material), 'material_ids': [d.get('id') for d in material],
                       'material_accepted': sum(1 for d in material if d.get('reviewer_acceptance') == 'ACCEPTED')},
        'not_run': list(entry.get('not_run') or []),
        'evidence': list(evidence.get('reports') or ([evidence['report']] if evidence.get('report') else [])),
        'reference_sizes': reference_sizes(entry),
    }


def token_data_seeds(pattern_seeds: list[dict], entries: list[dict]) -> list[dict]:
    """One item per distinct tokens module named by design-system entries."""
    by_module: dict[str, list[dict]] = {}
    for seed in pattern_seeds:
        if seed.get('tokens_module'):
            by_module.setdefault(seed['tokens_module'], []).append(seed)
    seeds = []
    for module, sources in sorted(by_module.items()):
        stem = posixpath.splitext(posixpath.basename(module))[0]
        item_id = 'design-tokens-data' if len(by_module) == 1 else f'design-tokens-data-{stem}'

        def common(key, sub):
            values = {s[key][sub] for s in sources}
            return values.pop() if len(values) == 1 else 'MIXED'
        seeds.append({
            'id': item_id, 'kind': 'token-data', 'catalog_title': 'Design tokens as data', 'origin': PATTERNS,
            'entrypoint': module, 'style': None, 'declared_styles': [], 'declared_exports': [],
            'fixtures': None, 'demo': sources[0]['demo'], 'source_doc': sources[0]['source_doc'], 'tokens_module': None,
            'upstream': None,
            'upstreams': [s['upstream'] for s in sources if s['upstream']],
            'licence': {'spdx': common('licence', 'spdx'), 'copyright': common('licence', 'copyright'), 'file': None,
                        'files': [s['licence']['file'] for s in sources]},
            'status': {'fidelity': common('status', 'fidelity'), 'qa': common('status', 'qa'), 'reviewer_verdict': common('status', 'reviewer_verdict'),
                       'approved': all(s['status']['approved'] for s in sources)},
            'deviations': {'total': sum(s['deviations']['total'] for s in sources), 'material': sum(s['deviations']['material'] for s in sources),
                           'material_ids': [f"{s['id']}:{d}" for s in sources for d in s['deviations']['material_ids']],
                           'material_accepted': sum(s['deviations']['material_accepted'] for s in sources)},
            'not_run': sorted({n for s in sources for n in s['not_run']}),
            'evidence': sorted({e for s in sources for e in s['evidence']}),
            'reference_sizes': [], 'derived_from': [s['id'] for s in sources],
        })
    return seeds


def kit_pins() -> dict[str, dict]:
    """Repository name -> pin, for every source a kit may carry a licence copy of: the forks and the vendored sources."""
    pinned = json.loads(read('catalog/upstreams.json'))
    return {f['upstream'].split('/')[1]: f for f in pinned['forks'] + pinned.get('vendored', [])}


def kit_origin(folder: str) -> tuple[dict | None, dict]:
    """Upstream pin and licence copies of a kit: every LICENSE-<repository name>.txt next to it that catalog/upstreams.json
    pins. The first one is the kit's own upstream; `files` holds all, so that each copy is exported and noticed."""
    pins = kit_pins()
    copies = [p for p in sorted((ROOT / folder).glob('LICENSE-*.txt')) if p.stem[len('LICENSE-'):] in pins]
    if copies:
        path = copies[0]
        pin = pins[path.stem[len('LICENSE-'):]]
        rel = path.relative_to(ROOT).as_posix()
        told = describe_licence(rel)
        return ({'repository': pin['upstream'], 'commit': pin['upstream_sha'], 'url': f"https://github.com/{pin['upstream']}/tree/{pin['upstream_sha']}"},
                {'spdx': told['spdx'], 'copyright': told['copyright'], 'file': rel, 'files': [p.relative_to(ROOT).as_posix() for p in copies]})
    return None, {'spdx': None, 'copyright': None, 'file': None}


def kit_upstreams(seed: dict) -> None:
    """A kit whose meta entry says "several_upstreams": true is drawn from every upstream it carries a licence copy
    of (one style each): it names them all in `upstreams`, as the token data item does, and has no single `upstream`."""
    pins = kit_pins()
    copies = [f for f in seed['licence'].get('files') or [] if posixpath.basename(f)[len('LICENSE-'):-len('.txt')] in pins]
    if len(copies) < 2:
        raise BuildError(f"{seed['id']}: several_upstreams needs two or more pinned LICENSE-<repository>.txt copies beside the kit, found {len(copies)}")
    told = [describe_licence(f) for f in copies]

    def common(key):
        values = {t[key] for t in told}
        return values.pop() if len(values) == 1 else 'MIXED'
    seed['upstream'] = None
    seed['upstreams'] = []
    for f in copies:
        pin = pins[posixpath.basename(f)[len('LICENSE-'):-len('.txt')]]
        seed['upstreams'].append({'repository': pin['upstream'], 'commit': pin['upstream_sha'], 'url': f"https://github.com/{pin['upstream']}/tree/{pin['upstream_sha']}"})
    seed['licence'] = {'spdx': common('spdx'), 'copyright': common('copyright'), 'file': None, 'files': copies}


def kit_seeds(taken_entrypoints: set[str]) -> list[dict]:
    """Discover components/kit items (folder per item, or one module per item). Absent folder -> no items."""
    base = ROOT / KIT_DIR
    if not base.is_dir():
        return []
    skip = re.compile(r'^(fixtures|demo|index)$|(\.test|\.fixtures|-fixtures|-demo)$')
    found: list[tuple[str, str, str]] = []  # (name, folder, entry)
    for child in sorted(base.iterdir()):
        if child.name.startswith(('.', '_')) or child.name in ('tests', 'test', 'demo', 'node_modules'):
            continue
        if child.is_dir():
            folder = child.relative_to(ROOT).as_posix()
            entry = optional_file(folder, [f'{child.name}.mjs', 'index.mjs', f'kit-{child.name}.mjs'])
            if not entry:
                modules = [m.name for m in sorted(child.glob('*.mjs')) if not skip.search(m.stem)]
                entry = posixpath.join(folder, modules[0]) if len(modules) == 1 else None
            if entry:
                found.append((child.name, folder, entry))
        elif child.suffix == '.mjs' and not skip.search(child.stem):
            found.append((child.stem, KIT_DIR, child.relative_to(ROOT).as_posix()))
    seeds = []
    for name, folder, entry in found:
        if entry in taken_entrypoints:
            continue
        stem = posixpath.splitext(posixpath.basename(entry))[0]
        own_folder = folder != KIT_DIR
        upstream, licence = kit_origin(folder)
        seeds.append({
            'id': name if name.startswith('kit-') else f'kit-{name}', 'kind': 'kit', 'catalog_title': name.replace('-', ' ').title(), 'origin': KIT_DIR,
            'entrypoint': entry,
            'style': optional_file(folder, [f'{stem}.css', f'{name}.css'] + ([f'kit-{name}.css', 'index.css', 'kit.css'] if own_folder else ['kit.css'])),
            'declared_styles': [], 'declared_exports': [],
            'fixtures': optional_file(folder, [f'{stem}.fixtures.mjs', f'{stem}-fixtures.mjs'] + (['fixtures.mjs'] if own_folder else [f'fixtures/{stem}.mjs'])),
            'demo': optional_file(folder, [f'{stem}.demo.html', f'{stem}-demo.html'] + (['demo.html'] if own_folder else [f'demo/{stem}.html'])),
            'source_doc': optional_file(folder, ['SOURCE.md', 'README.md'] if own_folder else [f'{stem}.SOURCE.md', 'SOURCE.md']),
            'tokens_module': None, 'upstream': upstream,
            'licence': licence,
            'status': {'fidelity': None, 'qa': None, 'reviewer_verdict': None, 'approved': False},
            'deviations': {'total': 0, 'material': 0, 'material_ids': [], 'material_accepted': 0},
            'not_run': [], 'evidence': [], 'reference_sizes': [],
        })
    return seeds


def run_probe(seeds: list[dict], meta_items: dict) -> dict:
    node = shutil.which('node')
    if not node:
        raise BuildError('node not found on PATH: the index needs Node.js 18+ to inspect exports and SSR safety')
    spec = {'root': str(ROOT), 'items': [
        {'id': s['id'], 'entrypoint': s['entrypoint'] if (s['entrypoint'] or '').endswith(('.mjs', '.js')) else None,
         'fixtures': s['fixtures'], 'primary': (meta_items.get(s['id']) or {}).get('primary'), 'kit': s['kind'] == 'kit'}
        for s in seeds]}
    done = subprocess.run([node, str(ROOT / PROBE)], input=json.dumps(spec).encode('utf-8'), capture_output=True, cwd=str(ROOT))
    if done.returncode != 0:
        raise BuildError(f'probe failed: {done.stderr.decode("utf-8", "replace")[-800:]}')
    result = json.loads(done.stdout.decode('utf-8'))
    if result['dom_globals_present']:
        raise BuildError(f'probe ran with DOM globals {result["dom_globals_present"]}: SSR detection would be meaningless')
    return {item['id']: item for item in result['items']}


def dom_access(error: str | None) -> bool:
    return bool(error) and bool(re.search(r'\b(document|window|navigator|HTMLElement|localStorage|matchMedia|requestAnimationFrame|getComputedStyle|ResizeObserver|IntersectionObserver)\b.*is not defined', error))


CALLBACK_USED = re.compile(r'\bopts\??\.(on[A-Z]\w*)')
CALLBACK_TAKEN = re.compile(r'\{([^{}]*)\}\s*=\s*\{\}\s*\)')  # function wire(target, { onSelect } = {})


def kit_parts(seed: dict, probe: dict, modules: list[str], problems: list[str]) -> list[dict]:
    """The parts of a kit, each with its own call: from the kit's exports and its registry (KIT_RENDERERS), read by the
    probe. The module that holds a part describes its input; the callbacks are the on... options that module reads."""
    folder = posixpath.dirname(seed['entrypoint']) + '/'
    sources = {m: strip_js_comments(read(m)) for m in modules if m.startswith(folder)}
    parts = []
    for part in probe.get('parts') or []:
        wanted = re.compile(r'^export (?:function|const) ' + re.escape(part['mount'] or part['render']) + r'\b', re.MULTILINE)
        module = next((m for m, text in sources.items() if wanted.search(text)), None)
        if not module:
            problems.append(f"{seed['id']}: no module of the kit declares {part['mount'] or part['render']}")
            continue
        code = sources[module]
        callbacks = CALLBACK_USED.findall(code)
        for names in CALLBACK_TAKEN.findall(code):
            callbacks += re.findall(r'\bon[A-Z]\w*', names)
        if part['example'] and not part['example_ok']:
            problems.append(f"{seed['id']}: {part['render']} does not render {part['example']}: {part['example_error']}")
        parts.append({'name': part['name'], 'mount': part['mount'], 'render': part['render'], 'args': part['args'],
                      'callbacks': list(dict.fromkeys(callbacks)) if part['mount'] else [], 'example': part['example'], 'module': module})
    return parts


def build_item(seed: dict, meta: dict, probe: dict, fonts: dict, demo_owners: dict, problems: list[str], notes: list[str]) -> dict:
    item_id = seed['id']
    curated = meta['items'].get(item_id)
    entry = seed['entrypoint']
    folder = posixpath.dirname(entry or seed['style'] or seed['source_doc'] or '')

    # --- modules
    js = closure([entry]) if entry else {'files': [], 'external': [], 'opaque_dynamic_imports': [], 'edges': {}}
    modules = js['files']

    # --- stylesheets to link: the demo page is the author's tested combination when it belongs to this item only
    declared = [s for s in seed['declared_styles'] + ([seed['style']] if seed['style'] else []) if s]
    for sheet in declared:
        if not exists(sheet):
            raise BuildError(f'{item_id}: declared stylesheet missing: {sheet}')
    linked: list[str] = []
    if seed['demo'] and exists(seed['demo']) and demo_owners.get(seed['demo']) == [item_id]:
        for href in html_stylesheets(read(seed['demo'])):
            target = resolve(seed['demo'], href, css=True)
            if target and exists(target) and not DEMO_CHROME.match(posixpath.basename(target)):
                linked.append(target)
    demo_scripts: list[str] = []
    demo_imports: list[str] = []
    if linked or (seed['demo'] and exists(seed['demo']) and demo_owners.get(seed['demo']) == [item_id]):
        demo_scripts, demo_imports = html_modules(seed['demo'], read(seed['demo']))
    css = list(dict.fromkeys(linked if seed['style'] in linked else []))
    for sheet in declared:
        if sheet not in css:
            css.append(sheet)
    font_sheets = {f['stylesheet'] for f in fonts.values()}
    undeclared = [s for s in css if s not in declared and s not in font_sheets]
    if undeclared and seed['origin'] == PATTERNS:
        notes.append(f'{item_id}: stylesheet(s) linked by the demo but not declared in {PATTERNS} adaptation: {", ".join(undeclared)}')

    # --- fonts: families declared by an @font-face in this library and named in the item's own code
    own_styles = closure([s for s in css if s not in font_sheets])['files']
    scan = '\n'.join([strip_js_comments(read(f)) for f in modules] + [CSS_COMMENT.sub('', read(f)) for f in own_styles])
    p = probe.get(item_id) or {}
    draws = bool(css) or any(e['kind'] in ('render', 'mount') for e in p.get('exports') or [])
    # An item that neither has a stylesheet nor renders anything (tokens as data) only names fonts as values.
    families = sorted(f for f in fonts if re.search(r'(?<![\w-])' + re.escape(f) + r'(?![\w-])', scan)) if draws else []
    needed_sheets = sorted({fonts[f]['stylesheet'] for f in families})
    css = [s for s in css if s not in font_sheets or s in needed_sheets]
    css = needed_sheets + [s for s in css if s not in needed_sheets]
    for sheet in sorted(set(seed['declared_styles']) & font_sheets - set(needed_sheets)):
        notes.append(f'{item_id}: {sheet} is declared but no font family it defines is named in the item code')
    system_fonts = sorted(f for f in ('Segoe UI', 'DIN') if re.search(r'(?<![\w-])' + re.escape(f) + r'(?![\w-])', scan))

    css_closure = closure(css)
    styles = [f for f in css_closure['files'] if f.endswith('.css')]
    assets = [f for f in css_closure['files'] if not f.endswith('.css')]
    runtime = sorted(set(modules) | set(styles) | set(assets))
    external = js['external'] + css_closure['external']
    if external:
        problems.append(f'{item_id}: non-local references in the closure: {external[:3]}')
    if js['opaque_dynamic_imports']:
        problems.append(f'{item_id}: dynamic import with a computed specifier in {js["opaque_dynamic_imports"]}: closure may be incomplete')

    # --- fixtures, companions, docs, licences
    fixtures_closure = closure([seed['fixtures']])['files'] if seed['fixtures'] else []
    # Companions: library modules the item's own demo loads besides the entry module and the fixtures
    # (optional glue such as a tutorial wired to a page). Demo scripts themselves are not companions.
    companions: list[str] = []
    if entry and (demo_scripts or demo_imports):
        demo_closure = closure([f for f in demo_scripts + demo_imports if exists(f) and f.endswith(('.mjs', '.js'))])['files']
        companions = sorted(set(demo_closure) - set(demo_scripts) - set(modules) - set(fixtures_closure))
    usage = optional_file(folder, ['USAGE.md', f'USAGE.{item_id}.md', f'{item_id}.USAGE.md'])
    stem = posixpath.splitext(posixpath.basename(entry))[0] if entry else item_id
    schema = optional_file(folder, [f'{item_id}.input.schema.json', f'{stem}.input.schema.json', 'input.schema.json'])
    # A design system may carry a DESIGN.md (scripts/build_design_md.py): DESIGN-<name>.md beside its stylesheet.
    design = optional_file(folder, [f"DESIGN-{item_id.removeprefix('design-system-')}.md"]) if seed['kind'] == 'design-system' else None
    # Its tokens under the names of shadcn/ui and Tailwind (scripts/build_token_bridges.py): stylesheets to load when wanted.
    look_name = item_id.removeprefix('design-system-')
    token_names = [f for f in (f'{folder}/shadcn-{look_name}.css', f'{folder}/tailwind-{look_name}.css') if seed['kind'] == 'design-system' and exists(f)]
    docs = [d for d in (seed['source_doc'], usage, schema, design) if d]
    for doc in docs:
        if not exists(doc):
            raise BuildError(f'{item_id}: missing {doc}')
    other_looks = {s for s in seed.get('other_looks') or [] if s not in css}
    pages, page_files = linked_files(docs, other_looks)
    named = [f for f in [seed['licence'].get('file')] + list(seed['licence'].get('files') or []) if f]
    notice_files = list(dict.fromkeys(named + licence_files_near(runtime + fixtures_closure + companions + page_files, named) + [LIBRARY_LICENCE]))
    notices = [describe_licence(f) for f in notice_files]
    export_files = sorted(set(runtime) | set(fixtures_closure) | set(companions) | set(docs) | set(token_names) | set(page_files) | set(notice_files))

    # --- exports and SSR, from the Node probe
    exports = {k: [] for k in ('render', 'mount', 'compute', 'function', 'constant')}
    for e in p.get('exports') or []:
        exports[e['kind']].append(e['name'])
    actual = {e['name'] for e in p.get('exports') or []}
    missing = [n for n in seed['declared_exports'] if n not in actual]
    if entry and entry.endswith('.mjs') and missing:
        problems.append(f'{item_id}: {PATTERNS} lists exports the module does not have: {missing}')
    primary_probe = p.get('primary') or {}
    renders = {r['name']: r for r in p.get('renders') or []}
    primary_render = renders.get(primary_probe.get('render') or '')
    if curated and curated.get('primary'):
        want = curated['primary']
        if want.get('fixture') and not FIXTURE_PATH.match(want['fixture']):
            problems.append(f'{item_id}: unsupported fixture path in meta: {want["fixture"]}')
        if primary_probe.get('render_declared_missing') or primary_probe.get('mount_declared_missing'):
            problems.append(f'{item_id}: meta primary names a function the module does not export: {want}')
        if primary_probe.get('fixture_resolves') is False:
            problems.append(f'{item_id}: meta primary fixture {want.get("fixture")} not found in {seed["fixtures"]}')
    if p.get('fixtures_ok') is False:
        problems.append(f'{item_id}: fixture module does not import in Node: {p.get("fixtures_error")}')

    if not entry or not entry.endswith(('.mjs', '.js')):
        ssr = {'safe': None, 'scope': 'none', 'note': 'CSS only: nothing to import or render.'}
    elif not p.get('import_ok'):
        ssr = {'safe': False, 'scope': 'import', 'note': f'Import fails in Node: {p.get("import_error")}'}
    elif not exports['render']:
        ssr = {'safe': True, 'scope': 'import', 'note': 'Imports in Node without DOM globals; the module exports no render* function.'}
    elif primary_render and primary_render.get('ok'):
        ssr = {'safe': True, 'scope': 'import+render',
               'note': f'{primary_render["name"]}({primary_render["fixture"]}) returned a non-empty string in Node without DOM globals.'}
    else:
        error = (primary_render or {}).get('error')
        ssr = {'safe': False, 'scope': 'import+render',
               'note': f'{(primary_render or {}).get("name")}: {"DOM access: " if dom_access(error) else ""}{error}'}
    ssr['render_functions'] = {
        name: ('RENDERED' if r.get('ok') else 'DOM_ACCESS' if dom_access(r.get('error')) else 'NOT_PROBED')
        for name, r in sorted(renders.items())}

    primary = None
    if primary_probe.get('render') or primary_probe.get('mount'):
        primary = {
            'render': primary_probe.get('render'), 'mount': primary_probe.get('mount'),
            'fixture_module': seed['fixtures'] if primary_probe.get('fixture') else None,
            'fixture': primary_probe.get('fixture') if primary_probe.get('fixture_resolves') else None,
            'fixture_selected_by': 'meta' if (curated or {}).get('primary', {}).get('fixture') else 'probe',
            'host': (curated or {}).get('primary', {}).get('host') or ('box' if seed['reference_sizes'] and seed['kind'] != 'page' else 'fluid'),
        }
        for key in ('render_args', 'mount_args'):
            spec = (curated or {}).get('primary', {}).get(key)
            if spec is None:
                continue
            if not (isinstance(spec, list) and all(a == 'input' or (isinstance(a, dict) and set(a) == {'value'}) for a in spec)):
                problems.append(f'{item_id}: primary.{key} must be a list of "input" or {{"value": ...}} entries')
            else:
                primary[key] = spec
        if primary['host'] not in HOST_MODES:
            problems.append(f'{item_id}: unknown primary.host "{primary["host"]}" (use one of {HOST_MODES})')
        if primary['host'] in ('box', 'aspect', 'width') and not seed['reference_sizes']:
            problems.append(f'{item_id}: primary.host "{primary["host"]}" needs a reference size')

    title = (curated or {}).get('title') or seed['catalog_title']
    tags = list((curated or {}).get('tags') or guess_tags(item_id, title, seed['kind']))
    for tag in tags:
        if tag not in meta['vocabulary']:
            problems.append(f'{item_id}: tag "{tag}" is not in the vocabulary')
    sizes = seed['reference_sizes']
    uses_items = []  # filled by the caller (needs every entrypoint)

    return {
        'id': item_id,
        'kind': seed['kind'],
        'title': title,
        'catalog_title': seed['catalog_title'],
        'use_for': (curated or {}).get('use_for') or seed['catalog_title'],
        'not_for': (curated or {}).get('not_for'),
        'tags': tags,
        'curated': bool(curated),
        'exportable': True,
        'entrypoint': entry,
        'exports': exports,
        'primary': primary,
        'css': css,
        'fonts': {'families': families, 'stylesheets': needed_sheets,
                  'files': sorted({f for fam in families for f in fonts[fam]['files']}), 'system_fonts_named': system_fonts},
        'dependencies': {'modules': modules, 'styles': styles, 'assets': assets, 'closure': runtime, 'companions': companions,
                         'items': uses_items, 'external': external},
        'fixtures': seed['fixtures'],
        'fixtures_closure': fixtures_closure,
        'demo': seed['demo'],
        'source_doc': seed['source_doc'],
        'usage_doc': usage,
        'input_schema': schema,
        'design_doc': design,
        **({'token_names': token_names} if token_names else {}),
        'pages': pages,
        **({'parts': kit_parts(seed, p, modules, problems)} if seed['kind'] == 'kit' else {}),
        'licence': {k: v for k, v in seed['licence'].items() if k != 'files'},
        'notices': notices,
        'upstream': seed['upstream'],
        **({'upstreams': seed['upstreams']} if seed.get('upstreams') else {}),
        **({'reference': seed['reference']} if seed.get('reference') else {}),
        **({'derived_from': seed['derived_from']} if seed.get('derived_from') else {}),
        'status': seed['status'],
        'deviations': seed['deviations'],
        'not_run': seed['not_run'],
        'evidence': seed['evidence'],
        'reference_size': {'width': sizes[0]['width'], 'height': sizes[0]['height']} if sizes else None,
        **({'reference_sizes': sizes} if len(sizes) > 1 else {}),
        'ssr': ssr,
        'signals': code_signals([m for m in modules if posixpath.dirname(m) == posixpath.dirname(entry or '')], styles),
        'custom_properties': custom_properties([s for s in css if s not in font_sheets]),
        'limits': list((curated or {}).get('limits') or []),
        'export_files': export_files,
    }


def skill_files() -> list[str]:
    """Every file of the consumer skill folder (it is copied whole into each export)."""
    folder = ROOT / SKILL_DIR
    if not (folder / 'SKILL.md').is_file():
        return []
    return sorted(p.relative_to(ROOT).as_posix() for p in folder.rglob('*') if p.is_file() and '__pycache__' not in p.parts and p.suffix != '.pyc')


def tool_summary(path: str) -> str:
    """First line of a script's docstring, or the description in the front matter of a SKILL.md."""
    text = read(path)
    if path.endswith('.md'):
        match = re.search(r'^description:\s*(.+)$', text, re.MULTILINE)
        return (match.group(1).strip().split('. ')[0].rstrip('.') + '.') if match else ''
    doc = re.search(r'"""(.*?)"""', text, re.DOTALL)
    return (doc.group(1).strip().splitlines()[0] if doc else '').strip()


def tool_items(meta: dict) -> list[dict]:
    items = []
    for tool_id, script, command, title, travels in TOOLS:
        if not exists(script):
            continue
        curated = meta['items'].get(tool_id) or {}
        summary = tool_summary(script)
        closure = skill_files() if script.endswith('SKILL.md') else [script]
        items.append({
            'id': tool_id, 'kind': 'tool', 'title': curated.get('title') or title, 'catalog_title': summary or title,
            'use_for': curated.get('use_for') or summary or title, 'not_for': curated.get('not_for'),
            'tags': curated.get('tags') or ['tooling'], 'curated': bool(curated), 'exportable': False, 'with_every_export': travels,
            'entrypoint': None, 'command': command, 'script': script,
            'exports': {k: [] for k in ('render', 'mount', 'compute', 'function', 'constant')}, 'primary': None, 'css': [],
            'fonts': {'families': [], 'stylesheets': [], 'files': [], 'system_fonts_named': []},
            'dependencies': {'modules': [], 'styles': [], 'assets': [], 'closure': closure, 'companions': [], 'items': [], 'external': []},
            'fixtures': None, 'fixtures_closure': [], 'demo': None, 'source_doc': None,
            'usage_doc': None, 'input_schema': None, 'design_doc': None, 'pages': [],
            'licence': {'spdx': 'MIT', 'copyright': describe_licence(LIBRARY_LICENCE)['copyright'], 'file': LIBRARY_LICENCE},
            'notices': [describe_licence(LIBRARY_LICENCE)], 'upstream': None,
            'status': {'fidelity': None, 'qa': None, 'reviewer_verdict': None, 'approved': False},
            'deviations': {'total': 0, 'material': 0, 'material_ids': [], 'material_accepted': 0}, 'not_run': list(curated.get('not_run') or []), 'evidence': [],
            'reference_size': None, 'ssr': {'safe': None, 'scope': 'none', 'note': 'Command-line tool.', 'render_functions': {}},
            'signals': code_signals([], []), 'custom_properties': custom_properties([]), 'limits': list(curated.get('limits') or []), 'export_files': [],
        })
    return items


def consumer_skill() -> dict | None:
    """Where the skill for agents in other repositories is, and the files every export carries."""
    files = skill_files()
    if not files:
        return None
    scripts = f'{SKILL_DIR}/scripts'
    record = {
        'folder': SKILL_DIR, 'skill': f'{SKILL_DIR}/SKILL.md', 'report_template': f'{SKILL_DIR}/REPORT_TEMPLATE.md',
        'picker': f'{scripts}/library_items.py', 'page_check': f'{scripts}/check_consumer_page.py', 'report_check': f'{scripts}/check_consumer_report.py',
        'agents_snippet': AGENTS_SNIPPET, 'files': files,
        'note': 'Every export carries the files of the skill folder at the same paths, so the checks run in a project without a checkout.',
    }
    missing = [path for key, path in record.items() if key not in ('folder', 'files', 'note') and not exists(path)]
    if missing:
        raise BuildError(f'consumer skill: missing {", ".join(missing)}')
    return record


def repository_url(patterns: dict) -> str | None:
    """The library's public repository, taken from the tracker link the catalog already records."""
    match = re.match(r'(https://github\.com/[^/]+/[^/]+)', patterns.get('tracker') or '')
    return match.group(1) if match else None


def build() -> tuple[dict, list[str], list[str]]:
    patterns = json.loads(read(PATTERNS))
    meta = json.loads(read(META))
    problems: list[str] = []
    notes: list[str] = []
    entries = [e for e in patterns['entries'] if e['fidelity_status'] != 'LEGACY_GENERIC']
    seeds = [seed_from_pattern(e) for e in entries]
    seeds += token_data_seeds(seeds, entries)
    seeds += kit_seeds({s['entrypoint'] for s in seeds if s['entrypoint']})
    for seed in seeds:
        if seed['kind'] == 'kit':  # kits have no catalog entry: their open checks are curated in the meta file
            seed['not_run'] = list((meta['items'].get(seed['id']) or {}).get('not_run', []))
            if (meta['items'].get(seed['id']) or {}).get('several_upstreams'):
                kit_upstreams(seed)
    looks = {s['style'] for s in seeds if s['kind'] == 'design-system' and s['style']}
    for seed in seeds:
        if seed['kind'] == 'design-system':
            seed['other_looks'] = sorted(looks - {seed['style']})
    ids = [s['id'] for s in seeds]
    duplicates = sorted({i for i in ids if ids.count(i) > 1})
    if duplicates:
        raise BuildError(f'duplicate item ids: {duplicates}')

    fonts = font_catalogue()
    demo_owners: dict[str, list[str]] = {}
    for s in seeds:
        if s['demo']:
            demo_owners.setdefault(s['demo'], []).append(s['id'])
    probe = run_probe(seeds, meta['items'])
    items = []
    for seed in seeds:
        try:
            items.append(build_item(seed, meta, probe, fonts, demo_owners, problems, notes))
        except BuildError as error:
            raise BuildError(f'{seed["id"]}: {error}') from error
    items += tool_items(meta)

    entry_owner = {i['entrypoint']: i['id'] for i in items if i['entrypoint']}
    for item in items:
        used = {entry_owner[m] for m in item['dependencies']['modules'] if m in entry_owner and entry_owner[m] != item['id']}
        item['dependencies']['items'] = sorted(used)
        if not item['curated']:
            notes.append(f'{item["id"]}: no entry in {META}; tags guessed: {item["tags"]}')
    # The look an item belongs to: the design system that was read from the same source repository.
    systems = {i['upstream']['repository']: i['id'] for i in items if i['kind'] == 'design-system' and i.get('upstream')}
    for item in items:
        sources = [item['upstream']] if item.get('upstream') else item.get('upstreams') or []
        looks = [systems[s['repository']] for s in sources if s['repository'] in systems] if item['kind'] in ('component', 'kit', 'page') else []
        main_look = (meta['items'].get(item['id']) or {}).get('design_system') or (looks[0] if len(looks) == 1 else None)
        if looks and main_look not in looks:
            raise BuildError(f'{item["id"]}: drawn in {len(looks)} looks ({", ".join(looks)}); {META} must name the default one as "design_system"')
        item['design_system'] = main_look
        item['design_systems'] = sorted(looks)
    known = {i['id'] for i in items}
    for meta_id in meta['items']:
        if meta_id not in known:
            notes.append(f'{META}: entry "{meta_id}" matches no item in this checkout (unused until that item exists)')

    items.sort(key=lambda i: (KIND_ORDER.index(i['kind']) if i['kind'] in KIND_ORDER else len(KIND_ORDER), i['id']))
    index = {
        'schema_version': SCHEMA_VERSION,
        'generated_by': 'scripts/build_library_index.py',
        'do_not_edit': f'Generated file. Edit {META} or {PATTERNS}, then run: python scripts/build_library_index.py',
        'library': {'name': 'design-reference-library', 'repository': repository_url(patterns), 'licence': describe_licence(LIBRARY_LICENCE),
                    'third_party_notices': 'THIRD_PARTY_NOTICES.md'},
        'guide': GUIDE,
        'export_tool': 'scripts/export_component.py',
        'consumer_skill': consumer_skill(),
        'sources': [PATTERNS, META] + ([KIT_DIR] if (ROOT / KIT_DIR).is_dir() else []),
        'status_meanings': {
            'fidelity': patterns.get('fidelity_states', {}),
            'qa': patterns.get('qa_states_note', ''),
            'approved': 'true only when fidelity is SOURCE_FAITHFUL and the reviewer verdict is ACCEPTED. SOURCE_ADAPTATION_PENDING is not approved.',
            'primary.render_args / primary.mount_args': 'Present only when the call is not render(input) / mount(host, input): the arguments after the host, where "input" is the fixture value and {"value": x} is a literal.',
            'primary.host': 'How the generated example hosts the item: ' + ', '.join(HOST_MODES) + ' (box/aspect/width use reference_size).',
            'design_system': 'The design-system item read from the same source repository: its DESIGN-*.md describes the look this item is drawn in (its default look when it has several). null: no such design system, or not a visual item.',
            'design_systems': 'Every design system whose look the item can be drawn in.',
            'with_every_export': 'Tools only. true: the file is part of the consumer skill folder, which every export carries.',
            'ssr.safe': 'true: the entry module imports in Node without DOM globals and, when it exports render*, the primary render function returned a non-empty string for the default fixture. null: CSS only or a tool.',
            'custom_properties': 'Custom properties declared by the stylesheets the item links itself (not those of stylesheets it imports): the values a consumer can override. Components do not read the design-system tokens.',
            'dependencies.closure': 'Everything the entry module and the listed stylesheets load: modules, stylesheets and assets (fonts). Computed from ES imports, CSS @import and url().',
            'dependencies.companions': 'Library modules that the item demo loads besides the entry module and its fixtures (optional glue). They are exported with the item but are not needed by the entry module.',
            'pages': 'HTML pages that the README, SOURCE or USAGE page of the item links to in its own folder. They are exported with everything they load.',
            'token_names': 'Design systems only: stylesheets that give the tokens the role names of shadcn/ui and the theme names of Tailwind v4 (docs/TOKEN_NAME_MAPPING.md). Exported with the item, loaded only when wanted.',
            'parts': 'Kits only: every part with its own mount and render call, read from the kit module and its registry. args: the arguments after the host element; callbacks: the on... options its mount function reports to; example: an example input of the fixture module; module: its input is described in the comment at the top.',
            'ssr.render_functions': 'RENDERED: returned a non-empty string for some fixture. DOM_ACCESS: threw on a missing DOM global. NOT_PROBED: no fixture of the fixture module fits its signature.',
            'signals': 'Facts found in the item stylesheets and in the modules of its own folder (container and viewport queries, reduced-motion and forced-colours rules, focus styles, ARIA markup). They are not test results; see evidence for those.',
        },
        'vocabulary': meta['vocabulary'],
        'counts': {
            'items': len(items),
            'by_kind': {k: sum(1 for i in items if i['kind'] == k) for k in KIND_ORDER if any(i['kind'] == k for i in items)},
            'by_tag': {t: sum(1 for i in items if t in i['tags']) for t in meta['vocabulary'] if any(t in i['tags'] for i in items)},
            'ssr_safe': sum(1 for i in items if i['ssr']['safe'] is True),
            'ssr_safe_with_render': sum(1 for i in items if i['ssr']['safe'] is True and i['ssr']['scope'] == 'import+render'),
            'approved': sum(1 for i in items if i['status']['approved']),
        },
        'items': items,
    }
    return index, problems, notes


# --------------------------------------------------------------------------- generated documentation tables
def md_escape(text: str | None) -> str:
    return (text or '').replace('|', '\\|').replace('\n', ' ')


def decision_table(index: dict) -> str:
    items = index['items']
    lines = ['| Need | Tag | Start with (components first) | Also inside these pages |', '|---|---|---|---|']
    for tag, meaning in index['vocabulary'].items():
        tagged = [i for i in items if tag in i['tags']]
        if not tagged:
            continue
        first = [f"`{i['id']}`" for i in tagged if i['kind'] != 'page']
        pages = [f"`{i['id']}`" for i in tagged if i['kind'] == 'page']
        if not first:
            first, pages = pages, []
        lines.append(f"| {md_escape(meaning)} | `{tag}` | {', '.join(first)} | {', '.join(pages) or '-'} |")
    return '\n'.join(lines)


def item_table(index: dict) -> str:
    lines = ['| Item id | Kind | Use it for | Not for | Reference size | SSR | Fidelity / QA |', '|---|---|---|---|---|---|---|']
    for i in index['items']:
        size = f"{i['reference_size']['width']} x {i['reference_size']['height']}" if i['reference_size'] else '-'
        ssr = {True: 'yes', False: 'no', None: 'n/a'}[i['ssr']['safe']] + (' (import only)' if i['ssr']['safe'] and i['ssr']['scope'] == 'import' else '')
        status = f"{i['status']['fidelity'] or '-'} / {i['status']['qa'] or '-'}"
        lines.append(f"| `{i['id']}` | {i['kind']} | {md_escape(i['use_for'])} | {md_escape(i['not_for']) or '-'} | {size} | {ssr} | {status} |")
    return '\n'.join(lines)


def behaviour_table(index: dict) -> str:
    yes = {True: 'yes', False: '-'}
    lines = ['| Item id | Host in the example | Layout switches at (container width) | Viewport queries | Reduced motion | Forced colours | Focus styles | Own custom properties | Checks not run |',
             '|---|---|---|---|---|---|---|---|---|']
    for i in index['items']:
        if i['kind'] == 'tool':
            continue
        sig = i['signals']
        host = (i.get('primary') or {}).get('host') or '-'
        props = i['custom_properties']
        lines.append(f"| `{i['id']}` | {host} | {', '.join(sig['container_queries']) or '-'} | {', '.join(sig['viewport_queries']) or '-'} | "
                     f"{yes[sig['reduced_motion']]} | {yes[sig['forced_colors']]} | {yes[sig['focus_styles']]} | "
                     f"{(str(props['count']) + ' (' + ', '.join('`' + x + '*`' for x in props['prefixes']) + ')') if props['count'] else '-'} | {len(i['not_run'])} |")
    return '\n'.join(lines)


GENERATED = {'decision-table': decision_table, 'item-table': item_table, 'behaviour-table': behaviour_table}


def render_guide(text: str, index: dict) -> str:
    for name, make in GENERATED.items():
        pattern = re.compile(rf'(<!-- BEGIN GENERATED: {name}[^>]*-->\n).*?(\n<!-- END GENERATED: {name} -->)', re.DOTALL)
        if not pattern.search(text):
            raise BuildError(f'{GUIDE}: the markers of the generated table "{name}" are missing')
        text = pattern.sub(lambda m: m.group(1) + make(index) + m.group(2), text)
    return text


def normalise(text: str) -> str:
    return text.replace('\r\n', '\n')


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('--check', action='store_true', help='do not write; exit 1 when the committed index or generated tables are stale')
    parser.add_argument('--stdout', action='store_true', help='print the index JSON and write nothing')
    parser.add_argument('--index', default=None, metavar='FILE', help=f'index file to write or check (default: {INDEX})')
    args = parser.parse_args()
    index_path = Path(args.index).resolve() if args.index else ROOT / INDEX
    index_name = args.index or INDEX
    try:
        index, problems, notes = build()
    except BuildError as error:
        print(f'ERROR: {error}', file=sys.stderr)
        return 2
    text = json.dumps(index, indent=2, ensure_ascii=False) + '\n'
    if args.stdout:
        sys.stdout.buffer.write(text.encode('utf-8'))
        return 1 if problems else 0
    for note in notes:
        print(f'note: {note}')
    for problem in problems:
        print(f'PROBLEM: {problem}', file=sys.stderr)
    guide_path = ROOT / GUIDE
    # An alternate --index file is a scratch target: the guide is neither checked nor rewritten.
    guide_old = guide_path.read_text(encoding='utf-8') if guide_path.is_file() and not args.index else None
    try:
        guide_new = render_guide(normalise(guide_old), index) if guide_old is not None else None
    except BuildError as error:
        print(f'ERROR: {error}', file=sys.stderr)
        return 2
    counts = index['counts']
    summary = (f"{counts['items']} items ({', '.join(f'{v} {k}' for k, v in counts['by_kind'].items())}); "
               f"SSR-safe {counts['ssr_safe']} (with a render function: {counts['ssr_safe_with_render']}); approved {counts['approved']}")
    if args.check:
        stale = []
        if not index_path.is_file() or normalise(index_path.read_text(encoding='utf-8')) != text:
            stale.append(index_name)
        if guide_old is not None and normalise(guide_old) != guide_new:
            stale.append(f'{GUIDE} (generated tables)')
        if stale or problems:
            for name in stale:
                print(f'STALE: {name} - run python scripts/build_library_index.py', file=sys.stderr)
            return 1
        print(f'OK: {index_name} is current - {summary}')
        return 0
    if problems:
        print('Index not written: fix the problems above.', file=sys.stderr)
        return 1
    index_path.write_text(text, encoding='utf-8', newline='\n')
    if guide_new is not None and guide_new != normalise(guide_old):
        guide_path.write_text(guide_new, encoding='utf-8', newline='\n')
        print(f'updated generated tables in {GUIDE}')
    print(f'wrote {index_name}: {summary}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
