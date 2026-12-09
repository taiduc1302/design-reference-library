/** Synthetic fixtures for the City notification panels. All names and numbers are fictional. */
import { LARKHAVEN, MARROWDALE } from '../city-shared/fixtures.mjs';

const last = (s) => s.at(-1).value;
const prev = (s) => s.at(-2).value;
const snapshot = (city, pick) => Object.fromEntries(Object.entries(city).map(([d, s]) => [d, pick(s)]));

/** Page 4 - 10-Year Insights Panel */
export const INSIGHTS_STATES = Object.freeze({
  /** Larkhaven: emissions fell 9.0 (biggest 10-year move, good), baseline -1.3 (|x| <= 2, no card), emissions range 9.0 > 8 → 2 trends. */
  base: Object.freeze({ city: 'Larkhaven', series: LARKHAVEN }),
  /** Marrowdale: affordability fell 12.7 (Housing down counts as good in this measure, N3), baseline -3.6, housing range 12.7 → 3 trends. */
  three: Object.freeze({ city: 'Marrowdale', series: MARROWDALE }),
  /** No city selected: the subtitle reads "All Cities". */
  allCities: Object.freeze({ city: null, series: MARROWDALE }),
  /** Long city name in the subtitle. */
  longName: Object.freeze({ city: 'Saint-Aubin-des-Quatre-Vents-sur-Mer', series: MARROWDALE }),
  /** Every move below its threshold: the measure returns plain text. */
  empty: Object.freeze({ city: 'Larkhaven', series: Object.fromEntries(Object.keys(LARKHAVEN).map((d) => [d, [{ year: 2015, value: 40 }, { year: 2024, value: 41 }]])) }),
});

const cities = [
  { name: 'Larkhaven', current: snapshot(LARKHAVEN, last), previous: snapshot(LARKHAVEN, prev) },
  { name: 'Marrowdale', current: snapshot(MARROWDALE, last), previous: snapshot(MARROWDALE, prev) },
  { name: 'Quillmere', current: { livability: 66.3, affordability: 30.9, transit: 74.2, emissions: 51.8, greenSpace: 22.4 }, previous: { livability: 65.9, affordability: 31.4, transit: 73.1, emissions: 49.2, greenSpace: 22.9 } },
  { name: 'Ostbrook', current: { livability: 67.0, affordability: 41.2, transit: 61.0, emissions: 33.4, greenSpace: 44.6 }, previous: { livability: 59.5, affordability: 40.1, transit: 60.2, emissions: 34.0, greenSpace: 43.7 } },
];

/** Notifications Panel - Complete (page 1, compares all cities): Quillmere emissions +2.6, Marrowdale affordability -0.7, Ostbrook leads livability. */
export const COMPLETE_STATES = Object.freeze({
  base: Object.freeze({ year: 2024, cities }),
  /** No city has rising emissions or falling affordability: only the top performer remains. */
  oneAlert: Object.freeze({ year: 2024, cities: [cities[3], { ...cities[0], current: { ...cities[0].current, emissions: 30 }, previous: { ...cities[0].previous, affordability: 30 } }] }),
  longNames: Object.freeze({ year: 2024, cities: cities.map((c, i) => ({ ...c, name: ['The Free Hanseatic City of Larkhaven-upon-Tyde', 'Marrowdale', 'Quillmere-and-Cottesbridge District Council', 'Ostbrook'][i] })) }),
  empty: Object.freeze({ year: 2024, cities: [] }),
});

/** Page 2 - Notifications Panel (one city, current vs previous year) */
export const PAGE2_STATES = Object.freeze({
  base: Object.freeze({ city: 'Larkhaven', year: 2024, current: snapshot(LARKHAVEN, last), previous: snapshot(LARKHAVEN, prev) }),
  declining: Object.freeze({ city: 'Marrowdale', year: 2024, current: snapshot(MARROWDALE, last), previous: snapshot(MARROWDALE, prev) }),
  allCities: Object.freeze({ city: null, year: 2023, current: snapshot(MARROWDALE, prev), previous: snapshot(MARROWDALE, (s) => s.at(-3).value) }),
  empty: Object.freeze({ city: 'Larkhaven', year: 2024, current: { livability: 50, affordability: 40, transit: 60, emissions: 30, greenSpace: 20 }, previous: { livability: 50, affordability: 40, transit: 60, emissions: 30, greenSpace: 20 } }),
});
