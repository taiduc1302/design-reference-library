# Schedule kit

A Gantt chart in whole days for your own project: work calendar, holidays, finish-to-start links with lag, float, critical path, baseline, milestones. Input is JSON or plain text in Mermaid's gantt syntax. No library, no canvas; the string render needs no DOM.

```js
import { renderSchedule, mountSchedule, parseSchedule, resolveSchedule } from './index.mjs';

mountSchedule(document.querySelector('#plan'), {
  title: 'North Quay berth renewal',
  calendar: { workdays: [1, 2, 3, 4, 5], holidays: ['2027-03-26'] },
  criticalPath: true,
  tasks: [
    { id: 'setup', name: 'Site set-up', start: '2027-03-01', days: 5, done: 1 },
    { id: 'dredge', name: 'Dredging', after: 'setup', days: 8 },
    { name: 'Berth back in service', after: 'dredge', milestone: true },
  ],
});
```

Link `kit-schedule.css`. `examples/schedule.html` shows both inputs (in a checkout).

## Input

| Field | Meaning |
|---|---|
| `title`, `description` | heading and one line under it |
| `calendar` | `{ workdays: [1–7], holidays: ['YYYY-MM-DD'] }`, 1 is Monday. Without it every day is a working day |
| `today` | draws the today line; outside the chart it stands in words beside the dates. Give it yourself; the kit does not read the clock |
| `criticalPath: true` | works out float and the critical tasks. Without it `critical: true` on a task is only a mark |
| `groups: [{ name, tasks }]` or `tasks` | one of the two; at most 400 tasks and 30 years |

| Task field | Meaning |
|---|---|
| `name`, `id` | `id` is needed only for a task that others follow |
| `start`, `end` | `end` is the last day, counted in |
| `days` | length in working days, instead of `end` |
| `after`, `lag` | id or list of ids; starts on the first working day after all of them, plus `lag` working days. With `start` and `days`: not earlier than `start` |
| `milestone: true` | with `date` or `after`. It is reached at the end of that day; what follows starts on the next working day. With both, `date` is fixed |
| `done` | share from 0 to 1 |
| `baseline` | `{ start, end }`, the earlier plan, drawn as a thin line |
| `critical`, `note` | a mark; a short text |

A contradiction is refused, not drawn: a ring of links, an unknown id, a fixed start or milestone date before the task it follows has ended. The message names the field.

`resolveSchedule(input)` gives the worked-out dates, `days` and `float` as data, for a table or an export.

## Plain text

`parseSchedule(text, { today, criticalPath })`, or pass the text itself. Read: `title`, `section`, `excludes` (weekends, day names, dates), `weekend friday`, `inclusiveEndDates`, `accDescr`, comments, and tasks with `done`, `crit`, `milestone`, an id, a date or `after`, and an end date or a length in `d` or `w`. As in Mermaid, an end date is not counted in unless `inclusiveEndDates` is set. Refused with the line number: hours, `until`, `click`, `vert`, `includes`, other date formats. Styling settings of Mermaid and the tag `active` have no effect.

Three differences from Mermaid:

- A line that ends like a task (`Title search :b, after a, 5d`) is a task, also when its name begins with the word of a setting.
- A milestone with a date is reached at the end of that day, so the next task starts a day later.
- With `excludes`, a task that would begin on a day off begins on the next working day. Mermaid begins on the day off and counts it as worked.

In 2,000 random plans the bars of Mermaid 11.17.2 stood on other dates for the last two reasons only.

## Options

`locale` (`'en-GB'`), `theme` (`'light'`, `'dark'`, `'auto'`), `headingLevel` (2–5, default 3), `links` (`true`), `labels` (words, see `LABELS`), `className`. Colours, name column and bar height are custom properties of `.ks`.

## Behaviour

- **Container width decides the layout.** Below 44rem a name stands above its bar, and "after …" in words replaces the link lines.
- **On a page from right to left** the names stand on the right, time still runs from left to right, and each text keeps its own direction.
- **The words carry everything the bars show**: dates, length, progress, "Critical", float, links. The bars are hidden from screen readers, the list is not.
- **Mounted**, a name is a button that marks what the task waits for and what waits for it. Escape clears it. `update(input, options)` keeps the marked task and the keyboard focus if the task still exists; a task without `id` is known by its group and name.

## Limits

- Finish-to-start links only; no start-to-start links, no negative lag, no resources, no hours.
- One calendar for all tasks.
- Float is total float against the end of the last task and against fixed dates: a task in front of a fixed start, end or milestone date can slip as long as that date holds. It is a planning aid: check a contract programme in your scheduling tool.

**Source and status.** Original code, without a port behind it. The text format follows the published syntax of [Mermaid](https://github.com/mermaid-js/mermaid) (read at `ef22d26f0e006097633e95145c004f625708b6da`); no code of it is used. Not reviewed by the owner; checked in Chromium, Firefox and WebKit (what that covers: "Browsers" in `components/kit/README.md` of the library).
