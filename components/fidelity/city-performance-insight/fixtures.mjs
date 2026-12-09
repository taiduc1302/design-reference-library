/** Synthetic fixtures for the City Performance Insight adaptation. All names and numbers are fictional. */
import { BASE_RADAR, RADAR_STATES } from '../city-radar/fixtures.mjs';

/** Larkhaven 2024: developing (avg 49.1), variance 197.5 < 200 → well-balanced. */
export const BASE_INSIGHT = BASE_RADAR;

export const INSIGHT_STATES = Object.freeze({
  /** Strong average (>= 70), balanced. */
  strong: Object.freeze({ city: 'Quillmere', scores: { livability: 78.2, affordability: 71.4, transit: 82.6, emissions: 64.9, greenSpace: 73.3 } }),
  /** Moderate average, high variance → "Variance suggests focused intervention potential." */
  uneven: Object.freeze({ city: 'Ostbrook', scores: { livability: 88.1, affordability: 22.4, transit: 79.6, emissions: 31.2, greenSpace: 64.0 } }),
  marrowdale: RADAR_STATES.marrowdale,
  /** No city selected: the measure prints "No City". */
  noCity: Object.freeze({ city: null, scores: BASE_RADAR.scores }),
  /** Long city name wraps the headline. */
  longName: Object.freeze({ city: 'The Free Hanseatic City of Larkhaven-upon-Tyde', scores: RADAR_STATES.marrowdale.scores }),
});
