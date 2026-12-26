# Diagram kit

Flow, architecture, sequence and quadrant diagrams as SVG with real text. The layout is computed from the letter widths of the [type kit](../type/README.md), so it is the same on a server and in a browser, and it can be checked before anybody looks at it.

```js
import { mountDiagram, renderDiagram } from './index.mjs';   // with ../type/type.css and kit-diagram.css
mountDiagram(document.querySelector('#flow'), {
  type: 'flow', title: 'May a ferry sail?',
  nodes: [{ id: 'wind', label: 'Read the wind', kind: 'start' }, { id: 'strong', label: 'Over 14 m/s?', kind: 'decision' }, { id: 'sail', label: 'Ferry sails', kind: 'end' }],
  edges: [{ from: 'wind', to: 'strong' }, { from: 'strong', to: 'sail', label: 'no' }],
});
mountDiagram(target, 'flowchart LR\n A[Read the wind] --> B{Over 14 m/s?} -- no --> C([Ferry sails])');
```

`mountDiagram` lays the diagram out for the width it has and again when that changes; `update(input, options)` keeps every option it is not given. `renderDiagram(input, { width })` returns the same as a string. Further options: `theme` (`light`, `dark`, `auto`), `headingLevel`, `labels`, `className`, `text: false` to leave out the version in words.

## Input

| `type` | Fields besides `title?`, `description?` | Notes |
|---|---|---|
| `flow` | `nodes [{ id, label, text?, kind?, lane? }]`, `edges [{ from, to, label?, kind? }]`, `lanes? [{ id, label }]`, `direction?` | node kinds: `step`, `start`, `end`, `decision`, `store`, `external`; line kinds: `normal`, `dashed`, `strong`; `direction` is `auto` (to the right where it fits, else down), `right` or `down`. With `lanes` it is an architecture or a swimlane diagram, and every node names its lane. |
| `sequence` | `participants [{ id, label }]`, `messages [{ from, to, label, kind? }]` | `kind` is `call` or `reply`; `{ when, messages, kind? }` is a frame around some of them: `if` (the default), `not` or `loop`, written as "If: …", "If not: …", "Repeat: …". The messages are numbered. |
| `quadrant` | `x`, `y`: `{ label?, low?, high? }`, `quadrants? { topLeft, topRight, bottomLeft, bottomRight }`, `points [{ label, x, y, strong? }]` | `x` and `y` of a point go from 0 to 1. Points that lie on each other are moved apart until each can be seen, never over a middle line; the version in words gives their true values. A name without room beside its point becomes a number with a line under the plot. |

Or text: `parseDiagram` reads the common part of Mermaid's `flowchart`, `sequenceDiagram` and `quadrantChart`. Drawn are `-->`, `-.->` and `==>` with their labels, the shapes `[ ]`, `( )`, `([ ])`, `{ }`, `[( )]` and `[[ ]]`, `->>` and `-->>` (`->` and `-->` get a head too), `alt`, `else`, `opt` and `loop`. Whatever else a line holds (lines without a head, other shapes, styles, notes, activation marks, nested groups) is refused with that line, never left out. A flowchart's `subgraph` becomes a lane, so either all nodes stand in one or none.

## The check

`checkScene(layoutDiagram(input))` returns a list of problems in words, empty when no box, line, label, title or point covers another, no text leaves its box, every line ends at its boxes and no two lines share a stretch. A flow is laid out again with more room when the check finds something. The unit tests run it over 1,200 made-up diagrams; 100,000 larger random flows and 6,000 random quadrants gave none. Should one be left, it stands in `scene.problems`, also after `mountDiagram`. Lines may cross.

Write what happens on a line, not only "uses". More than about fifteen boxes are better as two diagrams.

**Source and status.** Original code; Mermaid's syntax documentation was read for the text format, no code was taken. Not reviewed by the owner; checked in Chromium, Firefox and WebKit (what that covers: "Browsers" in `components/kit/README.md` of the library).
