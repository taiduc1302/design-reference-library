/** Made-up form of the fictional Harbourline Ferry Network. */
export const EXAMPLE_REPORT = Object.freeze({
  title: 'Report a problem at a quay', text: 'It takes about two minutes. The quay team reads every report on the same day.', submit: 'Send the report',
  sections: [
    { title: 'What happened', fields: [
      { id: 'quay', type: 'select', label: 'Quay', required: true, size: 'half', options: ['North Quay', 'Old Harbour', 'Tidewater', 'Lighthouse', 'Café Pier'] },
      { id: 'day', type: 'date', label: 'Day', required: true, min: '2026-10-01', max: '2027-03-31' },
      { id: 'kind', type: 'radio', label: 'Kind of problem', required: true, options: [{ value: 'delay', label: 'A late departure' }, { value: 'damage', label: 'Something is broken', hint: 'A rail, a light, a gate, the ramp' }, { value: 'other', label: 'Something else' }] },
      { id: 'minutes', type: 'number', label: 'How late', unit: 'minutes', whole: true, min: 1, max: 600, required: true, when: { field: 'kind', is: 'delay' } },
      { id: 'photos', type: 'file', label: 'Photos', hint: 'JPG or PNG, up to 10 MB each', accept: ['.jpg', '.jpeg', '.png'], maxMb: 10, multiple: true, when: { field: 'kind', is: ['damage', 'other'] } },
      { id: 'story', type: 'textarea', label: 'What did you see?', required: true, maxLength: 600 },
    ] },
    { title: 'How we reach you', text: 'Only if you want an answer.', fields: [
      { id: 'answer', type: 'check', label: 'Send me an answer' },
      { id: 'name', label: 'Name', autocomplete: 'name', size: 'half', when: { field: 'answer', is: true } },
      { id: 'email', type: 'email', label: 'E-mail', required: true, autocomplete: 'email', size: 'half', when: { field: 'answer', is: true } },
    ] },
  ],
});
