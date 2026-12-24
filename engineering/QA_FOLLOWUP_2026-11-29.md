# Central QA follow-up — 2026-11-29

Baseline main: `9a29f31545ddddfbae58105c9d3fff20885b1527` (merged PR #8). No runtime change in this follow-up.

- Rechecked tree and existing QA record; prior 13/13 knowledge and 33/33 engineering isolated V8 checks and 17/17 isolated Chromium checks remain historical evidence for unchanged source blobs.
- Executed 22 previously outstanding component and opportunity test bodies in isolated V8 with adapted imports/assertions and existing fake DOM: 11 data, 6 components, 5 opportunity cases; 22 PASS, 0 FAIL. One URL test could not run in that runtime.
- Reconstructed exact opportunities-model.mjs locally, confirmed git blob cecd14cbc3e18197759d9daacf801cd7fc5b7af3. Node v22.16.0 native URL check: all 82 catalog URL values and six original malformed values passed. Initial local input transcription omitted one name; corrected and reran successfully. This is an adapted check, not full node --test.
- Supplemental JS structural assertions against actual GitHub blobs/tree passed: 8 design references, 5 components, 4 pinned upstreams, 82 research entries and 13 capability targets. Python validator commands themselves NOT_RUN.
- Reattempted git ls-remote: DNS resolution failure. Reattempted Chromium/Playwright navigation to a local HTTP server: ERR_BLOCKED_BY_ADMINISTRATOR. Full npm run check and actual HTTP delivery remain NOT_RUN. Do not bypass restrictions.
- [Issue #9](https://github.com/taiduc1302/design-reference-library/issues/9) tracks remaining QA and independent retry instructions.

Proceed with independent documentation-only consumer linkage, preserving local coordination rules. No merge without explicit owner confirmation; no production adoption or complete QA claim. Civil QA research from November 27 is not present in main; its existing branch was observed pointing at the same main SHA, so that intake remains pending.
