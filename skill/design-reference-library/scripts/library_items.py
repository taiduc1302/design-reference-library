#!/usr/bin/env python3
"""List the items of design-reference-library, or show what one item needs, from a checkout or an exported copy.

    python library_items.py                       every item: id, kind, tags, what it is for
    python library_items.py --need "kpi trend"    items whose description holds these words, best match first
    python library_items.py --tag chart-line      items with this tag
    python library_items.py city-radar            one item: files to load, the call, where its input is described
    python library_items.py --lib ../vendor city-radar

The library is found two folders above the skill folder that holds this script; give --lib PATH when the skill
was copied elsewhere. PATH is a checkout (it has catalog/library-index.json) or an exported copy (the folder
design-reference-library/ with MANIFEST.json, or the folder that holds it). An exported copy lists only the
items that were exported into it. Paths are printed relative to the library folder.
Exit code 2: no library found, or an unknown id. Python 3.9+, standard library only, no network.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

INDEX = 'catalog/library-index.json'
MANIFEST = 'MANIFEST.json'
EXPORT_DIR = 'design-reference-library'
SMALL_WORDS = {'the', 'and', 'for', 'with', 'from', 'that', 'this', 'need', 'want', 'show', 'shows', 'some', 'one', 'our', 'own', 'per', 'into', 'over', 'has', 'have', 'like'}
MOST = 8


class NotFound(Exception):
    pass


def find_library(given: str | None) -> tuple[Path, str]:
    """(library folder, 'checkout' or 'export')."""
    starts = [Path(given).expanduser()] if given else [Path(__file__).resolve().parents[3]]
    for start in starts:
        for folder, kind, marker in ((start, 'checkout', INDEX), (start / EXPORT_DIR, 'export', MANIFEST), (start, 'export', MANIFEST)):
            if (folder / marker).is_file():
                return folder.resolve(), kind
    where = starts[0]
    raise NotFound(f'no library in {where}: expected {INDEX} (a checkout) or {MANIFEST} (an exported copy). Give --lib PATH.')


def load(lib: Path, kind: str) -> tuple[list[dict], dict]:
    if kind == 'checkout':
        index = json.loads((lib / INDEX).read_text(encoding='utf-8'))
        by_id = {i['id']: i for i in index['items']}
        items = []
        for i in index['items']:
            if i['kind'] == 'tool':
                continue
            system = by_id.get(i.get('design_system') or '')
            items.append({
                'id': i['id'], 'kind': i['kind'], 'title': i['title'], 'tags': i['tags'], 'use_for': i['use_for'], 'not_for': i.get('not_for'),
                'limits': i.get('limits') or [], 'entrypoint': i.get('entrypoint'), 'css': i.get('css') or [], 'primary': i.get('primary'),
                'usage_doc': i.get('usage_doc'), 'input_schema': i.get('input_schema'), 'source_doc': i.get('source_doc'),
                'design_doc': i.get('design_doc') or (system or {}).get('design_doc'), 'design_system': i.get('design_system'), 'design_systems': i.get('design_systems') or [],
                'status': i['status'], 'not_run': len(i.get('not_run') or []), 'example': None, 'fixtures': i.get('fixtures'),
            })
        return items, {'vocabulary': index.get('vocabulary', {}), 'commit': None, 'export_tool': index.get('export_tool')}
    manifest = json.loads((lib / MANIFEST).read_text(encoding='utf-8'))
    by_id = {i['id']: i for i in manifest.get('items', [])}
    items = []
    for i in manifest.get('items', []):
        system = by_id.get(i.get('design_system') or '')
        items.append({
            'id': i['id'], 'kind': i['kind'], 'title': i['title'], 'tags': i.get('tags') or [], 'use_for': i.get('use_for') or i['title'], 'not_for': i.get('not_for'),
            'limits': i.get('limits') or [], 'entrypoint': i.get('entrypoint'), 'css': i.get('css') or [], 'primary': i.get('primary'),
            'usage_doc': i.get('usage_doc'), 'input_schema': i.get('input_schema'), 'source_doc': i.get('source_doc'),
            'design_doc': i.get('design_doc') or (system or {}).get('design_doc'), 'design_system': i.get('design_system'), 'design_systems': i.get('design_systems') or [],
            'status': i.get('status') or {}, 'not_run': i.get('checks_not_run'), 'example': i.get('example'), 'fixtures': i.get('fixtures'),
        })
    return items, {'vocabulary': {}, 'commit': (manifest.get('library') or {}).get('commit'), 'export_tool': None}


def need_words(text: str) -> list[str]:
    words = [w.strip('.,;:!?()"\'') for w in text.lower().split()]
    words = [w[:-1] if len(w) > 4 and w.endswith('s') and not w.endswith('ss') else w for w in words]
    return [w for w in dict.fromkeys(words) if len(w) > 2 and w not in SMALL_WORDS]


def rank(items: list[dict], words: list[str], vocabulary: dict) -> list[dict]:
    scored = []
    for item in items:
        text = ' '.join([item['id'], item['title'], item['use_for'], ' '.join(item['tags']), ' '.join(vocabulary.get(t, '') for t in item['tags'])]).lower()
        score = sum(1 for word in words if word in text) + sum(1 for word in words if word in item['id'] or any(word in t for t in item['tags']))
        if score:
            scored.append((score, item))
    scored.sort(key=lambda pair: -pair[0])
    return [item for _, item in scored]


def call_text(primary: dict | None) -> list[str]:
    if not primary:
        return []

    def literal(value):
        text = json.dumps(value, ensure_ascii=False)
        return text if len(text) <= 48 else 'options'

    def args(spec, lead):
        rest = ', '.join('input' if a == 'input' else literal(a['value']) for a in (spec or ['input']))
        return ', '.join(x for x in (lead, rest) if x)
    lines = []
    if primary.get('mount'):
        lines.append(f"{primary['mount']}({args(primary.get('mount_args'), 'element')})  returns {{ update, destroy }}; it owns the children of element")
    if primary.get('render'):
        lines.append(f"{primary['render']}({args(primary.get('render_args'), '')})  returns an HTML string (no DOM needed)")
    if primary.get('fixture'):
        lines.append(f"example input: {primary['fixture']} (fictional data: never show it as real)"
                     + ('; the options of the example are in the item record of the index or in examples/<id>.html' if 'options' in ' '.join(lines) else ''))
    return lines


def show(item: dict, kind: str, info: dict, lib: Path) -> list[str]:
    status = item['status']
    state = f"{status.get('fidelity') or 'not catalogued'} / {status.get('qa') or '-'}" + ('' if status.get('approved') else '; no reviewer verdict: do not call it source-faithful')
    out = [f"{item['id']}  ({item['kind']})  {item['title']}", f"  use for:  {item['use_for']}"]
    if item['not_for']:
        out.append(f"  not for:  {item['not_for']}")
    out += [f'  limit:    {limit}' for limit in item['limits']]
    out.append(f'  status:   {state}' + (f"; {item['not_run']} checks were not run on it" if item['not_run'] else ''))
    if item['entrypoint']:
        out.append(f"  module:   {item['entrypoint']}")
    out += [f'  style:    {sheet}' for sheet in item['css']]
    out += [f'  call:     {line}' for line in call_text(item['primary'])]
    if item['usage_doc']:
        out.append(f"  input:    {item['usage_doc']}" + (f" and {item['input_schema']}" if item['input_schema'] else '') + '  (read it before you write the data)')
    else:
        where = ' and '.join(x for x in (item['source_doc'], 'the comment above the render function in the module') if x and (item['entrypoint'] or x == item['source_doc']))
        out.append(f'  input:    no usage page yet; read {where}' + (f", and the fixture {item['fixtures']}" if item['fixtures'] else ''))
    if item['design_doc']:
        out.append(f"  look:     {item['design_doc']}" + (f"  (design system {item['design_system']})" if item['design_system'] else '') + '  colours, type and what the look is not for')
    elif item['design_system']:
        out.append(f"  look:     design system {item['design_system']} (not in this copy)")
    others = [s for s in item['design_systems'] if s != item['design_system']]
    if others:
        out.append(f"  looks:    also drawn in {', '.join(others)}; see the item's README for the style option")
    if kind == 'export':
        out.append(f"  example:  {item['example']}  (open it through a local web server, not from file://)")
        out.append(f'  library:  {lib.as_posix()}')
    else:
        out.append(f"  copy it:  python {(lib / info['export_tool']).as_posix()} --id {item['id']} --out <folder in your project>")
    return out


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description='List the items of design-reference-library or show one (see the module docstring).')
    parser.add_argument('ids', nargs='*', metavar='id', help='item id(s) to show in full')
    parser.add_argument('--lib', help='library checkout or exported copy (default: two folders above this skill)')
    parser.add_argument('--need', help='words that describe what you need, for example "kpi card trend"')
    parser.add_argument('--tag', help='only items with this tag')
    parser.add_argument('--all', action='store_true', help=f'with --need: every match, not the best {MOST}')
    parser.add_argument('--json', action='store_true', help='print the records as JSON')
    args = parser.parse_args(argv)
    try:
        lib, kind = find_library(args.lib)
    except NotFound as error:
        print(f'ERROR: {error}', file=sys.stderr)
        return 2
    items, info = load(lib, kind)
    by_id = {i['id']: i for i in items}
    out: list[str] = []
    more = 0
    if args.ids:
        unknown = [i for i in args.ids if i not in by_id]
        if unknown:
            hint = ' This is an exported copy: it holds only the items exported into it.' if kind == 'export' else ''
            print(f'ERROR: unknown item id(s): {", ".join(unknown)}. Known: {", ".join(by_id)}.{hint}', file=sys.stderr)
            return 2
        chosen = [by_id[i] for i in args.ids]
        if args.json:
            out.append(json.dumps(chosen, indent=2, ensure_ascii=False))
        else:
            for item in chosen:
                out += show(item, kind, info, lib) + ['']
    else:
        chosen = items
        if args.tag:
            chosen = [i for i in chosen if args.tag in i['tags']]
        if args.need:
            matches = rank(chosen, need_words(args.need), info['vocabulary'])
            more = len(matches) - MOST if not args.all else 0
            chosen = matches if args.all else matches[:MOST]
        if args.json:
            out.append(json.dumps(chosen, indent=2, ensure_ascii=False))
        else:
            what = 'checkout' if kind == 'checkout' else f"exported copy, library commit {str(info['commit'])[:12]}"
            out.append(f'design-reference-library at {lib.as_posix()} ({what}): {len(chosen)} of {len(items)} items')
            for item in chosen:
                out.append(f"{item['id']}  ({item['kind']}; {', '.join(item['tags']) or 'no tags'})")
                out.append(f"    use for: {item['use_for']}")
                if item['not_for']:
                    out.append(f"    not for: {item['not_for']}")
            if args.need and more > 0:
                out.append(f'({more} weaker matches not shown: add --all)')
            if not chosen:
                out.append('nothing matches: say so, and do not bend another item to fit' + ('; tags: ' + ', '.join(info['vocabulary']) if info['vocabulary'] else ''))
            out.append('')
            out.append('A kit (kit-*) takes your own wording; a port keeps its author\'s labels, units and thresholds. Show one item in full: add its id.')
    sys.stdout.buffer.write(('\n'.join(out) + '\n').encode('utf-8'))
    return 0


if __name__ == '__main__':
    sys.exit(main())
