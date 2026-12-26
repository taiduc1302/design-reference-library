/** Synthetic fixtures for the City Performance Radar adaptation. All names and numbers are fictional. */
import { LARKHAVEN, MARROWDALE } from '../city-shared/fixtures.mjs';

const latest = (city) => Object.fromEntries(Object.entries(city).map(([d, s]) => [d, s.at(-1).value]));

export const BASE_RADAR = Object.freeze({ city: 'Larkhaven', scores: latest(LARKHAVEN) });

export const RADAR_STATES = Object.freeze({
  marrowdale: Object.freeze({ city: 'Marrowdale', scores: latest(MARROWDALE) }),
  /** Every axis at 100: the data polygon meets the dashed outer pentagon. */
  full: Object.freeze({ city: 'Quillmere', scores: { livability: 100, affordability: 100, transit: 100, emissions: 100, greenSpace: 100 } }),
  /** Near the centre: labels and dots crowd the 25 % ring. */
  low: Object.freeze({ city: 'Ostbrook', scores: { livability: 4.6, affordability: 12.5, transit: 2.4, emissions: 8.5, greenSpace: 0 } }),
  /** Values above 100 are drawn outside the chart, as in the source (no clamping). */
  overflow: Object.freeze({ city: 'Ostbrook', scores: { livability: 112, affordability: 60, transit: 104, emissions: 48, greenSpace: 35 } }),
});
