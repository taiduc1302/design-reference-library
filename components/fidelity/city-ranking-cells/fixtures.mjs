/**
 * Synthetic fixtures for the City ranking cells. Every city name and number is
 * fictional. Values stand for [Selected Metric] (here: a livability-like score).
 */
import { LARKHAVEN, MARROWDALE, YEARS } from '../city-shared/fixtures.mjs';

const series = (values) => Object.freeze(values.map((value, i) => Object.freeze({ year: YEARS[i], value })));
const without = (rows, year) => Object.freeze(rows.filter((r) => r.year !== year));
const withValue = (rows, year, value) => Object.freeze(rows.map((r) => (r.year === year ? Object.freeze({ year, value }) : r)));

/** [Selected Metric] for eight fictional cities, 2015-2024 (ALL('City Lookup'[City])). */
export const RANKING_CITIES = Object.freeze({
  Larkhaven: LARKHAVEN.livability,
  Marrowdale: MARROWDALE.livability,
  'Port Elm-Vale': series([52.4, 53.1, 54.0, 55.2, 55.9, 54.1, 55.0, 56.3, 57.8, 59.6]),
  Quillmere: series([66.8, 67.2, 67.9, 68.4, 69.1, 66.3, 66.9, 67.7, 68.2, 68.9]),
  Sablecross: series([49.7, 49.2, 48.8, 48.1, 47.6, 45.9, 46.4, 46.0, 45.2, 44.1]),
  Tidewick: series([57.3, 57.9, 58.6, 59.0, 59.4, 57.8, 58.9, 60.1, 60.4, 60.5]),
  'Varrow Heights': series([63.5, 63.1, 62.8, 62.2, 61.7, 59.9, 60.3, 60.0, 59.1, 58.2]),
  Brindleford: series([54.6, 55.3, 56.1, 56.9, 57.4, 56.0, 57.2, 58.4, 59.9, 61.8]),
});

/** One table row per city (no year filter: MAX(Year) = 2024). */
export const RANKING_ROWS = Object.freeze(Object.keys(RANKING_CITIES).map((city) => Object.freeze({ city, cities: RANKING_CITIES })));

const tieCities = Object.freeze({ ...RANKING_CITIES, Tidewick: withValue(RANKING_CITIES.Tidewick, 2024, 61.8) });
const missingPrevCities = Object.freeze({ ...RANKING_CITIES, 'Port Elm-Vale': without(RANKING_CITIES['Port Elm-Vale'], 2023) });
const staleCities = Object.freeze({ ...RANKING_CITIES, Sablecross: without(RANKING_CITIES.Sablecross, 2024) });
const sparseCities = Object.freeze({ ...RANKING_CITIES, Tidewick: without(RANKING_CITIES.Tidewick, 2019) });
const flatCities = Object.freeze({ ...RANKING_CITIES, Larkhaven: series(YEARS.map(() => 60)) });
const zeroCities = Object.freeze({ ...RANKING_CITIES, Tidewick: withValue(withValue(RANKING_CITIES.Tidewick, 2023, 50.04), 2024, 50) });

export const RANKING_STATES = Object.freeze({
  /** Tidewick 2024 = Brindleford 2024: both tie for the third-largest gap → four blue cells (TOPN keeps ties). */
  tie: Object.freeze({ city: 'Tidewick', cities: tieCities }),
  /** Port Elm-Vale has no 2023 row: Change = 59.6 - BLANK = +59.6 → blue YoY (source behaviour, N3). */
  missingPrev: Object.freeze({ city: 'Port Elm-Vale', cities: missingPrevCities }),
  /** Sablecross has no 2024 row: its own MAX(Year) is 2023 … */
  stale: Object.freeze({ city: 'Sablecross', cities: staleCities }),
  /** … and for every other row its BLANK 2024 value (BLANK - benchmark) ranks as the lowest gap, pushing
   *  Port Elm-Vale (third-lowest among the cities with data) out of the red three (N4). */
  staleOther: Object.freeze({ city: 'Port Elm-Vale', cities: staleCities }),
  /** Year slicer on 2020: values for 2020; sparkline dot red (60.2 < 63.1 in 2019). */
  selected2020: Object.freeze({ city: 'Larkhaven', cities: RANKING_CITIES, selectedYear: 2020 }),
  /** Year slicer on 2018: dot blue (62.4 >= 60.9). */
  selected2018: Object.freeze({ city: 'Larkhaven', cities: RANKING_CITIES, selectedYear: 2018 }),
  /** Year slicer on 2015: no 2014 row, Diff = ValCurrent >= 0 → blue dot; YoY Change = value - BLANK. */
  selected2015: Object.freeze({ city: 'Quillmere', cities: RANKING_CITIES, selectedYear: 2015 }),
  /** No city in context: the sparkline measure returns BLANK(). */
  noCity: Object.freeze({ city: null, cities: RANKING_CITIES }),
  /** -0.04 prints "-0.0" (two-section FORMAT). */
  negativeZero: Object.freeze({ city: 'Tidewick', cities: zeroCities }),
  /** Flat series: SafeRange = 1, every point on y = 19. */
  flat: Object.freeze({ city: 'Larkhaven', cities: flatCities }),
  /** 2019 missing for Tidewick: BLANK - YMin puts that point far below the line (source behaviour, N5). */
  sparse: Object.freeze({ city: 'Tidewick', cities: sparseCities, selectedYear: 2021 }),
});
