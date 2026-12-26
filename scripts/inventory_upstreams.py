#!/usr/bin/env python3
"""VF-01: inventory the four pinned Gus Bavia upstream checkouts.

Reads local clones (never executes anything inside them) and writes
`catalog/visual-fidelity/upstream-inventory.json`.

Usage:
    python -I scripts/inventory_upstreams.py --peaches PATH --city PATH --assisted PATH --theme PATH

Each PATH must be a git checkout whose HEAD equals the pin recorded in
catalog/upstreams.json; the script refuses to inventory any other revision.
The upstream checkouts are untrusted data: run with `python -I` and keep them
outside this repository.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import struct
import subprocess
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'catalog' / 'visual-fidelity' / 'upstream-inventory.json'
URL_RE = re.compile(r"https?://[^\s'\"<>)`]+")
MEDIA_EXT = {'.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.mp4', '.webm', '.mp3', '.wav', '.ogg', '.woff', '.woff2', '.ttf', '.otf'}
TEXT_EXT = {'.html', '.css', '.js', '.mjs', '.dax', '.tmdl', '.json', '.md', '.txt', '.pbir', '.pbism'}
REPOS = {
    'peaches': 'gusbavia/the-world-of-peaches',
    'city': 'gusbavia/city-sustainability-scorecard',
    'assisted': 'gusbavia/assisted-report',
    'theme': 'gusbavia/pbi-theme',
}

# Classification of external hosts found in source files. Rights are about the
# referenced asset, not the MIT-licensed code that references it.
HOST_RULES = [
    ('fonts.googleapis.com', 'WEB_FONT_CSS', 'Fonts are OFL/Apache per family; loading them is a network dependency. Vendor the OFL files instead.'),
    ('fonts.gstatic.com', 'WEB_FONT_FILE', 'As above.'),
    ('r2.dev', 'THIRD_PARTY_MEDIA_CDN', 'Image/video hosted by the author; licence of the media itself is not stated. Do not copy or hot-link.'),
    ('flagcdn.com', 'FLAG_IMAGES', 'Flag images from a public CDN; not vendored. Use caller-supplied flag URLs.'),
    ('cdn.jsdelivr.net', 'SCRIPT_CDN', 'Third-party script/style CDN; inspect the exact package licence before any use.'),
    ('unpkg.com', 'SCRIPT_CDN', 'As above.'),
    ('cdnjs.cloudflare.com', 'SCRIPT_CDN', 'As above.'),
    ('elevenlabs.io', 'PAID_API', 'Voice generation API; requires a key. Not used by this library.'),
    ('api.elevenlabs.io', 'PAID_API', 'As above.'),
    ('www.w3.org', 'XML_NAMESPACE', 'Namespace identifier, not a fetched resource.'),
    ('api.iconify.design', 'ICON_API', 'Icons fetched at runtime from Iconify; each icon set has its own licence. Inline only icons whose set licence is verified.'),
    ('images.unsplash.com', 'STOCK_PHOTO_CDN', 'Unsplash photos; Unsplash License permits use but not redistribution as a stock collection. Do not vendor; use original art.'),
    ('esm.sh', 'SCRIPT_CDN', 'Third-party ES module CDN; inspect the exact package licence before any use.'),
    ('raw.githubusercontent.com', 'CONTENT_CDN', 'Raw GitHub content; licence follows the source repository.'),
    ('img.shields.io', 'BADGE', 'README badge image.'),
    ('localhost', 'LOCAL_DEV', 'Local development URL in documentation.'),
    ('echarts.apache.org', 'LIBRARY_LINK', 'Apache ECharts documentation link (library is Apache-2.0).'),
    ('gsap.com', 'LIBRARY_LINK', 'GSAP link; GSAP has its own licence terms, check before use.'),
    ('lenis.darkroom.engineering', 'LIBRARY_LINK', 'Lenis smooth-scroll link (MIT); not required for a port.'),
    ('paper.design', 'LIBRARY_LINK', 'Paper Shaders link; check licence before use.'),
    ('evilmartians.com', 'THIRD_PARTY_VISUAL_METADATA', 'Referenced by the vendored HTML Content custom visual.'),
    ('www.html-content.com', 'THIRD_PARTY_VISUAL_METADATA', 'HTML Content custom visual (Daniel Marsh-Patrick) documentation link.'),
    ('www.w3ctech.com', 'THIRD_PARTY_VISUAL_METADATA', 'Referenced by the vendored HTML Content custom visual.'),
    ('www.powerui.com', 'THIRD_PARTY_VISUAL_METADATA', 'Referenced by report metadata.'),
    ('linkedin.com', 'AUTHOR_LINK', 'Author profile link.'),
    ('github.com', 'LINK', 'Hyperlink.'),
    ('gusbavia.com', 'AUTHOR_LINK', 'Author website link.'),
    ('www.gusbavia.com', 'AUTHOR_LINK', 'Author website link.'),
    ('www.linkedin.com', 'AUTHOR_LINK', 'Author profile link.'),
    ('www.fao.org', 'DATA_SOURCE_LINK', 'FAOSTAT data source link.'),
]


def git(repo: Path, *args: str) -> str:
    return subprocess.run(['git', '-C', str(repo), *args], check=True, capture_output=True, text=True).stdout.strip()


def png_size(path: Path):
    with path.open('rb') as handle:
        head = handle.read(24)
    if head[:8] != b'\x89PNG\r\n\x1a\n':
        return None
    width, height = struct.unpack('>II', head[16:24])
    return [width, height]


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def classify_host(host: str):
    for suffix, kind, note in HOST_RULES:
        if host == suffix or host.endswith('.' + suffix) or host.endswith(suffix):
            return kind, note
    return 'UNCLASSIFIED', 'Review before any reuse.'


def external_urls(repo: Path, files: list[str]):
    hosts: dict[str, dict] = {}
    for rel in files:
        path = repo / rel
        if path.suffix.lower() not in TEXT_EXT or path.stat().st_size > 5_000_000:
            continue
        text = path.read_text(encoding='utf-8', errors='replace')
        for url in URL_RE.findall(text):
            host = url.split('/')[2].split(':')[0].lower().rstrip('\\')
            if not host or not re.fullmatch(r'[a-z0-9.-]+', host):
                continue
            entry = hosts.setdefault(host, {'count': 0, 'files': set(), 'example': url[:160]})
            entry['count'] += 1
            entry['files'].add(rel)
    result = []
    for host, entry in sorted(hosts.items()):
        kind, note = classify_host(host)
        files_sorted = sorted(entry['files'])
        result.append({'host': host, 'kind': kind, 'occurrences': entry['count'], 'file_count': len(files_sorted),
                       'example_files': files_sorted[:5], 'example_url': entry['example'], 'reuse_note': note})
    return result


def html_components(repo: Path, files: list[str]):
    out = []
    for rel in sorted(f for f in files if f.startswith('html-components/') and f.endswith('.html') and f.count('/') == 1):
        name = Path(rel).stem
        css = f'html-components/css/{name}.css'
        text = (repo / rel).read_text(encoding='utf-8', errors='replace')
        dax = next((f for f in files if f.startswith('dax/') and Path(f).stem == name), None)
        source_text = (repo / dax).read_text(encoding='utf-8', errors='replace') if dax else text
        hosts = sorted({u.split('/')[2].split(':')[0].lower() for u in URL_RE.findall(source_text)} - {'www.w3.org'})
        out.append({
            'name': name,
            'html': rel,
            'css': css if css in files else None,
            'dax': dax,
            'dax_bytes': (repo / dax).stat().st_size if dax else None,
            'external_hosts': hosts,
            'uses_svg': '<svg' in source_text,
            'uses_img': '<img' in source_text,
            'uses_video': '<video' in source_text,
            'uses_script': '<script' in source_text,
            'dax_markers': text.count('<!--{DAX}-->'),
            'bytes': (repo / rel).stat().st_size,
            'is_tutorial': 'tutorial' in name.lower(),
            'is_test_or_draft': name.startswith('_') or 'test' in name.lower(),
        })
    return out


def media(repo: Path, files: list[str]):
    out = []
    for rel in sorted(files):
        path = repo / rel
        if path.suffix.lower() not in MEDIA_EXT:
            continue
        item = {'path': rel, 'bytes': path.stat().st_size, 'sha256': sha256(path)}
        if path.suffix.lower() == '.png':
            item['pixels'] = png_size(path)
        if rel.startswith('docs/screenshots/'):
            item['role'] = 'AUTHOR_PUBLISHED_SCREENSHOT'
            item['rights'] = 'In the MIT repository, but may depict third-party photography; reference by pinned URL, do not vendor.'
        elif rel.startswith('assets/voice/'):
            item['role'] = 'GENERATED_NARRATION_AUDIO'
            item['rights'] = 'ElevenLabs-generated audio; voice terms not verified. Do not vendor.'
        else:
            item['role'] = 'REPORT_RESOURCE'
            item['rights'] = 'Not cleared for copying; verify authorship before any use.'
        out.append(item)
    return out


def count_dirs(files: list[str]):
    counter = Counter(f.split('/')[0] if '/' in f else '.' for f in files)
    return dict(sorted(counter.items()))


def readme_claim(text: str, pattern: str):
    match = re.search(pattern, text)
    return int(match.group(1)) if match else None


def license_record(repo: Path):
    text = (repo / 'LICENSE').read_text(encoding='utf-8')
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    return {'path': 'LICENSE', 'spdx': 'MIT' if lines[0] == 'MIT License' else 'UNKNOWN',
            'copyright': next((l for l in lines if l.startswith('Copyright')), None), 'sha256': sha256(repo / 'LICENSE')}


def theme_claims(repo: Path):
    engine = (repo / 'references/color-engine.md').read_text(encoding='utf-8')
    section = engine.split('## Generate the 37-Color Semantic Map', 1)[1].split('\n## ', 1)[0]
    groups = {m.group(1).strip(): int(m.group(2)) for m in re.finditer(r'^###\s+(.+?)\s*\((\d+) colors?', section, re.MULTILINE)}
    filter_match = re.search(r'^## Filter Pane Colors \((\d+) colors?', engine, re.MULTILINE)
    filter_colors = int(filter_match.group(1)) if filter_match else 0
    token_rows = re.findall(r'^\|\s*[^|]+\|\s*`([a-z0-9_]+)`', section, re.MULTILINE)
    visual = (repo / 'references/visual-types.md').read_text(encoding='utf-8')
    shape_line = re.search(r'shape \(([^)]*)\)', visual, re.DOTALL)
    shapes = [s.strip() for s in shape_line.group(1).replace('\n', ' ').split(',')] if shape_line else []
    action = re.search(r'actionButton \(([^)]*)\)', visual, re.DOTALL)
    buttons = [s.strip() for s in action.group(1).replace('\n', ' ').split(',')] if action else []
    return {
        'semantic_color_groups_in_section': groups,
        'filter_pane_colors': filter_colors,
        'declared_color_slots_total': sum(groups.values()) + filter_colors,
        'semantic_color_tokens_listed_in_section': sorted(set(token_rows)),
        'semantic_color_token_count_in_section': len(set(token_rows)),
        'shape_presets_including_default': shapes,
        'shape_preset_count_including_default': len(shapes),
        'action_button_presets_including_default': buttons,
        'action_button_preset_count_including_default': len(buttons),
    }


def inventory(key: str, repo: Path, pin: str):
    head = git(repo, 'rev-parse', 'HEAD')
    if head != pin:
        raise SystemExit(f'{REPOS[key]}: HEAD {head} does not match pin {pin}; check out the pin first')
    if git(repo, 'status', '--porcelain'):
        raise SystemExit(f'{REPOS[key]}: working tree is not clean')
    files = git(repo, 'ls-files').splitlines()
    readme = (repo / 'README.md').read_text(encoding='utf-8')
    record = {
        'repository': REPOS[key],
        'url': f'https://github.com/{REPOS[key]}',
        'commit': head,
        'commit_date': git(repo, 'show', '-s', '--format=%cI', head),
        'license': license_record(repo),
        'tracked_files': len(files),
        'files_by_top_level': count_dirs(files),
        'external_hosts': external_urls(repo, files),
        'media': media(repo, files),
        'claims': {},
    }
    comps = html_components(repo, files)
    if comps:
        record['html_components'] = comps
        record['css_files'] = sorted(f for f in files if f.startswith('html-components/css/'))
    dax_files = [f for f in files if f.startswith('dax/') and f.endswith('.dax')]
    if dax_files:
        record['dax_measure_files'] = len(dax_files)
    themes = [f for f in files if f.startswith('src/StaticResources/') and f.endswith('.json')]
    if themes:
        record['theme_files'] = []
        for rel in themes:
            data = json.loads((repo / rel).read_text(encoding='utf-8-sig'))
            if not isinstance(data, dict) or 'dataColors' not in data:
                record.setdefault('other_json_resources', []).append(rel)
                continue
            record['theme_files'].append({'path': rel, 'name': data.get('name'), 'dataColors': data.get('dataColors', []),
                                          'top_level_keys': sorted(data.keys())})
    if key == 'peaches':
        record['claims'] = {
            'html_component_templates': {'readme': readme_claim(readme, r'(\d+) curated HTML component'), 'observed': len(comps)},
            'dax_measures': {'readme': readme_claim(readme, r'All (\d+) measures'), 'observed': len(dax_files)},
        }
    elif key == 'city':
        record['claims'] = {
            'html_component_templates': {'readme': readme_claim(readme, r'(\d+) HTML component templates'), 'observed': len(comps)},
            'dax_measures': {'readme': readme_claim(readme, r'All (\d+) measures'), 'observed': len(dax_files)},
        }
    elif key == 'theme':
        observed = theme_claims(repo)
        record['claims'] = {
            'semantic_colors': {'readme': readme_claim(readme, r'(\d+)-Color Semantic Engine'), 'observed_declared_slots': observed['declared_color_slots_total'],
                                'note': 'Sum of the group sizes declared in references/color-engine.md (semantic groups incl. 8 data colours, plus filter-pane colours). Only part of them are listed as `token` table rows; see theme_reference_details. The engine is a generator spec, not a fixed palette.'},
            'shape_presets': {'readme': readme_claim(readme, r'(\d+) Shape Presets'), 'observed_including_default': observed['shape_preset_count_including_default']},
            'button_presets': {'readme': readme_claim(readme, r'(\d+) Button Presets'), 'observed_including_default': observed['action_button_preset_count_including_default']},
        }
        record['theme_reference_details'] = observed
        record['execution_policy'] = 'SKILL.md is a Claude skill. Inspect as text only; do not install or execute.'
    elif key == 'assisted':
        record['entry_points'] = [f for f in files if f in ('index.html',) or f.startswith('assets/') and f.endswith(('.js', '.css'))]
        record['execution_policy'] = 'tools/make-voice.mjs calls a paid API with a key; never run. Narration audio is not vendored.'
    for claim in record['claims'].values():
        observed_value = next(v for k, v in claim.items() if k.startswith('observed'))
        claim['status'] = 'MATCHES_README' if claim.get('readme') == observed_value else 'DIFFERS_FROM_README'
    return record


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for key in REPOS:
        parser.add_argument(f'--{key}', required=True, type=Path)
    parser.add_argument('--checked-on', required=True, help='ISO date of the inventory run')
    args = parser.parse_args()
    pins = {f['upstream']: f['upstream_sha'] for f in json.loads((ROOT / 'catalog/upstreams.json').read_text(encoding='utf-8'))['forks']}
    result = {
        'schema_version': 1,
        'checked_on': args.checked_on,
        'generator': 'scripts/inventory_upstreams.py',
        'policy': 'Inventory only. Listing a file does not clear it for reuse. Code is MIT (see license records); media, fonts, flags, narration and CDN assets are separate rights questions.',
        'repositories': [inventory(key, getattr(args, key).resolve(), pins[REPOS[key]]) for key in REPOS],
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(result, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    for repo in result['repositories']:
        claims = ', '.join(f"{k}={v['status']}" for k, v in repo['claims'].items())
        print(f"{repo['repository']}@{repo['commit'][:7]}: {repo['tracked_files']} files, {len(repo.get('html_components', []))} html components, {len(repo['media'])} media; {claims}")
    print(f'wrote {OUT.relative_to(ROOT)}')


if __name__ == '__main__':
    main()
