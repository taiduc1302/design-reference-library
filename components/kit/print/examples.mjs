/** Fictional documents of the Harbourline Ferry Network. */
export const EXAMPLE_ONE_PAGER = Object.freeze({
  kind: 'one-pager',
  title: 'North Quay berth renewal: decision needed by 12 March',
  lead: 'The berth can carry the larger ferries from June if the piling order is placed this month.',
  figures: [{ label: 'Cost', value: '4.2 M', note: 'fixed price, holds to 31 March' }, { label: 'Berth closed', value: '9 weeks', note: '1 April to 2 June' }, { label: 'Passengers moved', value: '3,100 a day', note: 'to Tidewater' }],
  columns: [
    { title: 'What we ask', body: ['Approve the piling order of **1.6 M** and the nine-week closure.', { list: ['Order placed by 12 March: open on 3 June', 'Order placed in April: open in September, after the summer season'] }] },
    { title: 'Why now', body: ['The fender piles are at 82 % of their allowed wear. From October the berth is limited to ferries under 600 t.', { table: { columns: ['Winter', { label: 'Closed days', align: 'right' }], rows: [['2024/25', 6], ['2025/26', 14], ['2026/27', 23]] } }] },
    { title: 'What can go wrong', body: [{ list: ['Steel is late: 2 weeks of slack are in the plan', 'Storm days: 5 are counted in', 'Tidewater overflows at 08:00: two more sailings'] }] },
  ],
  footer: 'Fictional example. Prepared by the Harbourline works office.',
});

export const EXAMPLE_LETTER = Object.freeze({
  kind: 'letter',
  from: { name: 'Harbourline Ferry Network', lines: ['Works Office', '1 Pier Road', 'Harbourline'] },
  to: { name: 'Residents of Quay Street', lines: ['Quay Street 1 to 48', 'Harbourline'] },
  date: '1 March 2027',
  subject: 'Work at North Quay from 1 April to 2 June',
  greeting: 'Dear neighbours,',
  body: [
    'From 1 April we renew the berth at North Quay. The ferries leave from **Tidewater** until 2 June.',
    'You will hear the work on weekdays between 8:00 and 17:00. The loudest part is the piling:',
    { table: { columns: ['Work', 'Dates', 'What you notice'], rows: [['Dredging', '1 to 12 April', 'Pumps, day only'], ['Piling', '13 April to 5 May', 'Hammering, 9:00 to 16:00'], ['Concrete and ramp', '6 May to 2 June', 'Trucks on Quay Street']] } },
    'There is no work at night, on weekends or on holidays. Quay Street stays open to residents.',
  ],
  closing: 'Yours sincerely,',
  signature: { name: 'Works Office', role: 'North Quay renewal' },
  enclosures: ['Map of the detour', 'Timetable for Tidewater'],
});

const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const QUAYS = ['North Quay', 'Tidewater', 'Old Harbour', 'Café Pier', 'Lighthouse'];
export const EXAMPLE_REPORT = Object.freeze({
  kind: 'report',
  title: 'Winter season 2026/27',
  subtitle: 'How the five quays ran from November to February',
  meta: ['Harbourline Ferry Network (fictional)', '15 March 2027', 'Version 1'],
  summary: ['**94.2 %** of departures left within five minutes of the timetable, 1.8 points more than the winter before. North Quay is the exception: its berth was closed on 23 days.', { list: ['Renew the berth at North Quay before the next winter', 'Keep the extra 08:00 sailing from Tidewater'] }],
  contents: true,
  numbered: true,
  sections: [
    { title: 'Departures on time', body: ['A departure counts as on time when the ramp is up within five minutes of the timetable. Counts are taken at the gate.', { table: { caption: 'Departures by quay, November to February', columns: ['Quay', { label: 'Departures', align: 'right' }, { label: 'On time', align: 'right' }, { label: 'Change', align: 'right' }], rows: [['North Quay', '2,410', '88.1 %', '−3.0'], ['Tidewater', '3,115', '95.9 %', '+2.4'], ['Old Harbour', '1,870', '96.3 %', '+2.9'], ['Café Pier', '1,204', '95.0 %', '+1.1'], ['Lighthouse', '960', '97.4 %', '+4.2']], total: ['All quays', '9,559', '94.2 %', '+1.8'] } }, { note: 'The change is in percentage points against the winter 2025/26.' }] },
    { title: 'North Quay', body: ['The berth was closed on 23 days, always for the same reason: with wind from the east over 14 m/s the worn fender piles no longer hold a ferry over 600 t.', { heading: 'What it cost' }, 'On closed days the ferries left from Tidewater. The walk between the quays takes twelve minutes, and one passenger in nine missed the connection.', { quote: 'I stopped planning on the 08:10. I take the bus on windy days.', by: 'Passenger survey, January 2027' }, { heading: 'What we propose' }, { steps: ['Order the piles in March', 'Close the berth from 1 April to 2 June', 'Open with a load test for ferries up to 900 t'] }] },
    { title: 'Closed days one by one', newPage: true, body: ['Every closure of the season, with the wind at the time.', { table: { caption: 'Closures', columns: ['No.', 'Date', 'Quay', { label: 'Wind, m/s', align: 'right' }, { label: 'Hours', align: 'right' }], rows: Array.from({ length: 58 }, (_, i) => [String(i + 1), DAY.format(Date.UTC(2026, 10, 1 + i * 2)), (i * 23) % 58 < 23 ? QUAYS[0] : QUAYS[1 + (i % 4)], (14 + ((i * 7) % 60) / 10).toFixed(1), String(2 + ((i * 5) % 11))]) } }] },
  ],
});
