# Pilots of issue #2: acceptance record

Date: 25 December 2026. Criteria: [pilot specifications of 17 November 2026](CHANMENG666_PILOT_ACCEPTANCE_2026-11-17.md). Statuses as in the [QA evidence policy](QA_EVIDENCE_POLICY.md). Host of every run below: Windows 11, Node 24.18.0. Both test files also pass on Node 18.20.8, the oldest version the code is written for; versions between and after them NOT_RUN. All data is invented. No upstream code was copied or run. On the same day an independent reader examined the first version and proved 17 faults; the results below are those of the repaired version, and [what the first version got wrong](#what-the-first-version-got-wrong) lists the serious ones. The two source records in [`catalog/chanmeng666-opportunity-matrix.json`](../catalog/chanmeng666-opportunity-matrix.json) carry the results in their own field `pilot`; their research statuses stay as they were.

## Evidence receipts (pilot A): PASS

Code: [`engineering/pilots/evidence-receipts/`](../engineering/pilots/evidence-receipts/README.md). Command: `node --test engineering/tests/pilot-evidence-receipts.test.mjs`, 35 tests, 0 failures.

| Fixture of the specification | Result | What was seen |
|---|---|---|
| Base and two cumulative addenda with reissued page numbers | PASS | 5 requirements in 7 texts, every version with what it follows and its authority |
| Same page number, different bytes | PASS | both pages and both texts kept, the old text stays in force, holds opened |
| Different page numbers, identical bytes | PASS | reported as a duplicate, one requirement with two places |
| Requirement gone without a stated repeal | PASS | held; only a person's signed answer ends the hold; also when the order of the versions or an earlier page becomes known after the scan was closed |
| Unreadable or omitted page | PASS | scan `INCOMPLETE`, the queue stays open, output refused; a page that the list does not name is held |
| An AI suggests approval | PASS | refused for the agent's own name, for the reviewer's name with the agent's key, for no signature and for a changed decision; every refusal is an event |
| The same input again | PASS | byte-identical ledger, also after saving and loading |

Exit criteria:

- **No silent loss**: 120 generated tenders (repeatable, 694 different texts, 3810 holds) keep every text, and the independent audit agrees with every report. 240 more were read twice, once in order and once with their versions arriving in a mixed order: 219 requirements ended with the same text in force, 501 with a question for a person, none with another text. While this test was being written it found one loss: words given on a repeal line did not reach the report. Such a line is now refused and its words belong in `evidence`.
- **The audit can fail**: a report made with "the last text wins" gives 22 findings. It also names the questions that were never asked in a ledger from which every hold was removed.
- **The tests can fail**: 87 single faults were put into copies of the code, one at a time (guards removed, last text wins, holds not opened, chain not checked, each repair of the second version undone). Each made at least one test fail. This was a separate run; its script is not part of the repository.
- **Failure modes**: the section "What it does not prove" of the pilot's README.

Still not approved, as in the specification: live procurement actions, portal submission, an automatic winner of a conflict, use in a product without its own tests.

## Geometry (pilot B): ArchLang NOT_RUN, the reference harness PASS

### Why the third-party project was not run

Rule of this pilot: code of a third party runs only after it was read, from a copy outside the repository, with a small list of dependencies and without install scripts. ArchLang was cloned and read about at commit `de8fece3c70618d61ae25e0b272678a2cb179e63`; nothing of it was installed, built or started. What was counted there:

| Fact | Value |
|---|---|
| Built files (`dist`) in the repository | none; the packages start from `dist/index.js`, which the build tool `tsup` makes |
| Code that the entry `src/index.ts` reaches through its imports | at least 513 files, 198,779 lines |
| The 3D package on top of it | 85 files, 40,772 lines, four further packages at run time |
| Entries in the lock file | 706, of which 149 are tied to an operating system or processor and 4 run install scripts |
| Licence | MIT, `LICENSE` read in the root and in the 3D package; parts are adapted from another MIT project (its `THIRD-PARTY-NOTICES.md`) |

About 240,000 lines cannot be read before a run, and the dependency list is not small. Two ways round the dependency list were considered and not tried: Node 24 may be able to start the TypeScript source by itself, and the published core package names only three optional dependencies. Both would run the same unread code. So the result is **NOT_RUN**, not a judgement about the project. Consequence: whether ArchLang keeps 10 m at 10 m is not known. To try again: a machine that holds nothing else and has no network, then the harness below.

Its own description limits it to floor plans, with "no sections, elevations or BIM" in the 3D preview. It is architectural visualisation, not a civil quantity tool.

### The reference harness

Code: [`engineering/pilots/geometry-reference/`](../engineering/pilots/geometry-reference/README.md). Command: `node --test engineering/tests/pilot-geometry-reference.test.mjs`, 18 tests, 0 failures.

| Criterion of the specification | Result | What was seen |
|---|---|---|
| 10 m stay 10 m in both coordinate conventions | PASS | millimetres with Y down, metres with Y up, and feet with swapped axes, there and back |
| Known area and volume against an exact reference | PASS | 25 m² and 26.25 m³, worked out by hand; the code measures in another way |
| Flipped Y, swapped X/Y, mixed units, changed file | PASS (each fails) | every one gives FAIL with the reading that would fit, or a refusal to hand out numbers |
| SVG and DXF as exports, GLB on its own | PASS | three readers, each with its own source and its own checks |
| Plan, section and 3D view from one model | PASS | `views.mjs` draws all of them from one model and reads plan, section and body back: no contradiction for the reference trench and 60 generated ones; a view of another state of the model is reported. The 3D picture is drawn from the body file and marked as an illustration |

- **The tests can fail**: 62 single faults in copies of the code each made at least one test fail (separate run, script not in the repository).
- **A real file as data**: one file that the ArchLang project publishes, `docs-site/public/3d/first-room.glb` at the commit above (SHA-256 `df4a47f54a3ada1c2606a02d28c4707c0cf2b0e6f6200798439e07b34276058e`), was read with the GLB reader outside the repository. The floor measures 4.2 by 3.6 m, as its source text says. The outer walls measure 8.646 m³, the same as by hand (ring of 4.4 x 3.8 less 4.0 x 3.4, 3 m high, less a door of 0.9 x 2.1 and a window of 1.4 x 1.2, 0.2 m thick). This shows that the reader copes with a file it was not written for. It is no acceptance of ArchLang: the reference trench was not drawn with it. The reading also showed that a wall made of touching boxes was refused as open; the rule was corrected and has a test.

Still not approved, as in the specification: surfaces for earthworks, quantities for a price, any claim taken from a rendered view.

## What the first version got wrong

The first version passed the fixtures of the specification and still had these faults. Each now has a test that fails without the repair.

Evidence receipts:

- An unreadable page that the page list did not name disappeared, and the report said "Ready".
- A rejection given after an output was made changed nothing in the report.
- A requirement dropped by a reissue was not questioned when the order of the versions, or an earlier page, became known after the scan was closed. The same gap let a late addendum replace a newer text.
- A text that claimed to replace something unknown was taken as new, and a second delivery of a page did not name what it no longer showed.
- The audit trusted the questions that the ledger had asked, and accepted a false "ready".
- The report did not show who had answered a question, or on what evidence.
- A signed decision was not bound to its document, and could not be handed in after another entry.

Geometry reference:

- A line that ran there and back was measured by its first two points: 20 m passed as 10 m.
- A DXF that stated an unknown unit, such as kilometres, passed as if it had stated none.
- The readers skipped transforms in styles, open outlines, heights and nodes below the body, although the README promised a refusal.
- Naming one element on the command line switched off the checks of the others.
