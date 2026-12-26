/** Synthetic fixtures for the City Dimension Card adaptation. All names and numbers are fictional. */
import { LARKHAVEN, MARROWDALE } from '../city-shared/fixtures.mjs';

const ORDER = ['overall', 'livability', 'affordability', 'transit', 'emissions', 'greenSpace'];

/** The six cards for Larkhaven with 2024 selected, in report order (baseline first). */
export const BASE_CARDS = Object.freeze(ORDER.map((dimension) => Object.freeze({ dimension, city: 'Larkhaven', year: 2024, series: LARKHAVEN })));

export const CARD_STATES = Object.freeze({
  /** Marrowdale 2024: falling scores, rising emissions → red dots except affordability (falling is blue there). */
  declining: Object.freeze(ORDER.map((dimension) => Object.freeze({ dimension, city: 'Marrowdale', year: 2024, series: MARROWDALE }))),
  /** 2020 selected: the dot sits mid-line. */
  midYear: Object.freeze(ORDER.slice(1, 3).map((dimension) => Object.freeze({ dimension, city: 'Larkhaven', year: 2020, series: LARKHAVEN }))),
  /** No year selected: no dot; the value is the mean over all years. */
  noYear: Object.freeze([Object.freeze({ dimension: 'transit', city: 'Larkhaven', year: null, series: LARKHAVEN })]),
  /** 2015: no previous year (BLANK = 0), so the change equals the value. */
  firstYear: Object.freeze([Object.freeze({ dimension: 'emissions', city: 'Larkhaven', year: 2015, series: LARKHAVEN })]),
  /** A spaced, hyphenated city name in the gradient id. */
  spacedName: Object.freeze([Object.freeze({ dimension: 'greenSpace', city: 'Port Elm-Vale', year: 2023, series: LARKHAVEN })]),
});
