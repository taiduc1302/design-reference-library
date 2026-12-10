/**
 * Synthetic fixtures for the Peaches KPI Row adaptation.
 * All names, flags and numbers are fictional. The hero art and flags are
 * original drawings made for this repository (MIT); they replace the upstream
 * CDN photograph and flag images, whose rights were not cleared (deviation D1).
 */

const svg = (markup) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(markup);

/** Original abstract orchard-light artwork (warm bokeh on a dark ground). */
export const HERO_ART = svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 420" preserveAspectRatio="xMidYMid slice">
<defs>
<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3a2418"/><stop offset=".55" stop-color="#7a4426"/><stop offset="1" stop-color="#c47a45"/></linearGradient>
<radialGradient id="p" cx=".38" cy=".35" r=".7"><stop offset="0" stop-color="#ffd2a8"/><stop offset=".45" stop-color="#ec8f5c"/><stop offset="1" stop-color="#a4442b"/></radialGradient>
<radialGradient id="q" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#ffe0b8"/><stop offset=".5" stop-color="#f0a064"/><stop offset="1" stop-color="#b65a34"/></radialGradient>
<filter id="b8"><feGaussianBlur stdDeviation="8"/></filter>
<filter id="b22"><feGaussianBlur stdDeviation="22"/></filter>
<filter id="b2"><feGaussianBlur stdDeviation="1.6"/></filter>
</defs>
<rect width="960" height="420" fill="url(#g)"/>
<g filter="url(#b22)" opacity=".55">
<circle cx="120" cy="80" r="70" fill="#f6c48e"/><circle cx="300" cy="360" r="90" fill="#5b3a22"/>
<circle cx="860" cy="60" r="80" fill="#ffd9a6"/><circle cx="700" cy="380" r="70" fill="#4c5a2c"/>
</g>
<g filter="url(#b8)" opacity=".8">
<ellipse cx="420" cy="120" rx="80" ry="26" transform="rotate(-24 420 120)" fill="#4f5b2b"/>
<ellipse cx="760" cy="300" rx="95" ry="28" transform="rotate(18 760 300)" fill="#3f4a24"/>
<ellipse cx="560" cy="70" rx="70" ry="20" transform="rotate(12 560 70)" fill="#5e6a32"/>
</g>
<path d="M300 210 C 430 170, 560 190, 700 150 S 900 120, 980 90" stroke="#3b2516" stroke-width="10" fill="none" stroke-linecap="round" filter="url(#b2)"/>
<g filter="url(#b2)">
<circle cx="560" cy="250" r="62" fill="url(#p)"/><circle cx="660" cy="215" r="54" fill="url(#q)"/>
<circle cx="745" cy="268" r="58" fill="url(#p)"/><circle cx="845" cy="190" r="50" fill="url(#q)"/>
<circle cx="470" cy="300" r="44" fill="url(#q)"/>
</g>
<g fill="#fff" opacity=".18"><circle cx="540" cy="228" r="14"/><circle cx="645" cy="196" r="12"/><circle cx="730" cy="246" r="13"/><circle cx="832" cy="173" r="11"/></g>
</svg>`);

export const FLAG_VELORIA = svg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 11"><rect width="16" height="11" fill="#1f6f5c"/><path d="M0 11 16 0v11z" fill="#174f42"/><circle cx="5.5" cy="5.5" r="2.4" fill="#f2c14e"/></svg>');
export const FLAG_NORDHAVEN = svg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 11"><rect width="16" height="11" fill="#24364f"/><path d="M0 0l6 5.5L0 11" fill="none" stroke="#fff" stroke-width="2"/><rect y="9" width="16" height="2" fill="#d4a86a"/></svg>');

/** Baseline synthetic input: similar string lengths to the published screenshot. */
export const BASE_INPUT = Object.freeze({
  subject: 'peach',
  productionYear: 2024,
  tradeYear: 2024,
  activeMetric: 'Production',
  production: { tonnes: 26_480_000, previousTonnes: 25_910_000, producingCountries: 74, leader: { name: 'Calvera', tonnes: 16_900_000 } },
  exports: { usd: 2_640_000_000, previousUsd: 2_480_000_000, leader: { name: 'Veloria', usd: 1_020_000_000, flagUrl: FLAG_VELORIA } },
  imports: { usd: 2_910_000_000, previousUsd: 2_700_000_000, leader: { name: 'Nordhaven', usd: 431_000_000, flagUrl: FLAG_NORDHAVEN } },
  tradeVolume: { exportTonnes: 1_850_000, importTonnes: 1_910_000 },
  sourceLabel: 'SYNTH',
  heroImageUrl: HERO_ART,
});

/** Problem states for QA: long labels, surplus, falling values, no flags/art. */
export const STRESS_INPUTS = Object.freeze({
  longLabels: {
    ...BASE_INPUT,
    production: { ...BASE_INPUT.production, leader: { name: 'The Federated Lowland Provinces of Calvera-Marisol', tonnes: 16_900_000 } },
    exports: { ...BASE_INPUT.exports, leader: { name: 'United Commonwealth of Veloria and the Outer Isles', usd: 1_020_000_000 } },
    imports: { ...BASE_INPUT.imports, leader: { name: 'Nordhaven-Kesselberg Customs Union', usd: 431_000_000 } },
  },
  surplusAndDecline: {
    ...BASE_INPUT,
    activeMetric: 'Trade Balance',
    production: { ...BASE_INPUT.production, tonnes: 24_100_000 },
    exports: { ...BASE_INPUT.exports, usd: 3_120_000_000, previousUsd: 3_300_000_000 },
    imports: { ...BASE_INPUT.imports, usd: 2_050_000_000, previousUsd: 2_400_000_000 },
  },
  noMedia: {
    ...BASE_INPUT,
    activeMetric: 'Export Value',
    heroImageUrl: undefined,
    exports: { ...BASE_INPUT.exports, leader: { name: 'Veloria', usd: 1_020_000_000 } },
    imports: { ...BASE_INPUT.imports, leader: { name: 'Nordhaven', usd: 431_000_000 } },
  },
});
