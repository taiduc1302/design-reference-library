// Synthetic data for the Peaches dashboard port. Every country name and number is fictional (this repository's own).
// The REPLICA state reproduces the figures visible in the author's docs/screenshots/{overview,production,trade}.png
// (totals, growth rates, shares, ranks) so the pages can be compared with them; names are not the dataset's.
import { FLAG_VELORIA, FLAG_NORDHAVEN, HERO_ART } from '../peaches-kpi-row/fixtures.mjs';

export const YEARS = Array.from({ length: 15 }, (_, i) => 2010 + i);
const svg = (m) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(m);
const flag3 = (a, b, c) => svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 11"><rect width="16" height="11" fill="${a}"/><rect y="3.67" width="16" height="3.67" fill="${b}"/><rect y="7.33" width="16" height="3.67" fill="${c}"/></svg>`);

// World totals by year (index 0 = 2010). Production (Mt) read from the author's overview trend chart labels and
// the KPI row; trade (B USD) from the trade page (export 2.79 / +6.6 %, 14-year CAGR +2.0 %, balance -222.5 M).
const PROD_MT = [20.4, 20.9, 21.3, 21.8, 22.4, 23.79, 23.12, 23.6, 24.0, 24.6, 24.26, 25.3, 26.62, 27.2, 27.9];
const EXP_B = [2.12, 2.15, 2.19, 2.23, 2.25, 2.3, 2.33, 2.36, 2.41, 2.44, 2.39, 2.47, 2.55, 2.617, 2.79];
const IMP_B = [2.2, 2.24, 2.27, 2.31, 2.35, 2.39, 2.42, 2.46, 2.5, 2.54, 2.49, 2.58, 2.66, 2.74357, 3.0125];
const AREA_MHA = [1.49, 1.5, 1.51, 1.52, 1.53, 1.54, 1.55, 1.55, 1.56, 1.57, 1.57, 1.575, 1.58, 1.578, 1.567];
const EXPQ_MT = [1.62, 1.64, 1.66, 1.69, 1.71, 1.74, 1.76, 1.78, 1.81, 1.83, 1.8, 1.85, 1.89, 1.92, 1.955];
const IMPQ_MT = [1.6, 1.62, 1.65, 1.67, 1.7, 1.72, 1.74, 1.77, 1.8, 1.82, 1.79, 1.84, 1.88, 1.91, 1.96];

// Named countries: [name, continent, production %, export value %, import value %, export quantity %, flag].
// Shares are of the 2024 world totals; the remaining share of each continent goes to generated small countries.
const MAJORS = [
  ['Calvera', 'Asia', 63.2, 3.95, 1.0, 8.7],
  ['Ostrel', 'Asia', 4.2, 9.207, 0.66, 13.2],
  ['Kesh', 'Asia', 2.6, 2.15, 2.66, 1.6],
  ['Tamura', 'Asia', 1.9, 0.6, 1.99, 0.5],
  ['Ilsabad', 'Asia', 1.4, 0.4, 1.66, 0.4],
  ['Veloria', 'Europe', 4.948, 39.9, 3.98, 35.06, FLAG_VELORIA],
  ['Marisol', 'Europe', 4.0, 6.1, 3.32, 6.3, flag3('#2f6b4f', '#f4efe6', '#b5523b')],
  ['Thessa', 'Europe', 2.2, 5.7, 1.66, 5.1, flag3('#3a5f8f', '#ffffff', '#3a5f8f')],
  ['Lusmark', 'Europe', 0.6, 3.2, 6.64, 2.4],
  ['Nordhaven', 'Europe', 0.05, 0.6, 14.78, 0.5, FLAG_NORDHAVEN],
  ['Kesselberg', 'Europe', 0.04, 0.5, 12.6, 0.4],
  ['Brannholm', 'Europe', 0.03, 0.3, 10.95, 0.3],
  ['Vintmark', 'Europe', 0.02, 0.2, 9.63, 0.2],
  ['Sundar', 'Americas', 2.6, 6.513, 0.66, 6.0],
  ['Brevania', 'Americas', 2.1, 5.4, 1.66, 4.6],
  ['Corvelle', 'Americas', 0.9, 4.3, 6.64, 3.5],
  ['Tarrow', 'Americas', 0.8, 2.9, 3.32, 2.5],
  ['Ardenne', 'Africa', 1.4, 2.0, 0.17, 1.8],
  ['Eskadia', 'Africa', 0.9, 1.2, 0.4, 1.1],
  ['Mirova', 'Africa', 0.6, 0.5, 0.27, 0.4],
  ['Halden', 'Oceania', 0.6, 0.8, 0.075, 0.7],
];
// 2024 continent totals (%): production 75 / 13 / 7.6 / 3.6 / 0.8; exports split so that each continent's
// export:import proportion rounds to the trade bar chart (Europe 42, Asia 61, Americas 55, Africa 80, Oceania 93).
const CONT = {
  Asia: { p: 75, e: 16.52, i: 9.78 },
  Europe: { p: 13, e: 57.5, i: 73.52 },
  Americas: { p: 7.6, e: 20.61, i: 15.62 },
  Africa: { p: 3.6, e: 4.3, i: 1.0 },
  Oceania: { p: 0.8, e: 1.07, i: 0.08 },
};
const SMALL_COUNT = { Asia: 18, Europe: 16, Americas: 12, Africa: 9, Oceania: 3 };
const PRE = ['Bel', 'Cor', 'Dun', 'Fen', 'Gal', 'Har', 'Jor', 'Kel', 'Lor', 'Mer', 'Nev', 'Pel', 'Quil', 'Ros', 'Sel', 'Tor', 'Ul', 'Vey', 'Wes', 'Yor', 'Zan', 'Ost', 'Brin', 'Cael', 'Drav', 'Eld', 'Fal', 'Gry', 'Hev', 'Ith'];
const SUF = ['avia', 'ora', 'esh', 'andor', 'ivale', 'ova', 'ith', 'eda', 'anto', 'urin', 'ascar', 'eny'];

function lcg(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}

/**
 * Build the dataset. Options: `names` renames countries ({ Calvera: 'A much longer name' }), `drop` removes
 * rows ({ country, years }), `seed` varies the small countries' drift.
 */
export function buildDataset({ seed = 11, names = {}, drop = [] } = {}) {
  const rnd = lcg(seed);
  const countries = [];
  const shares = []; // { name, p, e, i, q, drift }
  for (const [name, continent, p, e, i, q, flagUrl] of MAJORS) {
    countries.push({ name, continent, ...(flagUrl ? { flagUrl } : {}) });
    shares.push({ name, p, e, i, q, drift: name === 'Calvera' ? 0.004 : (rnd() - 0.5) * 0.01 });
  }
  let k = 0;
  for (const [continent, count] of Object.entries(SMALL_COUNT)) {
    const used = MAJORS.filter((m) => m[1] === continent);
    const rest = {
      p: CONT[continent].p - used.reduce((s, m) => s + m[2], 0),
      e: CONT[continent].e - used.reduce((s, m) => s + m[3], 0),
      i: CONT[continent].i - used.reduce((s, m) => s + m[4], 0),
    };
    const w = Array.from({ length: count }, (_, j) => 1 / (j + 2));
    const wsum = w.reduce((a, b) => a + b, 0);
    for (let j = 0; j < count; j++, k++) {
      const name = PRE[k % PRE.length] + SUF[(k * 7 + 3) % SUF.length];
      countries.push({ name, continent });
      const f = w[j] / wsum;
      shares.push({ name, p: rest.p * f, e: Math.max(rest.e, 0) * f, i: Math.max(rest.i, 0) * f, q: Math.max(rest.e, 0) * f, drift: (rnd() - 0.5) * 0.012 });
    }
  }
  // export quantity shares: normalise the q column to 100 %
  const qsum = shares.reduce((s, x) => s + x.q, 0);
  shares.forEach((x) => { x.q = (x.q / qsum) * 100; });

  const production = [];
  const trade = [];
  YEARS.forEach((year, yi) => {
    const back = YEARS.length - 1 - yi;
    const weight = (x, col) => Math.max(x[col] * (1 - x.drift * back * (col === 'p' ? 1 : 0.4)), 0);
    const norm = (col) => { const t = shares.reduce((s, x) => s + weight(x, col), 0); return (x) => weight(x, col) / t; };
    const np = norm('p'); const ne = norm('e'); const ni = norm('i'); const nq = norm('q');
    for (const x of shares) {
      const prodT = Math.round(PROD_MT[yi] * 1e6 * np(x));
      // yield varies by country (t/ha); area = production / yield, scaled so the world area matches AREA_MHA
      const yieldTha = 12 + ((x.name.charCodeAt(0) * 7 + x.name.length * 3) % 13) + (x.name === 'Calvera' ? 6 : 0);
      production.push({ country: x.name, year, element: 'Production', value: prodT });
      production.push({ country: x.name, year, element: '_area_raw', value: prodT / yieldTha });
      trade.push({ country: x.name, year, element: 'Export value', value: Math.round(EXP_B[yi] * 1e6 * ne(x)) });
      trade.push({ country: x.name, year, element: 'Import value', value: Math.round(IMP_B[yi] * 1e6 * ni(x)) });
      trade.push({ country: x.name, year, element: 'Export quantity', value: Math.round(EXPQ_MT[yi] * 1e6 * nq(x)) });
      trade.push({ country: x.name, year, element: 'Import quantity', value: Math.round(IMPQ_MT[yi] * 1e6 * ni(x)) });
    }
    // scale raw areas to the world area of the year, then derive the reported yield (kg/ha, FAOSTAT unit)
    const raw = production.filter((r) => r.year === year && r.element === '_area_raw');
    const tot = raw.reduce((s, r) => s + r.value, 0);
    for (const r of raw) {
      r.element = 'Area harvested';
      r.value = Math.round((r.value / tot) * AREA_MHA[yi] * 1e6);
      const prod = production.find((p) => p.year === year && p.country === r.country && p.element === 'Production').value;
      production.push({ country: r.country, year, element: 'Yield', value: r.value > 0 ? Math.round((prod / r.value) * 1000) : 0 });
    }
  });
  const rename = (n) => names[n] ?? n;
  const gone = (r) => drop.some((d) => d.country === r.country && d.years.includes(r.year));
  return {
    countries: countries.map((c) => ({ ...c, name: rename(c.name) })),
    production: production.filter((r) => !gone(r)).map((r) => ({ ...r, country: rename(r.country) })),
    trade: trade.filter((r) => !gone(r)).map((r) => ({ ...r, country: rename(r.country) })),
  };
}

const DATA = buildDataset();
/** Default page state: the author's screenshots (Year 2024, Region All, first metric of every slicer). */
export const BASE = Object.freeze({
  data: DATA, year: 2024, continent: null, country: null,
  metric: 'Production', prodMetric: 'Production', viewMode: 'Waffle', tradeFlow: 'Export',
  heroImageUrl: HERO_ART, sourceLabel: 'SYNTH',
});
/** Same state, compared against the author's screenshots. */
export const REPLICA = BASE;

export const STATES = Object.freeze({
  exportValue: { ...BASE, metric: 'Export Value' },
  tradeBalance: { ...BASE, metric: 'Trade Balance' },
  europe: { ...BASE, continent: 'Europe', metric: 'Import Value' },
  country: { ...BASE, continent: 'Europe', country: 'Marisol', metric: 'Export Value', tradeFlow: 'Import' },
  importFlow: { ...BASE, tradeFlow: 'Import', prodMetric: 'Harvested' },
  yieldTable: { ...BASE, prodMetric: 'Yield', viewMode: 'Table', year: 2023 },
  yieldWaffle: { ...BASE, prodMetric: 'Yield' },
  longLabels: {
    ...BASE,
    data: buildDataset({ names: { Calvera: 'The Federated Lowland Provinces of Calvera', Veloria: 'United Commonwealth of Veloria and the Outer Isles', Nordhaven: 'Nordhaven-Kesselberg Customs Union' } }),
  },
  sparse: { ...BASE, data: buildDataset({ drop: [{ country: 'Ostrel', years: [2010, 2023] }, { country: 'Sundar', years: [2024] }] }) },
});
