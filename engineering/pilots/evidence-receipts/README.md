# Pilot: evidence receipts

A small ledger for documents that arrive in several versions (a tender and its addenda). It answers one question: **when a new version arrives, did anything that we had already seen disappear without a trace?** One ledger follows one document.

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
| `receipts.mjs` | The six commands and all rules. Start with `place()` (one requirement on one page), then `askAcrossVersions()` (what only several versions together show). |
| `report.mjs` | The report, as data and as Markdown: what is left to do, what is in force and why, and a log of every decision, change, question and duplicate. |
| `audit.mjs` | A second opinion from the raw events. It shares only the ledger's hashing with the other files and works out for itself which questions the pages raise. |

## Commands

| Command | Receipt | What stops it |
|---|---|---|
| `discover` | the file's hash, its label, the version it follows, its list of pages | a known file with another page list, order or authority; a second document in the same ledger |
| `extract` | the page's hash and the requirements on it, or the reason why it could not be read | nothing: doubts become holds |
| `closeScan` | `COMPLETE`, or `INCOMPLETE` with the missing and unreadable pages of the list | nothing |
| `review` | a person's signed decision on one text, `accepted` or `rejected` | not a person on the roster, no or a wrong signature, no evidence, another document, an old text, an open hold, signed before the latest evidence |
| `resolve` | a person's signed answer to a hold | the same, and an answer that would put an old text over a newer one |
| `apply` | the output that used the text | no valid accepted review, any open hold, any version not completely read |

A refused attempt is an event too. Malformed input throws and leaves nothing behind. A command that is already in the ledger adds nothing, so the same input can be run again.

The caller gives every time; the clock is never read. `at` is when something is written into the ledger and may not lie before the last entry: such a time throws, because there is no true time to record it under. A person's decision has a second time, `signed_at`, and names the `document` (`receipts.document`, also in the report). Both are signed, `at` is not. So a decision that was signed at 10:00 can be handed in at 11:00, after other entries.

What happens to a requirement on a page is decided by evidence, never by the order of arrival:

- **Same words**: recorded as a restatement, counted once.
- **Other words with stated evidence, from a later version**: supersession. The old text stays in the report.
- **Other words in any other case**: conflict. Both texts are kept, the old one stays in force, a person decides.
- **A stated repeal**: the row stays, marked `REPEALED`.
- **Gone from a reissued page, or from a full reissue, nothing stated**: a hold, unless a later version shows it again. When a person has answered that nobody knows which of two versions came first, what only one of them shows is asked about too.
- **A change without anything older to change**: a hold. Often the id was typed differently.
- **A version withdraws another one as a whole** (`withdraws: 'Addendum 1'` on the line that says so): a hold on everything that the withdrawn version had settled.
- **Two versions that follow the same one, or a version that does not say what it follows**: a hold on the order.
- **A page that is not on the list, that comes twice with other bytes, or that comes again unreadable**: a hold, and one more for each requirement that the second delivery does not show.

These questions are looked at again after every command, because the order of the versions or an earlier page may become known long after a scan was closed. A person answers each of them once.

A supersession, a repeal or a hold ends the review of that requirement and marks the outputs built on it as stale. A rejection marks the outputs too.

## What it proves

The seven fixtures of the [acceptance document](../../../docs/CHANMENG666_PILOT_ACCEPTANCE_2026-11-17.md) pass. 120 generated tenders lose no text. 240 more end with the same texts in force, or with a question, when their versions arrive in a mixed order. The audit finds 22 faults in a report made by the usual shortcut "the last text wins", and it names the questions that a ledger without any holds should have asked.

## What it does not prove

- **That the reading is right.** The caller says which requirements are on a page. A requirement that the reader overlooked is not in the ledger, so the audit cannot miss it. Only identical bytes that were read differently are noticed. The same holds for the ids: a new sheet that says something about `R-1` and means `R-01`, and claims no change, is a new requirement. A wrong reading is corrected by reading the page again: each difference becomes a hold for a person.
- **That a sentence was understood.** `change`, `evidence` and `withdraws` are given by the caller. A page that says "Addendum 1 is withdrawn" and is entered as an ordinary requirement stays an ordinary requirement: it is a row to review, and nothing connects it to Addendum 1.
- **That the page list is right.** A page that the list does not name and nobody hands in is not missing for this code.
- **That a person thought about it.** The signature shows that the reviewer's key was used. Who holds the key is outside this code: an agent that can reach the key can sign.
- **That the ledger is whole.** The chain shows a change in the middle, not a cut at the end or a ledger written anew. Note `chain.seq` and `chain.hash` of a report somewhere else and give them to `verifyChain` or `auditReport` as `anchor`.
- **More than one document.** The same id in two documents would be one row, so a second `source_id` is refused. Keep one ledger for each document.
- **Speed or storage.** Events live in memory; saving them is up to the caller. No file, portal or real document was involved.

It is an experiment beside [`revision-evidence.cjs`](../../modules/README.md), not a product. A project that already tracks document versions keeps its own tracker and may take the fixtures and the audit.
