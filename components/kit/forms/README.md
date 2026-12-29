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
    const r = await fetch('/reports', { method: 'POST', body: JSON.stringify(values), signal: AbortSignal.timeout(20000) });
    if (r.status === 422) return { errors: await r.json() };   // { late: 'More than the trip takes' }, a text or a list of texts
    if (!r.ok) throw new Error(`Status ${r.status}`);          // "It was not sent. Your answers are still here"
    return { message: 'Thank you. Report 118 is with the quay team.' };
  },
});

const { values, errors } = checkForm(form, answers);           // on the server, before anything is stored
```

## Where the answers arrive

`checkForm` in the page is a help for the reader, not protection: run it again on the server, with the same `decimal`. Any value in the answers gets an error, never an exception; answers that are no object at all throw a `FormError`: answer that with 400. What a browser posts by itself (`action`, no script) looks different: a ticked box is `yes`, one ticked choice a text. `readPosted` makes answers of it:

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

Options: `id`, `theme` (`light`, `dark`, `auto`; the form has no ground of its own, so a dark one needs a dark page: `:root { color-scheme: dark; }` or a background; on paper it is light), `labels` (every text of the kit, for another language), `decimal` (`,` for 12,5), `values`, `errors`, `headingLevel`, `action` and `method` for a form without `onSubmit`, `onSubmit`, `onChange(id, raw, { values, errors })`, `result`. `raw` is what stands in the field, the `values` beside it are checked answers: numbers as numbers.

`mountForm` returns:

| Member | What it is |
|---|---|
| `read()` | `{ values, errors }`: checked answers to the questions that are asked, as `onSubmit` gets them. Work with these |
| `values` | the draft: what stands in the fields, "1,200" as a text, answers to hidden questions too. Store it and give it back as `options.values` or to `set()` |
| `set(values)` | puts answers in, all or none; `null` empties a field |
| `check()` | `read()`, and shows the errors |
| `setErrors(errors)` | `{ id: text }`; an error under the key `''` belongs to the whole form |
| `destroy()` | takes the form away |

An id that the form does not have is refused, also in a draft kept from an older form.

**Numbers.** `readNumber('1 234,5', ',')` is the reader of numbers: `0,125` with decimal `.` is no number to it, and neither is one above 9007199254740991, which would lose digits. An order or account number is a `text`. A number that may be below 0 needs a `min` below 0: phones then show a keyboard with a minus.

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

The result is a text or `{ label, value, text, rows: [[name, value]] }`. Take the numbers from `values`, never from the fields: "1,200" is a text there. Enter changes nothing on the page. A whole page: `recipes/calculator` in the library.

## How it behaves

- An answer is checked when the reader leaves the field after a change, a press with mouse or finger first gets its click. A missing answer is only named once the form was sent. An error goes away while it is being repaired.
- When something is wrong the focus goes to a list of the errors at the top, each a link to its field. An error for a question that is not shown stands there without a link.
- Optional fields are marked, required ones are not: most fields should be required, and the others left out.
- There is no placeholder. It vanishes when it is needed; use `hint`.
- A long text may run over its limit; it is never cut. A `textarea` counts, any other field names the limit.
- While it is being sent nothing can be changed and a second press does nothing; after a failure all answers are still there. **The same answers are not sent twice**: after a success the button waits for a change, `set()` or a reset. If `onSubmit` never answers, the form stays at "Sending…": give `fetch` a time limit.
- Errors from `onSubmit` in any other shape than `{ id: text }` are told as "It was not sent", with the details in the console.
- Without `onSubmit` and `action` nothing leaves the page.
- `renderForm` gives the same form as a string. Without script the browser checks only what is required (not a list of boxes), e-mail, address, date and time. Numbers, lengths, telephone numbers and files are left to `checkForm` on the server. Questions that depend on an answer stay away, and a slider shows no number.

## Where it may stand

In any parent: the form is as wide as there is room, at most 44rem, and has two columns from 34rem on. In a [dialog](../overlays/) mount it into the `content`; "Send" belongs to the form, so close the dialog in `onSubmit`. `mountForm` also works inside another `<form>`; the string of `renderForm` does not, because HTML has no form in a form. Every `mountForm` has ids of its own; two forms from `renderForm` on one page each need an `id`.

Choose `radio` for up to six options, `select` above that. Ask one thing per field and only what you will use.

**Limits.** At most 60 fields and 300 options. File types are compared by their ending only. No pages in steps, no repeating groups, no rich text. The decimal key of a phone follows the phone's region, not `decimal`.

**Source and status.** Original code; the behaviour follows public guidance of the GOV.UK Design System and WAI, no code is taken from there. Not reviewed by the owner. Checked in Chromium, Firefox and WebKit (what that covers: "Browsers" in `components/kit/README.md` of the library). Not checked with a screen reader or on a phone.
