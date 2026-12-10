/** Synthetic fixtures for the City YoY Pill adaptation. All names and numbers are fictional. */
import { LARKHAVEN, YEARS } from '../city-shared/fixtures.mjs';

const ORDER = ['livability', 'affordability', 'transit', 'emissions', 'greenSpace'];

/** One table row per year (2015-2024) and dimension for Larkhaven: ROWS[dimension][yearIndex]. */
export const PILL_ROWS = Object.freeze(Object.fromEntries(ORDER.map((dimension) => [
  dimension, Object.freeze(YEARS.map((year) => Object.freeze({ dimension, year, series: LARKHAVEN[dimension] }))),
])));

export const PILL_STATES = Object.freeze({
  /** 2015 has no previous year: grey em dash on a transparent pill. */
  first: PILL_ROWS.livability[0],
  /** Livability 2018 (+1.5): one of the three largest rises → blue. */
  good: PILL_ROWS.livability[3],
  /** Livability 2020 (-2.9): one of the three largest falls → red. */
  bad: PILL_ROWS.livability[5],
  /** Livability 2017 (+1.1): neither → dark grey on transparent. */
  neutral: PILL_ROWS.livability[2],
  /** Emissions 2020 (-3.8): a fall is good for emissions → blue. */
  emissionsGood: PILL_ROWS.emissions[5],
  /** Emissions 2021 (+2.7): a rise is bad → red. */
  emissionsBad: PILL_ROWS.emissions[6],
  /** A change that rounds to zero from below prints "-0.0" (two-section FORMAT). */
  negativeZero: Object.freeze({ dimension: 'transit', year: 2021, series: [{ year: 2020, value: 50.04 }, { year: 2021, value: 50 }] }),
  /** The published DAX evaluation (SOURCE.md N1): every year with a previous value is highlighted. */
  allYears: Object.freeze({ ...PILL_ROWS.livability[2], highlight: 'all-years' }),
  allYearsEmissions: Object.freeze({ ...PILL_ROWS.emissions[3], highlight: 'all-years' }),
  /** Widest value the format can print in the 90 px pill. */
  wide: Object.freeze({ dimension: 'greenSpace', year: 2024, series: [{ year: 2023, value: 3.2 }, { year: 2024, value: 118.7 }] }),
});
