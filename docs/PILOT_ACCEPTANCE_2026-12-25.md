# Pilots of issue #2: acceptance record

Date: 25 December 2026. Criteria: [pilot specifications of 17 November 2026](CHANMENG666_PILOT_ACCEPTANCE_2026-11-17.md). Statuses as in the [QA evidence policy](QA_EVIDENCE_POLICY.md). Host of every run below: Windows 11, Node 24.18.0; other Node versions NOT_RUN. All data is invented. No upstream code was copied or run.

## Evidence receipts (pilot A): PASS

Code: [`engineering/pilots/evidence-receipts/`](../engineering/pilots/evidence-receipts/README.md). Command: `node --test engineering/tests/pilot-evidence-receipts.test.mjs`, 18 tests, 0 failures.

| Fixture of the specification | Result | What was seen |
|---|---|---|
| Base and two cumulative addenda with reissued page numbers | PASS | 5 requirements in 7 texts, every version with what it follows and its authority |
| Same page number, different bytes | PASS | both pages and both texts kept, the old text stays in force, holds opened |
| Different page numbers, identical bytes | PASS | reported as a duplicate, one requirement with two places |
| Requirement gone without a stated repeal | PASS | held; only a person's signed answer ends the hold |
| Unreadable or omitted page | PASS | scan `INCOMPLETE`, the queue stays open, output refused |
| An AI suggests approval | PASS | refused for the agent's own name, for the reviewer's name with the agent's key, for no signature and for a changed decision; every refusal is an event |
| The same input again | PASS | byte-identical ledger, also after saving and loading |

Exit criteria:

- **No silent loss**: 120 generated tenders (repeatable, 722 different texts, 2594 holds) keep every text, and the independent audit agrees with every report. While this test was being written it found one loss: words given on a repeal line did not reach the report. Such a line is now refused and its words belong in `evidence`.
- **The audit can fail**: a report made with "the last text wins" gives nine findings.
- **The tests can fail**: 38 single faults were put into copies of the code, one at a time (guards removed, last text wins, holds not opened, chain not checked). Each made at least one test fail. This was a separate run; its script is not part of the repository.
- **Failure modes**: the section "What it does not prove" of the pilot's README.

Still not approved, as in the specification: live procurement actions, portal submission, an automatic winner of a conflict, use in a product without its own tests.
