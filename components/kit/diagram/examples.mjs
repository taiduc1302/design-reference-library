/** Example diagrams of the diagram kit (fictional Harbourline Ferry Network). */
export const EXAMPLE_FLOW = Object.freeze({
  type: 'flow', title: 'May a ferry sail?', description: 'Checked by the harbour office thirty minutes before every departure.',
  nodes: [
    { id: 'wind', label: 'Read the wind at the quay', kind: 'start' },
    { id: 'strong', label: 'Over 14 m/s from the east?', kind: 'decision' },
    { id: 'heavy', label: 'Is the ferry over 600 t?', kind: 'decision' },
    { id: 'sail', label: 'Ferry sails', text: 'from North Quay', kind: 'end' },
    { id: 'move', label: 'Move to Tidewater', text: 'twelve minutes on foot' },
    { id: 'tell', label: 'Tell the passengers', text: 'signs, website, app', kind: 'end' },
  ],
  edges: [
    { from: 'wind', to: 'strong' }, { from: 'strong', to: 'sail', label: 'no' }, { from: 'strong', to: 'heavy', label: 'yes' },
    { from: 'heavy', to: 'sail', label: 'no' }, { from: 'heavy', to: 'move', label: 'yes', kind: 'strong' }, { from: 'move', to: 'tell' }, { from: 'move', to: 'wind', label: 'wind drops', kind: 'dashed' },
  ],
});

export const EXAMPLE_ARCHITECTURE = Object.freeze({
  type: 'flow', title: 'Where a departure time comes from',
  lanes: [{ id: 'public', label: 'Public' }, { id: 'service', label: 'Services' }, { id: 'data', label: 'Data' }],
  nodes: [
    { id: 'web', label: 'Website', lane: 'public' }, { id: 'signs', label: 'Signs on the quays', text: '14 displays', lane: 'public' },
    { id: 'times', label: 'Timetable service', lane: 'service' }, { id: 'alerts', label: 'Alert service', lane: 'service' },
    { id: 'plan', label: 'Season plan', kind: 'store', lane: 'data' }, { id: 'gates', label: 'Gate counts', kind: 'store', lane: 'data' }, { id: 'weather', label: 'Weather office', text: 'every ten minutes', kind: 'external', lane: 'data' },
  ],
  edges: [
    { from: 'plan', to: 'times' }, { from: 'gates', to: 'times', label: 'delay' }, { from: 'weather', to: 'alerts', label: 'wind' }, { from: 'times', to: 'web' }, { from: 'times', to: 'signs' }, { from: 'alerts', to: 'signs', kind: 'dashed' },
  ],
});

export const EXAMPLE_SEQUENCE = Object.freeze({
  type: 'sequence', title: 'A closed berth reaches the passengers',
  participants: [{ id: 'office', label: 'Harbour office' }, { id: 'alerts', label: 'Alert service' }, { id: 'signs', label: 'Signs' }, { id: 'app', label: 'App' }],
  messages: [
    { from: 'office', to: 'alerts', label: 'North Quay closed from 08:10' }, { from: 'alerts', to: 'alerts', label: 'find the departures it changes' },
    { from: 'alerts', to: 'signs', label: 'show "Tidewater instead"' }, { from: 'signs', to: 'alerts', label: 'shown', kind: 'reply' },
    { when: 'the passenger has a ticket for one of them', messages: [{ from: 'alerts', to: 'app', label: 'message with the way to Tidewater' }, { from: 'app', to: 'alerts', label: 'opened', kind: 'reply' }] },
    { from: 'alerts', to: 'office', label: '312 passengers told', kind: 'reply' },
  ],
});

export const EXAMPLE_QUADRANT = Object.freeze({
  type: 'quadrant', title: 'What to do before next winter',
  x: { label: 'Effort' }, y: { label: 'Fewer closed days' }, quadrants: { topLeft: 'Do now', topRight: 'Plan', bottomLeft: 'If there is time', bottomRight: 'Leave' },
  points: [
    { label: 'Renew the fender piles', x: 0.82, y: 0.9, strong: true }, { label: 'Lighter ferry on windy days', x: 0.22, y: 0.72, strong: true }, { label: 'Wind sensor at the ramp', x: 0.12, y: 0.55 },
    { label: 'Second ramp at Tidewater', x: 0.7, y: 0.62 }, { label: 'New signs', x: 0.3, y: 0.2 }, { label: 'Move the timetable', x: 0.42, y: 0.38 }, { label: 'Breakwater', x: 0.95, y: 0.44 },
  ],
});
