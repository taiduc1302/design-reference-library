#!/usr/bin/env python3
"""Get country flags as SVG files for a page of yours, from lipis/flag-icons (MIT) at a pinned commit.

The library holds no flags: all of them weigh two megabytes and a page needs five. This script loads the ones you name, compares each with
the git id recorded in scripts/flag-icons.json (a changed or damaged file is refused) and writes the licence beside them.

Usage:
    python scripts/get_flags.py --list [WORD]                      codes and names; other common names are found too (turkey, uk)
    python scripts/get_flags.py --codes ca,es,jp --out img/flags   writes ca.svg, es.svg, jp.svg and LICENSE-flag-icons.txt
    ... --module      also writes flags.mjs with the flags as data: addresses, for one file without requests; a later run adds to it
    ... --source DIR  reads a copy of the repository instead of the network

In the ports of this library a flag goes into the fields named flagUrl: './img/flags/ca.svg', or FLAGS.ca from flags.mjs.
A flag stands for a country, not for a language. Put the country's name beside it as text; the picture then needs no text of its own.
"""
import argparse
import hashlib
import json
import re
import sys
import unicodedata
import urllib.parse
import urllib.request
from pathlib import Path

TABLE = Path(__file__).resolve().parent / 'flag-icons.json'
LIMIT = 300_000


class FlagError(Exception):
    pass


def blob_id(data: bytes) -> str:
    return hashlib.sha1(b'blob %d\0' % len(data) + data, usedforsecurity=False).hexdigest()


def read(table: dict, path: str, source: Path | None) -> bytes:
    if source:
        try:
            data = (source / path).read_bytes()
        except OSError as error:
            raise FlagError(f'{path} is not in {source}: {error.strerror}') from None
        return data.replace(b'\r\n', b'\n')
    url = f'https://raw.githubusercontent.com/{table["repository"]}/{table["commit"]}/{path}'
    try:
        with urllib.request.urlopen(url, timeout=20) as answer:
            return answer.read(LIMIT + 1)
    except OSError as error:
        raise FlagError(f'could not load {url}: {error}') from None


def fold(text: str) -> str:
    """Small letters without accents: "Côte" is found by "cote"."""
    return ''.join(c for c in unicodedata.normalize('NFD', text.lower()) if not unicodedata.combining(c)).replace('\u2019', "'")


def pick(table: dict, codes: str) -> list[str]:
    wanted = list(dict.fromkeys(c.strip().lower() for c in codes.split(',') if c.strip()))
    unknown = [c for c in wanted if c not in table['flags']]
    if unknown or not wanted:
        near = [f'{code} is {table["flags"][code][0]}' for c in unknown for code, names in table['also'].items() if c in map(fold, names)]
        raise FlagError(f'not a code in the table: {", ".join(unknown) or "(nothing given)"}. Codes are the two letters of ISO 3166, see --list' + (f' ({"; ".join(near)})' if near else ''))
    return wanted


def module_rows(file: Path, head: str) -> dict:
    """The flags that an earlier run wrote into flags.mjs: they stay in it."""
    if not file.exists():
        return {}
    text = file.read_text(encoding='utf-8')
    if not text.startswith(head):
        raise FlagError(f'{file} was not written by this script from the recorded commit. Move it away. Nothing was written')
    return dict(re.findall(r'^  "([a-z]{2})": (".*"),$', text, re.M))


def main() -> int:
    parser = argparse.ArgumentParser(description='Get country flags as SVG files (see the docstring).')
    parser.add_argument('--list', nargs='?', const='', metavar='WORD', help='print codes and names, all or those that contain WORD')
    parser.add_argument('--codes', help='codes, separated by commas')
    parser.add_argument('--out', help='folder for the files')
    parser.add_argument('--module', action='store_true', help='also write flags.mjs with data: addresses')
    parser.add_argument('--source', help='a copy of lipis/flag-icons to read from instead of the network')
    args = parser.parse_args()
    table = json.loads(TABLE.read_text(encoding='utf-8'))
    if args.list is not None:
        rows = [f'{code}  {name}' for code, (name, _) in table['flags'].items() if fold(args.list) in fold(' '.join([code, name, *table['also'].get(code, [])]))]
        print('\n'.join(rows) or f'nothing contains "{args.list}"')
        return 0
    if not args.codes or not args.out:
        parser.error('use --list, or --codes CODES --out DIR')
    source = Path(args.source) if args.source else None
    files = {}
    # All of them are read and compared before the first is written.
    for code in pick(table, args.codes):
        files[f'{code}.svg'] = (read(table, f'flags/4x3/{code}.svg', source), table['flags'][code][1])
    files['LICENSE-flag-icons.txt'] = (read(table, 'LICENSE', source), table['licence'])
    for name, (data, wanted) in files.items():
        if blob_id(data) != wanted:
            raise FlagError(f'{name} is not the recorded file (git id {blob_id(data)}, recorded {wanted}). Nothing was written')
    out = Path(args.out)
    head = f'// Flags from {table["repository"]} @ {table["commit"][:12]}, MIT, Copyright (c) 2013 Panayiotis Lipiridis; see LICENSE-flag-icons.txt.\n'
    done = []
    try:
        for name, (_, wanted) in files.items():
            if (out / name).exists() and blob_id((out / name).read_bytes().replace(b'\r\n', b'\n')) != wanted:
                raise FlagError(f'{out / name} is another file. Move it away or choose another folder. Nothing was written')
        rows = module_rows(out / 'flags.mjs', head) if args.module else {}
        out.mkdir(parents=True, exist_ok=True)
        # The licence first: whatever goes wrong later, no flag stands without it.
        for name in reversed(files):
            (out / name).write_bytes(files[name][0])
            done.append(name)
        if args.module:
            for name, (data, _) in files.items():
                if name.endswith('.svg'):
                    text = re.sub(r'>\s+<', '><', data.decode('utf-8').strip())
                    rows[name[:-4]] = json.dumps('data:image/svg+xml,' + urllib.parse.quote(text, safe=' /:;=,()'))
            body = '\n'.join(f'  "{code}": {rows[code]},' for code in sorted(rows))
            (out / 'flags.mjs').write_text(f'{head}export const FLAGS = Object.freeze({{\n{body}\n}});\n', encoding='utf-8', newline='\n')
    except OSError as error:
        raise FlagError(f'could not write {error.filename or out}: {error.strerror}. Written before that: {", ".join(done) or "nothing"}') from None
    print(f'{len(files) - 1} flag(s) and the licence written to {out}' + (f'; flags.mjs holds {len(rows)}: {", ".join(sorted(rows))}' if args.module else ''))
    return 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except FlagError as problem:
        print(f'ERROR: {problem}', file=sys.stderr)
        sys.exit(2)
