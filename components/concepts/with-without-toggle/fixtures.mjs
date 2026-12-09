/**
 * Fictional inputs for the with / without comparison toggle (ORIGINAL_CONCEPT).
 * Every name, number and sentence below is invented for this repository; the
 * numbers are illustrative and are not a forecast.
 */

export const BASE_INPUT = Object.freeze({
  eyebrow: 'Fictional scenario',
  title: 'The same week, two ways',
  intro: 'A twelve-person studio takes the same orders and the same enquiries. Compare a week where routine admin waits for whoever is free with one where an AI operator handles it and hands anything unusual to a person.',
  footnote: 'Illustrative numbers for a fictional team. Not a forecast or a measured result.',
  initialState: 'with',
  labels: {
    group: 'Show the week',
    without: 'Without an operator',
    with: 'With an operator',
    baseline: 'Baseline week',
    deltaSuffix: 'vs without',
    staticNote: 'This is the week “{state}”. The comparison switch needs JavaScript.',
  },
  states: {
    without: {
      headline: 'Admin fills the gaps between client work',
      summary: 'Quotes, invoices and follow-ups queue up until someone has a spare hour, so replies slip and small tasks spill into Friday.',
      announce: 'Without an operator: 12.5 admin hours per person, 14 loose ends.',
    },
    with: {
      headline: 'Routine admin runs in the background',
      summary: 'The operator drafts quotes, chases invoices and books follow-ups; a person approves anything out of the ordinary. The team gets its afternoons back.',
      announce: 'With an operator: 4.5 admin hours per person, 3 loose ends.',
    },
  },
  metrics: [
    { id: 'same-day', label: 'Enquiries answered the same day', unit: '%', decimals: 0, without: 38, with: 91 },
    { id: 'quote-wait', label: 'Typical wait for a quote', unit: 'days', decimals: 1, without: 2.5, with: 0.5 },
  ],
  split: {
    label: 'Where a 37.5-hour week goes, per person',
    unit: 'h',
    decimals: 1,
    parts: [
      { id: 'admin', label: 'Routine admin', without: 12.5, with: 4.5 },
      { id: 'client', label: 'Client work', without: 25, with: 33 },
    ],
  },
  dots: { label: 'Loose ends still open on Friday', without: 14, with: 3 },
});

/** Problem states for tests, the demo and browser QA. */
export const STRESS_INPUTS = Object.freeze({
  longLabels: Object.freeze({
    ...BASE_INPUT,
    title: 'The same working week of a deliberately long-named interdisciplinary studio collective, compared two ways',
    labels: {
      ...BASE_INPUT.labels,
      without: 'Without an operator looking after the routine administrative work',
      with: 'With an operator looking after the routine administrative work',
    },
    states: {
      without: { ...BASE_INPUT.states.without, headline: 'Administrative work quietly fills every gap between the projects that customers actually pay for' },
      with: { ...BASE_INPUT.states.with, headline: 'Routine administrative work keeps running in the background while people concentrate on customers' },
    },
    metrics: [
      { id: 'same-day', label: 'Customer enquiries that received a complete written answer on the same working day', unit: '%', decimals: 0, without: 38, with: 91 },
      { id: 'quote-wait', label: 'Typical wait between a request and a priced quotation', unit: 'days', decimals: 1, without: 12.5, with: 0.5 },
      { id: 'invoices', label: 'Invoices sent', unit: 'per month', decimals: 0, without: 1840, with: 12650 },
      { id: 'errors', label: 'Supercalifragilisticexpialidociouslylongunbrokenlabelword', unit: 'items', decimals: 0, without: 7, with: 7 },
    ],
    split: {
      ...BASE_INPUT.split,
      parts: [
        { id: 'admin', label: 'Routine administrative work', without: 12.5, with: 4.5 },
        { id: 'client', label: 'Client work', without: 20, with: 30 },
        { id: 'learning', label: 'Learning and improvement time', without: 5, with: 3 },
      ],
    },
    dots: { label: 'Loose ends still open at the end of Friday afternoon', without: 60, with: 9 },
  }),
  minimal: Object.freeze({
    title: 'Same task, two ways',
    labels: { group: 'Compare', without: 'Without', with: 'With' },
    initialState: 'without',
    states: {
      without: { headline: 'By hand', summary: 'Every step is done by hand.' },
      with: { headline: 'Assisted', summary: 'Routine steps are prepared for review.' },
    },
    metrics: [{ id: 'minutes', label: 'Minutes per task', unit: 'min', decimals: 0, without: 40, with: 15 }],
  }),
  hostileText: Object.freeze({
    ...BASE_INPUT,
    eyebrow: '<img src=x onerror=alert(1)>',
    title: 'Quotes " and \' & <b>tags</b>',
    labels: { ...BASE_INPUT.labels, without: '<script>alert(1)</script>', with: '"><svg onload=alert(1)>' },
    states: {
      without: { ...BASE_INPUT.states.without, headline: '</h3><script>alert(2)</script>', announce: '<i>x</i>' },
      with: { ...BASE_INPUT.states.with, summary: 'a & b < c > d "e" \'f\'' },
    },
  }),
});
