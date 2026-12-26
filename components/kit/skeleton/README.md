# Skeleton kit

A loading state that has the geometry of what comes, because it is measured from it. The page does not jump when content of the same size arrives, and nobody has to redraw the skeleton after a change of the component.

```js
import { showSkeleton } from './index.mjs';                             // with kit-skeleton.css
const done = showSkeleton(card, { like: renderStatCard(exampleData) }); // first load: an example is measured, never shown
try { done(renderStatCard(await load())); } catch { done('<p>The numbers could not be loaded.</p>'); }
const back = showSkeleton(card);                                        // reload: what the card shows now is measured
try { back(renderStatCard(await reload())); } catch { back(); }         // and returns when the reload fails
```

- `done(content)` takes HTML or a DOM node; `done()` brings back what the target held before. Call it in every case, or the skeleton stays. A focus that was on a control in the target returns to it, or to the new control with the same `id`.
- Loads of one target may overlap: the skeleton stands until the newest has ended, and a late answer of an older one never replaces a newer.
- The target may be a block, a flex or grid container, a table or its body, or a word in a line: the skeleton takes its whole inside, and columns keep their widths.
- `measureShape(element)` gives `{ width, height, blocks }` as JSON; `renderSkeleton(shape)` turns it into a string for a page that is sent before its data. The string stands in the place of the element, not in it: its padding is part of the shape. Widths follow the place in per cent, heights stay. A layout that breaks its lines differently on a phone needs a second shape.
- Each line of text, picture and control becomes a block. With more than 400 of them all that stands in one line becomes one block. `data-skeleton="skip"` leaves an element out, `data-skeleton="block"` takes it as one block (a chart, a map).
- `label` is what a screen reader says (default "Loading"); the target gets `aria-busy`. Dark blocks: `data-theme="dark"` or `"auto"` on a parent.
- `like` and `content` are trusted HTML: the output of a render function, not text from users.

Use it when loading takes longer than about 300 ms; below that, wait with nothing. Show an error as an error: never leave a skeleton standing.

**Source and status.** Original code. Not reviewed by the owner; checked in Chromium, Firefox and WebKit (what that covers: "Browsers" in `components/kit/README.md` of the library).
