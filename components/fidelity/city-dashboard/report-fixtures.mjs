// Synthetic data for the City report pages (VF-05 city pages). Fictional cities and numbers.
// TEMPORAL_REPLICA reproduces the figures readable on the author's docs/screenshots/temporal-analysis.png
// (subtitles: best/worst years and values, "x of 10 years above avg"; marker and dashed-line positions read from
// the pixels with the gridline scale; insight card: Strongest Emissions −9.6 %, Needs Attention Transit −8.0 %),
// so the page can be compared with it. City names are this repository's own.
import { buildDataset, BASE, SELECTED } from './fixtures.mjs';

const YEARS = [2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024];
const NAMES = ['Ashvale', 'Brightmere', 'Cindervale', 'Dawnridge', 'Emberfield', 'Frostwick', 'Glimmerton', 'Hollowmere', 'Ironreach', 'Juniper Cove', 'Kestrel Bay'];
const COLUMNS = { livability: 'LivabilityComposite', affordability: 'HousingAffordabilityIndex', transit: 'TransitScore', emissions: 'EmissionsIndex', greenSpace: 'GreenSpacePct' };

// Selected city by year (MEASURED from the marker centres; best/worst exactly as printed in the subtitles).
export const REPLICA_CITY = {
  livability: [62.07, 60.2, 61.72, 62.88, 62.9, 60.55, 60.35, 61.23, 60.49, 62.26],
  affordability: [34.2, 34.25, 32.9, 32.8, 31.67, 35.2, 34.73, 32.94, 31.2, 32.6],
  transit: [74.9, 70.89, 71.71, 73.6, 73.81, 68.49, 72.72, 67.3, 68.08, 68.91],
  emissions: [38.81, 39.46, 37.97, 36.2, 36.25, 35.86, 40.7, 33.3, 38.24, 35.08],
  greenSpace: [38.88, 36.5, 39.21, 39.54, 38.12, 38.66, 36.8, 37.68, 37.01, 42.2],
};
// All-cities average by year, read from the dashed benchmark lines (MEASURED, ±0.3).
export const REPLICA_BENCH = {
  livability: [57.0, 56.6, 56.8, 57.0, 56.9, 57.2, 57.7, 57.2, 57.3, 58.0],
  affordability: [39.3, 39.7, 39.9, 40.1, 40.5, 40.3, 38.5, 38.7, 38.5, 38.1],
  transit: [68.1, 68.4, 67.9, 68.8, 68.4, 67.3, 69.0, 66.7, 65.3, 68.6],
  emissions: [48.6, 48.9, 48.1, 47.8, 47.6, 47.3, 47.3, 45.9, 44.9, 46.2],
  greenSpace: [38.4, 38.3, 38.5, 38.8, 38.6, 38.4, 38.8, 39.1, 39.3, 39.3],
};
// Value axes MEASURED on the screenshot (gridline rows and the data scale): Power BI's auto-axis algorithm is
// not public (SOURCE.md DT2), so the replica passes them; other states use autoAxis().
export const REPLICA_AXES = {
  livability: { min: 56, max: 64, step: 2 },
  affordability: { min: 29.95, max: 45.7, step: 10 },
  transit: { min: 60.1, max: 75.8, step: 10 },
  emissions: { min: 29.9, max: 50.6, step: 10 },
  greenSpace: { min: 36, max: 44.2, step: 2 },
};

function lcg(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}
const round2 = (v) => Math.round(v * 100) / 100;

/** A dataset whose selected city and all-city averages follow the given yearly series exactly. */
export function buildSeriesDataset({ city = SELECTED, citySeries = REPLICA_CITY, benchSeries = REPLICA_BENCH, seed = 11, names = NAMES } = {}) {
  const rnd = lcg(seed);
  const cities = [...names, city].map((c, i) => ({ city: c, state: `Region ${1 + (i % 4)}`, country: 'Fictionland', region: ['North', 'South', 'East', 'West'][i % 4] }));
  const n = cities.length;
  const rows = [];
  YEARS.forEach((year, yi) => {
    const sel = { city, year };
    for (const [dim, col] of Object.entries(COLUMNS)) sel[col] = citySeries[dim][yi];
    const others = names.map((c, ci) => {
      const row = { city: c, year };
      for (const [dim, col] of Object.entries(COLUMNS)) row[col] = round2(benchSeries[dim][yi] + ((ci % 5) - 2) * 1.6 + (rnd() - 0.5) * 2);
      return row;
    });
    // Balance the first synthetic city so every all-city average hits the benchmark exactly.
    for (const [dim, col] of Object.entries(COLUMNS)) {
      const rest = others.slice(1).reduce((s, r) => s + r[col], 0) + sel[col];
      others[0][col] = round2(benchSeries[dim][yi] * n - rest);
    }
    rows.push(...others, sel);
  });
  return { cities, rows };
}

/** The replica series reversed in time: every trend flips, the overall score turns negative. */
export const TEMPORAL_DECLINING = {
  data: buildSeriesDataset({ citySeries: Object.fromEntries(Object.entries(REPLICA_CITY).map(([k, v]) => [k, [...v].reverse()])) }),
  city: SELECTED, year: null, page: 'Temporal Analysis', decimal: '.',
};

export const TEMPORAL_REPLICA = { data: buildSeriesDataset(), city: SELECTED, year: null, page: 'Temporal Analysis', axes: REPLICA_AXES, decimal: '.' };

/** Report states: every page with the BASE data (2024, Copperton), plus edge cases. */
export const REPORT_BASE = { ...BASE, page: 'Welcome', periodYear: null };
export const REPORT_STATES = {
  welcome: { ...REPORT_BASE, page: 'Welcome' },
  executive: { ...REPORT_BASE, page: 'Executive Summary' },
  performance: { ...REPORT_BASE, page: 'Performance' },
  ranking: { ...REPORT_BASE, page: 'Ranking' },
  temporal: { ...REPORT_BASE, page: 'Temporal Analysis' },
  overview: { ...REPORT_BASE, page: '10 Year Overview' },
  temporalReplica: TEMPORAL_REPLICA,
  temporalDeclining: TEMPORAL_DECLINING,
  performanceAllCities: { ...REPORT_BASE, page: 'Performance', city: null },
  rankingAllCities: { ...REPORT_BASE, page: 'Ranking', city: null },
  temporalAllCities: { ...REPORT_BASE, page: 'Temporal Analysis', city: null },
  overviewAllCities: { ...REPORT_BASE, page: '10 Year Overview', city: null },
  temporal2020: { ...REPORT_BASE, page: 'Temporal Analysis', periodYear: 2020 },
  filterOpen: { ...REPORT_BASE, page: 'Ranking', panel: 'filter' },
  notificationsOpen: { ...REPORT_BASE, page: 'Temporal Analysis', panel: 'notifications' },
  longLabels: (() => {
    const data = buildDataset({ names: [...NAMES.slice(0, 10), 'Saint Aurelia-on-the-Marsh Harbour District'], selected: 'Port Wilhelmina-Constance Upper Riverside' });
    return { ...REPORT_BASE, data, city: 'Port Wilhelmina-Constance Upper Riverside', page: 'Ranking' };
  })(),
};
