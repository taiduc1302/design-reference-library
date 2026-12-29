#!/usr/bin/env python3
"""Write the design-system tokens under the names most projects already use: the role variables of shadcn/ui and a
Tailwind v4 @theme block.

    python scripts/build_token_bridges.py           write the stylesheets and docs/TOKEN_NAME_MAPPING.md
    python scripts/build_token_bridges.py --check   exit 1 if a committed file differs from a fresh build

For each design system it writes, beside its stylesheet in components/fidelity/design-systems/:
  - shadcn-<system>.css     --background, --primary, --muted-foreground ... as references to the tokens (plain CSS)
  - tailwind-<system>.css   an @theme inline block: --color-<role>, --radius-*, --font-* (read by Tailwind v4 only)

Generated from data: tokens and contrast from catalog/visual-fidelity/design-systems.json, the choice of token per role
from catalog/visual-fidelity/token-bridges.meta.json. The build stops when a role names a token that does not exist, when a
text pair is below 4.5:1 or a ring or field border below 3:1, in every mode and in the opt-in contrast variant.
No network, no packages.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SYSTEMS = 'catalog/visual-fidelity/design-systems.json'
META = 'catalog/visual-fidelity/token-bridges.meta.json'
FOLDER = 'components/fidelity/design-systems'
DOC = 'docs/TOKEN_NAME_MAPPING.md'

# Role names, in the order of the output. A name and name-foreground are one pair: a fill and the text on it.
ROLES = ['background', 'foreground', 'card', 'card-foreground', 'popover', 'popover-foreground', 'primary', 'primary-foreground',
         'secondary', 'secondary-foreground', 'muted', 'muted-foreground', 'accent', 'accent-foreground', 'destructive', 'destructive-foreground',
         'border', 'input', 'ring', 'chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-5',
         'sidebar', 'sidebar-foreground', 'sidebar-primary', 'sidebar-primary-foreground', 'sidebar-accent', 'sidebar-accent-foreground',
         'sidebar-border', 'sidebar-ring']
TEXT, GRAPHIC = 4.5, 3.0
# foreground role, background role, least ratio. Muted text is used on every light ground, a ring and a field border on two.
PAIRS = [('foreground', 'background', TEXT)]
PAIRS += [(f'{r}-foreground', r, TEXT) for r in ('card', 'popover', 'primary', 'secondary', 'muted', 'accent', 'destructive', 'sidebar', 'sidebar-primary', 'sidebar-accent')]
PAIRS += [('muted-foreground', r, TEXT) for r in ('background', 'card', 'popover')]
PAIRS += [(fg, bg, GRAPHIC) for fg in ('ring', 'input') for bg in ('background', 'card')] + [('sidebar-ring', 'sidebar', GRAPHIC)]
# Shown in the document, not enforced: the look decides them.
SHOWN = [('primary', 'background', TEXT), ('destructive', 'background', TEXT)] + [(f'chart-{n}', 'card', GRAPHIC) for n in range(1, 6)] + [('border', 'card', GRAPHIC)]
WHITE = '#FFFFFF'  # shadcn/ui's Button and Badge print white on bg-destructive, not destructive-foreground (read at the commit of the lead)


class BuildError(Exception):
    pass


def load(rel: str):
    return json.loads((ROOT / rel).read_text(encoding='utf-8'))


def luminance(colour: str) -> float:
    channels = [int(colour[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    linear = [c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4 for c in channels]
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]


def ratio(a: str, b: str) -> float:
    """WCAG 2 contrast, cut to two decimals as in the DESIGN files (a pair never looks better than it is)."""
    high, low = sorted((luminance(a), luminance(b)), reverse=True)
    return int((high + 0.05) / (low + 0.05) * 100) / 100


def looks(name: str, system: dict, spec: dict) -> list[dict]:
    """The states a page can be in: every mode, and the opt-in contrast variant. Each with token -> {css, value} and role -> token."""
    lists = {'light': system['tokens']} if 'tokens' in system else {mode: data['tokens'] for mode, data in system['modes_tokens'].items()}
    out = []
    for mode, tokens in lists.items():
        by_name = {t['name']: {'css': t['css'], 'value': t['value']} for t in tokens}
        extra = (spec.get('modes') or {}).get(mode) or {}
        out.append({'mode': mode, 'tokens': by_name, 'roles': {**spec['roles'], **extra.get('roles', {})}, 'scopes': extra.get('scopes')})
    variant = system.get('accessible_variant') or []
    if variant:
        changed = {v['name']: {'css': v['css'], 'value': v['accessible_value']} for v in variant}
        out.append({**out[0], 'mode': 'contrast variant', 'tokens': {**out[0]['tokens'], **changed}, 'scopes': None})
    unknown = set(spec.get('modes') or {}) - set(lists)
    if unknown:
        raise BuildError(f'{name}: {META} names modes the look does not have: {sorted(unknown)}')
    return out


def check(name: str, system: dict, spec: dict) -> list[dict]:
    """Every role mapped to a token that exists, every pair readable, every ratio the one the catalogue states."""
    problems = []
    if sorted(spec['roles']) != sorted(ROLES):
        problems.append(f'roles missing or unknown: {sorted(set(spec["roles"]) ^ set(ROLES))}')
    states = looks(name, system, spec)
    css_text = (ROOT / system['css_file']).read_text(encoding='utf-8')
    stated = {(c.get('mode') or 'light', c['fg'].replace('_', '-'), c['bg'].replace('_', '-')): c['ratio'] for c in system['contrast']}
    for state in states:
        tokens, roles = state['tokens'], state['roles']
        for role, token in list(roles.items()) + [('radius', spec['radius'])] * ('radius' in spec) + list(spec['tailwind'].items()):
            css = tokens[token]['css'] if token in tokens else system['css_prefix'] + token
            if f'{css}:' not in css_text:
                problems.append(f'{role} names the token {token}: {css} is not declared in {system["css_file"]}')
            if token not in tokens and role in ROLES:
                problems.append(f'{role} names the token {token}, which is not in {SYSTEMS}')
        if problems:
            break
        for fg, bg, least in PAIRS:
            found = ratio(tokens[roles[fg]]['value'], tokens[roles[bg]]['value'])
            if found < least:
                problems.append(f'{state["mode"]}: {fg} ({roles[fg]}) on {bg} ({roles[bg]}) is {found:.2f}:1, needs {least}')
            known = stated.get((state['mode'], roles[fg], roles[bg]))
            if known is not None and abs(known - found) > 0.011:
                problems.append(f'{state["mode"]}: {roles[fg]} on {roles[bg]} is {found:.2f}:1 here and {known} in {SYSTEMS}')
    if problems:
        raise BuildError(f'{name}: ' + '; '.join(problems))
    return states


def css_name(system: dict, state: dict, token: str) -> str:
    return state['tokens'][token]['css'] if token in state['tokens'] else system['css_prefix'] + token


def head(title: str, lines: list[str]) -> list[str]:
    return ['/*', f' * {title}', f' * GENERATED by scripts/build_token_bridges.py from {META} - do not edit by hand.'] + [f' * {line}' for line in lines] + [' */']


def rule(selectors: list[str], pairs: list[tuple[str, str]]) -> list[str]:
    return [', '.join(selectors) + ' {'] + [f'  --{name}: var({css});' for name, css in pairs] + ['}']


def shadcn_css(name: str, system: dict, spec: dict, states: list[dict]) -> str:
    base = states[0]
    sheet = Path(system['css_file']).name
    lines = head(f'{system["title"]} - tokens under the role names of shadcn/ui',
                 [f'Load after {sheet} and after your own :root block; every value is a reference to a token of {sheet}.', f'Table with contrast: {DOC} of the library (an exported copy does not hold it)'])
    pairs = [(role, css_name(system, base, base['roles'][role])) for role in ROLES]
    if 'radius' in spec:
        pairs.append(('radius', css_name(system, base, spec['radius'])))
    lines += rule(spec['scopes'], pairs)
    for state in states[1:]:
        if state['scopes']:
            changed = [(role, css_name(system, state, state['roles'][role])) for role in ROLES if state['roles'][role] != base['roles'][role]]
            lines += ['', f'/* {state["mode"]} mode: these roles need another token to stay readable. */'] + rule(state['scopes'], changed)
    return '\n'.join(lines) + '\n'


def tailwind_css(name: str, system: dict, spec: dict, states: list[dict]) -> str:
    lines = head(f'{system["title"]} - theme names for Tailwind CSS v4',
                 [f'Import after "tailwindcss", {Path(system["css_file"]).name} and shadcn-{name}.css. A browser ignores this file: only Tailwind reads @theme.',
                  f'Table with contrast: {DOC} of the library (an exported copy does not hold it)'])
    lines.append('@theme inline {')
    lines += [f'  --color-{role}: var(--{role});' for role in ROLES]
    lines += [f'  --{theme}: var({css_name(system, states[0], token)});' for theme, token in spec['tailwind'].items()]
    return '\n'.join(lines + ['}']) + '\n'


def row(cells: list) -> str:
    return '| ' + ' | '.join(str(c) for c in cells) + ' |'


def document(systems: dict, meta: dict, states: dict) -> str:
    lines = [
        '# The tokens under the names your project already uses', '',
        '<!-- GENERATED by scripts/build_token_bridges.py from catalog/visual-fidelity/token-bridges.meta.json: do not edit by hand. -->', '',
        'Many projects style their components through the role variables of shadcn/ui (`--background`, `--primary`, `--muted-foreground`) and read them in Tailwind CSS v4 through an `@theme` block. '
        'These files give the three design systems of this library those names, so that such a project takes over a look without renaming anything.', '',
        '| Design system | Tokens | Role names (plain CSS) | Tailwind v4 | Copy it with |', '|---|---|---|---|---|']
    for name, system in systems.items():
        cells = [Path(system['css_file']).name, f'shadcn-{name}.css', f'tailwind-{name}.css']
        lines.append(row([system['title']] + [f'[`{c}`](../{FOLDER}/{c})' for c in cells] + [f'`python scripts/export_component.py --id design-system-{name} --out <folder>`']))
    lines += ['', '## Use', '',
              'Without Tailwind, two stylesheets, after your own variables:', '',
              '```html', '<link rel="stylesheet" href="vendor/design-reference-library/components/fidelity/design-systems/city.css">',
              '<link rel="stylesheet" href="vendor/design-reference-library/components/fidelity/design-systems/shadcn-city.css">', '```', '',
              'With Tailwind v4, in the stylesheet that imports it (the paths are examples):', '',
              '```css', '@import "tailwindcss";', '@import "./vendor/design-reference-library/components/fidelity/design-systems/city.css";',
              '@import "./vendor/design-reference-library/components/fidelity/design-systems/shadcn-city.css";',
              '@import "./vendor/design-reference-library/components/fidelity/design-systems/tailwind-city.css";', '```', '',
              '- Remove your own values of these names, or load them before: the last declaration wins.',
              '- The files hold references only (`--primary: var(--city-accent)`). To change a colour, set the token in your own stylesheet; the role follows.',
              '- The ports and kits of this library do not read these names. The mapping is for the components of your project that stand beside them.',
              '- Type sizes and shadows are not mapped: the sizes of these looks (8 to 13 px for labels) belong to a fixed report canvas and would make the text of a normal page too small.',
              '- The build stops when a text pair is below 4.5:1, or a focus ring or a field border below 3:1 on the page and on a card, in every mode and in the opt-in contrast variant.', '']
    for name, system in systems.items():
        spec, found = meta['systems'][name], states[name]
        lines += [f'## {system["title"]}', '']
        lines += [f'- {note}' for note in spec['notes']] + ['']
        modes = [s for s in found if s['mode'] != 'contrast variant']
        named = len(modes) > 1
        lines += [row(['Role', 'Token'] + ([f'{s["mode"].capitalize()} value' for s in modes] if named else ['Value'])), '|' + '---|' * (2 + len(modes))]
        for role in ROLES:
            used = list(dict.fromkeys(css_name(system, s, s['roles'][role]) for s in modes))
            lines.append(row([f'`--{role}`', ', in dark mode '.join(f'`{u}`' for u in used)] + [f'`{s["tokens"][s["roles"][role]]["value"]}`' for s in modes]))
        if 'radius' in spec:
            lines.append(row(['`--radius`', f'`{css_name(system, found[0], spec["radius"])}`'] + [f'`{found[0]["tokens"].get(spec["radius"], {}).get("value", "set by the style")}`'] * len(modes)))
        lines += ['', 'Theme names beside the colours: ' + ', '.join(f'`--{theme}` is `{css_name(system, found[0], token)}`' for theme, token in spec['tailwind'].items()) + '.', '']
        lines += [row(['Text or line', 'On'] + [s['mode'].capitalize() for s in found] + ['Needs']), '|---|---|' + '---:|' * (len(found) + 1)]
        for fg, bg, least in PAIRS + SHOWN:
            values = [ratio(s['tokens'][s['roles'][fg]]['value'], s['tokens'][s['roles'][bg]]['value']) for s in found]
            enforced = (fg, bg, least) in PAIRS
            lines.append(row([f'`{fg}`', f'`{bg}`'] + [f'{v:.2f}' + ('' if v >= least else ' (below)') for v in values] + [f'{least:g}' if enforced else f'{least:g}, not enforced']))
        white = [ratio(WHITE, s['tokens'][s['roles']['destructive']]['value']) for s in found]
        lines.append(row(['white (`text-white` of the shadcn/ui Button and Badge)', '`destructive`'] + [f'{v:.2f}' + ('' if v >= TEXT else ' (below)') for v in white] + [f'{TEXT:g}, not enforced']))
        lines += ['', 'The last rows are not enforced: `primary` and `destructive` as text colours, the chart colours and the hairline border are what the look makes them, and the white label is written in the component. A row marked "below" needs a label, an underline or a darker colour beside it.', '']
    lines += ['## Where the names come from', '',
              'The names are facts about two public projects; no value, code or text of them is in these files.', '',
              '| Lead | Read at | Files read | Licence | Taken |', '|---|---|---|---|---|']
    for lead in meta['leads']:
        url = f'https://github.com/{lead["id"]}/tree/{lead["commit"]}'
        lines.append(row([f'[{lead["id"]}]({url})', f'`{lead["commit"][:12]}`', ', '.join(f'`{f}`' for f in lead['read']), lead['licence'], lead['taken']]))
    lines += ['', 'Two more leads of [the source sweep](HIGH_STAR_SOURCE_SWEEP_2026-12-25.md), row 17, were not used:', '']
    lines += [f'- `{lead}`: {why}' for lead, why in meta['leads_not_used'].items()]
    lines += ['', '## Checks', '',
              '- `python scripts/build_token_bridges.py --check` (part of `npm run check`): the committed files are what the data gives.',
              '- `tests/token-bridges.test.mjs`: every referenced token is declared in the stylesheet, every role has its theme name, and the contrast is computed a second time from the stylesheets themselves.',
              '- Run once by hand, not part of the checks: Tailwind CSS 4.3.5 compiled the four imports of the example for each look; `bg-primary`, `text-muted-foreground`, `border-input`, `rounded-lg`, `font-sans` and seven more utilities came out with the names above.',
              '- NOT_RUN: a component of shadcn/ui rendered with these files; another Tailwind version; a review by the owner of the looks.', '']
    return '\n'.join(lines)


def build() -> dict[str, str]:
    systems, meta = load(SYSTEMS)['systems'], load(META)
    if set(systems) != set(meta['systems']):
        raise BuildError(f'{META} must cover the systems of {SYSTEMS}: {sorted(systems)}')
    files, states = {}, {}
    for name, system in systems.items():
        spec = meta['systems'][name]
        states[name] = check(name, system, spec)
        files[f'{FOLDER}/shadcn-{name}.css'] = shadcn_css(name, system, spec, states[name])
        files[f'{FOLDER}/tailwind-{name}.css'] = tailwind_css(name, system, spec, states[name])
    files[DOC] = document(systems, meta, states)
    return files


def main(argv: list[str] | None = None) -> int:
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')
    args = sys.argv[1:] if argv is None else argv
    if args not in ([], ['--check']):
        print(__doc__)
        return 0 if args in (['-h'], ['--help']) else 2
    try:
        files = build()
    except BuildError as error:
        print(f'ERROR: {error}', file=sys.stderr)
        return 1
    stale = []
    for rel, text in files.items():
        path = ROOT / rel
        current = path.read_text(encoding='utf-8').replace('\r\n', '\n') if path.is_file() else None
        if current == text:
            continue
        stale.append(rel)
        if not args:
            path.write_text(text, encoding='utf-8', newline='\n')
    if args and stale:
        print(f'STALE: {", ".join(stale)}. Run python scripts/build_token_bridges.py', file=sys.stderr)
        return 1
    print(f'OK: {len(files)} files are current' if args else f'wrote {len(stale)} of {len(files)} files')
    return 0


if __name__ == '__main__':
    sys.exit(main())
