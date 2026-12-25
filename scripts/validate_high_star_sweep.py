#!/usr/bin/env python3
"""Validate the research-only sweep of high-star public repositories, without network access.

    python scripts/validate_high_star_sweep.py              check the matrix and that the document is in step
    python scripts/validate_high_star_sweep.py --write-doc  rewrite the generated tables of the document

The matrix (catalog/high-star-opportunity-matrix.json) is the canonical record. The tables between the
two marker lines of docs/HIGH_STAR_SOURCE_SWEEP_2026-12-25.md are generated from it; everything outside
the markers is written by hand.
"""
import json
import re
import sys
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent.parent
MATRIX = ROOT / "catalog/high-star-opportunity-matrix.json"
DOC = ROOT / "docs/HIGH_STAR_SOURCE_SWEEP_2026-12-25.md"
BEGIN = "<!-- BEGIN GENERATED TABLES: python scripts/validate_high_star_sweep.py --write-doc -->"
END = "<!-- END GENERATED TABLES -->"

PRIORITIES = ("HIGH", "MEDIUM", "LOW")
LICENSE_STATES = {"API_METADATA_ONLY", "LICENSE_FILE_HEAD_READ", "NO_LICENSE_FILE_FOUND"}
COPY_RULES = {"VERIFY_THEN_ADAPT", "IDEAS_ONLY"}
# Licence identifiers that never allow VERIFY_THEN_ADAPT, whatever else a record says.
COPYLEFT = re.compile(r"GPL|MPL|LPPL")
SHA = re.compile(r"^[0-9a-f]{40}$")
REPO = re.compile(r"^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$")
DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


class SweepError(Exception):
    pass


def need(condition, message):
    if not condition:
        raise SweepError(message)


def validate(data):
    """Raise SweepError naming the first record and field that is wrong; return the records."""
    need(data.get("schema_version") == 1, "schema_version must be 1")
    need(DATE.match(str(data.get("research_date", ""))), "research_date must be a date")
    threshold = data.get("star_threshold")
    need(isinstance(threshold, int) and threshold >= 10000, "star_threshold must be an integer of at least 10000")
    for key in ("scope", "method", "classification_notice", "privacy"):
        need(isinstance(data.get(key), str) and len(data[key]) >= 40, f"{key} must be a sentence")

    def ids(key):
        rows = data.get(key)
        need(isinstance(rows, list) and rows, f"{key} must be a non-empty list")
        found = [row.get("id") for row in rows]
        need(all(isinstance(i, str) and i for i in found), f"{key}: every entry needs an id")
        need(len(set(found)) == len(found), f"{key}: duplicate id")
        need(all(isinstance(row.get("label"), str) and row["label"] for row in rows), f"{key}: every entry needs a label")
        return found

    categories, targets, kinds = ids("categories"), set(ids("targets")), set(ids("addition_kinds"))
    records = data.get("records")
    need(isinstance(records, list) and records, "records must be a non-empty list")
    seen = set()
    for row in records:
        rid = row.get("id")
        need(isinstance(rid, str) and REPO.match(rid), f"record id is not owner/name: {rid!r}")
        need(rid.lower() not in seen, f"{rid}: duplicate record")
        seen.add(rid.lower())
        url = urlsplit(row.get("source_url", ""))
        need(url.scheme == "https" and url.netloc == "github.com" and url.path == "/" + rid, f"{rid}: source_url does not match the id")
        need(SHA.match(str(row.get("upstream_sha", ""))), f"{rid}: upstream_sha must be 40 hex digits")
        need(row.get("pinned_url") == f"https://github.com/{rid}/tree/{row['upstream_sha']}", f"{rid}: pinned_url does not match the commit")
        need(isinstance(row.get("upstream_branch"), str) and row["upstream_branch"], f"{rid}: upstream_branch is missing")
        stars = row.get("stars_observed")
        need(isinstance(stars, int) and not isinstance(stars, bool) and stars >= threshold, f"{rid}: stars_observed is below the threshold of {threshold}")
        need(DATE.match(str(row.get("pushed_on", ""))), f"{rid}: pushed_on must be a date")
        need(row.get("upstream_kind") in {"project", "archived"}, f"{rid}: upstream_kind must be project or archived")
        need(isinstance(row.get("license_api"), str) and row["license_api"], f"{rid}: license_api is missing")
        need(row.get("license_status") in LICENSE_STATES, f"{rid}: unknown license_status")
        reading = row.get("license_file_reading")
        if row["license_status"] == "API_METADATA_ONLY":
            need(reading is None, f"{rid}: a licence file reading contradicts API_METADATA_ONLY")
            need(row["license_api"] not in {"NONE", "NOASSERTION"}, f"{rid}: no licence from the API and no licence file reading")
        else:
            need(isinstance(reading, str) and len(reading) >= 10, f"{rid}: license_file_reading is missing")
        need(row.get("copy_rule") in COPY_RULES, f"{rid}: unknown copy_rule")
        if row["copy_rule"] == "VERIFY_THEN_ADAPT":
            need(not COPYLEFT.search(row["license_api"]), f"{rid}: a copyleft licence cannot be VERIFY_THEN_ADAPT")
            need(row["license_status"] != "NO_LICENSE_FILE_FOUND", f"{rid}: no licence found cannot be VERIFY_THEN_ADAPT")
            need(row.get("addition_kind") != "TOOL", f"{rid}: a tool is never vendored")
            need("copy_rule_reason" not in row, f"{rid}: copy_rule_reason belongs to IDEAS_ONLY")
        else:
            need(isinstance(row.get("copy_rule_reason"), str) and row["copy_rule_reason"], f"{rid}: IDEAS_ONLY needs copy_rule_reason")
        need(row.get("category") in categories, f"{rid}: unknown category")
        row_targets = row.get("targets")
        need(isinstance(row_targets, list) and row_targets and set(row_targets) <= targets, f"{rid}: targets must name known targets")
        need(len(set(row_targets)) == len(row_targets), f"{rid}: a target is named twice")
        need(row.get("priority") in PRIORITIES, f"{rid}: unknown priority")
        need(row.get("addition_kind") in kinds, f"{rid}: unknown addition_kind")
        note = row.get("applicability_note")
        need(isinstance(note, str), f"{rid}: applicability_note is missing")
        # A LOW record is kept so that nobody looks the project up again: a short verdict is enough.
        shortest = 15 if row["priority"] == "LOW" else 60
        need(len(note) >= shortest, f"{rid}: applicability_note of a {row['priority']} record must say what to take ({shortest} characters or more)")
        need("|" not in note and "\n" not in note, f"{rid}: applicability_note must be one line without a vertical bar")
        need(isinstance(row.get("readme_read"), bool), f"{rid}: readme_read must be true or false")
        need(row.get("status") == "RESEARCH_LEAD", f"{rid}: status must stay RESEARCH_LEAD")
        need(row.get("implementation_status") == "NOT_IMPLEMENTED", f"{rid}: implementation_status must stay NOT_IMPLEMENTED")
        need(row.get("security_review") == "NOT_RUN", f"{rid}: security_review must stay NOT_RUN")
        need(DATE.match(str(row.get("reviewed_on", ""))), f"{rid}: reviewed_on must be a date")
    for category in categories:
        need(any(row["category"] == category for row in records), f"category {category} has no record")
    return records


def licence_cell(row):
    api = row["license_api"]
    if row["license_status"] == "API_METADATA_ONLY":
        return api
    return row["license_file_reading"].replace("|", "/")


def stars_cell(count):
    return f"{count / 1000:.1f}k" if count < 100000 else f"{round(count / 1000)}k"


def generated_tables(data):
    """The generated part of the document: one table per category, records in matrix order."""
    lines = [BEGIN, ""]
    labels = {row["id"]: row["label"] for row in data["categories"]}
    for category in labels:
        rows = [row for row in data["records"] if row["category"] == category]
        lines += [f"### {labels[category]} ({len(rows)})", "",
                  "| Repository | Stars | Licence | Priority | Kind | Copy rule | What to take, and what not |",
                  "|---|---:|---|---|---|---|---|"]
        for row in rows:
            name = f"[{row['id']}]({row['source_url']})" + (" (archived)" if row["upstream_kind"] == "archived" else "")
            lines.append(f"| {name} | {stars_cell(row['stars_observed'])} | {licence_cell(row)} | {row['priority']} | "
                         f"{row['addition_kind']} | {row['copy_rule']} | {row['applicability_note']} |")
        lines.append("")
    lines.append(END)
    return "\n".join(lines)


def split_doc(text):
    need(text.count(BEGIN) == 1 and text.count(END) == 1, "the document must hold each marker line exactly once")
    head, rest = text.split(BEGIN)
    old, tail = rest.split(END)
    return head, BEGIN + old + END, tail


def self_test(data):
    """The checks must refuse known-wrong records: each case changes one good record and has to fail with its message."""
    import copy

    def broken(change):
        trial = copy.deepcopy(data)
        change(trial, trial["records"][0])
        return trial

    def set_field(key, value):
        return lambda trial, row: row.__setitem__(key, value)

    def drop_field(key):
        return lambda trial, row: row.pop(key, None)

    def copyleft_as_permissive(trial, row):
        row.update(license_api="AGPL-3.0", license_status="API_METADATA_ONLY", copy_rule="VERIFY_THEN_ADAPT")
        row.pop("license_file_reading", None)
        row.pop("copy_rule_reason", None)
        if row["addition_kind"] == "TOOL":
            row["addition_kind"] = "PATTERN"

    def unknown_licence_without_reading(trial, row):
        row.update(license_api="NOASSERTION", license_status="API_METADATA_ONLY")
        row.pop("license_file_reading", None)

    def duplicate(trial, row):
        trial["records"].append(copy.deepcopy(row))

    cases = [
        ("status promoted", set_field("status", "SOURCE_REVIEWED"), "status must stay RESEARCH_LEAD"),
        ("implemented without evidence", set_field("implementation_status", "IMPLEMENTED"), "implementation_status must stay"),
        ("security review claimed", set_field("security_review", "PASSED"), "security_review must stay NOT_RUN"),
        ("stars below the line", set_field("stars_observed", 9999), "below the threshold"),
        ("stars as text", set_field("stars_observed", "20000"), "below the threshold"),
        ("short commit", set_field("upstream_sha", "abc123"), "upstream_sha must be 40 hex digits"),
        ("link to another repository", set_field("source_url", "https://github.com/someone/else"), "source_url does not match"),
        ("link off GitHub", set_field("source_url", "https://example.com/" ), "source_url does not match"),
        ("pin does not match the commit", set_field("pinned_url", "https://github.com/a/b/tree/main"), "pinned_url does not match"),
        ("copyleft marked as copyable", copyleft_as_permissive, "copyleft licence cannot be VERIFY_THEN_ADAPT"),
        ("no licence and nothing read", unknown_licence_without_reading, "no licence from the API and no licence file reading"),
        ("unknown target", set_field("targets", ["no-such-target"]), "targets must name known targets"),
        ("empty targets", set_field("targets", []), "targets must name known targets"),
        ("unknown priority", set_field("priority", "URGENT"), "unknown priority"),
        ("unknown kind", set_field("addition_kind", "COPY_ALL"), "unknown addition_kind"),
        ("unknown copy rule", set_field("copy_rule", "COPY_FREELY"), "unknown copy_rule"),
        ("note missing", drop_field("applicability_note"), "applicability_note is missing"),
        ("note breaks the table", set_field("applicability_note", "x" * 70 + " | y"), "one line without a vertical bar"),
        ("duplicate record", duplicate, "duplicate record"),
        ("bad schema", lambda trial, row: trial.__setitem__("schema_version", 2), "schema_version must be 1"),
        ("threshold lowered", lambda trial, row: trial.__setitem__("star_threshold", 100), "star_threshold"),
    ]
    for name, change, expected in cases:
        try:
            validate(broken(change))
        except SweepError as error:
            need(expected in str(error), f"self-test '{name}': failed for another reason: {error}")
        else:
            raise SweepError(f"self-test '{name}': a wrong record was accepted")
    return len(cases)


def main(argv):
    data = json.loads(MATRIX.read_text(encoding="utf-8"))
    records = validate(data)
    refused = self_test(data)
    text = DOC.read_text(encoding="utf-8")
    head, old, tail = split_doc(text)
    new = generated_tables(data)
    if "--write-doc" in argv:
        if old != new:
            DOC.write_text(head + new + tail, encoding="utf-8", newline="\n")
        print(f"OK: tables of {DOC.name} written from {len(records)} records.")
        return 0
    need(old == new, f"{DOC.name} is out of step with the matrix: run python scripts/validate_high_star_sweep.py --write-doc")
    hand = head + tail
    for row in records:
        if row["priority"] == "HIGH":
            need(row["id"] in hand, f"{row['id']} has priority HIGH but the hand-written part of {DOC.name} never names it")
    counts = {p: sum(row["priority"] == p for row in records) for p in PRIORITIES}
    need(f"{len(records)} repositories" in hand, f"the hand-written part of {DOC.name} must state the number of records ({len(records)} repositories)")
    print(f"OK: {len(records)} high-star research leads ({counts['HIGH']} high, {counts['MEDIUM']} medium, {counts['LOW']} low), "
          f"{len(data['categories'])} categories, document in step; {refused} wrong records refused in the self-test.")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main(sys.argv[1:]))
    except SweepError as error:
        print(f"FAIL: {error}", file=sys.stderr)
        sys.exit(1)
