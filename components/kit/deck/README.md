# Deck kit

A presentation from JSON as one page. A slide is a fixed 16:9 canvas that scales as a whole: what fits once fits on every screen. On a phone the same slides become a page to read, and without a script the page can still be read and printed.

```sh
python scripts/build_deck.py --example --out deck.html      # one file: styles, fonts, pictures and player inside
python scripts/build_deck.py --input deck.json --out deck.pdf
```

The command measures every slide and fails when the content of one does not fit, so a slide is never cut off unnoticed. In a page of your own: `mountDeck(target, input)` with `../type/type.css` and `kit-deck.css`.

## Input

`{ title, theme?: "light" | "dark", labels?, slides: [{ layout, title, id?, notes?, … }] }`. `id` is the address of a slide (`#risks`); `notes` are for the speaker.

| `layout` | Fields besides `title` | For |
|---|---|---|
| `title` | `subtitle?`, `meta?` | the first slide |
| `section` | `text?` | a new part |
| `statement` | `by?` | one sentence or a quotation; the title is the sentence |
| `points` | `points`, `text?` | two to five short points |
| `steps` | `steps [{ title, text? }]` | an order in time, two to five steps |
| `number` | `value`, `label`, `text?` | one figure that matters |
| `compare` | `left`, `right`: `{ title, text?, points? }` | two choices |
| `figure` | `figure { html }` or `{ src, alt }`, `source?`, `text?` | a chart or a picture |
| `table` | `table` as in the [print kit](../print/README.md), `source?`, `text?` | up to about six rows |

Write the title as the sentence the slide has to prove, not as a topic. Texts are escaped; `**bold**` and `[words](https://…)` work. `html` is trusted markup. A chart of the chart kit goes into `figure.html` and grows with the slide; draw it with `style: 'plain'` (the default is the look of a dashboard); the command adds that kit's stylesheet, a page of your own links `../charts/kit-charts.css`. For the colours of the deck use `var(--kk-accent)`, `var(--kk-quiet)`, `var(--kk-muted)` and `currentColor`.

## Keys

Right, down, Page Down and Space go forward, left, up, Page Up and Shift+Space back, Home and End to the ends. O shows all slides, N the notes (press Tab until they have the focus to scroll long ones with the keys), F the full screen. A swipe works on touch. The bar with the same actions fades while nobody moves. A telephone that is turned keeps its place, however often: held upright, the slide in view is the slide of the deck, whether the reader scrolled there, an address led there or the browser put the page back after a reload; on its side that slide is shown, and turned back the page stands at it. In view is the first slide of which half is seen, or which fills half of the window. At the end of the page it is the last one, unless an address or a turn has just put another one there that is too low to reach the top. So a short slide near the end may never be the one in view while a reader scrolls (a table 278 px high below a figure of 335 px): a telephone that is turned there shows its neighbour. With `address: true` the address goes along while the page is scrolled. A deck that is not in view leaves the page and its address alone.

`mountDeck` inside a larger page listens only while the focus is in the deck; a click on a slide puts it there. `{ keys: 'page', address: true }` is for a page that is only a deck. Two decks in one page need an `id` for each slide: the default ones are `slide-1`, `slide-2` in both. `update(input)` keeps the slide, the mode and open notes. Notes are on the same screen as the slide: there is no second window for the speaker.

**Source and status.** Original code. Not reviewed by the owner; checked in Chromium, Firefox and WebKit (what that covers: "Browsers" in `components/kit/README.md` of the library).
