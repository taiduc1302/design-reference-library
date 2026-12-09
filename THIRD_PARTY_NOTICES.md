# Third-party source notices

As of 2026-11-10, this library contained only **links and descriptions** of the source projects below. Since 2026-12-09 it also contains **attributed adaptations of MIT source** listed under *Adapted source and vendored assets*; it still does **not** vendor their images, audio, PBIX files, datasets or brand assets. Local `patterns/` demos are new starter examples authored for this repository.

The following source licenses were checked in each GitHub repository's `LICENSE` file on 2026-11-10:

| Upstream source | Copyright notice | License | Usage |
|---|---|---|---|
| [gusbavia/the-world-of-peaches](https://github.com/gusbavia/the-world-of-peaches) | Copyright (c) 2026 Gus Bavia | MIT | Link and future optional fork |
| [gusbavia/city-sustainability-scorecard](https://github.com/gusbavia/city-sustainability-scorecard) | Copyright (c) 2026 Gus Bavia | MIT | Link and future optional fork |
| [gusbavia/assisted-report](https://github.com/gusbavia/assisted-report) | Copyright (c) 2026 Gus Bavia | MIT | Link and future optional fork |
| [gusbavia/pbi-theme](https://github.com/gusbavia/pbi-theme) | Copyright (c) 2026 Gus Bavia | MIT | Link and future optional fork |

## Adapted source and vendored assets (from 2026-12-09)

| Path in this repository | Upstream | Licence | Modifications |
|---|---|---|---|
| `components/fidelity/peaches-kpi-row/peaches-kpi-row.{mjs,css}` | gusbavia/the-world-of-peaches @ `0692068e53acf75550c0290824f0fc0aa6090a8a`: `dax/Page-1---001---KPI-Row.dax`, `html-components/css/Page-1---001---KPI-Row.css` | MIT, Copyright (c) 2026 Gus Bavia — full text in `components/fidelity/peaches-kpi-row/LICENSE-the-world-of-peaches.txt` | Power BI/DAX bindings replaced by typed JS input; inline styles moved to prefixed classes; responsive, keyboard/touch and reduced-motion additions. Full list: `components/fidelity/peaches-kpi-row/SOURCE.md` |
| `components/fidelity/peaches-trade-tower/peaches-trade-tower.{mjs,css}` | same repository and commit: `dax/Page-3---005---KPI-Trade-Tower.dax` | MIT, Copyright (c) 2026 Gus Bavia — `components/fidelity/peaches-trade-tower/LICENSE-the-world-of-peaches.txt` | DAX/slicer bindings replaced by typed JS input; inline styles moved to prefixed classes; real-country CSS flags not ported; keyboard/touch and reduced-motion additions. Full list: `components/fidelity/peaches-trade-tower/SOURCE.md` |
| `components/fidelity/fonts/jost-latin-300-600.woff2` | Jost, google/fonts @ `1179807583d55291a13604e30b6affd988d08bb4` `ofl/jost/` | SIL OFL 1.1, Copyright 2020 The Jost Project Authors — `components/fidelity/fonts/OFL-Jost.txt` | Latin subset, weight axis limited to 300–600 |
| `components/fidelity/fonts/cormorant-garamond-latin-700.woff2` | Cormorant Garamond, same commit, `ofl/cormorantgaramond/` | SIL OFL 1.1, Copyright 2015 the Cormorant Project Authors — `components/fidelity/fonts/OFL-CormorantGaramond.txt` | Latin subset, static 700 instance |

Not vendored: upstream photographs, flags, screenshots, PBIX files, data, narration audio. The placeholder art and fictional flags in `components/fidelity/peaches-kpi-row/fixtures.mjs` are original to this repository (MIT).

**For copied or substantially adapted MIT source:** preserve the upstream copyright and MIT license text in all copies or substantial portions. Copy the original license into an appropriate `licenses/` path or alongside the component, and list the original file path, pinned commit SHA, and modifications here.

**Important:** code licenses do not necessarily cover third-party images, fonts, datasets, audio, logos, names, or commercial service terms. Review these separately. For `assisted-report`, pay particular attention to ElevenLabs-generated voice assets and external client libraries before reusing media or shipping a public demo.
