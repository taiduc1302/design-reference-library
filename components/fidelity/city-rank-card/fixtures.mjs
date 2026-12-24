/** Synthetic fixtures for the City Rank Card adaptation. All names and numbers are fictional. */
import { COMPLETE_STATES } from '../city-notifications-panel/fixtures.mjs';

const ORDER = ['livability', 'affordability', 'transit', 'emissions', 'greenSpace'];
const { cities } = COMPLETE_STATES.base;

/** Larkhaven's five rank cards for 2024 among four fictional cities. */
export const BASE_RANK_CARDS = Object.freeze(ORDER.map((dimension) => Object.freeze({ dimension, city: 'Larkhaven', year: 2024, cities })));

export const RANK_STATES = Object.freeze({
  /** Marrowdale: slipping in most dimensions. */
  marrowdale: Object.freeze(ORDER.map((dimension) => Object.freeze({ dimension, city: 'Marrowdale', year: 2024, cities }))),
  /** No previous-year values: "N/A" in both rows, no percentage. */
  noPrevious: Object.freeze([Object.freeze({ dimension: 'transit', city: 'Larkhaven', year: 2015, cities: cities.map(({ name, current }) => ({ name, current })) })]),
  /** Tied values share a rank (RANKX DENSE). */
  tie: Object.freeze([Object.freeze({ dimension: 'livability', city: 'Ostbrook', year: 2024, cities: [...cities, { name: 'Wendmoor', current: { livability: 67.0 }, previous: { livability: 61 } }] })]),
  /** A two-digit rank among twelve cities. */
  manyCities: Object.freeze([Object.freeze({ dimension: 'emissions', city: 'Larkhaven', year: 2024, cities: [...cities, ...Array.from({ length: 8 }, (_, i) => ({ name: `Halt ${i + 1}`, current: { emissions: 20 + i }, previous: { emissions: 50 + i } }))] })]),
});
