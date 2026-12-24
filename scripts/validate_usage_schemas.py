#!/usr/bin/env python3
"""Batch JSON Schema (draft 2020-12) validation for the usage docs.

Reads a job list as JSON on stdin and prints the verdicts as JSON on stdout, so
the Node test (components/tests/usage-docs.test.mjs) needs one Python start for
every schema and instance:

  stdin:  {"jobs": [{"id": "...", "schema": "<path relative to the repository root>", "instance": <any JSON>}]}
  stdout: {"schemas": {"<path>": {"ok": true} | {"ok": false, "error": "..."}},
           "results": {"<id>": {"valid": true|false, "errors": ["<json path>: <message>", ...]}}}

Each schema is first checked against the 2020-12 meta-schema. Requires the
`jsonschema` package (4.x); nothing is installed or downloaded.

  python scripts/validate_usage_schemas.py < jobs.json
  python scripts/validate_usage_schemas.py --self-check   # validate every schema's own `examples`
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from jsonschema import Draft202012Validator
from jsonschema.exceptions import SchemaError

ROOT = Path(__file__).resolve().parent.parent
MANIFEST = ROOT / 'components' / 'fidelity' / 'usage-manifest.json'


def load_validator(rel: str, cache: dict, status: dict):
    if rel in cache:
        return cache[rel]
    validator = None
    try:
        schema = json.loads((ROOT / rel).read_text(encoding='utf-8'))
        if schema.get('$schema') != 'https://json-schema.org/draft/2020-12/schema':
            raise ValueError('"$schema" must be https://json-schema.org/draft/2020-12/schema')
        Draft202012Validator.check_schema(schema)
        validator = Draft202012Validator(schema)
        status[rel] = {'ok': True}
    except (OSError, ValueError, SchemaError) as exc:  # json.JSONDecodeError is a ValueError
        status[rel] = {'ok': False, 'error': str(exc).splitlines()[0][:300]}
    cache[rel] = validator
    return validator


def run(jobs: list) -> dict:
    cache: dict = {}
    status: dict = {}
    results: dict = {}
    for job in jobs:
        validator = load_validator(job['schema'], cache, status)
        if validator is None:
            results[job['id']] = {'valid': False, 'errors': ['schema did not load']}
            continue
        errors = sorted(validator.iter_errors(job['instance']), key=lambda e: list(e.absolute_path))
        results[job['id']] = {
            'valid': not errors,
            'errors': [f"{'/'.join(str(p) for p in e.absolute_path) or '(root)'}: {e.message[:200]}" for e in errors[:5]],
        }
    return {'schemas': status, 'results': results}


def self_check() -> int:
    manifest = json.loads(MANIFEST.read_text(encoding='utf-8'))
    jobs = []
    for entry in manifest['entries']:
        for item in entry.get('inputs', []):
            rel = f"components/fidelity/{entry['folder']}/{item['schema']}"
            schema = json.loads((ROOT / rel).read_text(encoding='utf-8'))
            for index, example in enumerate(schema.get('examples', [])):
                jobs.append({'id': f'{rel}#examples/{index}', 'schema': rel, 'instance': example})
    out = run(jobs)
    bad = [f'{k}: {v["error"]}' for k, v in out['schemas'].items() if not v['ok']]
    bad += [f'{k}: {"; ".join(v["errors"])}' for k, v in out['results'].items() if not v['valid']]
    for line in bad:
        print('FAIL', line)
    print(f'{len(out["schemas"])} schemas, {len(jobs)} examples, {len(bad)} failures')
    return 1 if bad else 0


def main() -> int:
    if '--self-check' in sys.argv[1:]:
        return self_check()
    payload = json.loads(sys.stdin.buffer.read().decode('utf-8'))
    sys.stdout.write(json.dumps(run(payload['jobs'])))
    return 0


if __name__ == '__main__':
    sys.exit(main())
