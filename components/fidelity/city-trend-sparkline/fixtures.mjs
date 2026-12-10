/** Synthetic fixtures for the City Overall Trend Sparkline adaptation. All names and numbers are fictional. */
import { LARKHAVEN, MARROWDALE, YEARS } from '../city-shared/fixtures.mjs';

/** One table row per year for Larkhaven: each draws 2015 up to its own year. */
export const SPARK_ROWS = Object.freeze(YEARS.map((year) => Object.freeze({ city: 'Larkhaven', year, series: LARKHAVEN })));

const flat = Object.fromEntries(Object.keys(LARKHAVEN).map((d) => [d, YEARS.map((year) => ({ year, value: 50 }))]));

export const SPARK_STATES = Object.freeze({
  full: SPARK_ROWS[9],
  first: SPARK_ROWS[0],
  third: SPARK_ROWS[2],
  declining: Object.freeze({ city: 'Marrowdale', year: 2024, series: MARROWDALE }),
  /** Spaces and hyphens are removed from the gradient id, as in the source. */
  spacedName: Object.freeze({ city: 'Port Elm-Vale', year: 2022, series: LARKHAVEN }),
  /** No variation: SafeRange = 1, every point at the bottom band; low and peak are the first and last year. */
  flat: Object.freeze({ city: 'Larkhaven', year: 2024, series: flat }),
  noCity: Object.freeze({ city: null, year: 2024, series: LARKHAVEN }),
});
