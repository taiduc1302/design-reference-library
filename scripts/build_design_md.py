#!/usr/bin/env python3
"""Write one DESIGN.md per design system: a plain-text description an AI agent (or a person) reads before
building a page in that look.

    python scripts/build_design_md.py           write components/fidelity/design-systems/DESIGN-*.md
    python scripts/build_design_md.py --check   exit 1 if a committed file differs from a fresh build

Generated from data, never by hand:
  - tokens, roles, contrast results and accessible variants: catalog/visual-fidelity/design-systems.json
  - the items of the library that exist in each look: catalog/library-index.json
Hand-written: catalog/visual-fidelity/design-md.meta.json (atmosphere, notes, do and do not, prompts).

The nine sections follow the public DESIGN.md convention. No network, no packages.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SYSTEMS = 'catalog/visual-fidelity/design-systems.json'
META = 'catalog/visual-fidelity/design-md.meta.json'
INDEX = 'catalog/library-index.json'
SOURCE_DOC = 'components/fidelity/design-systems/SOURCE.md'
LIST_KEYS = ('atmosphere', 'use_for', 'not_for', 'primary_roles', 'typography_notes', 'component_notes',
             'layout', 'depth', 'do', 'dont', 'responsive', 'prompts')
COLOUR_GROUPS = {'surface': 'Surfaces', 'text': 'Text', 'border': 'Borders and dividers', 'accent': 'Accent',
                 'status': 'Status', 'chart': 'Charts', 'nav': 'Dark navigation', 'theme': 'Power BI chrome colours of the same report',
                 'focus': 'Focus', 'semantic': 'Semantic roles', 'engine': 'Engine slots'}
STATUS_WORDS = {'source': 'author value', 'derived': 'value found in the source, role assigned here',
                'choice': 'chosen by this library', 'engine': 'engine output'}


class BuildError(Exception):
    pass


def load(rel: str):
    return json.loads((ROOT / rel).read_text(encoding='utf-8'))


def cell(text) -> str:
    """One table cell: no line breaks, no cell separators."""
    return str(text).replace('|', '/').replace('\n', ' ').strip()


def table(header: list[str], rows: list[list], align: str | None = None) -> list[str]:
    if not rows:
        return []
    rule = align.split() if align else ['---'] * len(header)
    return ['| ' + ' | '.join(header) + ' |', '|' + '|'.join(rule) + '|'] + ['| ' + ' | '.join(cell(c) for c in row) + ' |' for row in rows] + ['']


def bullets(items: list[str]) -> list[str]:
    return [f'- {item}' for item in items] + ['']


def system_tokens(system: dict) -> dict[str, list[dict]]:
    """Tokens by mode name. City and Peaches have one list; the engine has one per mode."""
    if 'tokens' in system:
        return {'default': system['tokens']}
    return {mode: system['modes_tokens'][mode]['tokens'] for mode in system['modes_tokens']}


def by_group(tokens: list[dict]) -> dict[str, list[dict]]:
    groups: dict[str, list[dict]] = {}
    for token in tokens:
        groups.setdefault(token['group'], []).append(token)
    return groups


def css_name(system: dict, token: dict) -> str:
    return token.get('css') or system['css_prefix'] + token['name']


def colour_section(system: dict) -> list[str]:
    modes = system_tokens(system)
    names = list(modes)
    first = modes[names[0]]
    lines: list[str] = []
    other = {mode: {t['name']: t for t in modes[mode]} for mode in names[1:]}
    for group, title in COLOUR_GROUPS.items():
        rows = []
        for token in by_group(first).get(group, []):
            values = [f"`{token['value']}`"] + [f"`{other[m][token['name']]['value']}`" if token['name'] in other[m] else '' for m in names[1:]]
            rows.append([f"`{css_name(system, token)}`", *values, token.get('role') or '', STATUS_WORDS.get(token['status'], token['status'])])
        if rows:
            value_heads = ['Value'] if len(names) == 1 else [m.capitalize() for m in names]
            lines += [f'### {title}', ''] + table(['Token', *value_heads, 'Role', 'Origin'], rows)
    return lines


def contrast_section(system: dict, meta: dict) -> list[str]:
    results = system.get('contrast') or []
    failed = [r for r in results if not r['pass']]
    lines = [f"Contrast was computed for {len(results)} pairs of this system; {len(failed)} are below their threshold "
             "(4.5:1 for text, 3:1 for large text and graphics). The author's values are kept as they are; nothing is silently corrected.", '']
    rows = [[(r['mode'] + ': ' if r.get('mode') else '') + r['fg'], r['bg'], f"`{r['fg_value']}` on `{r['bg_value']}`", r['kind'],
             f"{r['ratio']:.2f}", f"{r['threshold']}"] for r in failed]
    lines += table(['Foreground', 'Background', 'Values', 'Kind', 'Ratio', 'Needed'], rows, '--- --- --- --- ---: ---:')
    variant = system.get('accessible_variant') or []
    if variant:
        prefix = system['css_prefix'].strip('-')
        cls = {'city': 'city-contrast-aa', 'peach': 'peach-contrast-aa'}.get(prefix)
        lines += [f"**Opt-in accessible variant.** Add `class=\"{cls}\"` to a container: these {len(variant)} foregrounds change lightness only "
                  "(hue and saturation kept). They are not the author's colours.", '']
        lines += table(['Token', 'Author value', 'Accessible value', 'Ratio after'],
                       [[f"`{v['css']}`", f"`{v['author_value']}`", f"`{v['accessible_value']}`", f"{v['ratio_after']:.2f}"] for v in variant],
                       '--- --- --- ---:')
    return lines


def typography_section(system: dict, meta: dict) -> list[str]:
    lines = bullets(meta['typography_notes'])
    modes = system_tokens(system)
    tokens = modes[next(iter(modes))]
    groups = by_group(tokens)
    fonts = groups.get('font', [])
    if fonts:
        lines += table(['Token', 'Stack', 'Used for', 'Note'],
                       [[f"`{css_name(system, t)}`", f"`{t['value']}`", t.get('role') or '', t.get('note') or ''] for t in fonts])
    sizes = groups.get('type', [])
    if sizes:
        lines += table(['Token', 'Size'], [[f"`{css_name(system, t)}`", f"`{t['value']}`"] for t in sizes], '--- ---:')
    if system.get('fonts') and isinstance(system['fonts'], dict):
        lines += table(['Mood', 'Primary font', 'Emphasis font'],
                       [[mood, f['primary'], f['emphasis']] for mood, f in system['fonts'].items()])
    classes = system.get('text_classes')
    if classes:
        resolutions = [k for k in next(iter(classes.values())) if k != 'line']
        rows = [[name, *[('' if sizes[r] is None else sizes[r]) for r in resolutions]] for name, sizes in classes.items()]
        lines += ['Text classes, size in points per report resolution (an empty cell: the source gives no size):', '']
        lines += table(['Text class', *resolutions], rows, ' '.join(['---'] + ['---:'] * len(resolutions)))
    return lines


def items_in_look(index: dict, repository: str) -> list[dict]:
    found = []
    for item in index['items']:
        repos = [item['upstream']['repository']] if item.get('upstream') else [u['repository'] for u in item.get('upstreams', [])]
        if repository in repos and item['kind'] != 'token-data':
            found.append(item)
    return found


def component_section(system: dict, meta: dict, index: dict) -> list[str]:
    lines = bullets(meta['component_notes'])
    items = items_in_look(index, system['repository'])
    if items:
        lines += [f"The library holds {len(items)} items in this look. Copy one with `python scripts/export_component.py --id <id> --out <folder>`; "
                  'each has a `SOURCE.md` with its deviations and, where written, a `USAGE.md` with a tested input schema.', '']
        lines += table(['Id', 'Kind', 'Use it for', 'Not for'],
                       [[f"`{i['id']}`", i['kind'], i.get('use_for') or '', i.get('not_for') or ''] for i in items])
    presets = system.get('presets')
    if presets:
        lines += [f"Shape presets ({len(presets['shapes'])}): " + ', '.join(p['name'] for p in presets['shapes']) + '.', '',
                  f"Button presets ({len(presets['buttons'])}): " + ', '.join(p['name'] for p in presets['buttons']) + '.', '']
    return lines


def layout_section(system: dict, meta: dict) -> list[str]:
    lines = bullets(meta['layout'])
    modes = system_tokens(system)
    radii = by_group(modes[next(iter(modes))]).get('radius', [])
    if radii:
        lines += table(['Token', 'Radius', 'Used for'], [[f"`{css_name(system, t)}`", f"`{t['value']}`", t.get('role') or ''] for t in radii], '--- ---: ---')
    moods = system.get('moods')
    if moods:
        names = [k for k in next(iter(moods.values())) if k != 'line']
        lines += ['Mood settings as the source gives them:', '']
        lines += table(['Setting', *names], [[setting, *[values[n] for n in names]] for setting, values in moods.items()])
    borders = system.get('border_styles')
    if borders:
        lines += table(['Border style', 'Shown', 'Radius', 'Colour slot'],
                       [[name, 'yes' if b['show'] else 'no', b.get('radius', ''), b.get('color', '')] for name, b in borders.items()], '--- --- ---: ---')
    layouts = system.get('layouts')
    if layouts:
        lines += table(['Layout', 'What it is'], [[name, layout['title']] for name, layout in layouts.items()])
    return lines


def depth_section(system: dict, meta: dict) -> list[str]:
    lines = bullets(meta['depth'])
    modes = system_tokens(system)
    shadows = by_group(modes[next(iter(modes))]).get('shadow', [])
    if shadows:
        lines += table(['Token', 'Value', 'Used for'], [[f"`{css_name(system, t)}`", f"`{t['value']}`", t.get('role') or ''] for t in shadows])
    return lines


def quick_reference(system: dict, meta: dict) -> list[str]:
    modes = system_tokens(system)
    names = list(modes)
    lookup = {mode: {t['name']: t for t in modes[mode]} for mode in names}
    rows = []
    for role in meta['primary_roles']:
        if role not in lookup[names[0]]:
            raise BuildError(f"{system['title']}: primary role {role!r} is not a token of the system")
        token = lookup[names[0]][role]
        rows.append([role, f"`{css_name(system, token)}`", *[f"`{lookup[m][role]['value']}`" for m in names]])
    heads = ['Value'] if len(names) == 1 else [m.capitalize() for m in names]
    return table(['Role', 'Token', *heads], rows)


def render(key: str, system: dict, meta: dict, index: dict) -> str:
    for name in LIST_KEYS:
        if not (isinstance(meta.get(name), list) and meta[name] and all(isinstance(x, str) and x.strip() for x in meta[name])):
            raise BuildError(f'{META}: systems.{key}.{name} must be a non-empty list of sentences')
    item = next((i for i in index['items'] if i['kind'] == 'design-system' and i.get('upstream') and i['upstream']['repository'] == system['repository']), None)
    status = item['status'] if item else None
    modes = ', '.join(system['modes'])
    out = [f"# DESIGN.md: {meta['heading']}", '',
           f"<!-- GENERATED by scripts/build_design_md.py from {SYSTEMS}, {INDEX} and {META}. Do not edit by hand. -->", '',
           f"> {meta['one_line']}", '',
           f"- **Source:** [{system['repository']}]({system['url']}) at commit `{system['commit']}`, licence {system['license']}. "
           f"How the values were obtained: [`SOURCE.md`](SOURCE.md).",
           f"- **Stylesheet:** [`{Path(system['css_file']).name}`]({Path(system['css_file']).name}); custom properties start with `{system['css_prefix']}`. Modes: {modes}.",
           ]
    if status:
        out.append(f"- **Status:** fidelity `{status['fidelity']}`, QA `{status['qa']}`, reviewer verdict `{status['reviewer_verdict']}`. "
                   + ('Approved by the owner.' if status['approved'] else 'The owner has not reviewed this look yet.'))
    if item:
        out.append(f"- **Copy it into a project:** `python scripts/export_component.py --id {item['id']} --out <folder>`.")
    out += ['- **How to use this file:** copy it into a project as `DESIGN.md` together with the stylesheet, and tell the agent to build in this look. '
            'It describes how things look; the items listed in section 4 are the tested implementations.', '']
    out += ['## 1. Visual theme and atmosphere', ''] + [p for para in meta['atmosphere'] for p in (para, '')]
    out += ['**Use it for**', ''] + bullets(meta['use_for']) + ['**Not for**', ''] + bullets(meta['not_for'])
    out += ['## 2. Colour palette and roles', ''] + colour_section(system) + ['### Contrast', ''] + contrast_section(system, meta)
    out += ['## 3. Typography rules', ''] + typography_section(system, meta)
    out += ['## 4. Component stylings', ''] + component_section(system, meta, index)
    out += ['## 5. Layout principles', ''] + layout_section(system, meta)
    out += ['## 6. Depth and elevation', ''] + depth_section(system, meta)
    out += ['## 7. Do and do not', '', '**Do**', ''] + bullets(meta['do']) + ['**Do not**', ''] + bullets(meta['dont'])
    out += ['## 8. Responsive behaviour', ''] + bullets(meta['responsive'])
    out += ['## 9. Agent prompt guide', '', 'Quick reference of the roles used most:', ''] + quick_reference(system, meta)
    out += ['Example prompts:', ''] + bullets(meta['prompts'])
    out += ['Not run for this look: ' + ('; '.join(item['not_run']) if item and item.get('not_run') else 'see SOURCE.md') + '.', '']
    text = '\n'.join(out)
    while '\n\n\n' in text:
        text = text.replace('\n\n\n', '\n\n')
    return text.rstrip('\n') + '\n'


def build() -> dict[str, str]:
    systems, meta, index = load(SYSTEMS)['systems'], load(META), load(INDEX)
    if meta.get('schema_version') != 1:
        raise BuildError(f'{META}: schema_version must be 1')
    if set(meta['systems']) != set(systems):
        raise BuildError(f"{META}: systems {sorted(meta['systems'])} do not match {SYSTEMS}: {sorted(systems)}")
    return {meta['systems'][key]['file']: render(key, systems[key], meta['systems'][key], index) for key in systems}


def main(argv: list[str]) -> int:
    files = build()
    if '--check' in argv:
        stale = [rel for rel, text in files.items()
                 if not (ROOT / rel).is_file() or (ROOT / rel).read_text(encoding='utf-8').replace('\r\n', '\n') != text]
        if stale:
            print('FAIL: out of step, run python scripts/build_design_md.py: ' + ', '.join(stale), file=sys.stderr)
            return 1
        print(f'OK: {len(files)} DESIGN.md files in step with the token catalogue and the library index.')
        return 0
    for rel, text in files.items():
        (ROOT / rel).write_text(text, encoding='utf-8', newline='\n')
        print(f'wrote {rel} ({len(text.splitlines())} lines)')
    return 0


if __name__ == '__main__':
    try:
        sys.exit(main(sys.argv[1:]))
    except BuildError as error:
        print(f'FAIL: {error}', file=sys.stderr)
        sys.exit(1)
