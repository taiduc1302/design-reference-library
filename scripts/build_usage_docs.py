#!/usr/bin/env python3
"""Build the generated parts of the consumer docs (components/fidelity/**/USAGE*.md).

The hand-written text of a USAGE file stays untouched; only the blocks between

    <!-- usage:begin <kind> [argument] -->  ...  <!-- usage:end <kind> -->

are rewritten, from sources that tests execute:

    api [module.mjs]         exports of the module(s): signature (from the source text), Function.length
                             (from importing the module in Node) and the first JSDoc sentence
    input <schema.json>      field-by-field table from the JSON Schema (type, required, default, description)
    throws <schema.json>     the schema's `x-throws` list (input that triggers it, error class, message); entries with
                             the same `group` text share one row, and their messages may differ only in the member's path
    fallbacks <schema.json>  the schema's `x-fallbacks` list (input that is accepted and what is rendered instead)
    css-vars [sheet.css]     every custom property the stylesheet(s) declare or read, with the default found
                             in the CSS and the effect text from the manifest
    css-groups [sheet.css]   the same properties by group (manifest `cssGroups`: title, pattern, effect, override),
                             for a design system or a page with too many properties for one row each; every
                             property must fall into exactly one group
    classes [sheet.css]      class names and data attributes the stylesheet(s) select on, with the manifest
                             `classes` text; a key ending in `*` documents a family (`.pbi-shape--*`)
    listing <name>           a table read from an exported constant (manifest `listings`: module, from, each,
                             columns), for the steps of a tutorial or the visuals of a page
    example <file>           the file, verbatim, in a fenced block
    hard-wired               the manifest's list of copy that cannot be changed through the input
    renders <schema.json>    strings the second-domain example prints (manifest `exampleRenders`)

Component list, effect texts and hard-wired strings: components/fidelity/usage-manifest.json.

    python scripts/build_usage_docs.py                  rewrite stale blocks
    python scripts/build_usage_docs.py --check          exit 1 (and list the files) if a block is stale
    python scripts/build_usage_docs.py --sync-examples  also set each schema's examples[0] to its fixture

Needs `node` on PATH (the same requirement as `npm test`); installs nothing.
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FIDELITY = ROOT / 'components' / 'fidelity'
MANIFEST = FIDELITY / 'usage-manifest.json'
BLOCK = re.compile(r'<!-- usage:begin (?P<kind>[a-z-]+)(?: (?P<arg>[^ ]+))? -->\n(?P<body>.*?)<!-- usage:end (?P=kind) -->', re.S)


class DocError(Exception):
    pass


def read(path: Path) -> str:
    return path.read_bytes().decode('utf-8').replace('\r\n', '\n')


def write(path: Path, text: str) -> None:
    crlf = path.exists() and b'\r\n' in path.read_bytes()
    path.write_bytes((text.replace('\n', '\r\n') if crlf else text).encode('utf-8'))


def cell(text) -> str:
    """Table cell: pipes escaped; angle brackets outside code spans become entities so Markdown does not treat them as tags."""
    parts = str(text).replace('\n', ' ').split('`')
    for i in range(0, len(parts), 2):
        parts[i] = parts[i].replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
    return '`'.join(parts).replace('|', '\\|')


def code(text) -> str:
    text = str(text)
    return f'`` {text} ``' if '`' in text else f'`{text}`'


# ----------------------------------------------------------------------------- module exports

def match_paren(text: str, start: int) -> int:
    """Index of the parenthesis closing the one at `start` (strings and template literals are skipped)."""
    depth = 0
    quote = None
    i = start
    while i < len(text):
        ch = text[i]
        if quote:
            if ch == '\\':
                i += 1
            elif ch == quote:
                quote = None
        elif ch in '\'"`':
            quote = ch
        elif ch in '([{':
            depth += 1
        elif ch in ')]}':
            depth -= 1
            if depth == 0:
                return i
        i += 1
    raise DocError('unbalanced parenthesis in module source')


def first_sentence(text: str) -> str:
    """`text` up to its first full stop. A colon does not end a sentence, nor does a stop in brackets, quotes, a code span or "e.g."."""
    depth, closing, i = 0, None, 0
    while i < len(text):
        ch = text[i]
        if closing:
            closing = None if ch == closing else closing
        elif ch in '`"' and ch in text[i + 1:]:
            closing = ch
        elif ch in '([{':
            depth += 1
        elif ch in ')]}':
            depth = max(0, depth - 1)
        elif ch == '.' and not depth and (i + 1 == len(text) or text[i + 1].isspace()):
            if not re.search(r'\b(e\.g|i\.e|vs|cf|incl|approx)$', text[:i]):
                return text[:i + 1]
        i += 1
    return text


def jsdoc_before(source: str, pos: int) -> str:
    """First sentence of the /** ... */ block that ends right before `pos`, or ''."""
    head = source[:pos].rstrip()
    if not head.endswith('*/'):
        return ''
    start = head.rfind('/**')
    if start <= 0 or '*/' in head[start:-2]:  # start == 0: the module's header comment, not this export's
        return ''
    lines = [re.sub(r'^\s*\*? ?', '', line) for line in head[start + 3:-2].split('\n')]
    text = []
    for line in lines:
        if line.strip().startswith('@'):
            break
        text.append(line.strip())
    return first_sentence(' '.join(t for t in text if t))


def source_signatures(source: str) -> dict:
    """{name: (position, signature or None, summary)} for the module's export statements."""
    found = {}
    for m in re.finditer(r'^export (?:async )?function\s+(\w+)\s*\(', source, re.M):
        end = match_paren(source, m.end() - 1)
        args = re.sub(r'\s+', ' ', source[m.end():end]).strip()
        found[m.group(1)] = (m.start(), f'{m.group(1)}({args})', jsdoc_before(source, m.start()))
    for m in re.finditer(r'^export (?:const|let) (\w+)\s*=\s*', source, re.M):
        name, rest = m.group(1), source[m.end():]
        sig = None
        arrow = re.match(r'(?:async\s+)?\(', rest)
        if arrow:
            end = match_paren(rest, arrow.end() - 1)
            if re.match(r'\s*=>', rest[end + 1:]):
                sig = f"{name}({re.sub(r'\\s+', ' ', rest[arrow.end():end]).strip()})"
        else:
            single = re.match(r'(?:async\s+)?(\w+)\s*=>', rest)
            if single:
                sig = f'{name}({single.group(1)})'
        found[name] = (m.start(), sig, jsdoc_before(source, m.start()))
    for m in re.finditer(r'^export \{([^}]*)\}', source, re.M):
        for part in m.group(1).split(','):
            name = part.strip().split(' as ')[-1].strip()
            if name:
                found.setdefault(name, (m.start(), None, 'Re-export.'))
    return found


def api_block(entry: dict, arg: str | None, node: dict) -> str:
    modules = [arg] if arg else entry['modules']
    overrides = entry.get('signatures', {})
    out = []
    for file in modules:
        if file not in node['modules']:
            raise DocError(f"{entry['id']}: api block names {file}, which is not in the manifest `modules`")
        sigs = source_signatures(read(FIDELITY / entry['folder'] / file))
        exports = sorted(node['modules'][file], key=lambda e: (sigs.get(e['name'], (10 ** 9,))[0], e['name']))
        if len(modules) > 1:
            out.append(f'`{file}`\n')
        out.append('| Export | Signature | `length` | Source comment |')
        out.append('|---|---|---|---|')
        for e in exports:
            pos, sig, summary = sigs.get(e['name'], (0, None, ''))
            if e['type'] == 'function':
                shown = code(overrides.get(e['name']) or sig or f"{e['name']}(…)")
                out.append(f"| `{e['name']}` | {cell(shown)} | {e['length']} | {cell(summary)} |")
            else:
                out.append(f"| `{e['name']}` | constant ({e['type']}) | – | {cell(summary)} |")
        out.append('')
    return '\n'.join(out).rstrip('\n') + '\n'


# ----------------------------------------------------------------------------- schema tables

def resolve(schema: dict, root: dict) -> dict:
    seen = 0
    while isinstance(schema, dict) and '$ref' in schema:
        ref = schema['$ref']
        if not ref.startswith('#/'):
            raise DocError(f'only local $ref is supported, got {ref}')
        target = root
        for part in ref[2:].split('/'):
            target = target[part.replace('~1', '/').replace('~0', '~')]
        schema = {**target, **{k: v for k, v in schema.items() if k != '$ref'}}
        seen += 1
        if seen > 20:
            raise DocError('circular $ref')
    return schema


def type_text(schema: dict, root: dict) -> str:
    schema = resolve(schema, root)
    if 'const' in schema:
        return json.dumps(schema['const'], ensure_ascii=False)
    if 'enum' in schema:
        return ' \\| '.join(json.dumps(v, ensure_ascii=False) for v in schema['enum'])
    if 'anyOf' in schema or 'oneOf' in schema:
        return ' \\| '.join(type_text(s, root) for s in schema.get('anyOf') or schema['oneOf'])
    t = schema.get('type', 'any')
    names = t if isinstance(t, list) else [t]
    parts = []
    for name in names:
        if name == 'array' and 'items' in schema:
            parts.append(f'array of {type_text(schema["items"], root)}')
        else:
            parts.append(name)
    return ' \\| '.join(parts)


# A text with at least one character that is not white space. The second form also refuses a lone byte order mark in engines
# whose \s does not include U+FEFF (Python); the code refuses it through String.trim.
NOT_BLANK = ('\\S', '[^\\s\\uFEFF]')


def limits(schema: dict) -> str:
    keys = [('minimum', '≥ {}'), ('maximum', '≤ {}'), ('exclusiveMinimum', '> {}'), ('exclusiveMaximum', '< {}'),
            ('minItems', 'at least {} items'), ('maxItems', 'at most {} items'), ('minLength', 'at least {} characters'),
            ('minProperties', 'at least {} members'), ('pattern', 'pattern `{}`')]
    parts = [fmt.format(schema[key]) for key, fmt in keys if key in schema and not (key == 'pattern' and schema[key] in NOT_BLANK)]
    if schema.get('pattern') in NOT_BLANK:
        parts.append('not blank')
    return ', '.join(parts)


def input_rows(schema: dict, root: dict, path: str, required: bool, rows: list) -> None:
    schema = resolve(schema, root)
    if path:
        default = code(json.dumps(schema['default'], ensure_ascii=False)) if 'default' in schema else '–'
        if 'description' not in schema:
            raise DocError(f'schema field {path} has no description')
        extra = limits(schema)
        desc = schema['description'] + (f' Limits: {extra}.' if extra else '')
        need = cell(schema['x-required']) if 'x-required' in schema else ('yes' if required else 'no')
        rows.append(f"| `{path}` | {type_text(schema, root)} | {need} | {default} | {cell(desc)} |")
    branches = [schema] + [resolve(s, root) for s in schema.get('anyOf', []) + schema.get('oneOf', [])]
    for branch in branches:
        for name, sub in branch.get('properties', {}).items():
            input_rows(sub, root, f'{path}.{name}' if path else name, name in branch.get('required', []), rows)
        if isinstance(branch.get('additionalProperties'), dict):
            input_rows(branch['additionalProperties'], root, f'{path}.<key>' if path else '<key>', False, rows)
        items = branch.get('items')
        if isinstance(items, dict):
            items = resolve(items, root)
            variants = [items] + [resolve(s, root) for s in items.get('anyOf', []) + items.get('oneOf', [])]
            for variant in variants:
                for name, sub in variant.get('properties', {}).items():
                    input_rows(sub, root, f'{path}[].{name}', name in variant.get('required', []), rows)


def load_schema(entry: dict, arg: str | None) -> dict:
    if not arg:
        raise DocError(f"{entry['id']}: block needs a schema file name")
    return json.loads(read(FIDELITY / entry['folder'] / arg))


def input_block(entry: dict, arg: str | None, _node) -> str:
    schema = load_schema(entry, arg)
    if 'description' not in schema:
        raise DocError(f"{entry['id']}/{arg}: the schema root has no description")
    rows = ['| Field | Type | Required | Default | Meaning, units, formatting, behaviour when missing |', '|---|---|---|---|---|']
    input_rows(schema, schema, '', True, rows)
    return '\n'.join(rows) + '\n'


def member_path(pointer: str) -> str:
    return re.sub(r'\.(\d+)(?=\.|$)', r'[\1]', pointer.strip('/').replace('/', '.')) or 'the input'


def mutation_text(item: dict) -> str:
    target = member_path(item['pointer'])
    m = item['mutation']
    if m == 'remove':
        return f'`{target}` missing'
    shown = json.dumps(m['set'], ensure_ascii=False)
    if len(shown) > 60:
        shown = shown[:57] + '…'
    return f'`{target}` = {code(shown)}'


def throws_group(entry: dict, items: list) -> str:
    """One row for x-throws entries that differ only in the member they name."""
    def wording(item: dict) -> str:
        path = member_path(item['pointer'])
        named = path if path in item['message'] else path.rpartition('.')[0]  # some rules name the object the member is part of
        return item['message'].replace(named, '<path>') if named else item['message']

    shared = {(item['when'], item['error'], wording(item)) for item in items}
    if len(shared) != 1 or any(item['mutation'] != 'remove' for item in items):
        raise DocError(f"{entry['id']}: x-throws group {items[0]['group']!r} must hold absences with one reason and one message, found {sorted(shared)}")
    when, error, message = shared.pop()
    more = f' and {len(items) - 1} more of this kind' if len(items) > 1 else ''
    return f"| {cell(mutation_text(items[0]) + more)} | {cell(when)} | `{error}` | {cell(code(message))} |"


def throws_block(entry: dict, arg: str | None, _node) -> str:
    schema = load_schema(entry, arg)
    rows = ['| Input | Why | Error | Message |', '|---|---|---|---|']
    done = set()
    for item in schema.get('x-throws', []):
        if 'group' in item:
            if item['group'] not in done:
                done.add(item['group'])
                rows.append(throws_group(entry, [x for x in schema['x-throws'] if x.get('group') == item['group']]))
            continue
        rows.append(f"| {cell(mutation_text(item))} | {cell(item['when'])} | `{item['error']}` | {cell(code(item['message']))} |")
    if len(rows) == 2:
        rows.append('| – | The function validates nothing; see the fallbacks below | – | – |')
    return '\n'.join(rows) + '\n'


def fallbacks_block(entry: dict, arg: str | None, _node) -> str:
    schema = load_schema(entry, arg)
    rows = ['| Input | Result (no error) |', '|---|---|']
    for item in schema.get('x-fallbacks', []):
        rows.append(f"| {cell(mutation_text(item))} | {cell(item['result'])} |")
    if len(rows) == 2:
        rows.append('| – | None recorded |')
    return '\n'.join(rows) + '\n'


# ----------------------------------------------------------------------------- CSS custom properties

def strip_css_comments(css: str) -> str:
    return re.sub(r'/\*.*?\*/', '', css, flags=re.S)


def css_custom_properties(css: str) -> dict:
    """{name: {'declared': [(value, selector)], 'fallbacks': [values], 'read': bool}} in order of first appearance."""
    css = strip_css_comments(css)
    # Selector of the innermost open rule at every '{' (at-rules included), so a declaration can name where it is set.
    stack: list[str] = []
    selector_at: list[tuple[int, str]] = []
    last = 0
    for m in re.finditer(r'[{};]', css):
        ch = m.group(0)
        if ch == '{':
            stack.append(re.sub(r'\s+', ' ', css[last:m.start()]).strip())
            selector_at.append((m.start(), stack[-1]))
        elif ch == '}':
            if stack:
                stack.pop()
            selector_at.append((m.start(), stack[-1] if stack else ''))
        last = m.end()

    def selector_for(pos: int) -> str:
        current = ''
        for start, selector in selector_at:
            if start > pos:
                break
            current = selector
        return current

    props: dict = {}
    events = []
    for m in re.finditer(r'(?<![\w-])(--[A-Za-z0-9_-]+)\s*:\s*([^;{}]+)', css):
        events.append((m.start(), 'declared', m.group(1), (m.group(2).strip(), selector_for(m.start()))))
    for m in re.finditer(r'var\(\s*(--[A-Za-z0-9_-]+)\s*', css):
        end = match_paren(css, css.index('(', m.start()))
        rest = css[m.end():end].strip()
        events.append((m.start(), 'read', m.group(1), rest[1:].strip() if rest.startswith(',') else None))
    for _, what, name, value in sorted(events, key=lambda e: e[0]):
        p = props.setdefault(name, {'declared': [], 'fallbacks': [], 'read': False})
        if what == 'declared':
            if value not in p['declared']:
                p['declared'].append(value)
        else:
            p['read'] = True
            if value is not None and value not in p['fallbacks']:
                p['fallbacks'].append(value)
    return props


def css_vars_block(entry: dict, arg: str | None, _node) -> str:
    effects = entry.get('cssVars', {})
    props = merged_custom_properties(entry, [arg] if arg else entry.get('stylesheets', []))
    if not arg:
        missing = [n for n in props if n not in effects]
        stale = [n for n in effects if n not in props]
        if missing or stale:
            raise DocError(f"{entry['id']}: manifest cssVars out of step with the stylesheets; undocumented {missing}, not in CSS {stale}")
    if not props:
        return 'The stylesheet declares and reads no custom properties.\n'
    rows = ['| Property | Default | Declared on | Effect |', '|---|---|---|---|']
    for name, info in props.items():
        if info['declared']:
            value, selector = info['declared'][0]
            default = code(value)
            where = code(selector)
            others = [f'{code(v)} on {code(sel)}' for v, sel in info['declared'][1:]]
            if others:
                where += '; also ' + ', '.join(others)
        elif info['fallbacks']:
            default = code(info['fallbacks'][0]) + ' (`var()` fallback)'
            where = 'not declared: set it on the root element or any ancestor'
        else:
            default = 'none'
            where = 'not declared, read without a fallback'
        rows.append(f"| `{name}` | {cell(default)} | {cell(where)} | {cell(effects.get(name, ''))} |")
    return '\n'.join(rows) + '\n'


def merged_custom_properties(entry: dict, sheets: list[str]) -> dict:
    props: dict = {}
    for sheet in sheets:
        for name, info in css_custom_properties(read(FIDELITY / entry['folder'] / sheet)).items():
            merged = props.setdefault(name, {'declared': [], 'fallbacks': [], 'read': False})
            merged['declared'] += [v for v in info['declared'] if v not in merged['declared']]
            merged['fallbacks'] += [v for v in info['fallbacks'] if v not in merged['fallbacks']]
            merged['read'] = merged['read'] or info['read']
    return props


def group_custom_properties(entry: dict, props: dict) -> list[tuple[dict, list[str]]]:
    """[(group, [property names])] in manifest order; raises unless every property is in exactly one group."""
    groups = entry.get('cssGroups', [])
    members: list[list[str]] = [[] for _ in groups]
    for name in props:
        hits = [i for i, group in enumerate(groups) if re.search(group['pattern'], name)]
        if len(hits) != 1:
            titles = [groups[i]['title'] for i in hits]
            raise DocError(f"{entry['id']}: {name} must match exactly one cssGroups pattern, matches {titles or 'none'}")
        members[hits[0]].append(name)
    empty = [group['title'] for group, names in zip(groups, members) if not names]
    if empty:
        raise DocError(f"{entry['id']}: cssGroups without a property in the stylesheets: {empty}")
    return list(zip(groups, members))


def css_groups_block(entry: dict, arg: str | None, _node) -> str:
    props = merged_custom_properties(entry, [arg] if arg else entry.get('stylesheets', []))
    rows = ['| Group | Properties and defaults | Declared on | What it is for | Override |', '|---|---|---|---|---|']
    for group, names in group_custom_properties(entry, props):
        shown, first, later = [], [], []
        for name in names:
            info = props[name]
            if info['declared']:
                value, selector = info['declared'][0]
                shown.append(f'{code(name)} {code(value)}')
                if selector not in first:
                    first.append(selector)
                later += [sel for _, sel in info['declared'][1:] if sel not in later and sel not in first]
            elif info['fallbacks']:
                shown.append(f"{code(name)} {code(info['fallbacks'][0])} (`var()` fallback)")
            else:
                shown.append(f'{code(name)} (no default)')
        where = ', '.join(code(sel) for sel in first) if first else 'not declared: set it on any ancestor'
        if later:
            where += '; set again on ' + ', '.join(code(sel) for sel in later)
        rows.append(f"| {cell(group['title'])} ({len(names)}) | {cell(', '.join(shown))} | {cell(where)} | {cell(group['effect'])} | {cell(group['override'])} |")
    return '\n'.join(rows) + '\n'


def css_hooks(css: str) -> list[str]:
    """Class names (`.name`) and data attributes (`[data-x="v"]`) the style rules select on, in order of first use."""
    css = strip_css_comments(css)
    hooks: list[str] = []
    last = 0
    for m in re.finditer(r'[{};]', css):
        if m.group(0) == '{':
            prelude = css[last:m.start()].strip()
            if not prelude.startswith('@'):
                prelude = re.sub(r'"[^"]*"|\'[^\']*\'', lambda q: q.group(0).replace('.', '\0'), prelude)
                for hit in re.finditer(r'\.(-?[A-Za-z_][\w-]*)|\[(data-[\w-]+)(?:=("[^"]*"|\'[^\']*\'))?\]', prelude):
                    hook = f'.{hit.group(1)}' if hit.group(1) else f'[{hit.group(2)}' + (f'="{hit.group(3)[1:-1]}"]' if hit.group(3) else ']')
                    hook = hook.replace('\0', '.')
                    if hook not in hooks:
                        hooks.append(hook)
        last = m.end()
    return hooks


def match_hooks(entry: dict, hooks: list[str]) -> list[tuple[str, list[str]]]:
    """[(manifest key, [hooks])]; an exact key wins over a family key (`.pbi-shape--*`)."""
    keys = list(entry.get('classes', {}))
    members: dict = {key: [] for key in keys}
    for hook in hooks:
        if hook in members:
            members[hook].append(hook)
            continue
        families = [key for key in keys if key.endswith('*') and hook.startswith(key[:-1])]
        if len(families) != 1:
            raise DocError(f"{entry['id']}: {hook} must be a key of the manifest `classes` or match exactly one family, matches {families or 'none'}")
        members[families[0]].append(hook)
    unused = [key for key in keys if not members[key]]
    if unused:
        raise DocError(f"{entry['id']}: manifest `classes` keys that occur in no stylesheet: {unused}")
    return [(key, members[key]) for key in keys]


def classes_block(entry: dict, arg: str | None, _node) -> str:
    sheets = [arg] if arg else entry.get('stylesheets', [])
    hooks: list[str] = []
    for sheet in sheets:
        hooks += [h for h in css_hooks(read(FIDELITY / entry['folder'] / sheet)) if h not in hooks]
    if not hooks:
        return 'The stylesheet selects on no class name and no data attribute: it only declares custom properties.\n'
    texts = entry.get('classes', {})
    rows = ['| Class or attribute | Use |', '|---|---|']
    for key, found in match_hooks(entry, hooks):
        shown = code(key) if not key.endswith('*') else f'{code(key)} ({len(found)}): ' + ', '.join(code(h) for h in found)
        rows.append(f'| {cell(shown)} | {cell(texts[key])} |')
    return '\n'.join(rows) + '\n'


def listing_block(entry: dict, arg: str | None, node: dict) -> str:
    listing = node.get('listings', {}).get(arg or '')
    if not listing:
        raise DocError(f"{entry['id']}: no manifest `listings` entry named {arg}")
    if not listing['rows']:
        raise DocError(f"{entry['id']}: listing {arg} has no rows")
    rows = ['| ' + ' | '.join(cell(h) for h in listing['headings']) + ' |', '|' + '---|' * len(listing['headings'])]
    rows += ['| ' + ' | '.join(cell(value) for value in row) + ' |' for row in listing['rows']]
    return '\n'.join(rows) + '\n'


# ----------------------------------------------------------------------------- other blocks

def example_block(entry: dict, arg: str | None, _node) -> str:
    if not arg:
        raise DocError(f"{entry['id']}: example block needs a file name")
    content = read(FIDELITY / entry['folder'] / arg)
    if '```' in content:
        raise DocError(f'{arg} contains a code fence')
    if not content.endswith('\n'):
        raise DocError(f'{arg} must end with a newline')
    lang = {'html': 'html', 'mjs': 'js', 'js': 'js', 'json': 'json', 'css': 'css'}.get(arg.rsplit('.', 1)[-1], '')
    return f'```{lang}\n{content}```\n'


def hard_wired_block(entry: dict, _arg, _node) -> str:
    items = entry.get('hardWired', [])
    if not items:
        return 'None: every visible string comes from the input.\n'
    return '\n'.join(f'- {code(item)}' for item in items) + '\n'


def renders_block(entry: dict, arg: str | None, _node) -> str:
    items = entry.get('exampleRenders', {}).get(arg or '', [])
    if not items:
        raise DocError(f"{entry['id']}: no exampleRenders for {arg}")
    return 'Text the second example prints (asserted by the test): ' + ', '.join(code(item) for item in items) + '.\n'


BUILDERS = {'api': api_block, 'input': input_block, 'throws': throws_block, 'fallbacks': fallbacks_block,
            'css-vars': css_vars_block, 'css-groups': css_groups_block, 'classes': classes_block, 'listing': listing_block,
            'example': example_block, 'hard-wired': hard_wired_block, 'renders': renders_block}


def node_exports() -> dict:
    proc = subprocess.run(['node', str(ROOT / 'scripts' / 'usage_docs_exports.mjs')], capture_output=True, cwd=ROOT)
    if proc.returncode != 0:
        raise DocError('node scripts/usage_docs_exports.mjs failed:\n' + proc.stderr.decode('utf-8', 'replace'))
    return json.loads(proc.stdout.decode('utf-8'))['entries']


def build_doc(entry: dict, node: dict) -> tuple[Path, str, str]:
    path = FIDELITY / entry['folder'] / entry['doc']
    original = read(path)
    kinds = set()

    def replace(match: re.Match) -> str:
        kind, arg = match.group('kind'), match.group('arg')
        if kind not in BUILDERS:
            raise DocError(f"{path.name}: unknown block kind {kind}")
        kinds.add(kind)
        body = BUILDERS[kind](entry, arg, node)
        head = f'<!-- usage:begin {kind}{" " + arg if arg else ""} -->'
        return f'{head}\n{body}<!-- usage:end {kind} -->'

    built = BLOCK.sub(replace, original)
    if original.count('<!-- usage:begin ') != len(BLOCK.findall(original)):
        raise DocError(f"{entry['folder']}/{entry['doc']}: a usage:begin marker has no matching usage:end")
    needed = set(entry.get('requiredBlocks', ['api', 'input', 'throws', 'css-vars', 'example', 'hard-wired']))
    if needed - kinds:
        raise DocError(f"{entry['folder']}/{entry['doc']}: missing generated blocks {sorted(needed - kinds)}")
    return path, original, built


def sync_examples(entry: dict, node: dict, check: bool) -> list[str]:
    """examples[0] = the fixture named in the manifest; examples[n] = the `const input` literal of the usage example."""
    wanted: dict = {}
    for item in entry.get('inputs', []):
        if item['schema'] in node['fixtures']:
            wanted.setdefault(item['schema'], {})[0] = node['fixtures'][item['schema']]
    for example in entry.get('examples', []):
        ref = example.get('input')
        if ref:
            index = ref.get('index', 1)
            wanted.setdefault(ref['schema'], {})[index] = node['exampleInputs'][f"{ref['schema']}#{index}"]
    stale = []
    for name, by_index in wanted.items():
        path = FIDELITY / entry['folder'] / name
        schema = json.loads(read(path))
        examples = schema.setdefault('examples', [])
        changed = []
        for index, value in sorted(by_index.items()):
            while len(examples) <= index:
                examples.append(None)
            if examples[index] != value:
                examples[index] = value
                changed.append(index)
        if changed:
            what = 'fixture' if changed == [0] else 'fixture / usage example literal'
            stale.append(f"{str(path.relative_to(ROOT)).replace(chr(92), '/')} (examples{changed} differ from the {what})")
            if not check:
                write(path, json.dumps(schema, indent=2, ensure_ascii=False) + '\n')
    return stale


def main() -> int:
    for stream in (sys.stdout, sys.stderr):  # Windows consoles default to a legacy code page
        stream.reconfigure(encoding='utf-8', errors='replace')
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('--check', action='store_true', help='report stale blocks and exit 1; write nothing')
    parser.add_argument('--sync-examples', action='store_true', help="set each schema's examples[0] to its fixture value")
    parser.add_argument('--only', help='build one manifest entry (id)')
    args = parser.parse_args()
    manifest = json.loads(read(MANIFEST))
    if args.only and args.only not in {e['id'] for e in manifest['entries']}:
        parser.error(f'--only: unknown {args.only}; use one id of {MANIFEST}')
    try:
        node = node_exports()
        stale = []
        for entry in manifest['entries']:
            if args.only and entry['id'] != args.only:
                continue
            if args.sync_examples or args.check:
                stale += sync_examples(entry, node[entry['id']], check=args.check or not args.sync_examples)
            path, original, built = build_doc(entry, node[entry['id']])
            if built != original:
                stale.append(str(path.relative_to(ROOT)).replace('\\', '/'))
                if not args.check:
                    write(path, built)
    except DocError as exc:
        print(f'ERROR {exc}', file=sys.stderr)
        return 2
    for item in stale:
        print(('STALE ' if args.check else 'updated ') + item)
    print(f"{len(manifest['entries']) if not args.only else 1} usage docs {'checked' if args.check else 'built'}, {len(stale)} {'stale' if args.check else 'changed'}")
    return 1 if args.check and stale else 0


if __name__ == '__main__':
    sys.exit(main())
