# Pilot: evidence receipts

A small ledger for documents that arrive in several versions (a tender and its addenda). It answers one question: **when a new version arrives, did anything that we had already seen disappear without a trace?**

Original code under the repository licence, written for Node 18 or newer, no packages: only `node:crypto`. The idea of keeping "found", "delivered" and "read" apart comes from [chanmeng-slack-waterline](https://github.com/ChanMeng666/chanmeng-slack-waterline) (its document `read-state.md`, read at commit `41bce33b249e49bdd2f87bdcd3e426d9fa5f138f`); no code or text was copied. Acceptance record: [`docs/PILOT_ACCEPTANCE_2026-12-25.md`](../../../docs/PILOT_ACCEPTANCE_2026-12-25.md).

## Try it

```sh
node engineering/pilots/evidence-receipts/demo.mjs     # an invented tender with everything that can go wrong
node --test engineering/tests/pilot-evidence-receipts.test.mjs
```

The demo prints [`sample-report.md`](sample-report.md).

## Read it in this order

| File | What it holds |
|---|---|
| `ledger.mjs` | The append-only list of events. Each carries the hash of the one before it. |
| `state.mjs` | What the events add up to: one step per event, no decisions. |
| `receipts.mjs` | The six commands and all rules. Start with `place()`. |
| `report.mjs` | The report, as data and as Markdown. |
| `audit.mjs` | A second opinion from the raw events. It shares no logic with the state and the report. |

## Commands

| Command | Receipt | What stops it |
|---|---|---|
| `discover` | the file's hash, its label, the version it follows, its list of pages | a known file with another page list, order or authority |
| `extract` | the page's hash and the requirements on it, or the reason why it could not be read | nothing: doubts become holds |
| `closeScan` | `COMPLETE`, or `INCOMPLETE` with the missing and unreadable pages | nothing |
| `review` | a person's signed decision on one text | not a person on the roster, no or a wrong signature, no evidence, an old text, an open hold |
| `resolve` | a person's signed answer to a hold | the same, and an answer that would put an old text over a newer one |
| `apply` | the output that used the text | no valid accepted review, any open hold, any version not completely read |

A refused attempt is an event too. A command that is already in the ledger adds nothing, so the same input can be run again. The caller gives every time (`at`); the clock is never read.

What happens to a requirement on a page is decided by evidence, never by the order of arrival:

- **Same words**: recorded as a restatement, counted once.
- **Other words with stated evidence, from a later version**: supersession. The old text stays in the report.
- **Other words in any other case**: conflict. Both texts are kept, the old one stays in force, a person decides.
- **A stated repeal**: the row stays, marked `REPEALED`.
- **Gone from a reissued page, nothing stated**: a hold.

A supersession, a repeal or a hold ends the review of that requirement and marks the outputs built on it as stale.

## What it proves

The seven fixtures of the [acceptance document](../../../docs/CHANMENG666_PILOT_ACCEPTANCE_2026-11-17.md) pass, 120 generated tenders lose no text, and the audit finds nine faults in a report made by the usual shortcut "the last text wins".

## What it does not prove

- **That the reading is right.** The caller says which requirements are on a page. A requirement that the reader overlooked is not in the ledger, so the audit cannot miss it. Only identical bytes that were read differently are noticed.
- **That the page list is right.** A page that the list does not name and nobody reads is not missing for this code.
- **That a person thought about it.** The signature shows that the reviewer's key was used. Who holds the key is outside this code: an agent that can reach the key can sign.
- **That the ledger is whole.** The chain shows a change in the middle, not a cut at the end or a ledger written anew. Note `chain.seq` and `chain.hash` of a report somewhere else and give them to `verifyChain` or `auditReport` as `anchor`.
- **Speed or storage.** Events live in memory; saving them is up to the caller. No file, portal or real document was involved.

It is an experiment beside [`revision-evidence.cjs`](../../modules/README.md), not a product. A project that already tracks document versions keeps its own tracker and may take the fixtures and the audit.
