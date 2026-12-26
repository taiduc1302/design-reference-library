/**
 * "Harbourline Ferry Network" — one consistent FICTIONAL dataset used to prove that every kit chart draws
 * data from another domain (see examples/gallery.html). The operator, routes, vessels and every number are
 * invented for this repository; nothing here describes a real company.
 */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ROUTES = ['Harbour Loop', 'North Quay', 'Lighthouse Line', 'Island Hopper', 'Estuary Shuttle', 'Airport Link'];
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const RIDERSHIP = [182, 176, 201, 224, 263, 301, 338, 342, 287, 241, 198, 189]; // thousand trips, 2025
const PLAN = [180, 180, 200, 220, 255, 290, 320, 325, 280, 240, 205, 195];
const PUNCTUALITY = [91.2, 89.8, 92.4, 93.1, 94.0, 90.6, 88.9, 89.4, 92.8, 93.6, 91.9, 90.3]; // % on-time departures, Harbour Loop
const PUNCTUALITY_NET = [90.1, 89.2, 91.0, 91.8, 92.2, 90.0, 88.1, 88.7, 91.2, 92.0, 90.8, 89.6];
const R2023 = [151, 149, 170, 192, 228, 262, 297, 301, 251, 208, 171, 163];
const R2024 = [166, 161, 186, 209, 246, 283, 318, 322, 270, 226, 185, 177];

/** Trips per day of 2025, thousand: the month's figure spread by weekday (weekends busier), four days of a storm closure without a count. */
const WEEKDAY_WEIGHT = [1.28, 0.9, 0.86, 0.88, 0.93, 1.02, 1.13]; // Sunday first
const DAILY = MONTHS.flatMap((_, m) => {
  const days = new Date(Date.UTC(2025, m + 1, 0)).getUTCDate();
  return Array.from({ length: days }, (_q, d) => {
    const t = new Date(Date.UTC(2025, m, d + 1));
    const closed = m === 10 && d >= 17 && d <= 20;
    return [t.toISOString().slice(0, 10), closed ? null : Math.round((RIDERSHIP[m] / days) * WEEKDAY_WEIGHT[t.getUTCDay()] * (1 + 0.06 * Math.sin(d * 1.7 + m)) * 100) / 100];
  });
});

export const FERRY = Object.freeze({
  name: 'Harbourline Ferry Network',
  months: MONTHS, routes: ROUTES, weekdays: WEEKDAYS,

  /** Monthly ridership against plan, thousand trips. */
  ridership: { categories: MONTHS, series: [{ name: 'Ridership', role: 'primary', values: RIDERSHIP }, { name: 'Plan', role: 'benchmark', values: PLAN }] },
  /** On-time departures, %, one route against the network. */
  punctuality: { categories: MONTHS, series: [{ name: 'Harbour Loop', role: 'primary', values: PUNCTUALITY }, { name: 'Network average', role: 'benchmark', values: PUNCTUALITY_NET }] },
  /** The same measure by year: a numeric (continuous) category axis. */
  punctualityByYear: { categories: [2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025], series: [
    { name: 'Harbour Loop', role: 'primary', values: [86.4, 87.1, 88.9, 89.6, 84.2, 86.8, 89.9, 90.7, 91.3, 91.5] },
    { name: 'Network average', role: 'benchmark', values: [85.9, 86.2, 87.5, 88.1, 83.9, 85.7, 88.2, 89.1, 89.8, 90.3] }] },
  /** Fleet availability, % of scheduled days in service, by vessel (sorted). */
  availability: { categories: ['MV Tern', 'MV Kittiwake', 'MV Petrel', 'MV Gannet', 'MV Fulmar', 'MV Shearwater', 'MV Sandpiper', 'MV Osprey'],
    series: [{ name: 'Availability', values: [97.4, 95.1, 93.8, 92.6, 90.2, 88.7, 85.3, 79.9] }], target: 92 },
  /** Emissions per crossing, kg CO2e, as the gap to the fleet target of 400 (negative = better than target). */
  emissionsGap: { categories: ROUTES, series: [{ name: 'Gap to target', values: [12, -12, 55, 130, -104, -39] }], selected: 'Harbour Loop' },
  emissions: { categories: ROUTES, series: [{ name: 'kg CO2e per crossing', values: [412, 388, 455, 530, 296, 361] }] },
  /** Tickets sold in 2025 by route and sales channel, thousand: two parts of a whole per route. */
  ticketChannels: { categories: ROUTES, series: [{ name: 'Online', values: [412, 198, 96, 61, 88, 143] }, { name: 'Counter', values: [221, 205, 187, 142, 71, 39] }] },
  /** The same with the tickets sold on board: three parts of a whole per route. */
  ticketSales: { categories: ROUTES, series: [{ name: 'Online', values: [412, 198, 96, 61, 88, 143] }, { name: 'Counter', values: [221, 205, 187, 142, 71, 39] }, { name: 'On board', values: [38, 44, 29, 57, 12, 9] }] },
  /** Change in ridership against 2024 by cause, thousand trips: parts of both signs per route. */
  changeByCause: { categories: ROUTES, series: [{ name: 'New sailings', values: [24, 11, 0, 16, 5, 30] }, { name: 'Fares', values: [-9, -6, -4, -3, -2, 4] }, { name: 'Weather closures', values: [-3, -8, -14, -11, -1, 0] }] },
  /** Trips per day in 2025, thousand. */
  daily: { categories: DAILY.map(([date]) => date), series: [{ name: 'Trips, thousand', values: DAILY.map(([, v]) => v) }] },
  /** Load factor against emissions per crossing, one point per vessel and season. */
  loadAgainstEmissions: { series: [
    { name: 'City routes', points: [{ label: 'Harbour Loop', x: 71, y: 412 }, { label: 'North Quay', x: 58, y: 388 }, { label: 'Airport Link', x: 76, y: 361 }] },
    { name: 'Island routes', points: [{ label: 'Lighthouse Line', x: 57, y: 455 }, { label: 'Island Hopper', x: 54, y: 530 }, { label: 'Estuary Shuttle', x: 56, y: 296 }] },
    { name: 'Charters', points: [{ label: 'Sunset cruise', x: 83, y: 474 }, { label: 'School trips', x: 92, y: 333 }, { label: 'Night service', x: 31, y: null }] }] },
  /** Share of 2025 trips by route, %. */
  routeShare: { categories: ROUTES, series: [{ name: 'Share of trips', values: [34, 22, 16, 12, 9, 7] }] },
  /** Revenue bridge 2024 → 2025, million. */
  revenueBridge: { steps: [
    { name: '2024 revenue', value: 48.2, type: 'total' }, { name: 'Fares', value: 6.4 }, { name: 'Freight', value: 2.1 }, { name: 'Charters', value: 0.9 },
    { name: 'Fuel surcharge refund', value: -3.8 }, { name: 'Concessions', value: -2.2 }, { name: 'Cancelled sailings', value: -1.5 }, { name: '2025 revenue', value: 50.1, type: 'total' }] },
  /** Load factor, % of seats taken, route × weekday. */
  loadMatrix: { rows: ROUTES, columns: WEEKDAYS, values: [
    [71, 69, 72, 74, 83, 91, 88], [58, 55, 57, 60, 66, 62, 49], [41, 39, 40, 44, 58, 87, 92],
    [33, 31, 35, 36, 52, 95, 97], [64, 66, 65, 67, 61, 38, 29], [77, 74, 76, 79, 85, 59, 63]] },
  /** Service quality scores of one route, 0–100 (seven dimensions). */
  quality: { categories: ['Punctuality', 'Fleet availability', 'Load factor', 'Passenger satisfaction', 'Accessibility', 'Emissions score', 'Safety'],
    series: [{ name: 'Harbour Loop', values: [91, 88, 64, 82, 76, 58, 97] }] },
  /** Weekly ridership of the last 26 weeks, thousand trips. */
  weekly: { categories: Array.from({ length: 26 }, (_, i) => `W${i + 1}`), series: [{ name: 'Weekly ridership', values: [41, 43, 42, 46, 49, 52, 51, 55, 58, 62, 66, 69, 73, 78, 80, 79, 77, 81, 76, 70, 66, 61, 57, 52, 49, 47] }] },
  /** Monthly table: ridership, punctuality and their month-on-month changes. */
  monthly: MONTHS.map((month, i) => ({ month, ridership: RIDERSHIP[i], punctuality: PUNCTUALITY[i] })),

  // ---------------------------------------------------------------- stress cases
  stress: {
    empty: { categories: [], series: [] },
    allMissing: { categories: MONTHS.slice(0, 4), series: [{ name: 'Ridership', values: [null, null, null, null] }] },
    single: { categories: ['Jan'], series: [{ name: 'Ridership', role: 'primary', values: [182] }, { name: 'Plan', role: 'benchmark', values: [180] }] },
    /** Ridership minus plan: positive and negative values. */
    negative: { categories: MONTHS, series: [{ name: 'Ridership vs plan', role: 'primary', values: RIDERSHIP.map((v, i) => v - PLAN[i]) }, { name: 'On plan', role: 'benchmark', values: MONTHS.map(() => 0) }] },
    /** Passenger-kilometres per month: values in the hundreds of millions. */
    large: { categories: MONTHS, series: [{ name: 'Passenger-km', role: 'primary', values: RIDERSHIP.map((v) => v * 1000 * 6412) }, { name: 'Plan', role: 'benchmark', values: PLAN.map((v) => v * 1000 * 6412) }] },
    /** Long category and series names. */
    longLabels: { categories: ['Harbour Loop via Old Customs Wharf and Breakwater Pier (seasonal timetable)', 'North Quay – Fish Market – Shipwrights’ Dock express', 'Lighthouse Line (weekends and public holidays only)', 'Island Hopper: Gull Rock, Seal Skerry and Tern Island'],
      series: [{ name: 'On-time departures of the scheduled sailings, per cent', role: 'primary', values: [91.5, 88.2, 84.7, 79.3] }, { name: 'Network average of all year-round routes', role: 'benchmark', values: [90.3, 90.3, 90.3, 90.3] }] },
    /** 36 months, a gap in the data (strike in March 2024), three years of seasonality. */
    manyPoints: { categories: [2023, 2024, 2025].flatMap((y) => MONTHS.map((m) => `${m} ${String(y).slice(2)}`)),
      series: [{ name: 'Ridership', role: 'primary', values: [...R2023, ...R2024.map((v, i) => (i === 2 ? null : v)), ...RIDERSHIP] }] },
    /** Four routes and two benchmarks: the series limit of the line chart. */
    manySeries: { categories: MONTHS, series: [
      { name: 'Harbour Loop', role: 'primary', values: PUNCTUALITY },
      { name: 'North Quay', role: 'series', values: [88.4, 87.9, 90.1, 91.0, 91.7, 89.2, 86.5, 87.1, 90.3, 91.1, 89.9, 88.0] },
      { name: 'Lighthouse Line', role: 'series', values: [84.1, 83.0, 85.6, 87.2, 88.9, 85.0, 81.7, 82.6, 86.8, 88.0, 85.9, 83.7] },
      { name: 'Island Hopper', role: 'series', values: [79.8, 77.5, 81.2, 83.9, 86.1, 80.3, 76.2, 77.4, 82.5, 84.4, 81.0, 78.6] },
      { name: 'Network average', role: 'benchmark', values: PUNCTUALITY_NET },
      { name: 'Contract target', role: 'benchmark', values: MONTHS.map(() => 90) }] },
  },
});
