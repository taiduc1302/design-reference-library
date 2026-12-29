# Map kit

A frame for places, lines and areas from GeoJSON: zoom, scale bar, attribution, and a list of the places for everybody who cannot use a map.

```js
import { mountMap, renderMap } from './index.mjs';   // with ../type/type.css and kit-map.css
const map = mountMap(document.querySelector('#map'), {
  title: 'Quays in the winter',
  features: { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { name: 'North Quay', text: 'closed on 23 days', tone: 'strong' }, geometry: { type: 'Point', coordinates: [-30.05, 45.044] } }] },
});
```

`renderMap(input, { width, height })` gives the same as a still HTML string for a server or a report: a `<figure>` with an inline SVG, which needs `kit-map.css`. It is not a file for an `<img>`. It fills the width of its place, the scale bar with it.

## Input

- `title`: what the map shows; screen readers hear it.
- `features`: a GeoJSON FeatureCollection with points, lines and areas (also the Multi forms). Of the properties, `name` is needed, `text?` stands in the list, `tone?` is `normal`, `strong` or `quiet` (land and other background: pale on purpose, not for a place that must be found), `kind?` the id of a kind. At most 500 features and 20,000 positions.
- `kinds? [{ id, label }]`: two to four kinds of places. Each gets a colour, and points a shape as well, so that colour is never alone; a key stands under the map. On a live map its entries are buttons: a press takes a kind away, on the map and in the list.
- `order? true`: the kinds are steps from little to much (`under 10 %`, `10 to 20 %` …), up to six, pale to full in one colour; points and lines also grow. Make the steps yourself, and give an area a share or a density, not a count: a large area otherwise only shows that it is large.
- `center? [longitude, latitude]`, `zoom?`: without them everything is shown.
- `attribution? [{ text, href? }]`: always visible under the map.
- `tiles? { url, minZoom?, maxZoom? }`: a background map as `https://…/{z}/{x}/{y}.png`, or a path of your own site that begins with `/` or `./`. Other placeholders such as `{s}` are refused. The map goes no closer than `maxZoom` and zooms out no further than `minZoom`; a view that needs more room to show everything has no background. **Then the reader's browser asks that server**, which sees the address and the place. Read the server's terms of use; `attribution` is required. Without tiles nothing is loaded.

Options: `height` (420), `theme` (`light`, `dark`, `auto`; on paper every map is light), `labels`, `className`, `list: false`; `mountMap` returns `{ fit, goTo([lon, lat], zoom?), view, update, destroy }`. `update(input?, options?)` changes what you name and keeps the rest: earlier options, a view the reader has chosen, the keyboard focus, the opened list.

## Use

Drag or arrow keys move the map, the buttons, a double click, plus and minus zoom, 0 shows everything. The wheel scrolls the page and zooms only with Ctrl; on a touch screen one finger still scrolls the page up and down, two fingers move and zoom. A press on a name in the list goes there. A name without room waits for a closer view.

The scale holds for the middle of the map. Shapes across the 180th meridian are not cut.

**Source and status.** Original code. Not reviewed by the owner; checked in Chromium, Firefox and WebKit (what that covers: "Browsers" in `components/kit/README.md` of the library), and with a local tile server only.
