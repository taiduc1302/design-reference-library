/** Fictional deck of the Harbourline Ferry Network. The figure is a hand-made SVG in the text colour. */
const bars = [['2023/24', 8.8], ['2024/25', 8.1], ['2025/26', 7.6], ['2026/27', 5.8]];
const chart = `<svg viewBox="0 0 960 380" role="img" aria-label="Late departures by winter: 8.8, 8.1, 7.6 and 5.8 per cent.">${bars.map(([label, v], i) => { const h = v * 29; return `<rect x="${60 + i * 225}" y="${316 - h}" width="150" height="${h}" fill="${i === 3 ? 'var(--kk-accent)' : 'var(--kk-quiet)'}"/><text x="${135 + i * 225}" y="${302 - h}" text-anchor="middle" font-size="28" font-weight="650" fill="currentColor">${v} %</text><text x="${135 + i * 225}" y="354" text-anchor="middle" font-size="22" fill="var(--kk-muted)">${label}</text>`; }).join('')}<line x1="30" x2="930" y1="316" y2="316" stroke="currentColor" stroke-width="2"/></svg>`;

export const EXAMPLE_DECK = Object.freeze({
  title: 'North Quay berth renewal',
  slides: [
    { layout: 'title', title: 'North Quay needs a new berth before next winter', subtitle: 'Decision paper for the board', meta: 'Harbourline Ferry Network (fictional) · 12 March 2027', notes: 'Say the decision first: the piling order, today.' },
    { layout: 'figure', id: 'on-time', title: 'Fewer departures are late every winter', figure: { html: chart }, source: 'gate counts, November to February; late is more than five minutes', notes: 'Late means more than five minutes. Say so.' },
    { layout: 'number', id: 'closed', title: 'North Quay is the exception', value: '23 days', label: 'closed last winter, 14 the year before', text: 'With east wind over 14 m/s the worn fender piles no longer hold a ferry over 600 t.' },
    { layout: 'compare', id: 'choice', title: 'Ordering in March saves the summer season', left: { title: 'Order in March', points: ['Closed from 1 April to 2 June', '9 weeks, before the season', 'Price of 4.2 M holds'] }, right: { title: 'Order in April', points: ['Closed until September', 'The season runs over Tidewater', 'New price, not known yet'] } },
    { layout: 'steps', id: 'plan', title: 'Nine weeks from closing to load test', steps: [{ title: 'Dredging', text: '1 to 12 April' }, { title: 'Piling', text: '13 April to 5 May, 24 piles' }, { title: 'Cap and ramp', text: '6 to 28 May' }, { title: 'Load test', text: '31 May to 2 June, 900 t' }] },
    { layout: 'table', id: 'risks', title: 'Three risks are priced in', table: { columns: ['Risk', 'What we do', { label: 'Slack', align: 'right' }], rows: [['Steel arrives late', 'Second mill has confirmed', '10 days'], ['Storm days', 'Counted from ten winters', '5 days'], ['Tidewater is full at 08:00', 'Two more sailings', '—']] } },
    { layout: 'points', id: 'ask', title: 'We ask the board for two decisions today', points: ['Approve the piling order of **1.6 M**', 'Approve the closure from 1 April to 2 June'], notes: 'Stop here and wait for the vote.' },
    { layout: 'statement', id: 'end', title: 'I stopped planning on the 08:10. I take the bus on windy days.', by: 'Passenger survey, January 2027' },
  ],
});
