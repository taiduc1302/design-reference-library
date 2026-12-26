# Motion kit

Times, curves, and the two movements that help a reader: `reveal` for parts further down a long page, `moveList` for a list that is sorted or filtered.

```js
import { reveal, moveList } from './index.mjs';
reveal(document.querySelectorAll('main > section'));
await moveList(list, () => list.append(...[...list.children].sort(byDelay)));
```

`kit-motion.css` gives the same times to a stylesheet: `transition: background-color var(--km-fast) var(--km-out)`.

## When something may move

1. **It answers a press or a change of data.** 120 ms for a colour, 200 ms for something that opens or travels, 320 ms for a large part. Longer feels like waiting.
2. **It starts at once and slows down** (`--km-out`). Only what leaves the screen speeds up (`--km-in`) and it may take two thirds of the time.
3. **Only `transform`, `translate` and `opacity` move.** Heights, widths and positions make the browser lay the page out again in every frame.
4. **Nothing moves by itself** besides a loading state: no loops, no floating, no parallax, no text that types itself.
5. **A number appears as itself.** One that counts up shows wrong values on the way, and a screenshot or a screen reader catches one of them.
6. **What has been seen stands still.** `reveal` skips what is in view when the page opens and what the reader jumps to.
7. **The page is complete without motion.** With `prefers-reduced-motion`, both helpers change at once and the times in the stylesheet are zero. Nothing is hidden before a script has run, nor in print. While `reveal` runs, a part that comes nearer than half a window below the lower edge waits there unseen; a picture of the whole page is taken with less motion.

`reveal` takes `distance` (12 px), `duration` and `stagger` (40 ms, at most five steps) and returns `{ destroy }`, which shows everything and ends it; `moveList` takes `duration`. A second `moveList` while the first still runs goes on from where the items are. Neither touches a `transform` or `translate` that a part has of its own.

**Source and status.** Original code. Not reviewed by the owner; checked in Chromium, Firefox and WebKit (what that covers: "Browsers" in `components/kit/README.md` of the library).
