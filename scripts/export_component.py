#!/usr/bin/env python3
"""Copy library items into another project so they work there without this repository.

    python scripts/export_component.py --list
    python scripts/export_component.py --id city-radar,peaches-kpi-row --out ../my-app/vendor
    python scripts/export_component.py --id city-radar --out ../my-app/vendor --flatten
    python scripts/export_component.py --verify ../my-app/vendor

--id ... --out DIR writes DIR/design-reference-library/ with
  - every file of the items' dependency closure at the same relative path as in the library, so relative
    imports, CSS @import and font url() keep working (modules, stylesheets, fonts, fixtures, companions),
  - SOURCE.md and, when present, USAGE.md / input.schema.json of each item, and the licence files to keep,
  - the live pages those documents link to in the item's own folder (usage example, demo, kit gallery),
  - examples/<id>.html: a page that mounts the item with its default fixture (open it through a local web server),
  - NOTICE.md: attribution text for your project,
  - MANIFEST.json: library commit, items, every file with its SHA-256, licences,
  - skill/design-reference-library/: the consumer skill (SKILL.md), the report an agent fills in after it built
    from the library, and the scripts that check the page and the report. They run without this checkout.
--flatten drops the directory prefix shared by all copied files (for example components/fidelity/); relative
  positions between the files are unchanged.
Re-running --out on an existing export adds the new items and refreshes all of them from this checkout (the folder
design-reference-library/ itself may be given as well). Files you changed in the export are never overwritten without
--force, and nothing is deleted.
--verify DIR re-computes the hashes listed in DIR's MANIFEST.json.
Text files are written with LF line ends, so that an export made on Windows and one made elsewhere are the same. When git
or an editor of your project changes only the line ends of a file, the file still counts as unchanged.

The tool refuses to write inside this repository except under .qa-output/. It uses no network and no packages.
Item data comes from catalog/library-index.json (python scripts/build_library_index.py).
"""
from __future__ import annotations

import argparse
import hashlib
import html
import json
import os
import posixpath
import re
import shutil
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_library_index as builder  # noqa: E402  (closure() re-checks the index before copying)

ROOT = builder.ROOT
EXPORT_DIR = 'design-reference-library'
MANIFEST = 'MANIFEST.json'
NOTICE = 'NOTICE.md'
EXAMPLES = 'examples'
MANIFEST_VERSION = 1
SKILL_ROOT = builder.SKILL_DIR.split('/')[0]  # the consumer skill keeps its library path in every export, flattened or not
FIXTURE_PATH = builder.FIXTURE_PATH


class ExportError(Exception):
    pass


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def lf(data: bytes) -> bytes:
    """Text with LF line ends; a file with a NUL byte (font, picture) stays as it is."""
    return data if b'\0' in data else data.replace(b'\r\n', b'\n')


def is_same(data: bytes, digest: str) -> bool:
    """Whether the file is the one with this SHA-256, whatever git has done to its line ends (also for a manifest of an
    older export, which listed the CRLF files of a Windows checkout)."""
    return digest in (sha256_bytes(data), sha256_bytes(lf(data)), sha256_bytes(lf(data).replace(b'\n', b'\r\n')))


def load_index() -> dict:
    path = ROOT / builder.INDEX
    if not path.is_file():
        raise ExportError(f'{builder.INDEX} not found: run python scripts/build_library_index.py')
    return json.loads(path.read_text(encoding='utf-8'))


def inside(child: Path, parent: Path) -> bool:
    child_s, parent_s = os.path.normcase(str(child)), os.path.normcase(str(parent))
    return child_s == parent_s or child_s.startswith(parent_s.rstrip('\\/') + os.sep)


def repository_worktrees() -> list[Path]:
    """This checkout and every other git worktree of the same repository (they are all "this repository")."""
    trees = [ROOT]
    git = shutil.which('git')
    if git:
        listing = subprocess.run([git, '-C', str(ROOT), 'worktree', 'list', '--porcelain'], capture_output=True, text=True)
        if listing.returncode == 0:
            trees += [Path(line[len('worktree '):].strip()).resolve() for line in listing.stdout.splitlines() if line.startswith('worktree ')]
    unique = []
    for tree in trees:
        if not any(os.path.normcase(str(tree)) == os.path.normcase(str(u)) for u in unique):
            unique.append(tree)
    return unique


def check_destination(out: Path) -> Path:
    """Resolved export root (<out>/design-reference-library). It must not be inside this repository or one of
    its worktrees (only .qa-output/ of this checkout is allowed), and must not contain the repository."""
    out = out.resolve()
    root = out if out.name == EXPORT_DIR and (out / MANIFEST).is_file() else out / EXPORT_DIR  # the export itself was named: refresh it, do not nest a second one
    blocked = next((p for p in (root, *root.parents) if p.exists() and not p.is_dir()), None)
    if blocked:
        raise ExportError(f'{blocked} is a file, not a folder: choose another --out')
    sandbox = ROOT / '.qa-output'
    for tree in repository_worktrees():
        if inside(root, tree) and not (tree == ROOT and inside(root, sandbox)):
            raise ExportError(f'refusing to write inside the library repository ({root} is in {tree}). Choose a folder of the consuming '
                              f'project, or a folder under {sandbox} for tests.')
        if inside(tree, root):
            raise ExportError(f'refusing to write to {root}: it contains the library repository ({tree})')
    return root


def library_revision(files: list[str]) -> dict:
    """Commit of this checkout and whether the files to export differ from it. No network."""
    git = shutil.which('git')
    if not git:
        return {'commit': None, 'dirty': None, 'note': 'git not found: commit unknown'}

    def run(*args):
        return subprocess.run([git, '-C', str(ROOT), *args], capture_output=True, text=True)
    head = run('rev-parse', 'HEAD')
    if head.returncode != 0:
        return {'commit': None, 'dirty': None, 'note': 'not a git checkout: commit unknown'}
    status = run('status', '--porcelain', '--', *files)
    changed = sorted(line[3:].strip().strip('"') for line in status.stdout.splitlines() if line.strip())
    return {'commit': head.stdout.strip(), 'dirty': bool(changed), **({'changed_files': changed} if changed else {})}


def select_items(index: dict, ids: list[str]) -> list[dict]:
    by_id = {i['id']: i for i in index['items']}
    unknown = [i for i in ids if i not in by_id]
    if unknown:
        close = sorted(by_id)
        raise ExportError(f'unknown item id(s): {", ".join(unknown)}. Known ids: {", ".join(close)}')
    items = [by_id[i] for i in dict.fromkeys(ids)]
    blocked = [i['id'] for i in items if not i.get('exportable', True)]
    if blocked:
        raise ExportError(f'not exportable (run from a library checkout instead): {", ".join(blocked)}')
    return items


def recheck_closure(item: dict) -> None:
    """The committed index must still describe the code: recompute the closure and compare."""
    starts = [f for f in [item['entrypoint']] + item['css'] + ([item['fixtures']] if item['fixtures'] else []) if f]
    try:
        now = set(builder.closure(starts)['files']) | {f for page in item.get('pages') or [] if builder.exists(page) for f in builder.page_closure(page)}
    except builder.BuildError as error:
        raise ExportError(f'{item["id"]}: {error}') from error
    missing = sorted(now - set(item['export_files']))
    if missing:
        raise ExportError(f'{item["id"]}: {builder.INDEX} is stale (not listed: {", ".join(missing[:5])}). '
                          'Run python scripts/build_library_index.py first.')
    gone = [f for f in item['export_files'] if not (ROOT / f).is_file()]
    if gone:
        raise ExportError(f'{item["id"]}: files listed in the index are missing: {", ".join(gone[:5])}')


def common_prefix(files: list[str]) -> str:
    """Longest directory prefix shared by all nested files (root-level files such as LICENSE are ignored)."""
    nested = [posixpath.dirname(f).split('/') for f in files if '/' in f]
    if not nested:
        return ''
    prefix = []
    for parts in zip(*nested):
        if len(set(parts)) != 1:
            break
        prefix.append(parts[0])
    return '/'.join(prefix)


def mapper(files: list[str], flatten: bool):
    prefix = common_prefix(files) if flatten else ''

    def to_export(rel: str) -> str:
        if prefix and rel.startswith(prefix + '/'):
            return rel[len(prefix) + 1:]
        return rel
    reserved = {MANIFEST.lower(), NOTICE.lower(), EXAMPLES.lower(), SKILL_ROOT}
    clash = sorted({f for f in files if to_export(f).split('/')[0].lower() in reserved})
    if clash:
        raise ExportError(f'library paths would collide with generated files: {clash[:3]}; export without --flatten')
    return prefix, to_export


# --------------------------------------------------------------------------- generated files
def relative_url(from_dir: str, target: str) -> str:
    return posixpath.relpath(target, from_dir or '.')


def host_css(item: dict) -> str:
    primary = item.get('primary') or {}
    size = item.get('reference_size')
    mode = primary.get('host', 'fluid')
    if mode == 'box' and size:
        return f"width: {size['width']}px; max-width: 100%; height: {size['height']}px; overflow: hidden; background: #fff;"
    if mode == 'aspect' and size:
        return f"width: min(100%, {size['width']}px); aspect-ratio: {size['width']} / {size['height']}; background: #fff;"
    if mode == 'width' and size:
        return f"width: min(100%, {size['width']}px);"
    if mode == 'inline':
        return 'display: inline-block; vertical-align: middle;'
    return ''


def status_line(item: dict) -> str:
    status = item['status']
    if not status.get('fidelity'):
        return 'Status: a kit, so it has no fidelity status: that compares a port with its source.' if item['kind'] == 'kit' else 'Status: not catalogued.'
    approved = 'approved' if status.get('approved') else 'not approved as source-faithful'
    return f"Status: {status['fidelity']} / {status['qa']} ({approved})."


def source_line(item: dict) -> str:
    sources = item.get('upstreams') or ([item['upstream']] if item.get('upstream') else [])
    if not sources:
        return f"Original to design-reference-library ({item['licence']['spdx']}, {item['licence']['copyright']})."
    parts = [f"{s['repository']} @ {s['commit'][:7]}" for s in sources]
    return f"Adapted from {', '.join(parts)} ({item['licence']['spdx']}, {item['licence']['copyright']})."


TOKEN_SCRIPT = """
  // Lists the custom properties the linked stylesheets define (first definition wins).
  const rows = new Map();
  const walk = (rules) => { for (const rule of rules) {
    if (rule.cssRules && rule.cssRules.length) walk(rule.cssRules);
    if (!rule.style) continue;
    for (const name of rule.style) if (name.startsWith('--') && !rows.has(name)) rows.set(name, [rule.style.getPropertyValue(name).trim(), rule.selectorText || '']);
  } };
  for (const sheet of document.styleSheets) if (sheet.ownerNode?.dataset.drl === 'item') walk(sheet.cssRules);
  const body = document.querySelector('#tokens tbody');
  for (const [name, [value, selector]] of rows) {
    const tr = document.createElement('tr');
    const swatch = document.createElement('td');
    if (CSS.supports('color', value)) { const chip = document.createElement('span'); chip.className = 'drl-chip'; chip.style.background = value; swatch.append(chip); }
    tr.append(swatch, Object.assign(document.createElement('td'), { textContent: name }), Object.assign(document.createElement('td'), { textContent: value }), Object.assign(document.createElement('td'), { textContent: selector }));
    body.append(tr);
  }
  document.querySelector('#token-count').textContent = String(rows.size);
"""


def call_args(spec) -> str:
    """JavaScript argument list from the index: "input" is the fixture value, {"value": x} a JSON literal."""
    return ', '.join('input' if arg == 'input' else json.dumps(arg['value']) for arg in (spec or ['input']))


def example_html(item: dict, to_export) -> str:
    here = EXAMPLES
    esc = html.escape
    links = '\n'.join(f'<link rel="stylesheet" data-drl="{"fonts" if sheet in item["fonts"]["stylesheets"] else "item"}" '
                      f'href="{esc(relative_url(here, to_export(sheet)))}">' for sheet in item['css'])
    primary = item.get('primary') or {}
    mode = primary.get('host', 'fluid')
    page_mode = mode == 'page'
    note = (f"<strong>{esc(item['title'])}</strong> (<code>{esc(item['id'])}</code>) - example generated by "
            f"design-reference-library <code>scripts/export_component.py</code> from the item's default fixture. "
            f"All data is fictional. {esc(status_line(item))} {esc(source_line(item))} "
            f"Keep <a href=\"../{NOTICE}\">NOTICE.md</a> and the licence files with this code."
            + (f" Provenance and deviations: <a href=\"{esc(relative_url(here, to_export(item['source_doc'])))}\">{esc(posixpath.basename(item['source_doc']))}</a>."
               if item.get('source_doc') else ''))
    script_lines = []
    body_main = ''
    entry_url = relative_url(here, to_export(item['entrypoint'])) if item.get('entrypoint') else None
    call = primary.get('mount') or primary.get('render')
    fixture = primary.get('fixture')
    if entry_url and call and fixture:
        if not FIXTURE_PATH.match(fixture):
            raise ExportError(f'{item["id"]}: unsupported fixture path {fixture}')
        root_name = re.match(r'[A-Za-z_$][\w$]*', fixture).group(0)
        fixture_url = relative_url(here, to_export(primary['fixture_module']))
        body_main = f'<{"main" if page_mode else "div"} id="host"></{"main" if page_mode else "div"}>'
        script_lines += [
            f"import {{ {call} }} from '{entry_url}';",
            f"import {{ {root_name} }} from '{fixture_url}';",
            "const host = document.querySelector('#host');",
            f'const input = {fixture};',
        ]
        if primary.get('mount'):
            script_lines.append(f"const handle = {call}(host, {call_args(primary.get('mount_args'))});")
        else:
            script_lines += [f"host.innerHTML = {call}({call_args(primary.get('render_args'))});", 'const handle = null;']
        script_lines.append(f"window.__drlExample = {{ id: {json.dumps(item['id'])}, handle, input }};")
    else:
        sections = []
        if item['css']:
            sections.append('<h2>Custom properties (<span id="token-count">0</span>)</h2>\n'
                            '<table id="tokens"><thead><tr><th scope="col">Sample</th><th scope="col">Name</th><th scope="col">Value</th><th scope="col">Defined on</th></tr></thead><tbody></tbody></table>')
            script_lines.append(TOKEN_SCRIPT.strip('\n'))
        if entry_url:
            sections.append(f'<h2>Module exports of <code>{esc(posixpath.basename(item["entrypoint"]))}</code></h2>\n<ul id="exports"></ul>')
            script_lines += [
                f"const mod = await import('{entry_url}');",
                "for (const [name, value] of Object.entries(mod)) document.querySelector('#exports').append(Object.assign(document.createElement('li'), { textContent: `${name}: ${Array.isArray(value) ? 'array' : typeof value}` }));",
                f"window.__drlExample = {{ id: {json.dumps(item['id'])}, handle: null, exports: Object.keys(mod) }};",
            ]
        else:
            script_lines.append(f"window.__drlExample = {{ id: {json.dumps(item['id'])}, handle: null }};")
        body_main = '<div id="host">\n' + '\n'.join(sections) + '\n</div>'
    script_lines.append("document.documentElement.dataset.drlReady = '1';")
    script = '\n'.join('  ' + line if not line.startswith('  ') else line for line in script_lines)
    host_rule = host_css(item) if (entry_url and call and fixture) else ''
    body_rule = 'margin: 0;' if page_mode else 'margin: 0; padding: 16px;'
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(item['title'])} - example (design-reference-library export)</title>
{links}
<style>
  body {{ {body_rule} background: #f4f4f5; color: #1a1a1a; font: 14px/1.5 system-ui, sans-serif; }}
  #host {{ {host_rule} }}
  .drl-note {{ max-width: 80ch; margin: 16px {'16px' if page_mode else '0'}; font-size: 13px; color: #3f3f46; }}
  .drl-note a {{ color: #1d4ed8; }}
  #tokens {{ border-collapse: collapse; font-size: 12px; }}
  #tokens th, #tokens td {{ text-align: left; padding: 3px 12px 3px 0; border-bottom: 1px solid #e4e4e7; vertical-align: middle; }}
  .drl-chip {{ display: inline-block; width: 28px; height: 16px; border: 1px solid #a1a1aa; border-radius: 3px; }}
</style>
</head>
<body>
{body_main}
<p class="drl-note">{note}</p>
<script type="module">
{script}
</script>
</body>
</html>
"""


def notice_md(index: dict, items: list[dict], revision: dict, to_export) -> str:
    library = index['library']
    commit = revision.get('commit') or 'unknown commit'
    lines = [
        '# Notices for code exported from design-reference-library',
        '',
        f"This folder was written by `scripts/export_component.py` of {library['name']}"
        + (f" ({library['repository']})" if library.get('repository') else '') + f" at commit `{commit}`"
        + (' with uncommitted changes in the exported files' if revision.get('dirty') else '') + '.',
        'Keep this file, `MANIFEST.json` and every licence file listed below together with the code, in source and in built or bundled copies.',
        '',
        '## Items in this export',
        '',
        '| Item | Adapted from | Licence of the source | Fidelity / QA status |',
        '|---|---|---|---|',
    ]
    for item in items:
        sources = item.get('upstreams') or ([item['upstream']] if item.get('upstream') else [])
        origin = ', '.join(f"[{s['repository']}]({s['url']}) @ `{s['commit'][:7]}`" for s in sources) or 'original to design-reference-library'
        status = f"{item['status']['fidelity'] or '-'} / {item['status']['qa'] or '-'}"
        lines.append(f"| `{item['id']}` {item['title']} | {origin} | {item['licence']['spdx']}, {item['licence']['copyright']} | {status} |")
    notices: dict[str, dict] = {}
    for item in items:
        for notice in item['notices']:
            notices.setdefault(notice['file'], {**notice, 'items': []})['items'].append(item['id'])
    lines += ['', '## Licence files to keep', '', '| File in this export | Licence | Copyright line | Needed by |', '|---|---|---|---|']
    for file, notice in notices.items():
        lines.append(f"| `{to_export(file)}` | {notice['spdx']} | {notice['copyright'] or '-'} | {', '.join(f'`{i}`' for i in notice['items'])} |")

    upstream_lines = []
    seen = set()
    for item in items:
        for s in item.get('upstreams') or ([item['upstream']] if item.get('upstream') else []):
            key = (s['repository'], s['commit'])
            if key not in seen:
                seen.add(key)
                upstream_lines.append(f"{s['repository']} at commit {s['commit']} ({item['licence']['spdx']}, {item['licence']['copyright']})")
    fonts = sorted({(n['copyright'], n['spdx']) for n in notices.values() if n['spdx'] == 'OFL-1.1'})
    lib = library['licence']
    snippet = [f"Portions of this project come from {library['name']}"
               + (f" ({library['repository']})" if library.get('repository') else '') + f", commit {commit}, {lib['spdx']}, {lib['copyright']}."]
    if upstream_lines:
        snippet.append('They are adaptations of: ' + '; '.join(upstream_lines) + '.')
    if fonts:
        snippet.append('Bundled fonts under the SIL Open Font License 1.1: ' + '; '.join(c for c, _ in fonts if c) + '.')
    snippet.append(f'Licence texts: see the files listed in {EXPORT_DIR}/{NOTICE}.')
    lines += ['', '## Attribution text for your project', '', 'Paste this into your NOTICE, README or about page (adjust the path):', '', '```text', *snippet, '```']
    lines += [
        '', '## Conditions', '',
        '- MIT: the copyright notice and the permission notice (the licence file) must be included in all copies or substantial portions of the code.',
        '- ISC (Lucide icons): the copyright notice and the permission notice must appear in all copies; the file holds the MIT notice of the icons that come from Feather too.',
        '- SIL OFL 1.1 (fonts): keep the copyright notice and the licence with the font files; the fonts may be bundled and embedded, but not sold on their own.',
        '- The export contains no upstream photographs, flags, video, audio, datasets or logos. Placeholder art is original to design-reference-library; icons and markup taken from the upstream source are covered by its MIT licence. Do not hot-link upstream media.',
        '- Fidelity status: `SOURCE_ADAPTATION_PENDING` means the port has paired evidence but no reviewer verdict; it is not `SOURCE_FAITHFUL`. `VISUALLY_CHECKED` is isolated Chromium QA of the library demo, not QA of your project.',
        '- All fixture data is fictional. Do not present it as real figures.',
        '', f'Verify this export later with: `python scripts/export_component.py --verify <folder that contains {EXPORT_DIR}>` (run from a library checkout).', '',
    ]
    return '\n'.join(lines)


# --------------------------------------------------------------------------- export
def read_manifest(root: Path) -> dict | None:
    path = root / MANIFEST
    if not path.is_file():
        return None
    try:
        return json.loads(path.read_text(encoding='utf-8'))
    except json.JSONDecodeError as error:
        raise ExportError(f'{path} is not valid JSON: {error}') from error


def export(ids: list[str], out: Path, flatten: bool, force: bool, dry_run: bool) -> int:
    index = load_index()
    root = check_destination(out)
    previous = read_manifest(root)
    if previous:
        if bool(previous.get('layout', {}).get('flatten')) != flatten:
            raise ExportError(f'{root} was exported {"with" if previous["layout"].get("flatten") else "without"} --flatten; '
                              'use the same layout, or export into an empty folder')
        known = {i['id'] for i in index['items']}
        carried = [i['id'] for i in previous.get('items', []) if i['id'] in known and i['id'] not in ids]
        dropped = [i['id'] for i in previous.get('items', []) if i['id'] not in known]
        if carried:
            print(f'existing export found: also refreshing {", ".join(carried)}')
        if dropped:
            print(f'WARNING: items of the existing export no longer exist in the library and are left untouched: {", ".join(dropped)}')
        ids = carried + ids
    items = select_items(index, ids)
    for item in items:
        recheck_closure(item)

    library_files = sorted({f for item in items for f in item['export_files']})
    prefix, to_export = mapper(library_files, flatten)
    skill = index.get('consumer_skill') or {}
    skill_files = list(skill.get('files') or [])
    gone = [f for f in skill_files if not (ROOT / f).is_file()]
    if gone or sorted(skill_files) != builder.skill_files():
        raise ExportError(f'{builder.INDEX} is stale (consumer skill files changed{": " + ", ".join(gone[:3]) if gone else ""}). '
                          'Run python scripts/build_library_index.py first.')
    old_prefix = (previous or {}).get('layout', {}).get('stripped_prefix', prefix)
    if old_prefix != prefix:
        raise ExportError(f'{root} was exported with "{old_prefix}/" dropped from the paths; with {", ".join(ids)} it would be "{prefix}/", which '
                          'would move the files your project already imports. Export all items together into an empty folder, or without --flatten.')
    revision = library_revision(library_files + skill_files)

    planned: dict[str, dict] = {}  # export path -> {content, kind, source?}
    for rel in library_files:
        target = to_export(rel)
        if target in planned:
            raise ExportError(f'two library files map to {target}')
        planned[target] = {'source': rel, 'kind': 'library'}
    for rel in skill_files:  # not flattened: SKILL.md finds its scripts beside it, wherever the folder is
        if rel in planned:
            raise ExportError(f'a library file maps to the consumer skill path {rel}')
        planned[rel] = {'source': rel, 'kind': 'skill'}
    for item in items:
        planned[f'{EXAMPLES}/{item["id"]}.html'] = {'content': example_html(item, to_export).encode('utf-8'), 'kind': 'generated', 'item': item['id']}
    planned[NOTICE] = {'content': notice_md(index, items, revision, to_export).encode('utf-8'), 'kind': 'generated'}

    for plan in planned.values():
        if 'source' in plan:
            plan['content'] = lf((ROOT / plan['source']).read_bytes())

    # Never overwrite a file that was changed in the consuming project, or one this tool did not write.
    old_hashes = {f['path']: f['sha256'] for f in (previous or {}).get('files', [])}
    conflicts = []
    for target, plan in planned.items():
        dest = root / target
        if not dest.exists():
            continue
        if dest.is_dir():
            raise ExportError(f'{dest} is a directory')
        current = dest.read_bytes()
        if is_same(current, sha256_bytes(plan['content'])):
            continue
        if target not in old_hashes:
            conflicts.append(f'{target} (exists and was not written by this tool)')
        elif not is_same(current, old_hashes[target]):
            conflicts.append(f'{target} (changed since the last export)')
    if conflicts and not force:
        raise ExportError('these files would be overwritten:\n  ' + '\n  '.join(conflicts) + '\nRe-run with --force to replace them.')

    files_out = []
    for target in sorted(planned):
        plan = planned[target]
        dest = root / target
        files_out.append({'path': target, 'sha256': sha256_bytes(plan['content']), 'bytes': len(plan['content']), 'kind': plan['kind'],
                          **({'source': plan['source']} if 'source' in plan else {}), **({'item': plan['item']} if plan.get('item') else {})})
        if dry_run:
            continue
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(plan['content'])

    notices: dict[str, dict] = {}
    for item in items:
        for notice in item['notices']:
            notices.setdefault(notice['file'], {'file': to_export(notice['file']), 'spdx': notice['spdx'], 'copyright': notice['copyright'], 'items': []})['items'].append(item['id'])
    manifest = {
        'manifest_version': MANIFEST_VERSION,
        'generated_by': 'design-reference-library scripts/export_component.py',
        'library': {'name': index['library']['name'], 'repository': index['library'].get('repository'), **revision,
                    'index_schema_version': index['schema_version']},
        'layout': {'root': EXPORT_DIR, 'flatten': flatten, 'stripped_prefix': prefix},
        'items': [{
            'id': item['id'], 'kind': item['kind'], 'title': item['title'],
            'tags': item['tags'], 'use_for': item['use_for'], 'not_for': item.get('not_for'), 'limits': item.get('limits') or [],
            'checks_not_run': len(item.get('not_run') or []), 'design_system': item.get('design_system'), 'design_systems': item.get('design_systems') or [],
            'entrypoint': to_export(item['entrypoint']) if item['entrypoint'] else None,
            'css': [to_export(f) for f in item['css']],
            'fonts': [to_export(f) for f in item['fonts']['files']],
            'fixtures': to_export(item['fixtures']) if item['fixtures'] else None,
            'companions': [to_export(f) for f in item['dependencies'].get('companions', [])],
            'primary': ({k: item['primary'][k] for k in ('render', 'mount', 'fixture', 'host', 'render_args', 'mount_args') if k in item['primary']} if item.get('primary') else None),
            'example': f'{EXAMPLES}/{item["id"]}.html',
            'source_doc': to_export(item['source_doc']) if item.get('source_doc') else None,
            'usage_doc': to_export(item['usage_doc']) if item.get('usage_doc') else None,
            'input_schema': to_export(item['input_schema']) if item.get('input_schema') else None,
            'design_doc': to_export(item['design_doc']) if item.get('design_doc') else None,
            **({'token_names': [to_export(f) for f in item['token_names']]} if item.get('token_names') else {}),
            'pages': [to_export(f) for f in item.get('pages') or []],
            **({'parts': [{**part, 'module': to_export(part['module'])} for part in item['parts']]} if item.get('parts') else {}),
            **({'functions': [f for f in item['exports']['function'] if not f.endswith('Error')]} if item['kind'] == 'kit' else {}),
            'ssr_safe': item['ssr']['safe'],
            'status': item['status'],
            'material_deviations': item['deviations']['material'],
            'upstream': item.get('upstream'), **({'upstreams': item['upstreams']} if item.get('upstreams') else {}),
            'licence': {**item['licence'], 'file': to_export(item['licence']['file']) if item['licence'].get('file') else None},
        } for item in items],
        'licences': list(notices.values()),
        'notice': NOTICE,
        'consumer_skill': {k: skill[k] for k in ('folder', 'skill', 'report_template', 'picker', 'page_check', 'report_check') if k in skill} or None,
        'files': files_out,
    }
    stale = sorted(set(old_hashes) - set(planned))
    if not dry_run:
        (root / MANIFEST).write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + '\n', encoding='utf-8', newline='\n')
    verb = 'would write' if dry_run else 'wrote'
    total = sum(f['bytes'] for f in files_out)
    print(f'{verb} {len(files_out)} files ({total / 1024:.0f} kB) + {MANIFEST} to {root}')
    print(f'library commit: {revision.get("commit") or "unknown"}{" (exported files have uncommitted changes)" if revision.get("dirty") else ""}'
          + (f'; stripped prefix: {prefix}/' if prefix else ''))
    for item in manifest['items']:
        status = item['status']['fidelity'] or ('a kit, no fidelity status' if item['kind'] == 'kit' else 'not catalogued')
        print(f'  {item["id"]}: {item["entrypoint"] or ", ".join(item["css"])} | example {item["example"]} | {status}')
    if conflicts:
        print(f'replaced {len(conflicts)} locally changed file(s) (--force)')
    if stale:
        print('no longer part of the export (left in place, remove them yourself if unused):\n  ' + '\n  '.join(stale))
    print(f'next: serve the project over HTTP and open {EXPORT_DIR}/{EXAMPLES}/<id>.html; keep {EXPORT_DIR}/{NOTICE} with the code')
    if skill:
        print(f'for an agent: {EXPORT_DIR}/{skill["skill"]} says how to build from this copy and how to check and report the result')
    return 0


def find_export_root(folder: Path) -> Path:
    resolved = folder.resolve()
    for candidate in (resolved / EXPORT_DIR, resolved):
        if (candidate / MANIFEST).is_file():
            return candidate
    raise ExportError(f'no {MANIFEST} in {resolved} or {resolved / EXPORT_DIR}')


def verify(folder: Path) -> int:
    root = find_export_root(folder)
    manifest = read_manifest(root)
    problems = []
    for entry in manifest.get('files', []):
        path = root / entry['path']
        if not path.is_file():
            problems.append(f'MISSING   {entry["path"]}')
        elif not is_same(path.read_bytes(), entry['sha256']):
            problems.append(f'MODIFIED  {entry["path"]}')
    listed = {entry['path'] for entry in manifest.get('files', [])} | {MANIFEST}
    extra = sorted(p.relative_to(root).as_posix() for p in root.rglob('*') if p.is_file() and p.relative_to(root).as_posix() not in listed)
    library = manifest.get('library', {})
    print(f'{root}: {len(manifest.get("files", []))} files listed, library commit {library.get("commit") or "unknown"}'
          f'{" (dirty at export)" if library.get("dirty") else ""}, items: {", ".join(i["id"] for i in manifest.get("items", []))}')
    for line in problems:
        print(line)
    for path in extra:
        print(f'UNLISTED  {path}')
    if problems:
        print(f'FAIL: {len(problems)} file(s) differ from {MANIFEST}')
        return 1
    print('OK: every listed file matches its SHA-256' + (f' ({len(extra)} unlisted file(s) present)' if extra else ''))
    return 0


def list_items() -> int:
    index = load_index()
    rows = [('ID', 'KIND', 'SSR', 'SIZE', 'FIDELITY', 'TAGS', 'USE IT FOR')]
    for item in index['items']:
        size = f"{item['reference_size']['width']}x{item['reference_size']['height']}" if item['reference_size'] else '-'
        ssr = {True: 'yes', False: 'no', None: 'n/a'}[item['ssr']['safe']]
        rows.append((item['id'], item['kind'], ssr, size, item['status']['fidelity'] or '-', ','.join(item['tags']), item['use_for']))
    widths = [max(len(r[i]) for r in rows) for i in range(4)]
    out = []
    for n, row in enumerate(rows):
        out.append('  '.join(row[i].ljust(widths[i]) for i in range(4)) + '  ' + row[4])
        if n:
            out.append(f'    tags: {row[5]}')
            out.append(f'    use:  {row[6]}')
    counts = index['counts']
    out.append('')
    out.append(f"{counts['items']} items; SSR-safe {counts['ssr_safe']}; approved as source-faithful {counts['approved']}. "
               f"Details: {builder.INDEX}; guide: {index['guide']}")
    sys.stdout.buffer.write(('\n'.join(out) + '\n').encode('utf-8'))
    return 0


def utf8_output() -> None:
    """A folder name outside the code page of a Windows console or pipe must not stop the run half-way."""
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, 'reconfigure'):
            stream.reconfigure(encoding='utf-8', errors='replace')


def main() -> int:
    parser = argparse.ArgumentParser(description='Export library items into another project (see the module docstring).')
    parser.add_argument('--list', action='store_true', help='print the items of the index')
    parser.add_argument('--id', help='item id, or several separated by commas')
    parser.add_argument('--out', help=f'folder of the consuming project; files go to <out>/{EXPORT_DIR}/')
    parser.add_argument('--flatten', action='store_true', help='drop the directory prefix shared by all copied files')
    parser.add_argument('--force', action='store_true', help='replace files that were changed in the export folder')
    parser.add_argument('--dry-run', action='store_true', help='show what would be written')
    parser.add_argument('--verify', metavar='DIR', help='re-check the SHA-256 of every file listed in the export manifest')
    args = parser.parse_args()
    utf8_output()
    try:
        if args.list:
            return list_items()
        if args.verify:
            return verify(Path(args.verify))
        if not args.id or not args.out:
            parser.error('use --list, --verify DIR, or --id ID[,ID...] --out DIR')
        ids = [i.strip() for i in args.id.split(',') if i.strip()]
        if not ids:
            parser.error('--id names no item')
        return export(ids, Path(args.out), args.flatten, args.force, args.dry_run)
    except ExportError as error:
        print(f'ERROR: {error}', file=sys.stderr)
        return 2


if __name__ == '__main__':
    sys.exit(main())
