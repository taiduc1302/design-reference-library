# Skeleton kit

A loading state that has the geometry of what comes, because it is measured from it. The page does not jump when the data arrives, and nobody has to redraw the skeleton after a change of the component.

```js
import { showSkeleton } from './index.mjs';                        // with kit-skeleton.css
const done = showSkeleton(card, { like: renderStatCard(exampleData) }); // first load: an example is measured, never shown
done(renderStatCard(await load()));
const back = showSkeleton(card); try { back(renderStatCard(await reload())); } catch { back(); } // reload: the old content returns on failure
```

- `measureShape(element)` gives `{ width, height, blocks }` as JSON; `renderSkeleton(shape)` turns it into a string for a page that is sent before its data. Widths follow the place in per cent, heights stay. A layout that breaks its lines differently on a phone needs a second shape.
- Each line of text, picture and control becomes a block. `data-skeleton="skip"` leaves an element out, `data-skeleton="block"` takes it as one block (a chart, a map).
- `label` is what a screen reader says (default "Loading"); the target gets `aria-busy`.
- `like` is trusted HTML: the output of a render function, not text from users.

Use it when loading takes longer than about 300 ms; below that, wait with nothing. Show an error as an error: never leave a skeleton standing.

**Source and status.** Original code. Not reviewed by the owner; checked in Chromium only.
