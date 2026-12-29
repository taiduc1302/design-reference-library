# Pilot: geometry reference

One small body with numbers worked out by hand, and a check that any drawing or 3D tool can be put through: **does what the tool wrote still have the right units, the right direction of the axes, the right length, area and volume?**

Original code under the repository licence, written for Node 18 or newer, no packages. Acceptance record: [`docs/PILOT_ACCEPTANCE_2026-12-25.md`](../../../docs/PILOT_ACCEPTANCE_2026-12-25.md).

**This is not a quantity tool.** It checks one invented trench. A PASS says that a tool wrote this trench correctly. It says nothing about a real project, a real surface or a real price.

## The reference

A straight trench, 10 m long, flat bottom 1.0 m wide, 1.5 m deep, one side sloped 1:1, the other upright. Metres; east, north, up.

| Part | Points | Reference |
|---|---|---|
| centreline | (2, 3) to (8, 11) | 10 m, 6 east and 8 north |
| top edge in plan | (2.4, 2.7) (8.4, 10.7) (6.4, 12.2) (0.4, 4.2) | 25 m² |
| body, top at 20.0 | the four points above | 26.25 m³ |
| body, bottom at 18.5 | (2.4, 2.7) (8.4, 10.7) (7.6, 11.3) (1.6, 3.3) | |

The arithmetic is written out in `reference.mjs`. The measuring code uses another way (cross products and tetrahedra), so the two can disagree. The trench lies askew and its sides differ: a flipped or swapped axis always moves a corner. Length, area and volume alone do not notice a flipped axis; the tests show that.

## Put a tool through it

1. Draw the trench in the tool, from the table above, and export it.
2. Say what the export claims to be: the unit, where each axis points, and where its zero point lies in metres.
3. Check it.

```sh
cd engineering/pilots/geometry-reference
node check.mjs fixtures/trench.svg --unit mm --axes east,south --origin 0,15   # a page 15 m high, y downwards
node check.mjs fixtures/trench.dxf --unit m --axes east,north
node check.mjs trench.glb --unit m --axes east,up,south                        # glTF: metres, y up
```

`--line`, `--outline` and `--solid` name single elements when they are not called `centreline`, `outline` (in DXF the layers `CENTRELINE`, `OUTLINE`) and `trench`. The others keep their usual names; `none` says that the file has no such element. Nothing is guessed: without a declared unit and axes the check does not start. Exit code: 0 PASS, 1 FAIL, 2 INCOMPLETE, 3 the reader refused the file, 64 wrong options.

A wrong declaration fails and names the reading that would fit:

```
FAIL       direction: from start to end (6, -8) east, north instead of (6, 8)
...
FAIL. The numbers fit the reference when they are read as unit mm, axes east, south, origin (0, 15).
```

A plan has no body and a body has no plan, so each file alone ends as `INCOMPLETE`. `release()` hands out the measured numbers only when the files together pass every check and still have the bytes that were checked.

## One model, three drawings

`views.mjs` draws a plan, a section and a body from one model of a trench, reads the three files back and compares them: every corner of the body must stand where the plan and the section put it, and the volume must be section times length. A view made from another state of the model (dug deeper, mirrored, one metre shorter, 0.1 m lower) is reported with the point where it differs.

```sh
node views.mjs out      # writes plan.svg, section.svg, body.glb and view.svg
```

![The reference trench as a body, seen from the north-east and from above](fixtures/view.svg)

The picture is drawn from the body file. It is an illustration: nothing may be measured in it.

## The readers

SVG (`line`, `polyline`, `polygon`, `path` with M, L, Z), ASCII DXF (`LINE`, closed `LWPOLYLINE`), GLB (triangles, nodes that are moved or scaled). A reader looks for the named elements only and does not judge the rest of the drawing. For these elements, and for everything around them that can move, hide or repeat them, it has a list of what it understands and refuses the file for anything else: arcs, transforms (also in a style), rotated nodes, heights in a plan, an outline that is not closed, blocks, a DXF unit code other than 0, 1, 2, 4, 5 and 6. A real export may well be refused; then simplify it, or hand over the numbers. For another source, give its numbers to `checkSource({geometry, frame})`; the shape is described at the top of `adapters.mjs`.

## What it proves

- The harness agrees with hand-made numbers for three hand-typed sources: millimetres with Y down, metres with Y up, and the glTF axes.
- A plan, a section and a body drawn from one model agree with the hand-made numbers and with each other, for this trench and for 60 generated ones.
- Flipped Y, millimetres read as metres (and the reverse), swapped axes, parts in different units, a moved body, an open body, a body drawn twice, a line that runs there and back and a file changed after the check all fail with an explanation.

## What it does not prove

- Anything about ArchLang or another tool: **no third-party tool was run**. The reason is in the acceptance record.
- That a tool handles curves, slopes along the trench, networks or terrain. The body has none of these.
- Survey matters: height datum, map projection, project north, the difference between the two kinds of foot (0.02 mm on 10 m, below the tolerance).
- That overlapping bodies are measured once: their volumes add up.

3D views, from ArchLang or from anywhere else, stay illustrations until their own solids pass a check like this one.
