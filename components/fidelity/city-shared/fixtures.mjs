/**
 * Synthetic data shared by the City Sustainability Scorecard adaptations.
 * Every city name and number is fictional (no values from the upstream dataset).
 */
export const YEARS = Object.freeze([2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024]);

const series = (values) => Object.freeze(values.map((value, i) => Object.freeze({ year: YEARS[i], value })));

/** Ten years of the five dimension measures for the fictional city "Larkhaven". */
export const LARKHAVEN = Object.freeze({
  livability: series([61.2, 59.8, 60.9, 62.4, 63.1, 60.2, 59.4, 60.8, 61.5, 62.7]),
  affordability: series([38.4, 37.9, 36.2, 35.8, 34.1, 36.7, 37.3, 35.2, 33.9, 34.6]),
  transit: series([71.4, 69.8, 70.2, 72.9, 73.5, 68.1, 66.4, 67.9, 68.6, 69.2]),
  emissions: series([46.8, 45.9, 44.2, 43.1, 42.7, 38.9, 41.6, 40.2, 39.4, 37.8]),
  greenSpace: series([34.2, 33.6, 35.1, 35.8, 36.4, 35.9, 37.2, 38.1, 38.8, 41.3]),
});

/** A second fictional city whose recent years fall away from their peaks. */
export const MARROWDALE = Object.freeze({
  livability: series([58.1, 59.4, 60.2, 61.9, 64.8, 63.2, 61.1, 59.7, 57.3, 56.4]),
  affordability: series([42.6, 41.9, 40.8, 39.2, 37.4, 36.1, 33.8, 31.2, 30.6, 29.9]),
  transit: series([66.2, 67.4, 69.9, 71.2, 70.4, 64.1, 62.8, 61.9, 61.2, 60.7]),
  emissions: series([39.2, 38.4, 37.1, 36.9, 38.8, 40.6, 42.9, 44.1, 45.7, 47.2]),
  greenSpace: series([31.4, 31.9, 30.8, 29.6, 28.7, 27.9, 27.4, 26.8, 26.1, 25.2]),
});
