#!/usr/bin/env python3
"""Validate the research-only ChanMeng666 opportunity matrix without network access."""
import json
import re
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent.parent
path = ROOT / "catalog/chanmeng666-opportunity-matrix.json"
data = json.loads(path.read_text(encoding="utf-8"))
records = data["records"]
assert data["schema_version"] == 1
assert len(records) == 82, f"Expected 82 observed repositories, found {len(records)}"
ids = [row["id"] for row in records]
assert len(set(ids)) == len(ids), "Duplicate upstream repository identifiers"
target_ids = {t["id"] for t in data["targets"]}
assert len(target_ids) == len(data["targets"])
for row in records:
    assert row["id"].startswith("chanmeng666/")
    parsed = urlsplit(row["source_url"])
    assert parsed.scheme == "https" and parsed.netloc == "github.com"
    assert parsed.path.lower() == "/" + row["id"].lower()
    assert row["priority"] in {"HIGH", "MEDIUM", "LOW", "NONE"}
    assert row["status"] == "RESEARCH_LEAD"
    assert row["implementation_status"] == "NOT_IMPLEMENTED"
    assert row["security_review"] == "NOT_RUN"
    assert row["license_status"] == "NOT_FILE_LEVEL_VERIFIED"
    assert row["upstream_kind"] in {"project", "fork", "archived"}
    assert row["targets"] and set(row["targets"]) <= target_ids
    assert len(row["applicability_note"]) >= 18
text = (ROOT / "docs/CHANMENG666_OPPORTUNITY_RESEARCH_2026-11-16.md").read_text(encoding="utf-8")
for row in records:
    assert row["source_url"] in text, f"Missing README source link: {row['id']}"


# A pilot is our own experiment next to a research lead. It has its own field: the lead's statuses above stay as they are.
PILOT_KEYS = {"path", "test", "acceptance", "recorded_on", "local_result", "proves", "does_not_prove",
              "upstream_commit", "upstream_run", "upstream_run_reason"}
npm_test = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["scripts"]["test"].split()


def pilot_problem(pilot):
    """The first thing that is wrong with a pilot field, or None."""
    if not isinstance(pilot, dict) or set(pilot) != PILOT_KEYS or not all(isinstance(v, str) for v in pilot.values()):
        return "keys"
    if not re.fullmatch(r"engineering/pilots/[a-z-]+", pilot["path"]) or not (ROOT / pilot["path"] / "README.md").is_file():
        return "path without a README"
    if pilot["test"] not in npm_test or not (ROOT / pilot["test"]).is_file():
        return "test that npm test does not run"
    note = ROOT / pilot["acceptance"]
    if not re.fullmatch(r"docs/PILOT_ACCEPTANCE_[0-9-]{10}\.md", pilot["acceptance"]) or not note.is_file():
        return "acceptance record"
    evidence = note.read_text(encoding="utf-8") + (ROOT / pilot["path"] / "README.md").read_text(encoding="utf-8")
    if not re.fullmatch(r"[0-9a-f]{40}", pilot["upstream_commit"]) or pilot["upstream_commit"] not in evidence:
        return "upstream commit that the documents do not name"
    if pilot["path"] + "/" not in evidence or pilot["test"] not in evidence:
        return "acceptance record that does not name the pilot"
    if not re.fullmatch(r"20\d\d-\d\d-\d\d", pilot["recorded_on"]):
        return "date"
    if pilot["local_result"] not in {"PASS", "FAIL"} or pilot["upstream_run"] not in {"PASS", "FAIL", "NOT_RUN"}:
        return "result"
    if min(len(pilot[k]) for k in ("proves", "does_not_prove", "upstream_run_reason")) < 40:
        return "statement or reason too short"
    return None


pilots = {row["id"]: row["pilot"] for row in records if "pilot" in row}
for owner, pilot in pilots.items():
    assert pilot_problem(pilot) is None, f"{owner}: wrong pilot field: {pilot_problem(pilot)}"
folders = sorted(p.parent.relative_to(ROOT).as_posix() for p in (ROOT / "engineering/pilots").glob("*/README.md"))
assert folders == sorted(p["path"] for p in pilots.values()), f"Pilot folders and pilot records differ: {folders}"

# Each of these must be refused, so that the check above is known to work.
sample = pilots["chanmeng666/archlang"]
wrong = [{**sample, **change} for change in (
    {"path": "engineering/pilots/none"}, {"test": "engineering/tests/none.test.mjs"}, {"acceptance": "docs/QA_EVIDENCE_POLICY.md"},
    {"upstream_commit": "de8fece"}, {"upstream_commit": "0" * 40}, {"recorded_on": "soon"}, {"local_result": "ADOPTED"},
    {"upstream_run": "ASSUMED"}, {"upstream_run_reason": "no time"}, {"does_not_prove": ""}, {"status": "ADOPTED"})]
wrong.append({k: v for k, v in sample.items() if k != "does_not_prove"})
for record in wrong:
    assert pilot_problem(record), "A wrong pilot field was accepted"

print(f"OK: {len(records)} research leads, {len(target_ids)} generic target capabilities, distinct links and controlled statuses; "
      f"{len(pilots)} pilots recorded, {len(wrong)} wrong pilot fields refused in the self-test.")
