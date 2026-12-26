/** Synthetic fixtures for the City Peak Card adaptation. All names and numbers are fictional. */
import { LARKHAVEN, MARROWDALE } from '../city-shared/fixtures.mjs';

const ORDER = ['livability', 'affordability', 'transit', 'emissions', 'greenSpace'];

/** The five cards for one city, in report order (left to right). */
export const BASE_PEAK_CARDS = Object.freeze(ORDER.map((dimension) => Object.freeze({ dimension, city: 'Larkhaven', series: LARKHAVEN[dimension] })));

export const PEAK_CARD_STATES = Object.freeze({
  /** Every card below its historical best (IsImproving false, second action and status). */
  declining: Object.freeze(ORDER.map((dimension) => Object.freeze({ dimension, city: 'Marrowdale', series: MARROWDALE[dimension] }))),
  /** Two years tie for the peak and two for the low: the latest year wins (MAXX over TOPN ties). */
  ties: Object.freeze([{
    dimension: 'livability', city: 'Larkhaven',
    series: [{ year: 2016, value: 60 }, { year: 2017, value: 64 }, { year: 2019, value: 64 }, { year: 2021, value: 60 }, { year: 2024, value: 63 }],
  }]),
  /** Large values and a three-digit peak: the widest strings the measure can print. */
  wideValues: Object.freeze([{
    dimension: 'greenSpace', city: 'Larkhaven',
    series: [{ year: 2015, value: 8.04 }, { year: 2020, value: 99.96 }, { year: 2024, value: 100 }],
  }, {
    dimension: 'emissions', city: 'Larkhaven',
    series: [{ year: 2015, value: 118.25 }, { year: 2024, value: 9.75 }],
  }]),
  /** No 2024 row: the source compares BLANK (0) with the peak. */
  missingCurrentYear: Object.freeze([{ dimension: 'transit', city: 'Larkhaven', series: LARKHAVEN.transit.slice(0, 8) }]),
  /** No city selected: the measure returns BLANK() and the card renders nothing. */
  noCity: Object.freeze([{ dimension: 'livability', city: null, series: LARKHAVEN.livability }]),
});
