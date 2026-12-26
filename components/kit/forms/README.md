# Forms kit

A form from plain JSON: labels, hints, units, choices, files, questions that depend on an answer, and errors that say what to do. The same check runs in the page and on a server.

```js
import { mountForm, checkForm } from './index.mjs';            // with ../type/type.css and kit-forms.css

const form = { title: 'Report a problem', fields: [
  { id: 'quay', type: 'select', label: 'Quay', required: true, options: ['North Quay', 'Tidewater'] },
  { id: 'late', type: 'number', label: 'How late', unit: 'minutes', whole: true, min: 1 },
] };
mountForm(document.querySelector('#form'), form, {
  async onSubmit(values) {                                     // { quay: 'North Quay', late: 12 }; empty answers are null
    const r = await fetch('/reports', { method: 'POST', body: JSON.stringify(values) });
    if (r.status === 422) return { errors: await r.json() };   // { late: 'More than the trip takes' }
    if (!r.ok) throw new Error();                              // "It was not sent. Your answers are still here"
    return { message: 'Thank you. Report 118 is with the quay team.' };
  },
});

const { values, errors } = checkForm(form, answers);           // on the server, before anything is stored
```

## Where the answers arrive

`checkForm` in the page is a help for the reader, not protection: run it again on the server, with the same `decimal`. Any JSON gets an error there, never an exception. What a browser posts by itself (`action`, no script) looks different: a ticked box is `yes`, one ticked choice a text. `readPosted` makes answers of it:

```js
const posted = readPosted(form, await request.formData());     // or: new URLSearchParams(body)
const { values, errors } = checkForm(form, posted);
if (Object.keys(errors).length) return renderForm(form, { action: '/reports', values: posted, errors });
```

**Files do not survive JSON**: `JSON.stringify` makes `{}` of them, and `checkForm` then says "Add a file". Send a form with a `file` field as the browser would, `body: new FormData(document.querySelector('#form form'))` in `onSubmit`, and use `readPosted`.

## Members

| Of | Members |
|---|---|
| form | `title`, `text`, `submit` (name of the button), and `fields` or `sections: [{ title, text, fields }]` |
| every field | `id`, `label`, `type` (`text`), `hint`, `required`, `size` (`short`, `half`, `full`), `autocomplete`, `when: { field, is }`, `messages` |
| `text` `email` `tel` `url` `textarea` | `minLength`, `maxLength`; `textarea` also `rows`; `text` also `unit`, `before` |
| `number` | `min`, `max`, `whole`, `unit`, `before` |
| `range` | a slider with its value beside it: `min`, `max`, `step`, `unit`, `before`. For a rough choice; an exact number belongs in `number` |
| `date` `time` | `min`, `max` as `2027-03-01`, `14:30` |
| `select` `radio` `checks` | `options`: texts or `{ value, label, hint }` |
| `check` | one box: `true` or `false`; `required` means it must be ticked |
| `file` | `accept: ['.pdf']`, `maxMb`, `multiple` |

Options: `id`, `theme` (`light`, `dark`, `auto`), `labels` (every text of the kit, for another language), `decimal` (`,` for 12,5), `values`, `errors`, `headingLevel`, `action` and `method` for a form without `onSubmit`, `onSubmit`, `onChange(id, raw, { values, errors })`, `result`. `raw` is what stands in the field, `values` holds checked answers: numbers as numbers. `mountForm` returns `{ values, read(), check(), set(values), setErrors(errors), destroy() }`; an error under the key `''` belongs to the whole form. `readNumber('1 234,5', ',')` is the reader of numbers: `0,125` with decimal `.` is no number to it, and neither is one above 9007199254740991, which would lose digits. An order or account number is a `text`.

## A calculator

`result(values, errors)` is called at the start and after every change; what it returns is shown under the questions and read aloud. `submit: false` leaves the button away.

```js
mountForm(host, { title: 'What a trip costs', submit: false, fields: [
  { id: 'children', type: 'range', label: 'Children', min: 1, max: 32 },
  { id: 'days', type: 'number', label: 'Days', whole: true, min: 1, required: true },
] }, {
  values: { children: 18, days: 1 },
  result({ children, days }) {
    if (!days) return 'Write the number of days.';
    return { label: 'Together', value: `${children * days * 6}`, rows: [['A child, a day', '6'], ['Children', children], ['Days', days]] };
  },
});
```

The result is a text or `{ label, value, text, rows: [[name, value]] }`. Take the numbers from `values`, never from the fields: "1,200" is a text there. A whole page: [`recipes/calculator`](../../../recipes/calculator/).

## How it behaves

- An answer is checked when the reader leaves the field after a change. A missing answer is only named when the form is sent. An error goes away while it is being repaired.
- When something is wrong the focus goes to a list of the errors at the top, each a link to its field.
- Optional fields are marked, required ones are not: most fields should be required, and the others left out.
- There is no placeholder. It vanishes when it is needed; use `hint`.
- A long text may run over its limit and is told by how much. It is never cut.
- While it is being sent a second press does nothing; after a failure all answers are still there.
- `renderForm` gives the same form as a string. Without script the browser does the checking, and questions that depend on an answer stay away.

Choose `radio` for up to six options, `select` above that. Ask one thing per field and only what you will use.

**Limits.** At most 60 fields and 300 options. File types are compared by their ending only. No pages in steps, no repeating groups, no rich text.

**Source and status.** Original code; the behaviour follows public guidance of the GOV.UK Design System and WAI, no code is taken from there. Not reviewed by the owner; checked in Chromium only.
