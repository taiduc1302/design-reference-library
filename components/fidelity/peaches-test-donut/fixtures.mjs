/** Fixtures for the test donut. BASE reproduces the measure's hard-coded numbers; labels are fictional. */
export const DONUT_BASE = Object.freeze({
  // 38.2 / 22.3 / 15.9 / 23.5 of 99.9 → 216 / 126 / 90 / 133 of 565 units (the measure's dash arrays)
  segments: Object.freeze([
    Object.freeze({ label: 'Orchard A', value: 38.2 }), Object.freeze({ label: 'Orchard B', value: 22.3 }),
    Object.freeze({ label: 'Orchard C', value: 15.9 }), Object.freeze({ label: 'Orchard D', value: 23.5 }),
  ]),
  label: 'SHARE',
  valueText: '63.2%',
});

export const DONUT_STATES = Object.freeze({
  other: Object.freeze({ segments: [{ label: 'North', value: 12 }, { label: 'South', value: 48 }, { label: 'East', value: 25 }, { label: 'West', value: 15 }], label: 'EXPORTS', valueText: '41.7%' }),
  three: Object.freeze({ segments: [{ label: 'Fresh', value: 70 }, { label: 'Canned', value: 20 }, { label: 'Dried', value: 10 }], label: 'USE', valueText: '70%' }),
  one: Object.freeze({ segments: [{ label: 'All', value: 1 }], label: 'TOTAL', valueText: '100%' }),
});
