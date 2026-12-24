/**
 * Fixtures for the Peaches Tutorial Guide adaptation. The four source guides are
 * used by key ('overview', 'production', 'trade', 'tabular'); the custom guides
 * below are fictional and exercise long text, a missing tip and the card schema.
 */
export const TUTORIAL_STATES = Object.freeze({
  customPanel: Object.freeze({
    variant: 'panel',
    title: 'Orchard Operations Guide for the Northern Valley Cooperative',
    subtitle: 'Every visual on this synthetic page, explained in plain words.',
    items: [
      { icon: 'plusSquare', title: 'Harvest Volume Card With An Unusually Long Heading That Wraps', description: 'Fictional tonnes picked this season across all member orchards, compared with the previous season.', tip: 'A rising arrow means more fruit than last year.' },
      { icon: 'bars', title: 'Grade Mix', description: 'Share of first, second and processing grade. Supercalifragilisticexpialidociouslylongwordwithoutbreaks.' },
      { icon: 'pin', title: 'Orchard Map', description: 'Each dot is a fictional orchard; darker means higher yield.', tip: 'Hover a dot for its numbers.' },
    ],
    note: 'All names and numbers on this page are invented for the demo.',
  }),
  customCard: Object.freeze({
    variant: 'card',
    title: 'Packing Table Guide',
    subtitle: 'How to read the synthetic packing-house table',
    sections: [
      { icon: 'search', title: 'Controls', items: [
        { mark: 'S', tone: 'warm', label: 'Search', description: ['Type a packing line or crate code to filter the rows.'] },
        { mark: 'G', tone: 'accentStrong', label: 'Group by', description: [{ pill: 'Line', tone: 'accent' }, ' groups by packing line; ', { pill: 'Shift', tone: 'warm' }, ' by shift.'] },
      ] },
      { icon: 'alert', title: 'Status', items: [
        { rag: [{ tone: 'green', label: 'On track', text: '● Throughput at or above plan' }, { tone: 'red', label: 'Behind', text: '● More than 10% below plan' }] },
      ] },
    ],
    tip: { text: [{ strong: 'Tip:' }, ' group by ', { strong: 'Shift' }, ' to compare crews.'] },
  }),
});
