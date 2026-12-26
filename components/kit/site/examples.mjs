/** Made-up public page of the fictional Harbourline Ferry Network. The pictures are drawn here. */
const svg = (w, h, body) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>`)}`;
const hills = (w, y, tops, fill) => `<path fill="${fill}" d="M0 ${y}${tops.map(([x, t]) => `Q${x - w / tops.length / 2} ${t} ${x} ${(t + y) / 2}`).join('')}L${w} ${y}Z"/>`;
const glints = (w, from, to, fill, seed) => { let s = seed; const r = () => { s = (s * 48271) % 2147483647; return s / 2147483647; }; let d = ''; for (let i = 0; i < 46; i += 1) { const t = r() ** 0.7; const x = Math.round(r() * w); const y = Math.round(from + t * (to - from)); const l = Math.round(14 + t * 90 * r()); d += `M${x} ${y}h${l}`; } return `<path d="${d}" stroke="${fill}" stroke-width="3" stroke-linecap="round" opacity=".5"/>`; };
const ferry = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})"><path fill="#16294A" d="M0 60h420l-34 58H44z"/><path fill="#D64B3C" d="M31 100h365l-10 18H44z"/><path fill="#F7F4EC" d="M48 60V26h300l22 34z"/><path fill="#F7F4EC" d="M110 26V-4h170l18 30z"/><path fill="#F7F4EC" d="M186-4v-22h66l10 22z"/><path fill="#1D4ED8" d="M140-4v-34h26v34z"/><path fill="#16294A" d="M140-38h26v9h-26zM194-20h48l5 10h-53z"/><g fill="#34527F">${Array.from({ length: 9 }, (_, i) => `<rect x="${68 + i * 30}" y="36" width="18" height="12" rx="2"/>`).join('')}${Array.from({ length: 5 }, (_, i) => `<rect x="${124 + i * 31}" y="6" width="19" height="11" rx="2"/>`).join('')}</g></g>`;
const quay = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})"><path fill="#41506A" d="M0 0h260v20H0z"/><path fill="#2C3A52" d="M22 20h14v90H22zM112 20h14v90h-14zM206 20h14v90h-14z"/><path fill="#F7F4EC" d="M40-64h120V0H40z"/><path fill="#D64B3C" d="M30-64l70-34 70 34z"/><path fill="#34527F" d="M56-44h22v18H56zM122-44h22v18h-22zM88-44h24V0H88z"/><path fill="#2C3A52" d="M220-118h6V0h-6z"/><circle cx="223" cy="-122" r="9" fill="#FFD98A"/></g>`;
const SEA = svg(1600, 760, `<path fill="#CFE0F1" d="M0 0h1600v760H0z"/><circle cx="1210" cy="190" r="74" fill="#FFF3D6"/>${hills(1600, 430, [[260, 250], [560, 330], [900, 230], [1250, 340], [1600, 260]], '#9DB8D6')}${hills(1600, 430, [[380, 360], [800, 390], [1200, 330], [1600, 380]], '#7D9DC4')}<path fill="#3E6CA8" d="M0 430h1600v330H0z"/><path fill="#335C93" d="M0 560h1600v200H0z"/>${glints(1600, 450, 750, '#CFE0F1', 11)}${ferry(700, 470, 1.25)}${quay(60, 560, 1.35)}`);
const TICKET = svg(960, 640, `<path fill="#E4ECF5" d="M0 0h960v640H0z"/><path fill="#3E6CA8" d="M0 470h960v170H0z"/>${glints(960, 490, 630, '#E4ECF5', 5)}<rect x="330" y="70" width="300" height="520" rx="34" fill="#16294A"/><rect x="348" y="96" width="264" height="468" rx="18" fill="#FFFFFF"/><path fill="#1D4ED8" d="M348 114a18 18 0 0 1 18-18h228a18 18 0 0 1 18 18v74H348z"/><path fill="#FFFFFF" d="M372 128h110v14H372zM372 154h168v10H372z"/><path fill="#1B2430" d="${[0, 1, 2, 3, 4, 5, 6].map((r) => [0, 1, 2, 3, 4, 5, 6].filter((c) => (r * 5 + c * 3 + r * c) % 4 < 2 || (r < 2 && c < 2) || (r < 2 && c > 4) || (r > 4 && c < 2)).map((c) => `M${396 + c * 24} ${226 + r * 24}h24v24h-24z`).join('')).join('')}"/><path fill="#A8B2C0" d="M396 424h168v12H396zM396 450h110v12H396z"/><rect x="396" y="492" width="168" height="44" rx="8" fill="#1D4ED8"/>`);
const STORM = svg(960, 640, `<path fill="#B7C4D4" d="M0 0h960v640H0z"/><path fill="#94A5BA" d="M0 0h960v150q-160 70-300 20t-330 26T0 170z"/><g stroke="#6F8299" stroke-width="4" stroke-linecap="round"><path d="M160 230l-26 60M300 210l-26 60M450 240l-26 60M620 215l-26 60M770 245l-26 60M880 210l-26 60"/></g><path fill="#4A6488" d="M0 400q80-46 160 0t160 0 160 0 160 0 160 0 160 0v240H0z"/><path fill="#365073" d="M0 480q80-40 160 0t160 0 160 0 160 0 160 0 160 0v160H0z"/>${quay(330, 420, 1.3)}<g transform="translate(590 120)"><path fill="#2C3A52" d="M0 0h8v300H0z"/><path fill="#D64B3C" d="M8 6l110 16-8 20 14 24L8 62z"/></g>`);

export const EXAMPLE_FERRY = Object.freeze({
  name: 'Harbourline', home: '#content', title: 'Harbourline: ferries between five quays', description: 'Two ferry lines between five quays, every day of the year. Timetable, tickets and what happens in bad weather.',
  nav: [{ label: 'Lines', href: '#lines' }, { label: 'Weather', href: '#weather' }, { label: 'Tickets', href: '#tickets' }, { label: 'Questions', href: '#questions' }],
  hero: { title: 'Across the bay in 25 minutes', text: 'Two lines, five quays, every day of the year. Bring a bicycle, a dog or a kayak.', actions: [{ label: 'See the lines', href: '#lines' }, { label: 'What happens in a storm', href: '#weather' }], picture: { src: SEA, alt: 'A white ferry in front of hills, on the left a quay with a small house.', width: 1600, height: 760 }, wide: true },
  sections: [
    { type: 'figures', title: 'Last winter, in numbers', text: 'October 2026 to March 2027, all quays.', items: [{ value: '94.0 %', label: 'left on time', note: 'within five minutes of the timetable' }, { value: '33', label: 'closed quay days', note: '23 of them at North Quay, always with wind from the east' }, { value: '412,000', label: 'passengers', note: '6 % more than the winter before' }] },
    { type: 'compare', id: 'lines', tone: 'tint', title: 'Two lines', columns: ['Line 1', 'Line 2'], rows: [['From and to', 'North Quay to Lighthouse', 'Tidewater to Café Pier'], ['Trip', '25 minutes', '35 minutes'], ['First and last boat', '6:10 and 23:40', '6:30 and 22:30'], ['Bicycles', true, true], ['Cars', false, 'up to 12, book ahead'], ['Step-free', true, true]] },
    { type: 'rows', title: 'Before you travel', items: [
      { title: 'The ticket is a code', text: 'Buy it on the way or at the quay. It is valid for two hours on both lines, and **children under 12 travel free**.', picture: { src: TICKET, alt: 'A telephone with a ticket code on it.', width: 960, height: 640 }, link: { label: 'Prices and passes', href: '#tickets' } },
      { title: 'When the wind is too strong', text: 'We close a quay, never the whole network. You see it on the boards and in the timetable at least 40 minutes before the boat would leave.', picture: { src: STORM, alt: 'A quay in rain and high waves, a red flag stands straight in the wind.', width: 960, height: 640 }, link: { label: 'How we decide', href: '#weather' } },
    ] },
    { type: 'steps', id: 'weather', tone: 'tint', title: 'How a quay is closed', items: [{ title: 'The wind is measured', text: 'At every quay, once a minute.' }, { title: 'The master decides', text: 'Above 17 m/s from the side no boat berths.' }, { title: 'You are told', text: 'On the boards, in the timetable and by message.' }, { title: 'A bus takes over', text: 'From the closed quay to the next open one.' }] },
    { type: 'list', id: 'tickets', title: 'Tickets', items: [{ title: 'One trip, 4.20', text: 'Two hours, both lines.' }, { title: 'A day, 9.50', text: 'Until the last boat.' }, { title: 'A month, 88', text: 'With one bicycle.' }] },
    { type: 'quote', tone: 'strong', quote: 'I have missed one boat in eleven years, and that one was my fault.', by: 'Teacher in Lighthouse, on Line 1 every school day' },
    { type: 'questions', id: 'questions', title: 'Questions', items: [{ question: 'Can I take my dog?', answer: 'Yes, on a lead, on the open deck and in the rear cabin.' }, { question: 'What if my boat does not run?', answer: ['Your ticket is valid until the end of the next day.', 'You need not ask for it: the code stays valid by itself.'] }, { question: 'Is there room for a wheelchair?', answer: 'On every boat. All five quays have a ramp; at very low water it is steep, and the crew helps.' }] },
    { type: 'call', tone: 'tint', title: 'The next boat leaves soon', text: 'Every 30 minutes until eight in the evening, every 40 minutes after that.', actions: [{ label: 'See the lines', href: '#lines' }] },
  ],
  footer: { text: 'Harbourline is made up, and so are all its numbers.', links: [{ label: 'Lines', href: '#lines' }, { label: 'Tickets', href: '#tickets' }] },
});

/** An article with a list of contents, a table, code and notes. The figures belong to the same made-up ferries. */
export const EXAMPLE_ARTICLE = Object.freeze({
  name: 'Harbourline', home: '#content', title: 'When is a boat late?', description: 'How the ferry network counts a late departure, why five minutes, and the few lines that do it.',
  hero: { title: 'When is a boat late?', text: 'Everybody means something else by it. This is the rule we count by, why it says five minutes, and what it leaves out.', meta: 'Harbourline, timetable team, 9 April 2027' },
  sections: [
    { type: 'contents' },
    { type: 'text', title: 'The rule', body: [
      'A departure is late when the boat leaves **more than five minutes** after the time in the timetable. The moment is taken when the ramp goes up, not when the lines are let go.[^1]',
      'A departure from a closed quay is not late. It is cancelled, and we count it on its own.',
      { table: { caption: 'The same winter by three rules', columns: ['A boat is late after', { label: 'Late', align: 'right' }, { label: 'Share', align: 'right' }], rows: [['1 minute', '3,460', '23.7 %'], ['5 minutes', '870', '6.0 %'], ['10 minutes', '233', '1.6 %']] } },
      'The limit decides the headline. That is why it stands beside every figure we publish.',
    ] },
    { type: 'text', title: 'Why five minutes', body: [
      'Passengers told us. We asked 412 of them at the ramp whether their boat had been late, and compared the answer with the clock.[^2]',
      { list: ['Up to three minutes nobody noticed.', 'At five minutes half of them did.', 'At eight minutes everybody did, and most had looked at the time.'] },
      { note: 'The bus at Café Pier waits four minutes. Whoever changes there feels a late boat earlier than the rule does.' },
    ] },
    { type: 'text', title: 'The count in seven lines', body: [
      'The gate writes one line for each departure. This is all that happens to it:',
      { code: "const LATE = 5 * 60;                       // seconds\n\nexport function share(departures) {\n  const ran = departures.filter((d) => !d.cancelled);\n  const late = ran.filter((d) => d.left - d.planned > LATE);\n  return late.length / ran.length;\n}" },
      { heading: 'What it leaves out' },
      { steps: ['A boat that leaves early. It happens in fog, twice last winter.', 'A boat that leaves in time and arrives late. The trip is 25 minutes, and wind can add six.'] },
      { quote: 'Count what the passenger feels, then write down how you counted.', by: 'From the rules of the timetable team' },
    ] },
    { type: 'notes', items: ['Until 2024 the moment was taken when the lines were let go, about forty seconds later.', 'Ramp survey, 4 to 8 October 2026, five quays. The answers and the clock are in the [open data](https://example.com/data) of the network.'] },
  ],
  footer: { text: 'Harbourline is made up, and so are all its numbers.' },
});
