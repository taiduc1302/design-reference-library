/** Example of the map kit: the fictional Harbourline Ferry Network on made-up shores. */
const quay = (name, at, text, tone) => ({ type: 'Feature', properties: { name, text, ...(tone ? { tone } : {}) }, geometry: { type: 'Point', coordinates: at } });
const ferry = (name, coordinates, tone) => ({ type: 'Feature', properties: { name, ...(tone ? { tone } : {}) }, geometry: { type: 'LineString', coordinates } });
const land = (name, ring) => ({ type: 'Feature', properties: { name, tone: 'quiet' }, geometry: { type: 'Polygon', coordinates: [[...ring, ring[0]]] } });
export const EXAMPLE_MAP = Object.freeze({
  title: 'Quays and routes in the winter',
  attribution: [{ text: 'Made-up shores of the Harbourline Ferry Network' }],
  features: { type: 'FeatureCollection', features: [
    land('Old Town', [[-30.09, 45.0], [-30.09, 45.052], [-30.062, 45.056], [-30.05, 45.044], [-30.056, 45.03], [-30.047, 45.018], [-30.052, 45.0]]),
    land('East Shore', [[-29.985, 45.0], [-29.99, 45.014], [-29.98, 45.026], [-29.988, 45.041], [-29.972, 45.056], [-29.94, 45.056], [-29.94, 45.0]]),
    ferry('Line 1', [[-30.05, 45.044], [-30.03, 45.046], [-30.0, 45.043], [-29.988, 45.041]]),
    ferry('Line 2, winter detour', [[-30.047, 45.018], [-30.02, 45.012], [-29.99, 45.014]], 'strong'),
    quay('North Quay', [-30.05, 45.044], 'closed on 23 days', 'strong'), quay('Old Harbour', [-30.056, 45.03], 'closed on 3 days'), quay('Tidewater', [-30.047, 45.018], 'closed on 1 day'),
    quay('Lighthouse', [-29.988, 45.041], 'closed on 2 days'), quay('Café Pier', [-29.99, 45.014], 'closed on 4 days'),
  ] },
});
