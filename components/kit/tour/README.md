# Tour kit

Steps that show a page to somebody new: one part of the page is lit, a card beside it says what it is for. It is the common form of the two tutorial ports of this library ([City](../../fidelity/city-tutorial/SOURCE.md), [Peaches](../../fidelity/peaches-tutorial/SOURCE.md)), for a page with another look.

```js
import { startTour } from './index.mjs';                       // with ../type/type.css and kit-tour.css
const seen = 'tour-2027-03';                                   // a new name when the tour changes
if (!localStorage.getItem(seen)) startTour([
  { title: 'Three quays at a glance', text: 'Every card is one quay.', target: '#cards' },
  { title: 'That is all', text: 'You can start this tour again under Help.' },
], { onEnd: () => localStorage.setItem(seen, '1') });
```

- A step is `{ title, text, target?, side? }`. `target` is a selector or an element; `side` is where the card should stand (`bottom`), and another side is taken where it does not fit. Without a target, or when it is not on the page or not visible (hidden, in a closed `<details>`, cut off by a parent), the card stands in the middle: the step is never lost.
- Next, Back and Skip, the arrow keys, Escape. The focus is in the card and returns to where it was. The page behind can be neither pressed nor scrolled. In a right-to-left page the arrow keys change places with the buttons.
- `startTour` returns `{ next, previous, go(i), end, index }`. Options: `start`, `theme`, `labels`, `onStep(index)`, `onEnd(reason, index)` with `done`, `skipped` or `ended`.
- `renderTourCard(step, index, count)` gives one card as a string, for a help page.

Three to five steps, each about something the reader will do. A page that needs more than that needs clearer labels. Never start a tour over a dialog, and always leave a way to see it again.

**Source and status.** Original code. Not reviewed by the owner; checked in Chromium, Firefox and WebKit (what that covers: "Browsers" in `components/kit/README.md` of the library).
