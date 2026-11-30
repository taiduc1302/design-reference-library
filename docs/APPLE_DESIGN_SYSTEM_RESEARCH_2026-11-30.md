# Apple-inspired design system source review — 2026-11-30

## Decision and scope

Use the existing original design library as the default. The iOS 27 web implementation is the primary Apple-inspired reference; iOS 26 main and its two divergent branches are secondary references. The Apple catalog and Smart Coder are restricted research leads, not approved source for copying. These are independent projects, not official Apple SDKs or evidence of Apple endorsement. The official [Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/) and [Design Resources](https://developer.apple.com/design/resources/) are useful primary links; Apple asset terms must be reviewed separately.

This review covers pinned repository metadata, README, license files, selected package manifests, directory trees, a public React export index, dark-mode generator source, and branch comparison metadata. It is not a full code/security, dependency, accessibility or legal audit. Nothing was downloaded from Apple, vendored, installed, built or executed. No private project names, data or credentials belong in this public catalog.

## Pinned sources and branch decisions

| Source / branch | Commit | Status and why |
|---|---|---|
| [iOS 27 main](https://github.com/seunghan91/ios27-design-system/tree/a112a1b76f57435ad223d926a948d88e12f4a8e7) | `a112a1b76f57435ad223d926a948d88e12f4a8e7` | SOURCE_REVIEWED; MIT root license, React package exists on main. First candidate for a small UI pilot. |
| [iOS 26 main](https://github.com/seunghan91/ios26-design-system/tree/e7e9249f2831dd7c52a9e04ff67f06fee4caeaad) | `e7e9249f2831dd7c52a9e04ff67f06fee4caeaad` | SOURCE_REVIEWED; MIT root license. Tokens, metadata, other frameworks, no React package directory on this commit. |
| [iOS 26 feat/react-package](https://github.com/seunghan91/ios26-design-system/tree/84d5f8cf33e0788104481dd6e01438a14e8b8fb1) | `84d5f8cf33e0788104481dd6e01438a14e8b8fb1` | SOURCE_REVIEWED; MIT root license; 5 ahead/1 behind iOS26 main, 99 changed files. Historical comparison, not a merge recommendation. |
| [iOS 26 fix/tokens-dark-mode](https://github.com/seunghan91/ios26-design-system/tree/3ad846dd65f48a8d2ec245eca4d8595b2ca55e6f) | `3ad846dd65f48a8d2ec245eca4d8595b2ca55e6f` | SOURCE_REVIEWED; MIT root license; 3 ahead/1 behind, 8 changed files. Focused CSS correctness lesson. |
| [Apple catalog master](https://github.com/mjmirza/apple-design-system/tree/136dee403678ef7e82201d7e29ddfbed2efa0334) | `136dee403678ef7e82201d7e29ddfbed2efa0334` | CANDIDATE; license inconsistency; reference only. |
| [Smart Coder main](https://github.com/smart-coder-labs/design-system/tree/b214039568b2538ff0d349874a03e153d5b52a1a) | `b214039568b2538ff0d349874a03e153d5b52a1a` | CANDIDATE; package declares MIT, no root or nested LICENSE/NOTICE/COPYING file in the inspected tree. Do not copy or install before clarification. |

Machine-readable discovery records are in [catalog/references.json](../catalog/references.json). The proposed independent iOS forks and all observed branch pins are in [catalog/upstreams.json](../catalog/upstreams.json). Neither fork was accessible at the expected owner/name (GitHub returned 404 on 2026-11-30); do not equate a 404 with proof of nonexistence outside the connected account. No fork was created by this review.

### iOS 27: highest-priority web reference

- [React README](https://github.com/seunghan91/ios27-design-system/blob/a112a1b76f57435ad223d926a948d88e12f4a8e7/packages/react/README.md), [package manifest](https://github.com/seunghan91/ios27-design-system/blob/a112a1b76f57435ad223d926a948d88e12f4a8e7/packages/react/package.json) and [export index](https://github.com/seunghan91/ios27-design-system/blob/a112a1b76f57435ad223d926a948d88e12f4a8e7/packages/react/src/index.ts) confirm a React 18/19 library with 14 exported component families. The README advertises 36 specifications and 48 page recipes across the repository; these are not 36 implemented React components.
- Components: Toolbar, TabBar, SegmentedControl; ListRow, ListSection, Page; Button, Toggle, Slider; Alert, Sheet, ContextMenu; TextField, SearchBar.
- Study the token layer (`packages/tokens/src/`), component CSS (`packages/react/src/styles/`), design-sync examples and Storybook. Author describes adjustable transparency, edge treatments, legacy token aliases, light/dark settings and reduced transparency. Browser behavior remains untested.
- React package runtime dependency is declared as clsx, with React and React DOM peers; dev tooling includes Storybook, TypeScript, Vite and tsup. Do not install merely because the package exists; check the lockfile, dependency tree and exact files first.
- Use as visual/interaction reference for web apps, not a SwiftUI implementation. Do not wholesale replace a target's established tokens. Avoid global style collisions and test accessibility rather than assuming claims are true.

### iOS 26: valuable alternatives, not a required dependency

- [Main README](https://github.com/seunghan91/ios26-design-system/blob/e7e9249f2831dd7c52a9e04ff67f06fee4caeaad/README.md) and [tokens manifest](https://github.com/seunghan91/ios26-design-system/blob/e7e9249f2831dd7c52a9e04ff67f06fee4caeaad/packages/tokens/package.json): JSON, CSS, JS/TS, Dart token outputs; metadata includes component specifications and page templates. Author describes Figma-derived tokens. No React package directory on main.
- [React branch compare](https://github.com/seunghan91/ios26-design-system/compare/e7e9249f2831dd7c52a9e04ff67f06fee4caeaad...84d5f8cf33e0788104481dd6e01438a14e8b8fb1): adds the React implementation, component stories, design-sync HTML, focus/control utilities and CSS. Includes unrelated publishing workflow and lockfile changes; do not merge the entire branch into a target.
- [Dark-mode branch compare](https://github.com/seunghan91/ios26-design-system/compare/e7e9249f2831dd7c52a9e04ff67f06fee4caeaad...3ad846dd65f48a8d2ec245eca4d8595b2ca55e6f) and [generator](https://github.com/seunghan91/ios26-design-system/blob/3ad846dd65f48a8d2ec245eca4d8595b2ca55e6f/packages/tokens/build.js): separates explicit dark rules from media queries, guarding the latter against an explicit light choice. The transferable lesson is to keep selectors and at-rules valid and test both system and manual override paths. This is a source observation, not a test result.

### Apple catalog: do not copy until license is resolved

The current [LICENSE](https://github.com/mjmirza/apple-design-system/blob/136dee403678ef7e82201d7e29ddfbed2efa0334/LICENSE) points to OpenRoots Agent License 2.3, including revenue-tier and AI-training restrictions. [README](https://github.com/mjmirza/apple-design-system/blob/136dee403678ef7e82201d7e29ddfbed2efa0334/README.md) still describes MIT for scripts and CC BY 4.0 for documentation. The earlier inspected commit `e7c7a993ac1a5c727d9870d1f306ea0fe78dcc92` also has the ORA pointer in LICENSE. No determination is made about which grants govern any particular file. [CREDITS](https://github.com/mjmirza/apple-design-system/blob/136dee403678ef7e82201d7e29ddfbed2efa0334/CREDITS.md) says that downloaded Apple files remain separately governed and are not redistributed by the catalog. Use links to HIG and independently implement principles; do not import upstream prose, tools or asset downloads, and do not bundle SF fonts, SF Symbols, logos, templates or Apple UI kits without separately verified rights.

### Smart Coder: useful research, unresolved reuse rights

[README](https://github.com/smart-coder-labs/design-system/blob/b214039568b2538ff0d349874a03e153d5b52a1a/README.md) describes React/Radix/Framer Motion/Tailwind, a source-copy CLI and interactive Storybook; the [package manifest](https://github.com/smart-coder-labs/design-system/blob/b214039568b2538ff0d349874a03e153d5b52a1a/package.json) declares MIT. GitHub metadata reports no recognized license and the pinned recursive tree has no LICENSE/NOTICE/COPYING file. The [fintech catalog](https://github.com/smart-coder-labs/design-system/blob/b214039568b2538ff0d349874a03e153d5b52a1a/FINTECH_COMPONENTS.md) suggests audit activity, transaction lists, invoice previews, review modals and other patterns. None is approved to copy; a UI mockup does not implement security, transaction integrity or compliance.

Additional branch leads (not approved and not forks):
- [copilot/implement-chart-components](https://github.com/smart-coder-labs/design-system/tree/d66e51454c3554bcaa67900878649814310cf34d), compared to pinned main: 79 ahead, 143 behind, 229 changed files; many chart types. Evaluate independently, avoid wholesale merge.
- [copilot/integrate-fintech-component-catalog](https://github.com/smart-coder-labs/design-system/tree/e9fc7d898e81b5ce6fdcfaecb31508018e62aa13): 1 ahead/135 behind, zero changed files relative to merge base in compare response. Not useful as an implementation snapshot.
- [feat/a11y-aria](https://github.com/smart-coder-labs/design-system/tree/cdf19d43d4504167f5e0302129e33d218f179a2d), [feat/a11y-tests](https://github.com/smart-coder-labs/design-system/tree/b50d639a5f4acc982c5f89726ec661946379dd6a), [feat/ui-polish](https://github.com/smart-coder-labs/design-system/tree/8ad66df6e114a0bcf80b72c7fd6bcfd224aa2726): branch names and SHAs observed only; detailed diffs and behavior not audited.

## Cross-project opportunity map (recommendations, not implementations)

| Target capability | Highest-value UI patterns | What not to do |
|---|---|---|
| AI model comparison / agent control | Segmented filters, searchable list, contextual toolbar, settings sheet, theme preferences | Do not conflate visual selection with model availability or authorization. |
| Tender discovery / procurement | Search and filter navigation, compact status rows, detail pane, deadline and review actions | No auto-approval, submission or concealed evidence; preserve existing table density and statuses. |
| Drawing / takeoff review | Toolbar, inspector sheet, contextual actions, explicit review states | Keep linework, dimensions, scale and markups opaque/legible; visual effects must not obscure drawing evidence. |
| Finance / opportunity review | Grouped lists, review sheet, status labels, small charts as independently designed patterns | No financial-action automation; keep totals, currencies and data provenance explicit. |
| General web/dashboard | Semantic tokens, clear navigation, accessible forms, selective translucent chrome | Do not import the whole iOS look or global CSS; no translucency behind critical numbers or dense tables. |

## Pilot acceptance and stop conditions

Start with a single independent, synthetic-data review/search screen using existing original library tokens and primitives. If it needs additional navigation or theme behavior, compare the iOS 27 source and implement the smallest suitable component or properly attributed adaptation. Do not add runtime dependencies without a separate target-project decision.

Required before promoting a pattern:
1. Verify exact upstream file and license notice; exclude Apple-owned assets, brand identity, and unresolved-license material. Preserve copyright and MIT text for any substantially copied author code.
2. Verify 1440, 390 and 320 px; keyboard navigation, focus restoration, Escape dismissal and accessible names. Test long labels and empty/loading/error states.
3. Test system light/dark, explicit light/dark, reduced motion, reduced transparency or opaque fallback. Check contrast on varied backgrounds and when blur is unsupported.
4. Preserve target-specific business logic and approval gates; no external network/actions in the pilot. Use synthetic values only.
5. Run target's tests and real browser check; do not claim SOURCE_REVIEWED means ADOPTED. Roll back if evidence readability, accessibility, interaction or data correctness regresses.

## Verification boundary

Observed directly via GitHub on 2026-11-30: repository metadata and branch heads; recursive file trees; relevant README, LICENSE/credits and manifest text; iOS 27 React export index; iOS 26 dark-mode generator; listed branch comparisons. Smart Coder license lookup returned 404 and its tree scan found no license file. Catalog entries intentionally distinguish reviewed sources from license-blocked candidates.

Local full checkout was attempted with git ls-remote but DNS resolution for github.com failed in this environment. Full npm run check, browser/HTTP/visual/accessibility checks, upstream builds, package security audit, Apple asset license review and fork creation: NOT_RUN. No dependency installation, GitHub Actions, or target-project changes are part of this PR.
