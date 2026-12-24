// Synthetic data for the City dashboard port. Fictional cities and numbers (this repository's own).
// REPLICA reproduces the figures visible in the author's docs/screenshots/executive-summary.png
// (card values, trend line read from the chart's pixels) so the page can be compared with it;
// the city names are not the dataset's.

const YEARS = [2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024];
const NAMES = ['Ashvale', 'Brightmere', 'Cindervale', 'Dawnridge', 'Emberfield', 'Frostwick', 'Glimmerton', 'Hollowmere', 'Ironreach', 'Juniper Cove', 'Kestrel Bay'];
export const SELECTED = 'Copperton';

function lcg(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}
const round2 = (v) => Math.round(v * 100) / 100;

// Copperton, Livability Index by year: labels 58.7 / 58.5 / 61.0 / 58.8 / 59.9 / 59.8 and the unlabelled
// points measured from the marker centres (≈21.5 px per point) on the author's screenshot.
const COPPERTON_LIV = [58.7, 58.5, 59.36, 60.69, 61.0, 59.83, 58.8, 59.2, 59.9, 59.8];
// All-cities benchmark by year, read from the dashed line; 2024 set to the card's "All Cities Avg 57.9".
const BENCH_LIV = [58.1, 56.5, 57.74, 58.35, 57.09, 57.14, 60.4, 58.02, 58.75, 57.9];
// 2024 targets visible on the cards: Housing 24.58 vs avg 37.88 (gap −13.3), Green Space 34.49 vs 38.99 (−4.5).
const COPPERTON_2024 = { HousingAffordabilityIndex: 24.58, TransitScore: 71.4, GreenSpacePct: 34.49, EmissionsIndex: 41.2 };
const AVG_2024 = { HousingAffordabilityIndex: 37.88, TransitScore: 70.1, GreenSpacePct: 38.99, EmissionsIndex: 42.0 };

export function buildDataset({ seed = 7, names = NAMES, selected = SELECTED } = {}) {
  const rnd = lcg(seed);
  const cities = [...names, selected].map((city, i) => ({ city, state: `Region ${1 + (i % 4)}`, country: 'Fictionland', region: ['North', 'South', 'East', 'West'][i % 4] }));
  const rows = [];
  const n = cities.length;
  YEARS.forEach((year, yi) => {
    const yearRows = names.map((city, ci) => {
      // Livability spread so that exactly four cities beat Copperton in 2024 (rank #5 of 12, Middle Tier).
      const base = [63.2, 62.4, 61.6, 60.9, 58.9, 57.6, 56.4, 55.3, 54.8, 53.9, 52.6][ci];
      return {
        city, year,
        LivabilityComposite: round2(base + (rnd() - 0.5) * 1.6),
        HousingAffordabilityIndex: round2(30 + ci * 1.9 + (rnd() - 0.5) * 3),
        TransitScore: round2(62 + ((ci * 7) % 15) + (rnd() - 0.5) * 3),
        GreenSpacePct: round2(33 + ((ci * 5) % 13) + (rnd() - 0.5) * 2),
        EmissionsIndex: round2(36 + ((ci * 3) % 11) + (rnd() - 0.5) * 3),
      };
    });
    const sel = { city: selected, year, LivabilityComposite: COPPERTON_LIV[yi] };
    for (const [k, v] of Object.entries(COPPERTON_2024)) sel[k] = round2(v + (YEARS.length - 1 - yi) * (k === 'GreenSpacePct' ? -0.35 : 0.2));
    // Balance the first synthetic city so the all-city averages hit the measured/visible targets.
    const targetLiv = BENCH_LIV[yi];
    const sumOthers = yearRows.slice(1).reduce((s, r) => s + r.LivabilityComposite, 0) + sel.LivabilityComposite;
    yearRows[0].LivabilityComposite = round2(targetLiv * n - sumOthers);
    if (year === 2024) {
      for (const k of Object.keys(AVG_2024)) {
        const others = yearRows.slice(1).reduce((s, r) => s + r[k], 0) + sel[k];
        yearRows[0][k] = round2(AVG_2024[k] * n - others);
      }
    }
    rows.push(...yearRows, sel);
  });
  return { cities, rows };
}

export const REPLICA = { data: buildDataset(), city: SELECTED, year: 2024, metricOrder: 0, view: 'Trend', decimal: ',' };
export const BASE = { data: buildDataset(), city: SELECTED, year: 2024, metricOrder: 0, view: 'Trend' };

export const STATES = {
  compare: { ...BASE, view: 'Compare' },
  ranking: { ...BASE, view: 'Ranking' },
  housing: { ...BASE, metricOrder: 1 },
  emissions: { ...BASE, metricOrder: 4, view: 'Compare' },
  allCities: { ...BASE, city: null },
  longLabels: (() => {
    const data = buildDataset({ names: [...NAMES.slice(0, 10), 'Saint Aurelia-on-the-Marsh Harbour District'], selected: 'Port Wilhelmina-Constance Upper Riverside' });
    return { ...BASE, data, city: 'Port Wilhelmina-Constance Upper Riverside' };
  })(),
  sparse: (() => {
    const data = buildDataset();
    data.rows = data.rows.filter((r) => !(r.city === SELECTED && (r.year === 2015 || r.year === 2023)));
    return { ...BASE, data };
  })(),
};
