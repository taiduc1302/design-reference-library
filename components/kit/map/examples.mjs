/** Example of the map kit: the fictional Harbourline Ferry Network on made-up shores. */
const quay = (name, at, text, tone) => ({ type: 'Feature', properties: { name, text, ...(tone ? { tone } : {}) }, geometry: { type: 'Point', coordinates: at } });
const ferry = (name, coordinates, tone) => ({ type: 'Feature', properties: { name, ...(tone ? { tone } : {}) }, geometry: { type: 'LineString', coordinates } });
const land = (name, ring) => ({ type: 'Feature', properties: { name, tone: 'quiet' }, geometry: { type: 'Polygon', coordinates: [[...ring, ring[0]]] } });
const place = (name, kind, at, text) => ({ type: 'Feature', properties: { name, kind, ...(text ? { text } : {}) }, geometry: { type: 'Point', coordinates: at } });
const shores = [
  land('Old Town', [[-30.09, 45.0], [-30.09, 45.052], [-30.062, 45.056], [-30.05, 45.044], [-30.056, 45.03], [-30.047, 45.018], [-30.052, 45.0]]),
  land('East Shore', [[-29.985, 45.0], [-29.99, 45.014], [-29.98, 45.026], [-29.988, 45.041], [-29.972, 45.056], [-29.94, 45.056], [-29.94, 45.0]]),
];
/** Kinds of places: a colour and a shape for each, and a key that takes them away one by one. */
export const EXAMPLE_KINDS = Object.freeze({
  title: 'What passengers find on the quays', attribution: [{ text: 'Made-up shores of the Harbourline Ferry Network' }],
  kinds: [{ id: 'quay', label: 'Quay' }, { id: 'food', label: 'Café' }, { id: 'bike', label: 'Bicycle parking' }, { id: 'ticket', label: 'Ticket machine' }],
  features: { type: 'FeatureCollection', features: [...shores,
    place('North Quay', 'quay', [-30.05, 45.044], 'step-free'), place('Old Harbour', 'quay', [-30.056, 45.03]), place('Lighthouse', 'quay', [-29.988, 45.041], 'step-free'), place('Café Pier', 'quay', [-29.99, 45.014]),
    place('Harbour Café', 'food', [-30.066, 45.026], 'daily from 6:30'), place('Pier Kitchen', 'food', [-29.978, 45.012]), place('Boat Shed', 'bike', [-30.064, 45.046], '120 places'), place('East Rack', 'bike', [-29.972, 45.043], '40 places'),
    place('Hall machine', 'ticket', [-30.071, 45.036]), place('Shore machine', 'ticket', [-29.973, 45.022]),
  ] },
});
const quarter = (name, kind, ring) => ({ type: 'Feature', properties: { name, kind }, geometry: { type: 'Polygon', coordinates: [[...ring, ring[0]]] } });
/** An order: the kinds are steps of one number, from pale to full. */
export const EXAMPLE_STEPS = Object.freeze({
  title: 'Households with a season pass', attribution: [{ text: 'Made-up shores and numbers of the Harbourline Ferry Network' }], order: true,
  kinds: [{ id: 'a', label: 'under 10 %' }, { id: 'b', label: '10 to 20 %' }, { id: 'c', label: '20 to 30 %' }, { id: 'd', label: '30 % and more' }],
  features: { type: 'FeatureCollection', features: [
    quarter('Hill', 'a', [[-30.09, 45.03], [-30.09, 45.052], [-30.062, 45.056], [-30.068, 45.03]]), quarter('North Side', 'c', [[-30.068, 45.03], [-30.062, 45.056], [-30.05, 45.044], [-30.056, 45.03]]), quarter('Market', 'b', [[-30.09, 45.0], [-30.09, 45.03], [-30.068, 45.03], [-30.07, 45.0]]), quarter('Harbour', 'd', [[-30.07, 45.0], [-30.068, 45.03], [-30.056, 45.03], [-30.047, 45.018], [-30.052, 45.0]]),
    quarter('East Shore', 'd', [[-29.985, 45.0], [-29.99, 45.014], [-29.98, 45.026], [-29.96, 45.026], [-29.96, 45.0]]), quarter('Lighthouse', 'c', [[-29.98, 45.026], [-29.988, 45.041], [-29.972, 45.056], [-29.96, 45.056], [-29.96, 45.026]]),
    { type: 'Feature', properties: { name: 'Line 1', tone: 'strong' }, geometry: { type: 'LineString', coordinates: [[-30.05, 45.044], [-30.03, 45.046], [-30.0, 45.043], [-29.988, 45.041]] } },
  ] },
});
export const EXAMPLE_MAP = Object.freeze({
  title: 'Quays and routes in the winter',
  attribution: [{ text: 'Made-up shores of the Harbourline Ferry Network' }],
  features: { type: 'FeatureCollection', features: [
    ...shores,
    ferry('Line 1', [[-30.05, 45.044], [-30.03, 45.046], [-30.0, 45.043], [-29.988, 45.041]]),
    ferry('Line 2, winter detour', [[-30.047, 45.018], [-30.02, 45.012], [-29.99, 45.014]], 'strong'),
    quay('North Quay', [-30.05, 45.044], 'closed on 23 days', 'strong'), quay('Old Harbour', [-30.056, 45.03], 'closed on 3 days'), quay('Tidewater', [-30.047, 45.018], 'closed on 1 day'),
    quay('Lighthouse', [-29.988, 45.041], 'closed on 2 days'), quay('Café Pier', [-29.99, 45.014], 'closed on 4 days'),
  ] },
});
